import { createHash } from "crypto";
import { PREMIER_LEAGUE_MANAGERS } from "../../../data/premierLeagueManagers";
import {
  BROWSER_UA,
  setBoundedMap,
  getNewsSourcesForClub,
  decodeHtmlEntities,
  isSafeHttpUrl,
  isPublicHttpUrl,
  parseRssItems,
  parseEspnItems,
  readHeadSnippet,
  safeFetchPublicHtml,
  extractOgImage,
  getSourceFeedMetadata,
  computeImportanceScore,
  isRelevantStory,
  findDuplicateClusterIndex,
} from "../../../lib/newsFeedHelpers";
import {
  readNewsCacheL2,
  writeNewsCacheL2,
  readOgMetadataL2,
  writeOgMetadataL2,
} from "../../../lib/pbCache";

export const dynamic = "force-dynamic";

const MANUAL_REFRESH_COOLDOWN_MS = 30 * 1000;
const OG_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_NEWS_CACHE_ENTRIES = 30;
const MAX_OG_CACHE_ENTRIES = 400;
const MAX_OG_ENRICH_PER_CLUB = 8;

const newsCache = new Map();
const inFlightByTeam = new Map();
const ogCache = new Map();

function getUkDateParts(nowMs) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    hourCycle: "h23",
  }).formatToParts(new Date(nowMs));
  const map = {};
  for (const p of parts) map[p.type] = Number(p.value);
  return {
    month: map.month || 1,
    day: map.day || 1,
    hour: Number.isFinite(map.hour) ? map.hour : 12,
  };
}

function isTransferWindowActive(month, day) {
  // Winter window (Jan 1 – Feb 3) and summer window (Jul 1 – Sep 2)
  if (month === 1 || (month === 2 && day <= 3)) return true;
  if (month === 7 || month === 8 || (month === 9 && day <= 2)) return true;
  return false;
}

function getNewsCadencePolicy(nowMs, isMatchdayActive) {
  if (isMatchdayActive) {
    return {
      mode: "matchday",
      label: "matchday",
      ttlMs: 2 * 60 * 1000,
      staleMaxMs: 8 * 60 * 1000,
      refreshIntervalSeconds: 120,
      swrSeconds: 360,
    };
  }
  const { month, day, hour } = getUkDateParts(nowMs);
  const inTransferWindow = isTransferWindowActive(month, day);
  if (inTransferWindow || (hour >= 7 && hour <= 23)) {
    return {
      mode: inTransferWindow ? "transfer" : "standard",
      label: inTransferWindow ? "transfer window" : "standard",
      ttlMs: 5 * 60 * 1000,
      staleMaxMs: 15 * 60 * 1000,
      refreshIntervalSeconds: 300,
      swrSeconds: 600,
    };
  }
  return {
    mode: "overnight",
    label: "overnight",
    ttlMs: 10 * 60 * 1000,
    staleMaxMs: 30 * 60 * 1000,
    refreshIntervalSeconds: 600,
    swrSeconds: 1200,
  };
}

function computeContentVersion(topStories = [], articles = []) {
  const sig = [
    ...topStories.map((a) => `${a.id}:${a.corroborationCount || 1}`),
    "|",
    ...articles.map((a) => `${a.id}:${a.corroborationCount || 1}`),
  ].join(",");
  return createHash("sha1").update(sig).digest("hex").slice(0, 12);
}

function matchesIfNoneMatch(headerValue, etag) {
  if (!headerValue || !etag) return false;
  return headerValue
    .split(",")
    .map((part) => part.trim().replace(/^W\//, ""))
    .some((candidate) => candidate === "*" || candidate === etag);
}

function buildJsonResponse(entry, policy, { cacheState, forceRefresh, ifNoneMatch }) {
  const headers = {
    ETag: entry.etag,
    "X-News-Cache": cacheState,
    "X-News-Cadence": policy.mode,
    "Cache-Control": forceRefresh
      ? "no-store"
      : `public, max-age=30, s-maxage=${policy.refreshIntervalSeconds}, stale-while-revalidate=${policy.swrSeconds}`,
  };

  if (!forceRefresh && matchesIfNoneMatch(ifNoneMatch, entry.etag)) {
    return new Response(null, { status: 304, headers });
  }

  return Response.json(entry.payload, { headers });
}

async function resolveGoogleNewsMetadata(googleRssUrl) {
  if (!googleRssUrl || !googleRssUrl.startsWith("https://news.google.com/rss/articles/")) {
    return { realUrl: null, imageUrl: null };
  }

  const now = Date.now();
  const cached = ogCache.get(googleRssUrl);
  if (cached && now - cached.ts < OG_CACHE_TTL_MS) {
    return { realUrl: cached.realUrl, imageUrl: cached.imageUrl };
  }

  // Layer 2 (PocketBase): avoid re-scraping publisher pages after server restarts/deploys.
  const l2Cached = await readOgMetadataL2(googleRssUrl);
  if (l2Cached && now - l2Cached.ts < OG_CACHE_TTL_MS) {
    setBoundedMap(ogCache, googleRssUrl, l2Cached, MAX_OG_CACHE_ENTRIES);
    return { realUrl: l2Cached.realUrl, imageUrl: l2Cached.imageUrl };
  }

  let realUrl = null;
  let imageUrl = null;

  try {
    const interstitialRes = await fetch(googleRssUrl, {
      headers: { "User-Agent": BROWSER_UA },
      signal: AbortSignal.timeout(2600),
    });
    if (interstitialRes.ok) {
      const html = await readHeadSnippet(interstitialRes, 220 * 1024, false);
      const dpMatch = html.match(/data-p="([^"]+)"/);
      if (dpMatch?.[1]) {
        const raw = decodeHtmlEntities(dpMatch[1]).replace("%.@.", '["garturlreq",');
        const obj = JSON.parse(raw);
        if (Array.isArray(obj) && obj.length >= 8) {
          const fReq = JSON.stringify([
            [
              [
                "Fbv4je",
                JSON.stringify([...obj.slice(0, -6), ...obj.slice(-2)]),
                "null",
                "generic",
              ],
            ],
          ]);
          const postRes = await fetch(
            "https://news.google.com/_/DotsSplashUi/data/batchexecute",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
                "User-Agent": BROWSER_UA,
              },
              body: `f.req=${encodeURIComponent(fReq)}`,
              signal: AbortSignal.timeout(2600),
            }
          );
          if (postRes.ok) {
            const text = (await postRes.text()).replace(/^\)\]\}'/, "");
            const outer = JSON.parse(text);
            const innerStr = outer?.[0]?.[2];
            if (typeof innerStr === "string") {
              const inner = JSON.parse(innerStr);
              if (typeof inner?.[1] === "string" && isSafeHttpUrl(inner[1])) {
                realUrl = inner[1];
              }
            }
          }
        }
      }
    }

    if (realUrl && (await isPublicHttpUrl(realUrl))) {
      const articlePage = await safeFetchPublicHtml(realUrl, 2);
      if (articlePage.ok) {
        realUrl = articlePage.url;
        imageUrl = extractOgImage(articlePage.html, articlePage.url);
      }
    }
  } catch {
    // Best-effort enrichment only; never fail the news feed.
  }

  const entry = { realUrl, imageUrl, ts: now };
  setBoundedMap(ogCache, googleRssUrl, entry, MAX_OG_CACHE_ENTRIES);
  if (realUrl || imageUrl) {
    writeOgMetadataL2(googleRssUrl, entry, OG_CACHE_TTL_MS);
  }
  return { realUrl, imageUrl };
}

async function fetchAndCacheClubNews(teamId, club, isMatchdayActive, forceNetwork) {
  const existingFlight = inFlightByTeam.get(teamId);
  if (existingFlight) {
    return existingFlight;
  }

  const flight = (async () => {
    const now = Date.now();
    const policy = getNewsCadencePolicy(now, isMatchdayActive);
    const newsSources = getNewsSourcesForClub(teamId);

    const results = await Promise.allSettled(
      newsSources.map(async (source) => {
        const res = await fetch(source.url, {
          headers: {
            "User-Agent": BROWSER_UA,
            Accept:
              source.kind === "espn-json"
                ? "application/json, */*"
                : "application/rss+xml, application/xml, text/xml, */*",
          },
          signal: AbortSignal.timeout(7000),
          ...(forceNetwork
            ? { cache: "no-store" }
            : { next: { revalidate: policy.refreshIntervalSeconds } }),
        });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      if (source.kind === "espn-json") {
        const json = await res.json();
        return { source, items: parseEspnItems(json, source) };
      }

      const xml = await res.text();
      return { source, items: parseRssItems(xml, source) };
    })
  );

  const allItems = [];
  const rawResults = [];

  results.forEach((result, index) => {
    const meta = newsSources[index];
    if (result.status === "fulfilled") {
      allItems.push(...result.value.items);
      rawResults.push({ meta, ok: true, items: result.value.items });
    } else {
      rawResults.push({ meta, ok: false, items: [] });
    }
  });

  const sourcesStatus = rawResults.map(({ meta, ok, items }) => {
    const feedInfo = getSourceFeedMetadata(meta.id);
    if (!ok) {
      return {
        id: meta.id,
        feedGroup: meta.feedGroup,
        name: meta.name,
        ok: false,
        count: 0,
        withImages: 0,
        ...feedInfo,
      };
    }
    const matched = items.filter(
      (item) => isRelevantStory(item, club) && (item.sourceTier || 4) <= 2
    );
    return {
      id: meta.id,
      feedGroup: meta.feedGroup,
      name: meta.name,
      ok: true,
      count: matched.length,
      withImages: matched.filter((i) => Boolean(i.imageUrl)).length,
      ...feedInfo,
    };
  });

  // Strictly display only Tier 1 (official club & primary broadcasters/broadsheets) and Tier 2 (established press).
  const relevantItems = allItems.filter(
    (item) => isRelevantStory(item, club) && (item.sourceTier || 4) <= 2
  );

  for (const item of relevantItems) {
    item.importanceScore = computeImportanceScore(item, club, now);
  }

  // Sort highest trust tier & importance first so the best publisher anchors each story cluster.
  relevantItems.sort(
    (a, b) =>
      b.importanceScore - a.importanceScore ||
      (a.sourceTier || 4) - (b.sourceTier || 4) ||
      b.timestamp - a.timestamp
  );

  const deduped = [];
  const seenIds = new Set();
  const seenUrls = new Set();

  for (const item of relevantItems) {
    if (seenIds.has(item.id) || seenUrls.has(item.url)) continue;
    const matchIdx = findDuplicateClusterIndex(item, deduped, club);
    if (matchIdx !== -1) {
      const parent = deduped[matchIdx];
      const existingPubs = new Set([
        (parent.publisher || "").toLowerCase(),
        ...(parent.corroboratedBy || []).map((c) => (c.publisher || "").toLowerCase()),
      ]);
      const candPubLower = (item.publisher || "").toLowerCase();
      if (candPubLower && !existingPubs.has(candPubLower) && parent.corroboratedBy.length < 6) {
        parent.corroboratedBy.push({
          publisher: item.publisher,
          url: item.url,
          feedId: item.feedId,
          sourceTier: item.sourceTier || 4,
          tierLabel: item.tierLabel || "",
          shortTier: item.shortTier || "",
          trustGroup: item.trustGroup || "tier2",
          publishedAt: item.publishedAt,
        });
        parent.corroborationCount = 1 + parent.corroboratedBy.length;
      }
      seenIds.add(item.id);
      seenUrls.add(item.url);
      continue;
    }

    seenIds.add(item.id);
    seenUrls.add(item.url);
    deduped.push({
      ...item,
      corroboratedBy: [],
      corroborationCount: 1,
    });
  }

  // Recompute scores with multi-source corroboration boosts before picking OG enrichment targets.
  for (const item of deduped) {
    item.corroboratedBy.sort((a, b) => (a.sourceTier || 4) - (b.sourceTier || 4));
    item.importanceScore = computeImportanceScore(item, club, now);
  }

  const gNewsCandidates = deduped
    .filter((item) => item.feedId === "google-news" && !item.imageUrl)
    .sort(
      (a, b) =>
        (a.sourceTier || 4) - (b.sourceTier || 4) ||
        b.importanceScore - a.importanceScore ||
        b.timestamp - a.timestamp
    )
    .slice(0, MAX_OG_ENRICH_PER_CLUB);

  if (gNewsCandidates.length > 0) {
    await Promise.allSettled(
      gNewsCandidates.map(async (item) => {
        const { realUrl, imageUrl } = await resolveGoogleNewsMetadata(item.originalUrl);
        if (realUrl) item.url = realUrl;
        if (imageUrl) item.imageUrl = imageUrl;
        item.importanceScore = computeImportanceScore(item, club, now);
      })
    );
  }

  const rankedArticles = [...deduped]
    .sort((a, b) => b.importanceScore - a.importanceScore || b.timestamp - a.timestamp)
    .slice(0, 30);

  const topStories = [];
  const usedIds = new Set();
  const publisherCounts = new Map();

  // Pass 1: Tier 1/2 Top Stories with clean imagery (max 2 per publisher for source diversity).
  for (const item of rankedArticles) {
    if (topStories.length >= 4) break;
    if (!item.imageUrl || item.isVideo || (item.sourceTier || 4) > 2) continue;
    const pCount = publisherCounts.get(item.publisher) || 0;
    if (pCount >= 2) continue;
    topStories.push({ ...item, isImportant: true });
    usedIds.add(item.id);
    publisherCounts.set(item.publisher, pCount + 1);
  }

  // Pass 2: Fill remaining Top Stories slots with other Tier 1/2 imaged stories (keeps 4/4 cards visually complete across all 20 clubs).
  if (topStories.length < 4) {
    for (const item of rankedArticles) {
      if (topStories.length >= 4) break;
      if (usedIds.has(item.id) || !item.imageUrl || item.isVideo || (item.sourceTier || 4) > 2) continue;
      topStories.push({ ...item, isImportant: true });
      usedIds.add(item.id);
    }
  }

  // Pass 3: Tier 1/2 factual stories even without image if fewer than 4 imaged stories exist.
  if (topStories.length < 4) {
    for (const item of rankedArticles) {
      if (topStories.length >= 4) break;
      if (usedIds.has(item.id) || item.isVideo || (item.sourceTier || 4) > 2) continue;
      topStories.push({ ...item, isImportant: true });
      usedIds.add(item.id);
    }
  }

  // Pass 3: Fallback only if a club genuinely has fewer than 4 Tier 1/2 stories.
  if (topStories.length < 4) {
    for (const item of rankedArticles) {
      if (topStories.length >= 4) break;
      if (usedIds.has(item.id) || !item.imageUrl) continue;
      topStories.push({ ...item, isImportant: true });
      usedIds.add(item.id);
    }
  }

  if (topStories.length < 4) {
    for (const item of rankedArticles) {
      if (topStories.length >= 4) break;
      if (usedIds.has(item.id)) continue;
      topStories.push({ ...item, isImportant: true });
      usedIds.add(item.id);
    }
  }

  const annotatedArticles = rankedArticles.map((item) => ({
    ...item,
    isImportant: usedIds.has(item.id),
  }));

  const bySource = {};
  const feedGroups = Array.from(new Set(newsSources.map((s) => s.feedGroup || s.id)));
  for (const groupId of feedGroups) {
    const seenBySourceIds = new Set();
    bySource[groupId] = deduped
      .filter((item) => {
        const itemGroup = item.feedGroup || item.feedId;
        if (itemGroup !== groupId || seenBySourceIds.has(item.id)) return false;
        seenBySourceIds.add(item.id);
        return true;
      })
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 16)
      .map((item) => ({ ...item, isImportant: usedIds.has(item.id) }));
  }

  const categoryCounts = {
    all: annotatedArticles.length,
    transfers: annotatedArticles.filter((a) => a.category === "transfers").length,
    matchday: annotatedArticles.filter((a) => a.category === "matchday").length,
    injuries: annotatedArticles.filter((a) => a.category === "injuries").length,
    video: annotatedArticles.filter((a) => a.category === "video").length,
    club: annotatedArticles.filter((a) => a.category === "club").length,
  };

  const publisherAgg = new Map();
  for (const a of deduped) {
    const key = a.publisher || "Unknown";
    const existing = publisherAgg.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      publisherAgg.set(key, {
        publisher: key,
        count: 1,
        sourceTier: a.sourceTier || 4,
        tierLabel: a.tierLabel || "",
        shortTier: a.shortTier || "",
        trustGroup: a.trustGroup || "tier2",
      });
    }
  }

  const topPublishers = Array.from(publisherAgg.values())
    .sort((a, b) => a.sourceTier - b.sourceTier || b.count - a.count)
    .slice(0, 10);

  const sourceSummary = {
    totalMatched: deduped.length,
    corroboratedStories: deduped.filter((a) => (a.corroborationCount || 1) >= 2).length,
    topPublishers,
  };

    const contentVersion = computeContentVersion(topStories, annotatedArticles);
    const etag = `"${contentVersion}"`;

    const payload = {
      club: club.name,
      teamId,
      manager: club.manager,
      fetchedAt: new Date(now).toISOString(),
      refreshIntervalSeconds: policy.refreshIntervalSeconds,
      cadenceMode: policy.mode,
      cadenceLabel: policy.label,
      contentVersion,
      totalFound: deduped.length,
      topStories,
      articles: annotatedArticles,
      bySource,
      sourcesStatus,
      sourceSummary,
      categoryCounts,
    };

    const entry = { timestamp: now, etag, payload };
    const existingEntry = newsCache.get(teamId);
    if (deduped.length > 0 || !existingEntry?.payload?.totalFound) {
      if (deduped.length > 0) {
        setBoundedMap(newsCache, teamId, entry, MAX_NEWS_CACHE_ENTRIES);
        writeNewsCacheL2(teamId, entry, policy.ttlMs);
      }
      return entry;
    }
    return existingEntry;
  })();

  inFlightByTeam.set(teamId, flight);
  try {
    return await flight;
  } finally {
    if (inFlightByTeam.get(teamId) === flight) {
      inFlightByTeam.delete(teamId);
    }
  }
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const rawTeamId = searchParams.get("teamId") || "364";
  const teamId = PREMIER_LEAGUE_MANAGERS[rawTeamId] ? rawTeamId : "364";
  const forceRefresh = searchParams.get("refresh") === "1";
  const isMatchdayActive = searchParams.get("matchday") === "1";
  const ifNoneMatch = request.headers.get("if-none-match");

  const club = PREMIER_LEAGUE_MANAGERS[teamId];
  const now = Date.now();
  const policy = getNewsCadencePolicy(now, isMatchdayActive);
  const cached = newsCache.get(teamId);

  // Explicit manual refresh honors a short cooldown to protect upstream RSS feeds.
  if (forceRefresh) {
    if (cached && now - cached.timestamp < MANUAL_REFRESH_COOLDOWN_MS) {
      return buildJsonResponse(cached, policy, {
        cacheState: "COOLDOWN",
        forceRefresh: true,
        ifNoneMatch: null,
      });
    }
    const entry = await fetchAndCacheClubNews(teamId, club, isMatchdayActive, true);
    return buildJsonResponse(entry, policy, {
      cacheState: "BYPASS",
      forceRefresh: true,
      ifNoneMatch: null,
    });
  }

  // Fresh cache hit: instant response (or 304 if ETag matches).
  if (cached && now - cached.timestamp < policy.ttlMs) {
    return buildJsonResponse(cached, policy, {
      cacheState: "HIT",
      forceRefresh: false,
      ifNoneMatch,
    });
  }

  // Stale-while-revalidate window: return cached data immediately and refresh once in background.
  if (cached && now - cached.timestamp < policy.staleMaxMs) {
    void fetchAndCacheClubNews(teamId, club, isMatchdayActive, false).catch(() => {});
    return buildJsonResponse(cached, policy, {
      cacheState: "STALE",
      forceRefresh: false,
      ifNoneMatch,
    });
  }

  // Layer 2 (PocketBase) check on cold Layer 1 miss (e.g. after server restart or deploy).
  if (!cached) {
    const l2Entry = await readNewsCacheL2(teamId);
    if (l2Entry?.payload) {
      const l2Record = {
        timestamp: l2Entry.timestamp,
        etag: l2Entry.etag,
        payload: l2Entry.payload,
      };
      setBoundedMap(newsCache, teamId, l2Record, MAX_NEWS_CACHE_ENTRIES);
      const l2Age = now - l2Record.timestamp;
      if (l2Age < policy.ttlMs) {
        return buildJsonResponse(l2Record, policy, {
          cacheState: "L2_HIT",
          forceRefresh: false,
          ifNoneMatch,
        });
      }
      if (l2Age < 6 * 60 * 60 * 1000) {
        void fetchAndCacheClubNews(teamId, club, isMatchdayActive, false).catch(() => {});
        return buildJsonResponse(l2Record, policy, {
          cacheState: "L2_STALE",
          forceRefresh: false,
          ifNoneMatch,
        });
      }
    }
  }

  // Cold miss (or expired beyond staleMaxMs): wait for single-flight fetch.
  try {
    const entry = await fetchAndCacheClubNews(teamId, club, isMatchdayActive, false);
    return buildJsonResponse(entry, policy, {
      cacheState: "MISS",
      forceRefresh: false,
      ifNoneMatch,
    });
  } catch (err) {
    if (cached) {
      return buildJsonResponse(cached, policy, {
        cacheState: "STALE_FALLBACK",
        forceRefresh: false,
        ifNoneMatch,
      });
    }
    throw err;
  }
}
