import { createHash } from "crypto";
import { createPocketBase } from "./pocketbase";

/**
 * Shared Layer 2 (PocketBase) persistent cache adapter designed to sit behind
 * fast in-memory Layer 1 Maps in Next.js server routes.
 *
 * Security & resilience guarantees:
 * - Superuser auth is read strictly from server-side process.env
 *   (POCKETBASE_ADMIN_EMAIL / POCKETBASE_ADMIN_PASSWORD, or POCKETBASE_CACHE_TOKEN).
 * - Uses parameterized PocketBase filters (pb.filter) to prevent filter injection.
 * - Never throws or stalls requests when PocketBase is unconfigured, unreachable,
 *   or missing cache collections — degrades smoothly back to Layer 1 + live feeds.
 */

const REQUEST_TIMEOUT_MS = 2500;
const AUTH_REFRESH_BUFFER_MS = 5 * 60 * 1000;
const MISSING_COLLECTION_BACKOFF_MS = 5 * 60 * 1000;
const TRANSIENT_ERROR_BACKOFF_MS = 60 * 1000;
const AUTH_FAILURE_BACKOFF_MS = 5 * 60 * 1000;

export const PB_CACHE_COLLECTIONS = Object.freeze({
  NEWS: "news_cache",
  OG_METADATA: "og_metadata_cache",
  CLUB_DATA: "club_data_cache",
});

// Process-scoped client, token expiry, and circuit breaker state
let cachePbClient = null;
let authExpiresAt = 0;
let authInFlight = null;
let authDisabledUntil = 0;
const collectionBackoffUntil = new Map();

function hasConfiguredAdminCreds() {
  return Boolean(
    process.env.POCKETBASE_CACHE_TOKEN ||
      (process.env.POCKETBASE_ADMIN_EMAIL && process.env.POCKETBASE_ADMIN_PASSWORD)
  );
}

function getCacheClient() {
  if (!cachePbClient) {
    cachePbClient = createPocketBase();
  }
  return cachePbClient;
}

function isCollectionBackedOff(collection) {
  const until = collectionBackoffUntil.get(collection) || 0;
  return Date.now() < until;
}

function recordCollectionError(collection, err) {
  const status = Number(err?.status ?? err?.response?.status ?? 0);
  if (status === 404 || status === 403 || status === 401) {
    collectionBackoffUntil.set(collection, Date.now() + MISSING_COLLECTION_BACKOFF_MS);
    return;
  }
  collectionBackoffUntil.set(collection, Date.now() + TRANSIENT_ERROR_BACKOFF_MS);
}

function decodeJwtExpMs(token) {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 3) return 0;
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return Number.isFinite(payload?.exp) ? payload.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

async function ensureAuthenticated(pb, { requireWrite = false } = {}) {
  const now = Date.now();
  const hasCreds = hasConfiguredAdminCreds();

  if (!hasCreds) {
    return !requireWrite;
  }

  if (now < authDisabledUntil) {
    return !requireWrite;
  }

  const staticToken = process.env.POCKETBASE_CACHE_TOKEN;
  if (staticToken) {
    if (pb.authStore.token !== staticToken) {
      pb.authStore.save(staticToken, null);
    }
    return true;
  }

  if (pb.authStore.isValid && now < authExpiresAt - AUTH_REFRESH_BUFFER_MS) {
    return true;
  }

  if (authInFlight) {
    return authInFlight;
  }

  authInFlight = (async () => {
    try {
      const authData = await pb
        .collection("_superusers")
        .authWithPassword(
          process.env.POCKETBASE_ADMIN_EMAIL,
          process.env.POCKETBASE_ADMIN_PASSWORD,
          { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }
        );
      authExpiresAt =
        decodeJwtExpMs(authData?.token || pb.authStore.token) ||
        Date.now() + 60 * 60 * 1000;
      authDisabledUntil = 0;
      return true;
    } catch {
      pb.authStore.clear();
      authExpiresAt = 0;
      authDisabledUntil = Date.now() + AUTH_FAILURE_BACKOFF_MS;
      return !requireWrite;
    } finally {
      authInFlight = null;
    }
  })();

  return authInFlight;
}

export function hashCacheUrl(rawUrl) {
  return createHash("sha1").update(String(rawUrl || "")).digest("hex");
}

function toPocketBaseDate(ms) {
  return new Date(ms).toISOString();
}

function parseTimestampMs(rawDate) {
  if (!rawDate) return 0;
  const ts = new Date(rawDate).getTime();
  return Number.isFinite(ts) ? ts : 0;
}

async function getRecordByFilter(collection, filterExpr, params) {
  if (!hasConfiguredAdminCreds() || isCollectionBackedOff(collection)) return null;
  const pb = getCacheClient();
  const ready = await ensureAuthenticated(pb, { requireWrite: false });
  if (!ready) return null;

  try {
    const filter = pb.filter(filterExpr, params);
    const record = await pb.collection(collection).getFirstListItem(filter, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return record || null;
  } catch (err) {
    const status = Number(err?.status ?? err?.response?.status ?? 0);
    // 404 on getFirstListItem can mean "no matching row yet" OR "missing collection".
    // PocketBase returns message "Missing collection context." when collection doesn't exist.
    const msg = String(err?.response?.message || err?.message || "");
    if (status === 404 && !/missing collection/i.test(msg)) {
      return null;
    }
    recordCollectionError(collection, err);
    return null;
  }
}

async function upsertRecordByFilter(collection, filterExpr, params, data) {
  if (!hasConfiguredAdminCreds() || isCollectionBackedOff(collection)) return false;
  const pb = getCacheClient();
  const ready = await ensureAuthenticated(pb, { requireWrite: true });
  if (!ready) return false;

  try {
    const filter = pb.filter(filterExpr, params);
    let existing = null;
    try {
      existing = await pb.collection(collection).getFirstListItem(filter, {
        fields: "id",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (lookupErr) {
      const status = Number(lookupErr?.status ?? lookupErr?.response?.status ?? 0);
      const msg = String(lookupErr?.response?.message || lookupErr?.message || "");
      if (status !== 404 || /missing collection/i.test(msg)) {
        recordCollectionError(collection, lookupErr);
        return false;
      }
    }

    if (existing?.id) {
      await pb.collection(collection).update(existing.id, data, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } else {
      await pb.collection(collection).create(data, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    }
    return true;
  } catch (err) {
    recordCollectionError(collection, err);
    return false;
  }
}

// ─── news_cache helpers ──────────────────────────────────────────────────────

export async function readNewsCacheL2(teamId) {
  const cleanId = String(teamId || "").trim();
  if (!/^\d+$/.test(cleanId)) return null;

  const record = await getRecordByFilter(
    PB_CACHE_COLLECTIONS.NEWS,
    "team_id = {:teamId}",
    { teamId: cleanId }
  );
  if (!record || !record.payload || typeof record.payload !== "object") return null;

  const fetchedAtMs = parseTimestampMs(record.fetched_at);
  const expiresAtMs = parseTimestampMs(record.expires_at);
  return {
    timestamp: fetchedAtMs || Date.now(),
    expiresAt: expiresAtMs || fetchedAtMs,
    etag: record.etag || (record.payload.contentVersion ? `"${record.payload.contentVersion}"` : ""),
    payload: record.payload,
  };
}

export function writeNewsCacheL2(teamId, entry, ttlMs) {
  const cleanId = String(teamId || "").trim();
  if (!/^\d+$/.test(cleanId) || !entry?.payload) return;

  const fetchedMs = entry.timestamp || Date.now();
  const data = {
    team_id: cleanId,
    club_name: String(entry.payload.club || "").slice(0, 120),
    payload: entry.payload,
    etag: String(entry.etag || "").slice(0, 64),
    cadence_mode: String(entry.payload.cadenceMode || "standard").slice(0, 32),
    total_found: Number(entry.payload.totalFound) || 0,
    fetched_at: toPocketBaseDate(fetchedMs),
    expires_at: toPocketBaseDate(fetchedMs + Math.max(60_000, Number(ttlMs) || 300_000)),
  };

  void upsertRecordByFilter(
    PB_CACHE_COLLECTIONS.NEWS,
    "team_id = {:teamId}",
    { teamId: cleanId },
    data
  ).catch(() => {});
}

// ─── og_metadata_cache helpers ───────────────────────────────────────────────

export async function readOgMetadataL2(googleRssUrl) {
  if (!googleRssUrl || typeof googleRssUrl !== "string") return null;
  const urlHash = hashCacheUrl(googleRssUrl);

  const record = await getRecordByFilter(
    PB_CACHE_COLLECTIONS.OG_METADATA,
    "url_hash = {:urlHash}",
    { urlHash }
  );
  if (!record) return null;

  const expiresAtMs = parseTimestampMs(record.expires_at);
  if (expiresAtMs && Date.now() > expiresAtMs) return null;

  return {
    realUrl: record.real_url || null,
    imageUrl: record.image_url || null,
    ts: parseTimestampMs(record.resolved_at) || Date.now(),
  };
}

export function writeOgMetadataL2(googleRssUrl, { realUrl, imageUrl, ts }, ttlMs) {
  if (!googleRssUrl || typeof googleRssUrl !== "string") return;
  const urlHash = hashCacheUrl(googleRssUrl);
  const resolvedMs = ts || Date.now();

  const data = {
    url_hash: urlHash,
    source_url: googleRssUrl.slice(0, 2000),
    real_url: realUrl ? String(realUrl).slice(0, 2000) : "",
    image_url: imageUrl ? String(imageUrl).slice(0, 2000) : "",
    resolved_at: toPocketBaseDate(resolvedMs),
    expires_at: toPocketBaseDate(resolvedMs + Math.max(3600_000, Number(ttlMs) || 43_200_000)),
  };

  void upsertRecordByFilter(
    PB_CACHE_COLLECTIONS.OG_METADATA,
    "url_hash = {:urlHash}",
    { urlHash },
    data
  ).catch(() => {});
}

// ─── club_data_cache helpers (rosters, standings, club snapshots) ────────────

export async function readClubDataCacheL2(cacheKey) {
  const cleanKey = String(cacheKey || "").trim();
  if (!cleanKey || cleanKey.length > 120) return null;

  const record = await getRecordByFilter(
    PB_CACHE_COLLECTIONS.CLUB_DATA,
    "cache_key = {:cacheKey}",
    { cacheKey: cleanKey }
  );
  if (!record || !record.payload || typeof record.payload !== "object") return null;

  const fetchedAtMs = parseTimestampMs(record.fetched_at);
  const expiresAtMs = parseTimestampMs(record.expires_at);
  return {
    timestamp: fetchedAtMs || Date.now(),
    expiresAt: expiresAtMs || fetchedAtMs,
    payload: record.payload,
  };
}

export function writeClubDataCacheL2(
  cacheKey,
  { kind, teamId = "", source = "", payload, ttlMs = 15 * 60 * 1000, timestamp = Date.now() }
) {
  const cleanKey = String(cacheKey || "").trim();
  if (!cleanKey || !payload) return;

  const data = {
    cache_key: cleanKey.slice(0, 120),
    kind: String(kind || "snapshot").slice(0, 32),
    team_id: String(teamId || "").slice(0, 32),
    source: String(source || "").slice(0, 120),
    payload,
    fetched_at: toPocketBaseDate(timestamp),
    expires_at: toPocketBaseDate(timestamp + Math.max(60_000, Number(ttlMs) || 900_000)),
  };

  void upsertRecordByFilter(
    PB_CACHE_COLLECTIONS.CLUB_DATA,
    "cache_key = {:cacheKey}",
    { cacheKey: cleanKey },
    data
  ).catch(() => {});
}
