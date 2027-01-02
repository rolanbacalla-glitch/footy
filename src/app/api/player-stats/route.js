import { NextResponse } from "next/server";
import { fetchWithFallback } from "../../../lib/apiFallback";
import { resolveAthleteIdFromRoster } from "../../../lib/espnRoster";
import { PREMIER_LEAGUE_MANAGERS } from "../../../data/premierLeagueManagers";
import {
  detectLatestSeasonToken,
  formatSeasonLabel,
  getCurrentSeasonLabel,
  stripSeasonPrefix,
} from "../../../lib/season";
import { getFplPlayerMetrics } from "../../../lib/fplData";

const ESPN_ATHLETE_IDS = {
  // Liverpool
  alisson: "196876",
  vandijk: "157892",
  frimpong: "281119",
  kerkez: "323110",
  jacquet: "355980",
  macallister: "249299",
  szoboszlai: "257206",
  gravenberch: "274632",
  wirtz: "303748",
  barcola: "328238",
  isak: "235662",
  // Arsenal
  raya: "196176",
  gabriel: "236322",
  saliba: "277385",
  timber: "282716",
  calafiori: "298329",
  rice: "241077",
  odegaard: "216837",
  saka: "249301",
  havertz: "217834",
  gyokeres: "228670",
  // Man City
  ederson: "196788",
  dias: "223405",
  gvardiol: "266563",
  rodri: "220556",
  foden: "239088",
  haaland: "249015",
  // Man United
  onana: "207909",
  martinez: "248888",
  fernandes: "197365",
  mainoo: "338870",
  hojlund: "298283",
};

const cache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;

function setBoundedCache(key, value) {
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    cache.delete(oldestKey);
  }
  cache.set(key, value);
}

function parseIntSafe(value) {
  const n = parseInt(value ?? "0", 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function sanitizePlayerName(raw) {
  if (!raw || typeof raw !== "string") return "";
  return raw.replace(/[<>]/g, "").trim().slice(0, 64);
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const playerId = searchParams.get("playerId");
  const rawTeamId = (searchParams.get("teamId") || "").trim();
  const teamId = PREMIER_LEAGUE_MANAGERS[rawTeamId] ? rawTeamId : "";
  const playerName = sanitizePlayerName(searchParams.get("playerName"));

  if (!playerId || !/^[a-z0-9_-]{1,48}$/i.test(playerId)) {
    return NextResponse.json(
      { error: "Valid playerId query parameter required" },
      { status: 400 }
    );
  }

  // Resolution order: direct numeric ID -> registry slug map -> dynamic club roster lookup
  let athleteId = null;
  let resolvedVia = "none";

  if (/^\d+$/.test(playerId)) {
    athleteId = playerId;
    resolvedVia = "direct";
  } else if (ESPN_ATHLETE_IDS[playerId.toLowerCase()]) {
    athleteId = ESPN_ATHLETE_IDS[playerId.toLowerCase()];
    resolvedVia = "registry";
  } else if (teamId) {
    const rosterMatch = await resolveAthleteIdFromRoster(teamId, {
      playerId,
      playerName,
    });
    if (rosterMatch) {
      athleteId = rosterMatch;
      resolvedVia = "roster";
    }
  }

  const fplPromise = playerName
    ? getFplPlayerMetrics(teamId, playerName).catch(() => null)
    : Promise.resolve(null);

  if (!athleteId) {
    const fplData = await fplPromise;
    if (fplData) {
      return NextResponse.json(
        {
          source: "Fantasy Premier League API (Fallback)",
          isLive: true,
          resolvedVia: "fpl",
          lastUpdated: new Date().toISOString(),
          seasonLabel: getCurrentSeasonLabel(),
          seasonStarts: fplData.plStarts,
          seasonMinutes: fplData.plMinutes,
          seasonGoals: fplData.plGoals,
          seasonAssists: fplData.plAssists,
          seasonYellows: fplData.plYellows,
          seasonReds: fplData.plReds,
          seasonSaves: fplData.plSaves,
          cleanSheets: fplData.plCleanSheets,
          goalsConceded: fplData.plGoalsConceded,
          goalsPerStart:
            fplData.plStarts > 0 ? Number((fplData.plGoals / fplData.plStarts).toFixed(2)) : null,
          gaPerStart:
            fplData.plStarts > 0
              ? Number(((fplData.plGoals + fplData.plAssists) / fplData.plStarts).toFixed(2))
              : null,
          fpl: fplData,
          competitions: [
            {
              competition: "English Premier League (FPL)",
              starts: fplData.plStarts,
              goals: fplData.plGoals,
              assists: fplData.plAssists,
              yellows: fplData.plYellows,
              reds: fplData.plReds,
              saves: fplData.plSaves,
              cleanSheets: fplData.plCleanSheets,
              goalsConceded: fplData.plGoalsConceded,
            },
          ],
        },
        { status: 200 }
      );
    }

    return NextResponse.json(
      {
        source: "Unmapped Athlete",
        isLive: false,
        resolvedVia,
        message: "No public live athlete ID mapped for this selection",
      },
      { status: 200 }
    );
  }

  const cached = cache.get(athleteId);
  const now = Date.now();
  if (cached && now - cached.timestamp < CACHE_TTL_MS) {
    const fplData = await fplPromise;
    return NextResponse.json({
      ...cached.data,
      resolvedVia: cached.data.resolvedVia || resolvedVia,
      ...(fplData ? { fpl: fplData } : {}),
    });
  }

  // Automatic Fallback Chain (3000ms timeout per provider)
  const endpoints = [
    {
      name: "ESPN Overview V3 Feed",
      url: `https://site.web.api.espn.com/apis/common/v3/sports/soccer/athletes/${encodeURIComponent(
        athleteId
      )}/overview`,
    },
    {
      name: "ESPN Primary Athlete V2 Feed",
      url: `https://site.api.espn.com/apis/site/v2/sports/soccer/athletes/${encodeURIComponent(
        athleteId
      )}`,
    },
  ];

  try {
    const { data, provider, tier } = await fetchWithFallback(endpoints, { timeoutMs: 3000 });
    const statsObj = data?.statistics || {};
    const names = statsObj.names || [];
    const splits = statsObj.splits || [];

    let totalStarts = 0;
    let totalGoals = 0;
    let totalAssists = 0;
    let totalYellows = 0;
    let totalReds = 0;
    let totalShots = 0;
    let totalShotsOnTarget = 0;
    let totalFoulsCommitted = 0;
    let totalFoulsSuffered = 0;
    let totalOffsides = 0;
    let totalSaves = 0;
    let totalCleanSheets = 0;
    let totalGoalsConceded = 0;

    const competitions = [];

    let totalMinutes = 0;
    let hasRealMinutes = false;

    const latestSeasonToken = detectLatestSeasonToken(splits);

    for (const split of splits) {
      const compName = split.displayName || "";
      const isCurrentSeason = latestSeasonToken
        ? compName.includes(latestSeasonToken)
        : compName.includes("Premier League") || compName.includes("Champions League");
      if (!isCurrentSeason) continue;

      const statValues = split.stats || [];
      const statMap = {};
      names.forEach((name, idx) => {
        statMap[name] = statValues[idx];
      });

      const starts = parseIntSafe(statMap.starts);
      const minsRaw = statMap.minutesPlayed ?? statMap.minutes ?? null;
      if (minsRaw !== null && minsRaw !== undefined && minsRaw !== "") {
        const parsedMins = parseIntSafe(minsRaw);
        if (parsedMins > 0) {
          totalMinutes += parsedMins;
          hasRealMinutes = true;
        }
      }
      const goals = parseIntSafe(statMap.totalGoals);
      const assists = parseIntSafe(statMap.goalAssists);
      const yellows = parseIntSafe(statMap.yellowCards);
      const reds = parseIntSafe(statMap.redCards);
      const shots = parseIntSafe(statMap.totalShots);
      const shotsOnTarget = parseIntSafe(statMap.shotsOnTarget);
      const foulsCommitted = parseIntSafe(statMap.foulsCommitted);
      const foulsSuffered = parseIntSafe(statMap.foulsSuffered);
      const offsides = parseIntSafe(statMap.offsides);
      const saves = parseIntSafe(statMap.saves);
      const cleanSheets = parseIntSafe(statMap.cleanSheet);
      const goalsConceded = parseIntSafe(statMap.goalsConceded);

      totalStarts += starts;
      totalGoals += goals;
      totalAssists += assists;
      totalYellows += yellows;
      totalReds += reds;
      totalShots += shots;
      totalShotsOnTarget += shotsOnTarget;
      totalFoulsCommitted += foulsCommitted;
      totalFoulsSuffered += foulsSuffered;
      totalOffsides += offsides;
      totalSaves += saves;
      totalCleanSheets += cleanSheets;
      totalGoalsConceded += goalsConceded;

      competitions.push({
        competition: stripSeasonPrefix(compName),
        starts,
        goals,
        assists,
        yellows,
        reds,
        shots,
        shotsOnTarget,
        foulsCommitted,
        foulsSuffered,
        offsides,
        saves,
        cleanSheets,
        goalsConceded,
      });
    }

    const fplDataEarly = await fplPromise;
    const realSeasonMinutes = hasRealMinutes
      ? totalMinutes
      : typeof fplDataEarly?.plMinutes === "number" && fplDataEarly.plMinutes > 0
      ? fplDataEarly.plMinutes
      : null;
    const shotsOnTargetPct =
      totalShots > 0 ? Math.round((totalShotsOnTarget / totalShots) * 100) : null;
    const goalsPerStart =
      totalStarts > 0 ? Number((totalGoals / totalStarts).toFixed(2)) : null;
    const gaPerStart =
      totalStarts > 0
        ? Number(((totalGoals + totalAssists) / totalStarts).toFixed(2))
        : null;
    const shotsPerStart =
      totalStarts > 0 ? Number((totalShots / totalStarts).toFixed(2)) : null;

    const liveStats = {
      source: `${provider} (Tier ${tier})`,
      isLive: true,
      resolvedVia,
      lastUpdated: new Date().toISOString(),
      athleteId,
      seasonLabel: latestSeasonToken
        ? formatSeasonLabel(latestSeasonToken)
        : getCurrentSeasonLabel(),
      seasonStarts: totalStarts,
      seasonMinutes: realSeasonMinutes,
      seasonMinutesSource: hasRealMinutes
        ? "ESPN"
        : realSeasonMinutes !== null
        ? "FPL (Premier League)"
        : null,
      seasonGoals: totalGoals,
      seasonAssists: totalAssists,
      seasonYellows: totalYellows,
      seasonReds: totalReds,
      seasonShots: totalShots,
      seasonShotsOnTarget: totalShotsOnTarget,
      shotsOnTargetPct,
      foulsCommitted: totalFoulsCommitted,
      foulsSuffered: totalFoulsSuffered,
      offsides: totalOffsides,
      seasonSaves: totalSaves,
      cleanSheets: totalCleanSheets,
      goalsConceded: totalGoalsConceded,
      goalsPerStart,
      gaPerStart,
      shotsPerStart,
      competitions,
    };

    setBoundedCache(athleteId, { data: liveStats, timestamp: now });
    return NextResponse.json(
      {
        ...liveStats,
        ...(fplDataEarly ? { fpl: fplDataEarly } : {}),
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      }
    );
  } catch (err) {
    console.error(`Fallback Chain Exhausted for Athlete ${athleteId}:`, err);
    const fplData = await fplPromise;
    if (fplData) {
      return NextResponse.json(
        {
          source: "Fantasy Premier League API (Fallback)",
          isLive: true,
          resolvedVia: "fpl",
          lastUpdated: new Date().toISOString(),
          athleteId,
          seasonLabel: getCurrentSeasonLabel(),
          seasonStarts: fplData.plStarts,
          seasonMinutes: fplData.plMinutes,
          seasonGoals: fplData.plGoals,
          seasonAssists: fplData.plAssists,
          seasonYellows: fplData.plYellows,
          seasonReds: fplData.plReds,
          seasonSaves: fplData.plSaves,
          cleanSheets: fplData.plCleanSheets,
          goalsConceded: fplData.plGoalsConceded,
          fpl: fplData,
          competitions: [
            {
              competition: "English Premier League (FPL)",
              starts: fplData.plStarts,
              goals: fplData.plGoals,
              assists: fplData.plAssists,
              yellows: fplData.plYellows,
              reds: fplData.plReds,
              saves: fplData.plSaves,
              cleanSheets: fplData.plCleanSheets,
              goalsConceded: fplData.plGoalsConceded,
            },
          ],
        },
        { status: 200 }
      );
    }
    return NextResponse.json(
      {
        source: "Fallback Chain Exhausted",
        isLive: false,
        resolvedVia,
        error: err.message,
      },
      { status: 200 }
    );
  }
}
