import { NextResponse } from "next/server";
import { extractPreferredDarkLogo } from "../../../lib/clubCrest";

export const dynamic = "force-dynamic";

const COMPETITIONS = [
  { code: "PL", slug: "eng.1", label: "Premier League", isEuropean: false },
  { code: "FAC", slug: "eng.fa", label: "FA Cup", isEuropean: false },
  { code: "EFL", slug: "eng.league_cup", label: "EFL Cup", isEuropean: false },
  { code: "CS", slug: "eng.charity", label: "Community Shield", isEuropean: false },
  { code: "UCL", slug: "uefa.champions", label: "UEFA Champions League", isEuropean: true },
  { code: "UEL", slug: "uefa.europa", label: "UEFA Europa League", isEuropean: true },
  { code: "UECL", slug: "uefa.europa.conf", label: "UEFA Conference League", isEuropean: true },
];

const DEFAULT_CACHE_TTL_MS = 15 * 1000;
const DATE_CACHE_TTL_TODAY_MS = 20 * 1000;
const DATE_CACHE_TTL_OTHER_MS = 60 * 1000;
const MAX_DATE_CACHE_ENTRIES = 20;

let cachedPayload = null;
let cachedAt = 0;
const dateCache = new Map();

function getLondonDateKey(dateObj = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(dateObj);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  return `${year}-${month}-${day}`;
}

function setBoundedDateCache(key, payload) {
  if (dateCache.has(key)) {
    dateCache.delete(key);
  } else if (dateCache.size >= MAX_DATE_CACHE_ENTRIES) {
    const oldestKey = dateCache.keys().next().value;
    if (oldestKey) dateCache.delete(oldestKey);
  }
  dateCache.set(key, { payload, cachedAt: Date.now() });
}

function mapEvent(e, compDef) {
  const comp = e.competitions?.[0];
  const home = comp?.competitors?.find((c) => c.homeAway === "home");
  const away = comp?.competitors?.find((c) => c.homeAway === "away");
  const state = comp?.status?.type?.state || e.status?.type?.state || "pre";
  const statusName = comp?.status?.type?.name || e.status?.type?.name || "";
  const shortDetail = comp?.status?.type?.shortDetail || e.status?.type?.shortDetail || null;
  const statusDetail = comp?.status?.type?.detail || e.status?.type?.detail || "Scheduled";
  const isHalfTime =
    statusName === "STATUS_HALFTIME" ||
    String(shortDetail || "").toUpperCase() === "HT" ||
    String(statusDetail || "").toLowerCase().includes("halftime") ||
    String(statusDetail || "").toLowerCase().includes("half-time");
  const isLive = state === "in";
  const isPostponed =
    statusName.includes("POSTPONED") ||
    String(shortDetail || "").toLowerCase().includes("postponed");
  const isCancelled =
    statusName.includes("CANCELED") ||
    statusName.includes("CANCELLED") ||
    String(shortDetail || "").toLowerCase().includes("cancel");

  const broadcastNames = (comp?.broadcasts || [])
    .flatMap((b) => (Array.isArray(b?.names) ? b.names : b?.shortName ? [b.shortName] : []))
    .filter(Boolean);
  const broadcast = broadcastNames.length > 0 ? Array.from(new Set(broadcastNames)).slice(0, 2).join(" / ") : null;

  const homeRecord = home?.records?.[0]?.summary || null;
  const awayRecord = away?.records?.[0]?.summary || null;

  return {
    id: `espn-${e.id}`,
    competition: e.league?.name || compDef.label,
    competitionCode: compDef.code,
    isEuropean: compDef.isEuropean,
    state,
    isLive,
    isHalfTime,
    isPostponed,
    isCancelled,
    displayClock: isHalfTime
      ? "HT"
      : comp?.status?.displayClock ||
        e.status?.displayClock ||
        shortDetail ||
        null,
    statusText: isHalfTime ? "HT" : shortDetail || statusDetail,
    date: e.date,
    venue: comp?.venue?.fullName || null,
    city: comp?.venue?.address?.city || null,
    broadcast,
    homeRecord,
    awayRecord,
    homeTeamId: home?.team?.id ? String(home.team.id) : null,
    awayTeamId: away?.team?.id ? String(away.team.id) : null,
    homeLogo: extractPreferredDarkLogo(home?.team),
    awayLogo: extractPreferredDarkLogo(away?.team),
    homeTeam: home?.team?.displayName || "Home",
    awayTeam: away?.team?.displayName || "Away",
    homeShort: home?.team?.abbreviation || (home?.team?.displayName || "HOM").slice(0, 3).toUpperCase(),
    awayShort: away?.team?.abbreviation || (away?.team?.displayName || "AWY").slice(0, 3).toUpperCase(),
    homeScore: home?.score !== undefined && home?.score !== "" ? parseInt(home.score, 10) : 0,
    awayScore: away?.score !== undefined && away?.score !== "" ? parseInt(away.score, 10) : 0,
  };
}

export async function GET(request) {
  const now = Date.now();
  let dateParam = null;
  try {
    const url = new URL(request?.url || "http://localhost/api/live-scores");
    const rawDate = url.searchParams.get("date");
    if (rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate.trim())) {
      dateParam = rawDate.trim();
    }
  } catch {
    // Ignore malformed URLs
  }

  // Date-scoped query for the Scores & Fixtures daily hub
  if (dateParam) {
    const londonToday = getLondonDateKey(new Date(now));
    const ttl = dateParam === londonToday ? DATE_CACHE_TTL_TODAY_MS : DATE_CACHE_TTL_OTHER_MS;
    const cachedEntry = dateCache.get(dateParam);
    if (cachedEntry && now - cachedEntry.cachedAt < ttl) {
      return NextResponse.json(cachedEntry.payload, {
        headers: { "Cache-Control": "public, s-maxage=20, stale-while-revalidate=60" },
      });
    }

    const espnDate = dateParam.replace(/-/g, "");
    try {
      const settled = await Promise.allSettled(
        COMPETITIONS.map((compDef) =>
          fetch(
            `https://site.api.espn.com/apis/site/v2/sports/soccer/${compDef.slug}/scoreboard?dates=${encodeURIComponent(espnDate)}`,
            { next: { revalidate: 20 } }
          ).then(async (res) => ({
            compDef,
            data: res.ok ? await res.json() : null,
          }))
        )
      );

      const seen = new Set();
      const matches = [];
      for (const res of settled) {
        if (res.status !== "fulfilled" || !res.value?.data) continue;
        const { compDef, data } = res.value;
        for (const e of data.events || []) {
          const id = `espn-${e.id}`;
          if (seen.has(id)) continue;
          seen.add(id);
          matches.push(mapEvent(e, compDef));
        }
      }

      matches.sort((a, b) => {
        const tA = new Date(a.date || 0).getTime();
        const tB = new Date(b.date || 0).getTime();
        if (tA !== tB) return tA - tB;
        return a.homeTeam.localeCompare(b.homeTeam);
      });

      const liveMatches = matches.filter((m) => m.isLive);
      const payload = {
        date: dateParam,
        timeZone: "Europe/London",
        updatedAt: new Date().toISOString(),
        totalCount: matches.length,
        liveCount: liveMatches.length,
        upcomingCount: matches.filter((m) => m.state === "pre").length,
        finishedCount: matches.filter((m) => m.state === "post").length,
        liveMatches,
        matches,
      };

      setBoundedDateCache(dateParam, payload);

      return NextResponse.json(payload, {
        headers: { "Cache-Control": "public, s-maxage=20, stale-while-revalidate=60" },
      });
    } catch (err) {
      console.warn(`Date live-scores fetch error (${dateParam}):`, err.message);
      return NextResponse.json(
        cachedEntry?.payload || {
          date: dateParam,
          timeZone: "Europe/London",
          updatedAt: new Date().toISOString(),
          totalCount: 0,
          liveCount: 0,
          upcomingCount: 0,
          finishedCount: 0,
          liveMatches: [],
          matches: [],
        },
        { status: cachedEntry?.payload ? 200 : 500 }
      );
    }
  }

  // Default path (used by LiveMatchTicker & StandingsTable)
  if (cachedPayload && now - cachedAt < DEFAULT_CACHE_TTL_MS) {
    return NextResponse.json(cachedPayload, {
      headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30" },
    });
  }

  try {
    const settled = await Promise.allSettled(
      COMPETITIONS.map((compDef) =>
        fetch(
          `https://site.api.espn.com/apis/site/v2/sports/soccer/${compDef.slug}/scoreboard`,
          { next: { revalidate: 15 } }
        ).then(async (res) => ({
          compDef,
          data: res.ok ? await res.json() : null,
        }))
      )
    );

    const matches = [];
    for (const res of settled) {
      if (res.status !== "fulfilled" || !res.value?.data) continue;
      const { compDef, data } = res.value;
      for (const e of data.events || []) {
        matches.push(mapEvent(e, compDef));
      }
    }

    const liveMatches = matches.filter((m) => m.isLive);
    const payload = {
      updatedAt: new Date().toISOString(),
      liveCount: liveMatches.length,
      liveMatches,
      matches,
    };

    cachedPayload = payload;
    cachedAt = now;

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30" },
    });
  } catch (err) {
    console.warn("Shared live-scores fetch error:", err.message);
    return NextResponse.json(
      cachedPayload || { updatedAt: new Date().toISOString(), liveCount: 0, liveMatches: [], matches: [] },
      { status: cachedPayload ? 200 : 500 }
    );
  }
}
