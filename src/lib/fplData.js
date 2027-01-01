import { PREMIER_LEAGUE_MANAGERS } from "../data/premierLeagueManagers";
import { BROWSER_UA } from "./espnRoster";

const FPL_BOOTSTRAP_URL = "https://fantasy.premierleague.com/api/bootstrap-static/";
const FPL_FIXTURES_URL = "https://fantasy.premierleague.com/api/fixtures/";
const BOOTSTRAP_TTL_MS = 10 * 60 * 1000;
const FIXTURES_TTL_MS = 3 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 3500;

let bootstrapCache = { data: null, timestamp: 0 };
let fixturesCache = { data: null, timestamp: 0 };

function normalizeToken(value = "") {
  return String(value || "")
    .replace(/[\u0131\u0130]/g, "i")
    .replace(/\u00df/g, "ss")
    .replace(/[\u00f8\u00d8]/g, "o")
    .replace(/[\u0111\u0110]/g, "d")
    .replace(/[\u0142\u0141]/g, "l")
    .replace(/[\u00e6\u00c6]/g, "ae")
    .replace(/[\u0153\u0152]/g, "oe")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchJsonWithTimeout(url, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": BROWSER_UA,
        Accept: "application/json",
      },
      signal: controller.signal,
      next: { revalidate: 300 },
    });
    if (!res.ok) {
      throw new Error(`FPL returned HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function getFplBootstrap() {
  const now = Date.now();
  if (bootstrapCache.data && now - bootstrapCache.timestamp < BOOTSTRAP_TTL_MS) {
    return bootstrapCache.data;
  }
  try {
    const data = await fetchJsonWithTimeout(FPL_BOOTSTRAP_URL);
    if (!data?.teams?.length || !data?.elements?.length) return bootstrapCache.data;
    bootstrapCache = { data, timestamp: now };
    return data;
  } catch (err) {
    console.warn("[FPL Adapter] bootstrap-static unavailable:", err.message);
    return bootstrapCache.data;
  }
}

export async function getFplFixtures() {
  const now = Date.now();
  if (fixturesCache.data && now - fixturesCache.timestamp < FIXTURES_TTL_MS) {
    return fixturesCache.data;
  }
  try {
    const data = await fetchJsonWithTimeout(FPL_FIXTURES_URL);
    if (!Array.isArray(data) || data.length === 0) return fixturesCache.data;
    fixturesCache = { data, timestamp: now };
    return data;
  } catch (err) {
    console.warn("[FPL Adapter] fixtures unavailable:", err.message);
    return fixturesCache.data;
  }
}

function findFplTeam(bootstrap, espnTeamId) {
  if (!bootstrap?.teams?.length || !espnTeamId) return null;
  const club = PREMIER_LEAGUE_MANAGERS[String(espnTeamId)];
  if (!club) return null;
  const clubShort = String(club.shortName || "").toUpperCase();
  const clubNorm = normalizeToken(club.name);

  return (
    bootstrap.teams.find((t) => String(t.short_name || "").toUpperCase() === clubShort) ||
    bootstrap.teams.find((t) => {
      const fplNorm = normalizeToken(t.name);
      return fplNorm && (clubNorm.includes(fplNorm) || fplNorm.includes(clubNorm));
    }) ||
    null
  );
}

function findEspnClubByFplTeam(fplTeam) {
  if (!fplTeam) return null;
  const fplShort = String(fplTeam.short_name || "").toUpperCase();
  const fplNorm = normalizeToken(fplTeam.name);

  return (
    Object.values(PREMIER_LEAGUE_MANAGERS).find(
      (c) => String(c.shortName || "").toUpperCase() === fplShort
    ) ||
    Object.values(PREMIER_LEAGUE_MANAGERS).find((c) => {
      const cNorm = normalizeToken(c.name);
      return cNorm && (cNorm.includes(fplNorm) || fplNorm.includes(cNorm));
    }) ||
    null
  );
}

function matchPlayerScore(candidate, targetNorm, targetTokens, targetLast) {
  const first = normalizeToken(candidate.first_name);
  const second = normalizeToken(candidate.second_name);
  const web = normalizeToken(candidate.web_name);
  const full = `${first} ${second}`.trim();
  const reversed = `${second} ${first}`.trim();

  if (full === targetNorm || reversed === targetNorm) return 100;
  if (web && web === targetNorm) return 95;
  if (second && targetNorm && second === targetLast && first && targetTokens.includes(first)) return 92;
  if (web && targetLast && web === targetLast && targetTokens.length === 1) return 85;
  if (second && targetLast && second === targetLast) return 75;
  if (web && targetTokens.length > 0 && targetTokens.includes(web)) return 65;

  const candTokens = new Set([...full.split(" "), ...web.split(" ")].filter(Boolean));
  let overlap = 0;
  for (const tok of targetTokens) {
    if (tok.length >= 3 && candTokens.has(tok)) overlap++;
  }
  return overlap >= 2 ? 55 + overlap * 5 : 0;
}

function formatAvailabilityStatus(code) {
  if (code === "i") return "out";
  if (code === "s") return "booking";
  if (code === "d") return "doubt";
  if (code === "n") return "unavailable";
  return "available";
}

function formatFloat(val, decimals = 2) {
  const n = parseFloat(val);
  return Number.isFinite(n) ? Number(n.toFixed(decimals)) : null;
}

function mapElementMetrics(el) {
  const statusCode = el.status || "a";
  const chanceRaw = el.chance_of_playing_next_round;
  const chanceOfPlaying =
    typeof chanceRaw === "number" ? chanceRaw : statusCode === "a" ? 100 : null;
  const newsText = typeof el.news === "string" && el.news.trim() ? el.news.trim() : null;

  return {
    fplId: el.id,
    displayName: `${el.first_name || ""} ${el.second_name || ""}`.trim() || el.web_name,
    webName: el.web_name || null,
    plMinutes: Number(el.minutes || 0),
    plStarts: Number(el.starts || 0),
    plGoals: Number(el.goals_scored || 0),
    plAssists: Number(el.assists || 0),
    plCleanSheets: Number(el.clean_sheets || 0),
    plGoalsConceded: Number(el.goals_conceded || 0),
    plSaves: Number(el.saves || 0),
    plYellows: Number(el.yellow_cards || 0),
    plReds: Number(el.red_cards || 0),
    plPoints: Number(el.total_points || 0),
    plForm: formatFloat(el.form, 1),
    plXg: formatFloat(el.expected_goals, 2),
    plXa: formatFloat(el.expected_assists, 2),
    plXgi: formatFloat(el.expected_goal_involvements, 2),
    plXgc: formatFloat(el.expected_goals_conceded, 2),
    availability: {
      statusCode,
      status: formatAvailabilityStatus(statusCode),
      chanceOfPlaying,
      news: newsText,
    },
  };
}

/**
 * Return real Premier League injuries, doubts, and suspensions for a given ESPN teamId.
 * Excludes permanently transferred/loaned-out players (status "u").
 */
export async function getFplClubInjuries(espnTeamId, limit = 8) {
  const bootstrap = await getFplBootstrap();
  const fplTeam = findFplTeam(bootstrap, espnTeamId);
  if (!fplTeam) return [];

  const statusOrder = { i: 0, s: 1, d: 2, n: 3 };
  return bootstrap.elements
    .filter((el) => el.team === fplTeam.id && el.status !== "a" && el.status !== "u")
    .sort((a, b) => {
      const rankDiff = (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9);
      if (rankDiff !== 0) return rankDiff;
      return Number(b.minutes || 0) - Number(a.minutes || 0);
    })
    .slice(0, limit)
    .map((el) => {
      const chance =
        typeof el.chance_of_playing_next_round === "number"
          ? `${el.chance_of_playing_next_round}% chance`
          : null;
      const defaultDetail =
        el.status === "s"
          ? "Suspended"
          : el.status === "i"
          ? "Injured"
          : el.status === "d"
          ? chance || "Doubt"
          : "Unavailable";
      return {
        name: `${el.first_name || ""} ${el.second_name || ""}`.trim() || el.web_name,
        status: formatAvailabilityStatus(el.status),
        chanceOfPlaying:
          typeof el.chance_of_playing_next_round === "number"
            ? el.chance_of_playing_next_round
            : null,
        detail: el.news?.trim() || defaultDetail,
        source: "FPL Official",
      };
    });
}

/**
 * Match a player to their live Fantasy Premier League record for exact minutes, xG/xA, and injury news.
 */
export async function getFplPlayerMetrics(espnTeamId, playerName) {
  const targetNorm = normalizeToken(playerName);
  if (!targetNorm) return null;

  const bootstrap = await getFplBootstrap();
  if (!bootstrap?.elements?.length) return null;

  const fplTeam = espnTeamId ? findFplTeam(bootstrap, espnTeamId) : null;
  const pool = fplTeam
    ? bootstrap.elements.filter((el) => el.team === fplTeam.id)
    : bootstrap.elements;

  const targetTokens = targetNorm.split(" ").filter(Boolean);
  const targetLast = targetTokens[targetTokens.length - 1] || targetNorm;

  let best = null;
  let bestScore = 0;
  for (const candidate of pool) {
    const score = matchPlayerScore(candidate, targetNorm, targetTokens, targetLast);
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  // Fallback across whole league only when exact full-name match wasn't found under teamId
  if (!best && fplTeam && targetTokens.length >= 2) {
    for (const candidate of bootstrap.elements) {
      const score = matchPlayerScore(candidate, targetNorm, targetTokens, targetLast);
      if (score >= 92 && score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
  }

  if (!best || bestScore < 65) return null;
  return mapElementMetrics(best);
}

/**
 * Compute an authentic live Premier League standings table from finished FPL fixtures
 * as a backup provider if ESPN standings feeds are unreachable.
 */
export async function buildStandingsFromFpl() {
  const [bootstrap, fixtures] = await Promise.all([getFplBootstrap(), getFplFixtures()]);
  if (!bootstrap?.teams?.length || !Array.isArray(fixtures) || fixtures.length === 0) {
    return null;
  }

  const rowsByFplId = new Map();
  for (const team of bootstrap.teams) {
    const espnClub = findEspnClubByFplTeam(team);
    rowsByFplId.set(team.id, {
      id: espnClub?.id || `fpl-${team.id}`,
      name: espnClub?.name || team.name,
      shortName: espnClub?.shortName || team.short_name,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDiff: 0,
      points: 0,
      deductions: 0,
      zoneNote: null,
      rankChange: 0,
      manager: espnClub?.manager || "Official Head Coach",
      formation: espnClub?.formation || "Tactical Setup",
      tacticalStyle: espnClub?.tacticalStyle || "Premier League System",
      captain: espnClub?.captain || "Team Captain",
    });
  }

  for (const fx of fixtures) {
    if (!fx.finished) continue;
    const hs = Number(fx.team_h_score);
    const as = Number(fx.team_a_score);
    if (!Number.isFinite(hs) || !Number.isFinite(as)) continue;
    const home = rowsByFplId.get(fx.team_h);
    const away = rowsByFplId.get(fx.team_a);
    if (!home || !away) continue;

    home.played += 1;
    away.played += 1;
    home.goalsFor += hs;
    home.goalsAgainst += as;
    away.goalsFor += as;
    away.goalsAgainst += hs;

    if (hs > as) {
      home.wins += 1;
      home.points += 3;
      away.losses += 1;
    } else if (hs < as) {
      away.wins += 1;
      away.points += 3;
      home.losses += 1;
    } else {
      home.draws += 1;
      away.draws += 1;
      home.points += 1;
      away.points += 1;
    }
  }

  const sorted = Array.from(rowsByFplId.values())
    .map((r) => ({
      ...r,
      goalDiff: r.goalsFor - r.goalsAgainst,
      ppg: r.played > 0 ? Number((r.points / r.played).toFixed(2)) : 0,
    }))
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.goalDiff !== a.goalDiff) return b.goalDiff - a.goalDiff;
      if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
      return a.name.localeCompare(b.name);
    })
    .map((r, idx) => ({ ...r, rank: idx + 1 }));

  return sorted;
}
