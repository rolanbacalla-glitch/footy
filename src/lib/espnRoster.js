import { PREMIER_LEAGUE_MANAGERS } from "../data/premierLeagueManagers";
import { readClubDataCacheL2, writeClubDataCacheL2 } from "./pbCache";

export const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const ROSTER_TTL_MS = 15 * 60 * 1000;
const ROSTER_L2_STALE_MAX_MS = 24 * 60 * 60 * 1000;
const MAX_ROSTER_CACHE_ENTRIES = 30;
const rosterCache = new Map();
const rosterInFlight = new Map();

function setBoundedRosterCache(key, value) {
  if (rosterCache.has(key)) {
    rosterCache.delete(key);
  } else if (rosterCache.size >= MAX_ROSTER_CACHE_ENTRIES) {
    const oldestKey = rosterCache.keys().next().value;
    rosterCache.delete(oldestKey);
  }
  rosterCache.set(key, value);
}

export function normalizeNameToken(str) {
  if (!str || typeof str !== "string") return "";
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function slugifyName(str) {
  return normalizeNameToken(str).replace(/\s+/g, "");
}

function normalizeAthleteEntry(rawAthlete, club) {
  if (!rawAthlete || !rawAthlete.id) return null;
  const id = String(rawAthlete.id).trim();
  if (!/^\d+$/.test(id)) return null;

  const name = (
    rawAthlete.displayName ||
    rawAthlete.fullName ||
    rawAthlete.name ||
    ""
  ).trim();
  if (!name) return null;

  const shortName = (rawAthlete.shortName || name).trim();
  const jersey = rawAthlete.jersey != null ? String(rawAthlete.jersey).trim() : "";
  const pos = (rawAthlete.position?.abbreviation || "MID").trim().toUpperCase();
  const posName = (rawAthlete.position?.displayName || rawAthlete.position?.name || pos).trim();
  const ageNum = Number(rawAthlete.age);
  const age = Number.isFinite(ageNum) && ageNum >= 15 && ageNum <= 50 ? Math.round(ageNum) : null;
  const nationality = (
    rawAthlete.citizenship ||
    rawAthlete.birthPlace?.country ||
    rawAthlete.flag?.alt ||
    ""
  ).trim();

  return {
    id,
    name,
    shortName,
    jersey,
    pos,
    posName,
    age,
    nationality: nationality || null,
    clubId: club.id,
    clubName: club.name,
  };
}

function extractRawAthletes(data) {
  const list = data?.athletes;
  if (!Array.isArray(list)) return [];
  const flattened = [];
  for (const entry of list) {
    if (Array.isArray(entry?.items)) {
      flattened.push(...entry.items);
    } else if (entry && entry.id) {
      flattened.push(entry);
    }
  }
  return flattened;
}

const POSITION_SORT_ORDER = {
  G: 0,
  GK: 0,
  D: 1,
  CB: 1,
  LB: 1,
  RB: 1,
  WB: 1,
  M: 2,
  DM: 2,
  CM: 2,
  AM: 2,
  F: 3,
  LW: 3,
  RW: 3,
  ST: 3,
  CF: 3,
};

async function fetchAndStoreRoster(cleanId, club, forceRefresh) {
  const existing = rosterInFlight.get(cleanId);
  if (existing) return existing;

  const flight = (async () => {
    const now = Date.now();
    const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/teams/${encodeURIComponent(
      cleanId
    )}/roster`;

    const res = await fetch(url, {
      headers: {
        "User-Agent": BROWSER_UA,
        Accept: "application/json, */*",
      },
      signal: AbortSignal.timeout(6000),
      ...(forceRefresh ? { cache: "no-store" } : { next: { revalidate: 900 } }),
    });

    if (!res.ok) {
      throw new Error(`ESPN roster returned HTTP ${res.status}`);
    }

    const data = await res.json();
    const seenIds = new Set();
    const players = [];

    for (const raw of extractRawAthletes(data)) {
      const normalized = normalizeAthleteEntry(raw, club);
      if (!normalized || seenIds.has(normalized.id)) continue;
      seenIds.add(normalized.id);
      players.push(normalized);
    }

    players.sort((a, b) => {
      const orderA = POSITION_SORT_ORDER[a.pos] ?? 4;
      const orderB = POSITION_SORT_ORDER[b.pos] ?? 4;
      if (orderA !== orderB) return orderA - orderB;
      const jerseyA = parseInt(a.jersey, 10);
      const jerseyB = parseInt(b.jersey, 10);
      if (!Number.isNaN(jerseyA) && !Number.isNaN(jerseyB)) return jerseyA - jerseyB;
      return a.name.localeCompare(b.name);
    });

    if (players.length === 0) {
      throw new Error("ESPN roster returned zero players");
    }

    const payload = {
      teamId: club.id,
      clubName: club.name,
      shortName: club.shortName,
      source: "ESPN Premier League Roster",
      isLive: true,
      updatedAt: new Date(now).toISOString(),
      count: players.length,
      players,
    };

    setBoundedRosterCache(cleanId, { timestamp: now, payload });
    writeClubDataCacheL2(`roster:${cleanId}`, {
      kind: "roster",
      teamId: cleanId,
      source: payload.source,
      payload,
      ttlMs: ROSTER_TTL_MS,
      timestamp: now,
    });
    return payload;
  })();

  rosterInFlight.set(cleanId, flight);
  try {
    return await flight;
  } finally {
    if (rosterInFlight.get(cleanId) === flight) {
      rosterInFlight.delete(cleanId);
    }
  }
}

export async function getClubRoster(teamId, { forceRefresh = false } = {}) {
  const cleanId = String(teamId || "").trim();
  const club = PREMIER_LEAGUE_MANAGERS[cleanId];
  if (!club) {
    return null;
  }

  const now = Date.now();
  const cached = rosterCache.get(cleanId);
  if (!forceRefresh && cached && now - cached.timestamp < ROSTER_TTL_MS) {
    return cached.payload;
  }

  // Layer 2 (PocketBase) check on cold Layer 1 miss (survives server restarts & outages).
  if (!forceRefresh && !cached) {
    const l2Entry = await readClubDataCacheL2(`roster:${cleanId}`);
    if (l2Entry?.payload?.players?.length) {
      setBoundedRosterCache(cleanId, {
        timestamp: l2Entry.timestamp,
        payload: l2Entry.payload,
      });
      const l2Age = now - l2Entry.timestamp;
      if (l2Age < ROSTER_TTL_MS) {
        return l2Entry.payload;
      }
      if (l2Age < ROSTER_L2_STALE_MAX_MS) {
        void fetchAndStoreRoster(cleanId, club, false).catch(() => {});
        return l2Entry.payload;
      }
    }
  }

  try {
    return await fetchAndStoreRoster(cleanId, club, forceRefresh);
  } catch (err) {
    if (cached?.payload?.players?.length) {
      return cached.payload;
    }
    throw err;
  }
}

export async function resolveAthleteIdFromRoster(teamId, { playerId, playerName } = {}) {
  if (!teamId || !PREMIER_LEAGUE_MANAGERS[String(teamId)]) return null;

  let roster;
  try {
    roster = await getClubRoster(String(teamId));
  } catch {
    return null;
  }
  if (!roster?.players?.length) return null;

  const targetNameNorm = normalizeNameToken(playerName);
  const targetSlug = slugifyName(playerName || playerId);
  const idSlug = slugifyName(playerId);

  // 1. Exact full name match
  if (targetNameNorm) {
    const exact = roster.players.find(
      (p) => normalizeNameToken(p.name) === targetNameNorm
    );
    if (exact) return exact.id;
  }

  // 2. Exact slug match against full name or short name
  if (targetSlug.length >= 3) {
    const slugMatch = roster.players.find(
      (p) =>
        slugifyName(p.name) === targetSlug ||
        slugifyName(p.shortName) === targetSlug
    );
    if (slugMatch) return slugMatch.id;
  }

  // 3. Exact slug match using playerId token (e.g. "vandijk" -> "Virgil van Dijk")
  if (idSlug.length >= 4) {
    const idMatch = roster.players.find(
      (p) =>
        slugifyName(p.name).includes(idSlug) ||
        slugifyName(p.shortName).includes(idSlug)
    );
    if (idMatch) return idMatch.id;
  }

  // 4. Last name + optional initial match from playerName
  if (targetNameNorm) {
    const parts = targetNameNorm.split(" ").filter(Boolean);
    const last = parts[parts.length - 1];
    const firstInitial = parts.length > 1 ? parts[0][0] : null;
    if (last && last.length >= 3) {
      const candidates = roster.players.filter((p) => {
        const pParts = normalizeNameToken(p.name).split(" ").filter(Boolean);
        return pParts.length > 0 && pParts[pParts.length - 1] === last;
      });
      if (candidates.length === 1) return candidates[0].id;
      if (candidates.length > 1 && firstInitial) {
        const refined = candidates.find((p) =>
          normalizeNameToken(p.name).startsWith(firstInitial)
        );
        if (refined) return refined.id;
      }
      // Fallback: surname substring (handles multi-word surnames like "van Dijk")
      const tailMatch = roster.players.find((p) =>
        normalizeNameToken(p.name).endsWith(last)
      );
      if (tailMatch) return tailMatch.id;
    }
  }

  return null;
}
