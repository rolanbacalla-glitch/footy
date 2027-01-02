import { NextResponse } from "next/server";
import { fetchWithFallback } from "../../../lib/apiFallback";
import { getTeamManagerInfo } from "../../../data/premierLeagueManagers";

import { formatSeasonLabel, getCurrentSeasonLabel } from "../../../lib/season";
import { buildStandingsFromFpl } from "../../../lib/fplData";
import { readClubDataCacheL2, writeClubDataCacheL2 } from "../../../lib/pbCache";

// Cache live standings for 3 minutes in Layer 1 RAM, backed by Layer 2 PocketBase.
let cachedStandings = null;
let lastFetchedTime = 0;
let standingsRefreshInFlight = null;
const CACHE_KEY = "standings:eng.1";
const CACHE_TTL_MS = 3 * 60 * 1000;
const L2_STALE_MAX_MS = 2 * 60 * 60 * 1000;
const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=60, stale-while-revalidate=180",
};

function makeHeaders(cacheState) {
  return { ...CACHE_HEADERS, "X-Standings-Cache": cacheState };
}

async function refreshStandingsFromUpstream() {
  if (standingsRefreshInFlight) return standingsRefreshInFlight;

  standingsRefreshInFlight = (async () => {
    const now = Date.now();
    const endpoints = [
      {
        name: "ESPN Global Standings Feed",
        url: "https://site.web.api.espn.com/apis/v2/sports/soccer/eng.1/standings",
      },
      {
        name: "ESPN Secondary Scoreboard Table",
        url: "https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard",
      },
    ];

    try {
      const { data, provider, tier } = await fetchWithFallback(endpoints, { timeoutMs: 2500 });
      const entries = data?.children?.[0]?.standings?.entries || [];

      const table = entries.map((entry) => {
        const team = entry.team || {};
        const stats = entry.stats || [];

        const getStat = (name) => {
          const item = stats.find((s) => s.name === name);
          return item?.displayValue ?? item?.value ?? 0;
        };

        const managerInfo = getTeamManagerInfo(team.id || team.displayName);

        const played = parseInt(getStat("gamesPlayed"), 10) || 0;
        const points = parseInt(getStat("points"), 10) || 0;
        const rankChangeRaw = parseInt(getStat("rankChange"), 10);
        const deductionsRaw = getStat("deductions");
        const deductions =
          deductionsRaw !== "" && deductionsRaw !== 0 ? parseInt(deductionsRaw, 10) || 0 : 0;

        return {
          id: team.id,
          rank: parseInt(getStat("rank"), 10),
          rankChange: Number.isNaN(rankChangeRaw) ? 0 : rankChangeRaw,
          zoneNote: entry.note?.description || null,
          deductions,
          name: team.displayName,
          shortName: team.shortDisplayName || team.abbreviation,
          played,
          wins: parseInt(getStat("wins"), 10),
          draws: parseInt(getStat("ties"), 10),
          losses: parseInt(getStat("losses"), 10),
          goalsFor: parseInt(getStat("pointsFor"), 10),
          goalsAgainst: parseInt(getStat("pointsAgainst"), 10),
          goalDiff: parseInt(getStat("pointDifferential"), 10),
          points,
          ppg: played > 0 ? Number((points / played).toFixed(2)) : 0,
          manager: managerInfo?.manager || "Official Head Coach",
          formation: managerInfo?.formation || "Tactical Setup",
          tacticalStyle: managerInfo?.tacticalStyle || "Premier League System",
          captain: managerInfo?.captain || "Team Captain",
        };
      });

      const seasonRaw =
        data?.children?.[0]?.standings?.seasonDisplayName ||
        data?.children?.[0]?.name ||
        data?.seasons?.[0]?.displayName ||
        "";
      const seasonLabel = formatSeasonLabel(seasonRaw) || getCurrentSeasonLabel();

      if (table.length === 0) {
        throw new Error("ESPN standings returned an empty table");
      }

      const payload = {
        source: `${provider} (Tier ${tier})`,
        isLive: true,
        seasonLabel,
        lastUpdated: new Date(now).toISOString(),
        standings: table,
      };

      cachedStandings = payload;
      lastFetchedTime = now;
      writeClubDataCacheL2(CACHE_KEY, {
        kind: "standings",
        source: payload.source,
        payload,
        ttlMs: CACHE_TTL_MS,
        timestamp: now,
      });
      return payload;
    } catch (err) {
      const fplTable = await buildStandingsFromFpl().catch(() => null);
      if (fplTable && fplTable.length > 0) {
        const payload = {
          source: "Fantasy Premier League API (Fallback)",
          isLive: true,
          seasonLabel: getCurrentSeasonLabel(),
          lastUpdated: new Date(now).toISOString(),
          standings: fplTable,
        };
        cachedStandings = payload;
        lastFetchedTime = now;
        writeClubDataCacheL2(CACHE_KEY, {
          kind: "standings",
          source: payload.source,
          payload,
          ttlMs: CACHE_TTL_MS,
          timestamp: now,
        });
        return payload;
      }
      throw err;
    }
  })();

  try {
    return await standingsRefreshInFlight;
  } finally {
    standingsRefreshInFlight = null;
  }
}

export async function GET() {
  const now = Date.now();
  if (cachedStandings && now - lastFetchedTime < CACHE_TTL_MS) {
    return NextResponse.json(cachedStandings, { headers: makeHeaders("HIT") });
  }

  // Layer 2 (PocketBase) check on cold Layer 1 miss.
  if (!cachedStandings) {
    const l2Entry = await readClubDataCacheL2(CACHE_KEY);
    if (l2Entry?.payload?.standings?.length) {
      cachedStandings = l2Entry.payload;
      lastFetchedTime = l2Entry.timestamp;
      const l2Age = now - l2Entry.timestamp;
      if (l2Age < CACHE_TTL_MS) {
        return NextResponse.json(cachedStandings, { headers: makeHeaders("L2_HIT") });
      }
      if (l2Age < L2_STALE_MAX_MS) {
        void refreshStandingsFromUpstream().catch(() => {});
        return NextResponse.json(cachedStandings, { headers: makeHeaders("L2_STALE") });
      }
    }
  }

  try {
    const payload = await refreshStandingsFromUpstream();
    return NextResponse.json(payload, { headers: makeHeaders("MISS") });
  } catch (err) {
    console.error("Live Standings Fallback Chain Failed:", err);
    if (cachedStandings) {
      return NextResponse.json(cachedStandings, { headers: makeHeaders("STALE_FALLBACK") });
    }
    return NextResponse.json(
      {
        source: "Fallback Chain Exhausted",
        isLive: false,
        error: err.message,
        standings: [],
      },
      { status: 500 }
    );
  }
}

