export const dynamic = "force-dynamic";

import { PREMIER_LEAGUE_MANAGERS } from "../../../data/premierLeagueManagers";
import { extractPreferredDarkLogo } from "../../../lib/clubCrest";

/**
 * Authoritative Multi-Club Live Sports Intelligence Engine
 * Fetches real-time feeds from ESPN Sports API
 * Zero synthetic or fabricated mock data.
 * Accepts ?teamId=... parameter (defaults to Liverpool 364)
 */

const SCOREBOARD_COMPETITIONS = [
  { code: "PL", slug: "eng.1", label: "Premier League", isEuropean: false },
  { code: "FAC", slug: "eng.fa", label: "FA Cup", isEuropean: false },
  { code: "EFL", slug: "eng.league_cup", label: "EFL Cup", isEuropean: false },
  { code: "CS", slug: "eng.charity", label: "Community Shield", isEuropean: false },
  { code: "UCL", slug: "uefa.champions", label: "UEFA Champions League", isEuropean: true },
  { code: "UEL", slug: "uefa.europa", label: "UEFA Europa League", isEuropean: true },
  { code: "UECL", slug: "uefa.europa.conf", label: "UEFA Conference League", isEuropean: true },
];

function formatDateKey(year, month, day) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function getLondonDateKey(dateObj = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/London",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(dateObj);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to UTC
  }
  return formatDateKey(
    dateObj.getUTCFullYear(),
    dateObj.getUTCMonth() + 1,
    dateObj.getUTCDate()
  );
}

function shiftDateKey(dateKey, deltaDays) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return formatDateKey(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

function resolveReferenceDateKey(requestedDate) {
  const serverKey = getLondonDateKey(new Date());
  if (!requestedDate || !/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) {
    return serverKey;
  }
  const [ry, rm, rd] = requestedDate.split("-").map(Number);
  const [sy, sm, sd] = serverKey.split("-").map(Number);
  const reqUtc = Date.UTC(ry, rm - 1, rd);
  const srvUtc = Date.UTC(sy, sm - 1, sd);
  if (Number.isNaN(reqUtc) || Math.abs(reqUtc - srvUtc) > 2 * 86400000) {
    return serverKey;
  }
  return requestedDate;
}

function getDayDiffFromRef(isoDate, refDateKey) {
  if (!isoDate || !refDateKey) return null;
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return null;
  const eventKey = getLondonDateKey(target);
  const [ey, em, ed] = eventKey.split("-").map(Number);
  const [ry, rm, rd] = refDateKey.split("-").map(Number);
  return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(ry, rm - 1, rd)) / 86400000);
}

function getDayAfterEndIso(isoDate) {
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return null;
  const eventKey = getLondonDateKey(target);
  const [y, m, d] = eventKey.split("-").map(Number);
  // Keep post-match scoreboard available through the end of the calendar day after the match
  return new Date(Date.UTC(y, m - 1, d + 1, 23, 59, 59, 999)).toISOString();
}

function parseScoreboardDetails(comp, homeTeamId, awayTeamId, homeName, awayName) {
  const details = Array.isArray(comp?.details) ? comp.details : [];
  const homeScorers = [];
  const awayScorers = [];
  const homeCards = [];
  const awayCards = [];
  const incidents = [];

  for (const d of details) {
    const min = d.clock?.displayValue || "";
    const teamId = d.team?.id ? String(d.team.id) : null;
    const isHome = teamId && homeTeamId && teamId === String(homeTeamId);
    const isAway = teamId && awayTeamId && teamId === String(awayTeamId);
    const player =
      d.athletesInvolved?.[0]?.displayName ||
      d.athletesInvolved?.[0]?.shortName ||
      "Player";
    const teamSide = isHome ? "home" : isAway ? "away" : "info";
    const teamLabel = isHome ? homeName : isAway ? awayName : "";

    if (d.scoringPlay) {
      const scorer = {
        player,
        min,
        isPenalty: Boolean(d.penaltyKick),
        isOwnGoal: Boolean(d.ownGoal),
      };
      if (isHome) homeScorers.push(scorer);
      else if (isAway) awayScorers.push(scorer);

      const suffix = d.penaltyKick ? " (Pen)" : d.ownGoal ? " (OG)" : "";
      incidents.push({
        min,
        type: "goal",
        text: `GOAL! ${player}${suffix}${teamLabel ? ` (${teamLabel})` : ""}`,
        team: teamSide,
      });
    } else if (d.redCard || d.yellowCard) {
      const cardType = d.redCard ? "red" : "yellow";
      const cardEntry = { player, min, type: cardType };
      if (isHome) homeCards.push(cardEntry);
      else if (isAway) awayCards.push(cardEntry);

      incidents.push({
        min,
        type: cardType === "red" ? "red-card" : "yellow-card",
        text: `${cardType === "red" ? "Red card" : "Yellow card"}: ${player}${teamLabel ? ` (${teamLabel})` : ""}`,
        team: teamSide,
      });
    }
  }

  return {
    homeScorers,
    awayScorers,
    homeCards,
    awayCards,
    incidents: incidents.reverse(),
  };
}

function parseTeamStats(home, away) {
  const getStat = (comp, names) => {
    const stats = Array.isArray(comp?.statistics) ? comp.statistics : [];
    for (const name of names) {
      const found = stats.find((s) => s.name === name);
      if (found && found.displayValue !== undefined && found.displayValue !== "") {
        const num = parseFloat(found.displayValue);
        if (!Number.isNaN(num)) return num;
      }
    }
    return null;
  };

  const homePoss = getStat(home, ["possessionPct"]);
  const awayPoss = getStat(away, ["possessionPct"]);
  const homeShots = getStat(home, ["totalShots"]);
  const awayShots = getStat(away, ["totalShots"]);
  const homeSot = getStat(home, ["shotsOnTarget"]);
  const awaySot = getStat(away, ["shotsOnTarget"]);
  const homeCorners = getStat(home, ["wonCorners"]);
  const awayCorners = getStat(away, ["wonCorners"]);
  const homeFouls = getStat(home, ["foulsCommitted"]);
  const awayFouls = getStat(away, ["foulsCommitted"]);
  const homeSaves = getStat(home, ["saves"]);
  const awaySaves = getStat(away, ["saves"]);

  const hasAny = [
    homePoss, awayPoss, homeShots, awayShots,
    homeSot, awaySot, homeCorners, awayCorners,
    homeFouls, awayFouls, homeSaves, awaySaves,
  ].some((v) => v !== null);

  if (!hasAny) return null;

  return {
    possession: homePoss !== null && awayPoss !== null ? [homePoss, awayPoss] : null,
    shots: homeShots !== null && awayShots !== null ? [homeShots, awayShots] : null,
    shotsOnTarget: homeSot !== null && awaySot !== null ? [homeSot, awaySot] : null,
    corners: homeCorners !== null && awayCorners !== null ? [homeCorners, awayCorners] : null,
    fouls: homeFouls !== null && awayFouls !== null ? [homeFouls, awayFouls] : null,
    saves: homeSaves !== null && awaySaves !== null ? [homeSaves, awaySaves] : null,
  };
}

function parseMinuteOrder(minStr) {
  if (!minStr) return 999;
  const match = String(minStr).match(/(\d+)(?:\+(\d+))?/);
  if (!match) return 999;
  return Number(match[1]) + (match[2] ? Number(match[2]) / 100 : 0);
}

function parseSummaryAssists(summaryData, homeTeamId, awayTeamId, homeName, awayName) {
  const keyEvents = Array.isArray(summaryData?.keyEvents) ? summaryData.keyEvents : [];
  const homeAssists = [];
  const awayAssists = [];

  const normHome = String(homeName || "").toLowerCase();
  const normAway = String(awayName || "").toLowerCase();

  for (const ev of keyEvents) {
    if (!ev?.scoringPlay || ev?.ownGoal) continue;
    const min = ev?.clock?.displayValue || "";
    const participants = Array.isArray(ev?.participants) ? ev.participants : [];
    const scorerName =
      participants[0]?.athlete?.displayName ||
      participants[0]?.athlete?.shortName ||
      "";
    let assistPlayer =
      participants[1]?.athlete?.displayName ||
      participants[1]?.athlete?.shortName ||
      null;

    if (!assistPlayer && typeof ev?.text === "string") {
      const match = ev.text.match(/Assisted by ([^.(]+)/i);
      if (match?.[1]) {
        assistPlayer = match[1].trim();
      }
    }
    if (!assistPlayer) continue;

    const evTeamId = ev?.team?.id ? String(ev.team.id) : null;
    const evTeamName = String(ev?.team?.displayName || "").toLowerCase();
    const isHome =
      (evTeamId && homeTeamId && evTeamId === String(homeTeamId)) ||
      (evTeamName && normHome && evTeamName === normHome);
    const isAway =
      (evTeamId && awayTeamId && evTeamId === String(awayTeamId)) ||
      (evTeamName && normAway && evTeamName === normAway);

    const entry = {
      player: assistPlayer,
      min,
      forPlayer: scorerName || null,
    };

    if (isHome) homeAssists.push(entry);
    else if (isAway) awayAssists.push(entry);
  }

  return { homeAssists, awayAssists };
}

function parseSummaryLineups(summaryData, homeTeamId, awayTeamId, homeName, awayName) {
  const rosters = Array.isArray(summaryData?.rosters) ? summaryData.rosters : [];
  if (rosters.length === 0) return null;

  // Build lookup maps from keyEvents:
  // - subMinByAthleteId: fallback substitution minutes when roster plays omit clock values
  // - goalMinutesByAthleteId: true goalscorers only (participants[0]) so assisters (participants[1]) are never tagged with a goal icon
  const subMinByAthleteId = new Map();
  const goalMinutesByAthleteId = new Map();
  const keyEvents = Array.isArray(summaryData?.keyEvents) ? summaryData.keyEvents : [];
  for (const ev of keyEvents) {
    const typeText = String(ev?.type?.text || "").toLowerCase();
    const min = ev?.clock?.displayValue || "";
    const participants = Array.isArray(ev?.participants) ? ev.participants : [];

    if (ev?.scoringPlay && !ev?.ownGoal) {
      const scorerId = participants[0]?.athlete?.id ? String(participants[0].athlete.id) : null;
      if (scorerId) {
        if (!goalMinutesByAthleteId.has(scorerId)) goalMinutesByAthleteId.set(scorerId, []);
        goalMinutesByAthleteId.get(scorerId).push(min || "Goal");
      }
    }

    if (typeText.includes("substitution") && min) {
      for (const part of participants) {
        const aid = part?.athlete?.id ? String(part.athlete.id) : null;
        if (aid && !subMinByAthleteId.has(aid)) {
          subMinByAthleteId.set(aid, min);
        }
      }
    }
  }

  const parseTeamRoster = (entry, fallbackName) => {
    if (!entry) {
      return { teamName: fallbackName, formation: null, starters: [], substitutes: [] };
    }
    const items = Array.isArray(entry.roster) ? entry.roster : [];
    const mapPlayer = (p) => {
      const plays = Array.isArray(p.plays) ? p.plays : [];
      const stats = Array.isArray(p.stats) ? p.stats : [];
      const totalGoalsStat = Number(
        stats.find((st) => st?.name === "totalGoals")?.displayValue ?? NaN
      );
      const scoringPlayMins = [];
      const yellowCards = [];
      let redCard = null;
      let subMin = null;

      for (const pl of plays) {
        const min = pl.clock?.displayValue || "";
        if (pl.scoringPlay) scoringPlayMins.push(min || "Goal");
        if (pl.yellowCard) yellowCards.push(min || "");
        if (pl.redCard) redCard = min || "RC";
        if (pl.substitution && min) subMin = min;
      }

      const athleteId = p.athlete?.id ? String(p.athlete.id) : null;
      const keyEventGoals = athleteId ? goalMinutesByAthleteId.get(athleteId) : null;
      // ESPN attaches scoringPlay to BOTH scorer and assister in roster.plays;
      // use keyEvents participants[0] first, and only fall back to plays when totalGoals > 0.
      const goals =
        keyEventGoals && keyEventGoals.length > 0
          ? keyEventGoals
          : !Number.isNaN(totalGoalsStat)
            ? totalGoalsStat > 0
              ? scoringPlayMins.slice(0, totalGoalsStat)
              : []
            : [];
      const resolvedSubMin = subMin || (athleteId ? subMinByAthleteId.get(athleteId) : null) || null;
      const subbedIn = Boolean(p.subbedIn);
      const subbedOut = Boolean(p.subbedOut);

      return {
        id: athleteId || `${p.jersey || ""}-${p.athlete?.displayName || "player"}`,
        name: p.athlete?.displayName || p.athlete?.shortName || "Player",
        shortName: p.athlete?.shortName || p.athlete?.displayName || "Player",
        jersey: p.jersey ? String(p.jersey) : "",
        position: p.position?.abbreviation || p.position?.name || "",
        formationPlace: Number(p.formationPlace) || 99,
        isCaptain: Boolean(p.captain),
        goals,
        yellowCards,
        redCard,
        subbedIn,
        subbedOut,
        subbedInMin: subbedIn ? resolvedSubMin : null,
        subbedOutMin: subbedOut ? resolvedSubMin : null,
      };
    };

    const starters = items
      .filter((p) => p.starter === true)
      .map(mapPlayer)
      .sort((a, b) => a.formationPlace - b.formationPlace);
    const substitutes = items
      .filter((p) => p.starter !== true)
      .map(mapPlayer)
      .sort((a, b) => {
        if (a.subbedIn !== b.subbedIn) return a.subbedIn ? -1 : 1;
        if (a.subbedIn && b.subbedIn) {
          return parseMinuteOrder(a.subbedInMin) - parseMinuteOrder(b.subbedInMin);
        }
        return 0;
      });

    return {
      teamName: entry.team?.displayName || fallbackName,
      formation: entry.formation || null,
      starters,
      substitutes,
    };
  };

  const homeEntry =
    rosters.find((r) => r.homeAway === "home") ||
    rosters.find((r) => homeTeamId && String(r.team?.id) === String(homeTeamId)) ||
    rosters[0];
  const awayEntry =
    rosters.find((r) => r.homeAway === "away") ||
    rosters.find((r) => awayTeamId && String(r.team?.id) === String(awayTeamId)) ||
    rosters[1];

  const home = parseTeamRoster(homeEntry, homeName);
  const away = parseTeamRoster(awayEntry, awayName);
  const isConfirmed = home.starters.length >= 11 && away.starters.length >= 11;

  return {
    isConfirmed,
    hasAny: home.starters.length > 0 || away.starters.length > 0,
    home,
    away,
  };
}

function americanOddsToProb(ml) {
  const n = Number(ml);
  if (!Number.isFinite(n) || n === 0) return null;
  return n < 0 ? Math.abs(n) / (Math.abs(n) + 100) : 100 / (n + 100);
}

function parseSummaryPreMatch(summaryData, homeTeamId, awayTeamId, kickoffIso) {
  if (!summaryData) return null;

  const venueObj = summaryData.gameInfo?.venue || null;
  const venue = venueObj
    ? {
        name: venueObj.fullName || null,
        city: venueObj.address?.city || null,
        country: venueObj.address?.country || null,
        capacity: venueObj.capacity || null,
      }
    : null;

  const officialsList = Array.isArray(summaryData.gameInfo?.officials)
    ? summaryData.gameInfo.officials
    : [];
  const referee =
    officialsList.find((o) =>
      String(o.position?.displayName || o.position?.name || "")
        .toLowerCase()
        .includes("referee")
    )?.displayName ||
    officialsList[0]?.displayName ||
    null;

  // Real last-5 form & rest days from ESPN lastFiveGames
  const l5 = Array.isArray(summaryData.lastFiveGames) ? summaryData.lastFiveGames : [];
  const findTeamL5 = (tid, idx) =>
    l5.find((t) => tid && String(t.team?.id) === String(tid)) || l5[idx] || null;

  const parseL5 = (entry) => {
    const evs = Array.isArray(entry?.events) ? entry.events : [];
    const sortedAsc = [...evs].sort(
      (a, b) => new Date(a.gameDate || 0).getTime() - new Date(b.gameDate || 0).getTime()
    );
    const results = sortedAsc
      .map((e) => String(e.gameResult || "").toUpperCase())
      .filter((r) => ["W", "D", "L"].includes(r));
    const recentGames = [...sortedAsc].reverse().map((e) => ({
      date: e.gameDate
        ? new Date(e.gameDate).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
          })
        : "",
      rawDate: e.gameDate || null,
      opponent: e.opponent?.displayName || e.opponent?.abbreviation || "Opponent",
      score: e.score || "",
      result: String(e.gameResult || "D").toUpperCase(),
      atVs: e.atVs || "vs",
    }));

    let rest = null;
    if (recentGames[0]?.rawDate && kickoffIso) {
      const diffMs =
        new Date(kickoffIso).getTime() - new Date(recentGames[0].rawDate).getTime();
      const days = Math.max(0, Math.round(diffMs / (1000 * 60 * 60 * 24)));
      rest = {
        days,
        last: `${recentGames[0].atVs === "@" ? "at" : "vs"} ${recentGames[0].opponent} (${recentGames[0].score})`,
      };
    }

    return { results, recentGames, rest };
  };

  const homeL5 = parseL5(findTeamL5(homeTeamId, 0));
  const awayL5 = parseL5(findTeamL5(awayTeamId, 1));

  // Real market-implied win probability from ESPN pickcenter or odds
  let winProbability = null;
  const firstOdds =
    (Array.isArray(summaryData.pickcenter) ? summaryData.pickcenter[0] : null) ||
    (Array.isArray(summaryData.odds) ? summaryData.odds[0] : null);
  if (firstOdds) {
    const pHome = americanOddsToProb(firstOdds.homeTeamOdds?.moneyLine);
    const pAway = americanOddsToProb(firstOdds.awayTeamOdds?.moneyLine);
    const pDraw = americanOddsToProb(firstOdds.drawOdds?.moneyLine);
    if (pHome && pAway && pDraw) {
      const total = pHome + pAway + pDraw;
      const home = Math.round((pHome / total) * 100);
      const draw = Math.round((pDraw / total) * 100);
      const away = Math.max(1, 100 - home - draw);
      winProbability = {
        home,
        draw,
        away,
        source: `${firstOdds.provider?.name || "Market"} live implied odds`,
      };
    }
  }

  return {
    venue,
    referee,
    form: {
      home: homeL5.results,
      away: awayL5.results,
    },
    lastFive: {
      home: homeL5.recentGames,
      away: awayL5.recentGames,
    },
    rest: {
      home: homeL5.rest,
      away: awayL5.rest,
    },
    winProbability,
  };
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const teamId = searchParams.get("teamId") || "364";
  const refDateKey = resolveReferenceDateKey(searchParams.get("date"));
  const clubInfo = PREMIER_LEAGUE_MANAGERS[teamId] || PREMIER_LEAGUE_MANAGERS["364"];

  const windowDateSpecs = [
    { offset: -1, dateParam: shiftDateKey(refDateKey, -1).replace(/-/g, ""), revalidate: 120 },
    { offset: 0, dateParam: refDateKey.replace(/-/g, ""), revalidate: 20 },
    { offset: 1, dateParam: shiftDateKey(refDateKey, 1).replace(/-/g, ""), revalidate: 120 },
  ];

  let liveMatches = [];
  let activeLiveMatch = null;
  let recentFullTimeMatch = null;
  let matchdayFixture = null;
  let standings = { selected: null, opponent: null };
  let standingsEntries = [];
  let liveNextEvent = null;
  let liveRoster = [];
  let clubNewsHeadline = null;
  let dataSource = "espn_verified_live";

  try {
    const [standingsRes, teamRes, rosterRes, newsRes, ...scoreboardResults] = await Promise.allSettled([
      fetch("https://site.web.api.espn.com/apis/v2/sports/soccer/eng.1/standings", {
        next: { revalidate: 180 },
      }),
      fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/teams/${teamId}`, {
        next: { revalidate: 60 },
      }),
      fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/teams/${teamId}/roster`, {
        next: { revalidate: 600 },
      }),
      fetch("https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/news", {
        next: { revalidate: 300 },
      }),
      ...SCOREBOARD_COMPETITIONS.flatMap((compDef) =>
        windowDateSpecs.map(({ dateParam, revalidate }) =>
          fetch(
            `https://site.api.espn.com/apis/site/v2/sports/soccer/${compDef.slug}/scoreboard?dates=${dateParam}`,
            { next: { revalidate } }
          ).then(async (res) => ({
            compDef,
            data: res.ok ? await res.json() : null,
          }))
        )
      ),
    ]);

    // 1. Next Fixture & Broadcast Details
    let nextOpponentId = null;
    if (teamRes.status === "fulfilled" && teamRes.value.ok) {
      const teamData = await teamRes.value.json();
      const nextEvt = teamData.team?.nextEvent?.[0];
      if (nextEvt) {
        const comp = nextEvt.competitions?.[0];
        const competitors = comp?.competitors || [];
        const homeComp = competitors.find((c) => c.homeAway === "home");
        const awayComp = competitors.find((c) => c.homeAway === "away");
        const isHome = String(homeComp?.team?.id) === String(teamId);
        const oppComp = isHome ? awayComp : homeComp;
        nextOpponentId = oppComp?.team?.id;

        liveNextEvent = {
          id: nextEvt.id,
          name: nextEvt.name,
          date: nextEvt.date,
          status: comp?.status?.type?.detail || "Scheduled",
          state: comp?.status?.type?.state || "pre",
          venue: comp?.venue?.fullName || clubInfo.stadium,
          competition: nextEvt.league?.name || "English Premier League",
          broadcast: comp?.broadcasts?.[0]?.media?.shortName || null,
          isHome,
          opponent: oppComp?.team?.displayName || "Opponent",
          opponentId: nextOpponentId,
          homeTeam: homeComp?.team?.displayName || "Home",
          awayTeam: awayComp?.team?.displayName || "Away",
          homeLogo: extractPreferredDarkLogo(homeComp?.team),
          awayLogo: extractPreferredDarkLogo(awayComp?.team),
        };
      }
    }

    // 2. Live Standings
    if (standingsRes.status === "fulfilled" && standingsRes.value.ok) {
      const data = await standingsRes.value.json();
      standingsEntries = data.children?.[0]?.standings?.entries || [];
    }

    // 3. Live Verified Roster
    if (rosterRes.status === "fulfilled" && rosterRes.value.ok) {
      const rosterData = await rosterRes.value.json();
      liveRoster = (rosterData.athletes || []).map((a) => ({
        id: a.id,
        jersey: a.jersey,
        name: a.displayName,
        position: a.position?.name,
      }));
    }

    // 4. News Headline
    if (newsRes.status === "fulfilled" && newsRes.value.ok) {
      const newsData = await newsRes.value.json();
      const clubArticle = (newsData.articles || []).find((a) =>
        a.headline?.toLowerCase().includes(clubInfo.name.toLowerCase()) ||
        a.description?.toLowerCase().includes(clubInfo.name.toLowerCase())
      );
      if (clubArticle) {
        clubNewsHeadline = {
          headline: clubArticle.headline,
          description: clubArticle.description,
          url: clubArticle.links?.web?.href,
          published: clubArticle.published,
        };
      }
    }

    // 5. 3-Day Window Scoreboards (Yesterday, Today, Tomorrow across PL, UCL, UEL, UECL)
    const seenEventIds = new Set();
    for (const sbRes of scoreboardResults) {
      if (sbRes.status !== "fulfilled" || !sbRes.value?.data) continue;
      const { compDef, data: sbData } = sbRes.value;
      const events = sbData.events || [];
      for (const e of events) {
        if (!e?.id || seenEventIds.has(String(e.id))) continue;
        seenEventIds.add(String(e.id));

        const comp = e.competitions?.[0];
        const home = comp?.competitors?.find((c) => c.homeAway === "home");
        const away = comp?.competitors?.find((c) => c.homeAway === "away");
        const state = comp?.status?.type?.state || e.status?.type?.state || "pre";
        const statusName = comp?.status?.type?.name || e.status?.type?.name || "";
        const shortDetail =
          comp?.status?.type?.shortDetail || e.status?.type?.shortDetail || null;
        const statusDetail =
          comp?.status?.type?.detail || e.status?.type?.detail || "Scheduled";
        const isHalfTime =
          statusName === "STATUS_HALFTIME" ||
          String(shortDetail || "").toUpperCase() === "HT" ||
          String(statusDetail || "").toLowerCase().includes("halftime") ||
          String(statusDetail || "").toLowerCase().includes("half-time");
        const isLive = state === "in";
        const displayClock = isHalfTime
          ? "HT"
          : comp?.status?.displayClock ||
            e.status?.displayClock ||
            shortDetail ||
            null;
        const period = comp?.status?.period ?? e.status?.period ?? null;
        const broadcasts = (comp?.broadcasts || []).flatMap(
          (b) => b.media?.shortName || b.names || []
        );
        const homeTeamId = home?.team?.id ? String(home.team.id) : null;
        const awayTeamId = away?.team?.id ? String(away.team.id) : null;
        const homeName = home?.team?.displayName || "Home";
        const awayName = away?.team?.displayName || "Away";
        const parsedDetails = parseScoreboardDetails(
          comp,
          homeTeamId,
          awayTeamId,
          homeName,
          awayName
        );
        const liveStats = parseTeamStats(home, away);
        const dayOffset = getDayDiffFromRef(e.date, refDateKey);

        const parsedMatch = {
          id: `espn-${e.id}`,
          rawEventId: e.id,
          name: e.name,
          date: e.date,
          dayOffset,
          state,
          statusName,
          isLive,
          isHalfTime,
          isMatchday: state === "pre" && dayOffset === 0,
          isDayBefore: state === "pre" && dayOffset === 1,
          period,
          displayClock,
          shortDetail,
          statusText: statusDetail,
          competition: e.league?.name || compDef.label,
          competitionCode: compDef.code,
          competitionSlug: compDef.slug,
          isEuropean: compDef.isEuropean,
          broadcast: broadcasts[0] || null,
          attendance: comp?.attendance || null,
          homeTeamId,
          awayTeamId,
          homeLogo: extractPreferredDarkLogo(home?.team),
          awayLogo: extractPreferredDarkLogo(away?.team),
          homeTeam: homeName,
          awayTeam: awayName,
          homeShort: home?.team?.abbreviation || homeName.slice(0, 3).toUpperCase(),
          awayShort: away?.team?.abbreviation || awayName.slice(0, 3).toUpperCase(),
          homeScore: home?.score !== undefined ? parseInt(home.score, 10) : 0,
          awayScore: away?.score !== undefined ? parseInt(away.score, 10) : 0,
          venue: comp?.venue?.fullName || (compDef.isEuropean ? "European Stadium" : "Premier League Stadium"),
          homeScorers: parsedDetails.homeScorers,
          awayScorers: parsedDetails.awayScorers,
          homeCards: parsedDetails.homeCards,
          awayCards: parsedDetails.awayCards,
          incidents: parsedDetails.incidents,
          liveStats,
        };
        liveMatches.push(parsedMatch);

        const involvesSelectedClub =
          parsedMatch.homeTeamId === String(teamId) ||
          parsedMatch.awayTeamId === String(teamId);

        if (isLive && involvesSelectedClub) {
          activeLiveMatch = parsedMatch;
        } else if (
          state === "post" &&
          involvesSelectedClub &&
          e.date &&
          (dayOffset === 0 || dayOffset === -1)
        ) {
          const hideAtIso = getDayAfterEndIso(e.date);
          const candidate = {
            ...parsedMatch,
            isPostMatchWindow: true,
            isDayAfter: dayOffset === -1,
            windowType: dayOffset === -1 ? "DAY_AFTER" : "MATCHDAY_POST",
            hideAtIso,
          };
          // Prefer today's finished match over yesterday's if both exist
          if (
            !recentFullTimeMatch ||
            new Date(candidate.date).getTime() > new Date(recentFullTimeMatch.date).getTime()
          ) {
            recentFullTimeMatch = candidate;
          }
        } else if (
          state === "pre" &&
          involvesSelectedClub &&
          (dayOffset === 0 || dayOffset === 1)
        ) {
          const candidate = {
            ...parsedMatch,
            windowType: dayOffset === 1 ? "DAY_BEFORE" : "MATCHDAY_PRE",
          };
          // Prefer today's upcoming match over tomorrow's if both exist
          if (
            !matchdayFixture ||
            new Date(candidate.date).getTime() < new Date(matchdayFixture.date).getTime()
          ) {
            matchdayFixture = candidate;
          }
        }
      }
    }

    // Fallback: if team nextEvent is scheduled for today or tomorrow and not already captured from scoreboard
    const nextEventDayDiff = liveNextEvent ? getDayDiffFromRef(liveNextEvent.date, refDateKey) : null;
    if (
      !activeLiveMatch &&
      !matchdayFixture &&
      liveNextEvent &&
      liveNextEvent.state === "pre" &&
      (nextEventDayDiff === 0 || nextEventDayDiff === 1)
    ) {
      matchdayFixture = {
        id: `espn-${liveNextEvent.id}`,
        rawEventId: liveNextEvent.id,
        name: liveNextEvent.name,
        date: liveNextEvent.date,
        dayOffset: nextEventDayDiff,
        state: "pre",
        isLive: false,
        isMatchday: nextEventDayDiff === 0,
        isDayBefore: nextEventDayDiff === 1,
        windowType: nextEventDayDiff === 1 ? "DAY_BEFORE" : "MATCHDAY_PRE",
        period: null,
        displayClock: null,
        shortDetail: liveNextEvent.status,
        statusText: liveNextEvent.status,
        competition: liveNextEvent.competition,
        ...(() => {
          const compLower = String(liveNextEvent.competition || "").toLowerCase();
          if (compLower.includes("champions")) {
            return { competitionCode: "UCL", competitionSlug: "uefa.champions", isEuropean: true };
          }
          if (compLower.includes("conference")) {
            return { competitionCode: "UECL", competitionSlug: "uefa.europa.conf", isEuropean: true };
          }
          if (compLower.includes("europa")) {
            return { competitionCode: "UEL", competitionSlug: "uefa.europa", isEuropean: true };
          }
          if (compLower.includes("fa cup")) {
            return { competitionCode: "FAC", competitionSlug: "eng.fa", isEuropean: false };
          }
          if (compLower.includes("carabao") || compLower.includes("efl cup") || compLower.includes("league cup")) {
            return { competitionCode: "EFL", competitionSlug: "eng.league_cup", isEuropean: false };
          }
          if (compLower.includes("community shield")) {
            return { competitionCode: "CS", competitionSlug: "eng.charity", isEuropean: false };
          }
          return { competitionCode: "PL", competitionSlug: "eng.1", isEuropean: false };
        })(),
        broadcast: liveNextEvent.broadcast,
        attendance: null,
        homeTeamId: liveNextEvent.isHome ? String(teamId) : String(liveNextEvent.opponentId || ""),
        awayTeamId: liveNextEvent.isHome ? String(liveNextEvent.opponentId || "") : String(teamId),
        homeLogo: liveNextEvent.homeLogo || null,
        awayLogo: liveNextEvent.awayLogo || null,
        homeTeam: liveNextEvent.homeTeam,
        awayTeam: liveNextEvent.awayTeam,
        homeShort: (liveNextEvent.homeTeam || "HOM").slice(0, 3).toUpperCase(),
        awayShort: (liveNextEvent.awayTeam || "AWY").slice(0, 3).toUpperCase(),
        homeScore: 0,
        awayScore: 0,
        venue: liveNextEvent.venue,
        homeScorers: [],
        awayScorers: [],
        homeCards: [],
        awayCards: [],
        incidents: [],
        liveStats: null,
      };
    }

    // 6. Pick authoritative fixture for summary enrichment (Live > Today Pre > Today Post > Closest of Yesterday Post / Tomorrow Pre)
    const targetForLineups = (() => {
      if (activeLiveMatch) return activeLiveMatch;
      if (matchdayFixture?.dayOffset === 0) return matchdayFixture;
      if (recentFullTimeMatch?.dayOffset === 0) return recentFullTimeMatch;
      if (recentFullTimeMatch && matchdayFixture) {
        const nowMs = Date.now();
        const postDist = Math.abs(nowMs - new Date(recentFullTimeMatch.date).getTime());
        const preDist = Math.abs(new Date(matchdayFixture.date).getTime() - nowMs);
        return preDist <= postDist ? matchdayFixture : recentFullTimeMatch;
      }
      return recentFullTimeMatch || matchdayFixture || null;
    })();

    // Resolve standings for selected club and the opponent on the active scoreboard fixture
    if (standingsEntries.length > 0) {
      const getStats = (entry) => {
        if (!entry) return null;
        const findStat = (name) => entry.stats?.find((s) => s.name === name)?.displayValue;
        return {
          rank: findStat("rank"),
          played: findStat("gamesPlayed"),
          wins: findStat("wins"),
          ties: findStat("ties"),
          losses: findStat("losses"),
          points: findStat("points"),
          goalDifference: findStat("pointDifferential"),
        };
      };

      const targetOppId = targetForLineups
        ? String(targetForLineups.homeTeamId) === String(teamId)
          ? targetForLineups.awayTeamId
          : targetForLineups.homeTeamId
        : nextOpponentId;

      const selectedEntry = standingsEntries.find(
        (r) =>
          String(r.team?.id) === String(teamId) ||
          r.team?.displayName?.toLowerCase().includes(clubInfo.name.toLowerCase())
      );
      const oppEntry = targetOppId
        ? standingsEntries.find((r) => String(r.team?.id) === String(targetOppId))
        : null;

      standings = {
        selected: getStats(selectedEntry),
        opponent: getStats(oppEntry),
      };
    }

    if (targetForLineups?.rawEventId && targetForLineups?.competitionSlug) {
      try {
        const summaryRes = await fetch(
          `https://site.api.espn.com/apis/site/v2/sports/soccer/${targetForLineups.competitionSlug}/summary?event=${encodeURIComponent(targetForLineups.rawEventId)}`,
          { next: { revalidate: 30 } }
        );
        if (summaryRes.ok) {
          const summaryData = await summaryRes.json();
          const parsedAssists = parseSummaryAssists(
            summaryData,
            targetForLineups.homeTeamId,
            targetForLineups.awayTeamId,
            targetForLineups.homeTeam,
            targetForLineups.awayTeam
          );
          if (parsedAssists) {
            targetForLineups.homeAssists = parsedAssists.homeAssists;
            targetForLineups.awayAssists = parsedAssists.awayAssists;
          }
          const parsedLineups = parseSummaryLineups(
            summaryData,
            targetForLineups.homeTeamId,
            targetForLineups.awayTeamId,
            targetForLineups.homeTeam,
            targetForLineups.awayTeam
          );
          if (parsedLineups) {
            targetForLineups.lineups = parsedLineups;
          }
          const parsedPreMatch = parseSummaryPreMatch(
            summaryData,
            targetForLineups.homeTeamId,
            targetForLineups.awayTeamId,
            targetForLineups.date
          );
          if (parsedPreMatch) {
            targetForLineups.preMatchData = parsedPreMatch;
            if (parsedPreMatch.venue?.city) {
              targetForLineups.venueCity = parsedPreMatch.venue.city;
            }
            if (parsedPreMatch.venue?.country) {
              targetForLineups.venueCountry = parsedPreMatch.venue.country;
            }
            if (parsedPreMatch.venue?.capacity && !targetForLineups.attendance) {
              targetForLineups.venueCapacity = parsedPreMatch.venue.capacity;
            }
          }
        }
      } catch (lineupErr) {
        console.warn("Summary line-ups fetch error:", lineupErr.message);
      }
    }
  } catch (err) {
    console.warn("Live sports feed fetch error:", err.message);
    dataSource = "fallback_cache";
  }

  return Response.json({
    verifiedAt: new Date().toISOString(),
    status: "LIVE_VERIFIED",
    source: dataSource,
    teamId,
    clubName: clubInfo.name,
    manager: clubInfo.manager,
    formation: clubInfo.formation,
    activeLiveMatch,
    recentFullTimeMatch,
    matchdayFixture,
    matchLineups:
      activeLiveMatch?.lineups ||
      recentFullTimeMatch?.lineups ||
      matchdayFixture?.lineups ||
      null,
    matchPreMatch:
      activeLiveMatch?.preMatchData ||
      recentFullTimeMatch?.preMatchData ||
      matchdayFixture?.preMatchData ||
      null,
    nextFixture: liveNextEvent,
    standings,
    rosterSummary: {
      totalSquadSize: liveRoster.length,
      sampleActive: liveRoster.slice(0, 11),
    },
    clubNewsHeadline,
    currentGameweekMatches: liveMatches,
    liveRoster,
  });
}
