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

export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 3 * 60 * 1000;
const OG_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_NEWS_CACHE_ENTRIES = 30;
const MAX_OG_CACHE_ENTRIES = 400;
const MAX_OG_ENRICH_PER_CLUB = 8;

const newsCache = new Map();
const ogCache = new Map();

async function resolveGoogleNewsMetadata(googleRssUrl) {
  if (!googleRssUrl || !googleRssUrl.startsWith("https://news.google.com/rss/articles/")) {
    return { realUrl: null, imageUrl: null };
  }

  const now = Date.now();
  const cached = ogCache.get(googleRssUrl);
  if (cached && now - cached.ts < OG_CACHE_TTL_MS) {
    return { realUrl: cached.realUrl, imageUrl: cached.imageUrl };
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

  setBoundedMap(
    ogCache,
    googleRssUrl,
    { realUrl, imageUrl, ts: now },
    MAX_OG_CACHE_ENTRIES
  );
  return { realUrl, imageUrl };
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const rawTeamId = searchParams.get("teamId") || "364";
  const teamId = PREMIER_LEAGUE_MANAGERS[rawTeamId] ? rawTeamId : "364";
  const forceRefresh = searchParams.get("refresh") === "1";

  const club = PREMIER_LEAGUE_MANAGERS[teamId];
  const now = Date.now();

  const cached = newsCache.get(teamId);
  if (!forceRefresh && cached && now - cached.timestamp < CACHE_TTL_MS) {
    return Response.json(cached.payload, {
      headers: {
        "Cache-Control": "public, s-maxage=180, stale-while-revalidate=360",
      },
    });
  }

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
        ...(forceRefresh
          ? { cache: "no-store" }
          : { next: { revalidate: 180 } }),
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
    const matched = items.filter((item) => isRelevantStory(item, club));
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

  const relevantItems = allItems.filter((item) => isRelevantStory(item, club));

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
          tierLabel: item.tierLabel || "Unverified Source",
          shortTier: item.shortTier || "Unverified",
          trustGroup: item.trustGroup || "aggregator",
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

  // Pass 1: Fact-first Top Stories — Tier 1/2 verified/press with clean imagery (max 2 per publisher across all 4 slots).
  for (const item of rankedArticles) {
    if (topStories.length >= 4) break;
    if (!item.imageUrl || item.isVideo || (item.sourceTier || 4) > 2) continue;
    const pCount = publisherCounts.get(item.publisher) || 0;
    if (pCount >= 2) continue;
    topStories.push({ ...item, isImportant: true });
    usedIds.add(item.id);
    publisherCounts.set(item.publisher, pCount + 1);
  }

  // Pass 2: Still prefer Tier 1/2 factual stories (even without image) before letting opinion/rumor into Top Stories.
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
        tierLabel: a.tierLabel || "Unverified Source",
        shortTier: a.shortTier || "Unverified",
        trustGroup: a.trustGroup || "aggregator",
      });
    }
  }

  const topPublishers = Array.from(publisherAgg.values())
    .sort((a, b) => a.sourceTier - b.sourceTier || b.count - a.count)
    .slice(0, 10);

  const sourceSummary = {
    totalMatched: deduped.length,
    verifiedCount: deduped.filter((a) => a.sourceTier === 1).length,
    pressCount: deduped.filter((a) => a.sourceTier === 2).length,
    opinionCount: deduped.filter((a) => a.sourceTier === 3).length,
    aggregatorCount: deduped.filter((a) => a.sourceTier >= 4).length,
    corroboratedStories: deduped.filter((a) => (a.corroborationCount || 1) >= 2).length,
    topPublishers,
  };

  const payload = {
    club: club.name,
    teamId,
    manager: club.manager,
    fetchedAt: new Date().toISOString(),
    refreshIntervalSeconds: 180,
    totalFound: deduped.length,
    topStories,
    articles: annotatedArticles,
    bySource,
    sourcesStatus,
    sourceSummary,
    categoryCounts,
  };

  setBoundedMap(newsCache, teamId, { timestamp: now, payload }, MAX_NEWS_CACHE_ENTRIES);

  return Response.json(payload, {
    headers: {
      "Cache-Control": forceRefresh
        ? "no-store"
        : "public, s-maxage=180, stale-while-revalidate=360",
    },
  });
}
