/**
 * Pure tactical insight & explainability utilities for Phase 2.
 * All outputs are deterministic, transparent, and strictly derived from
 * real match/player/roster inputs or explicitly labeled modeled formulas.
 */

import { getCurrentSeasonLabel } from "./season";

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * 1. "Why Momentum Shifted" plain-English callouts for Match Centre.
 * Combines momentum curve inflection deltas with goal events when available.
 */
export function analyzeMomentumShifts(activeMatch, clubShort = "CLB", oppShort = "OPP") {
  const points = Array.isArray(activeMatch?.momentumPoints) && activeMatch.momentumPoints.length >= 2
    ? activeMatch.momentumPoints
    : [];

  if (points.length < 2) return [];

  const isLive = activeMatch?.type === "LIVE" || activeMatch?.isLive;
  const isCompleted = activeMatch?.type === "RECENT";
  const shifts = [];

  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const prevVal = Number(prev.val) || 50;
    const currVal = Number(curr.val) || 50;
    const delta = Math.round(currVal - prevVal);
    const absDelta = Math.abs(delta);
    const minLabel = curr.min != null ? `${curr.min}'` : "—";
    const eventText = curr.event ? String(curr.event).trim() : "";

    if (curr.isGoal) {
      shifts.push({
        index: i,
        min: curr.min,
        minLabel,
        delta,
        direction: "up",
        kind: "goal",
        title: eventText || `${clubShort} breakthrough`,
        reason: isCompleted || isLive
          ? `Goal moment swung momentum ${delta >= 0 ? `+${delta}` : delta} pts toward ${clubShort} around ${minLabel}.`
          : `Projected peak chance window (+${Math.max(absDelta, 12)} pts) from sustained box pressure around ${minLabel}.`,
        priority: absDelta + 40,
      });
      continue;
    }

    if (absDelta >= 18 || /reset|overload|press|control/i.test(eventText)) {
      const direction = delta >= 0 ? "up" : "down";
      const reason =
        direction === "up"
          ? `${clubShort} lifted control by +${absDelta} pts (${prevVal} → ${currVal}) between ${prev.min ?? 0}' and ${minLabel}.`
          : `${oppShort} pushed ${clubShort} back by ${delta} pts (${prevVal} → ${currVal}) approaching ${minLabel}.`;

      shifts.push({
        index: i,
        min: curr.min,
        minLabel,
        delta,
        direction,
        kind: /reset/i.test(eventText) ? "reset" : direction === "up" ? "surge" : "dip",
        title: eventText || (direction === "up" ? `${clubShort} spell of pressure` : `${oppShort} counter spell`),
        reason,
        priority: absDelta,
      });
    }
  }

  // Merge real scoring moments if match has recorded scorers not already flagged
  const scorers = Array.isArray(activeMatch?.homeScorers) ? activeMatch.homeScorers : [];
  if (scorers.length > 0 && !shifts.some((s) => s.kind === "goal")) {
    const first = scorers[0];
    const scorerText = typeof first === "string" ? first : `${first?.player || "Goal"} ${first?.min || ""}`.trim();
    shifts.unshift({
      index: Math.max(0, Math.floor(points.length / 2)),
      min: typeof first === "object" ? first?.min : null,
      minLabel: typeof first === "object" && first?.min ? `${first.min}` : "Goal",
      delta: 20,
      direction: "up",
      kind: "goal",
      title: `Goal: ${scorerText}`,
      reason: `Recorded scoring event shifted match state in ${clubShort}'s favour.`,
      priority: 99,
    });
  }

  return shifts
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 3)
    .sort((a, b) => (Number(a.min) || a.index) - (Number(b.min) || b.index));
}

/**
 * 2. Transparent, explainable player rating formula (base 6.5).
 * Returns exact factors & point deltas so fans see how the number was built.
 */
export function computeTransparentRating(player, liveData) {
  const base = 6.5;
  const factors = [];
  const isGk = String(player?.pos || "").toUpperCase().startsWith("G");

  if (liveData?.isLive && Number(liveData.seasonStarts || 0) > 0) {
    const starts = Number(liveData.seasonStarts || 1);

    if (isGk) {
      const savesPerStart = Number(liveData.seasonSaves || 0) / starts;
      const csRate = Number(liveData.cleanSheets || 0) / starts;
      const concededPerStart = Number(liveData.goalsConceded || 0) / starts;

      const saveDelta = Number(Math.min(1.2, savesPerStart * 0.28).toFixed(2));
      if (saveDelta > 0) {
        factors.push({ label: "Saves per start", detail: `${savesPerStart.toFixed(1)}/S`, delta: saveDelta });
      }
      const csDelta = Number(Math.min(1.1, csRate * 1.6).toFixed(2));
      if (csDelta > 0) {
        factors.push({ label: "Clean sheet rate", detail: `${Math.round(csRate * 100)}%`, delta: csDelta });
      }
      const concDelta = -Number(Math.min(1.0, concededPerStart * 0.35).toFixed(2));
      if (concDelta < 0) {
        factors.push({ label: "Goals conceded", detail: `${concededPerStart.toFixed(1)}/S`, delta: concDelta });
      }
    } else {
      const goalsPerStart = Number(liveData.seasonGoals || 0) / starts;
      const assistsPerStart = Number(liveData.seasonAssists || 0) / starts;
      const sotPct = typeof liveData.shotsOnTargetPct === "number" ? liveData.shotsOnTargetPct : null;
      const foulsCommitted = Number(liveData.foulsCommitted || 0);
      const foulsSuffered = Number(liveData.foulsSuffered || 0);

      const goalDelta = Number(Math.min(1.6, goalsPerStart * 1.8).toFixed(2));
      if (goalDelta > 0) {
        factors.push({ label: "Goal output", detail: `${liveData.seasonGoals} in ${starts}S`, delta: goalDelta });
      }
      const assistDelta = Number(Math.min(1.1, assistsPerStart * 1.5).toFixed(2));
      if (assistDelta > 0) {
        factors.push({ label: "Assist creation", detail: `${liveData.seasonAssists} in ${starts}S`, delta: assistDelta });
      }
      if (sotPct !== null && Number(liveData.seasonShots || 0) >= 3) {
        const accDelta = Number((((sotPct - 35) / 100) * 0.9).toFixed(2));
        if (Math.abs(accDelta) >= 0.05) {
          factors.push({
            label: "Shot accuracy",
            detail: `${sotPct}% on target`,
            delta: Math.max(-0.4, Math.min(0.6, accDelta)),
          });
        }
      }
      if (foulsSuffered > foulsCommitted + 2) {
        const wonDelta = Number(Math.min(0.4, ((foulsSuffered - foulsCommitted) / starts) * 0.25).toFixed(2));
        if (wonDelta >= 0.05) {
          factors.push({
            label: "Fouls drawn edge",
            detail: `${foulsSuffered} won vs ${foulsCommitted}`,
            delta: wonDelta,
          });
        }
      }
    }

    const yellows = Number(liveData.seasonYellows || 0);
    const reds = Number(liveData.seasonReds || 0);
    const cardPenalty = -Number(Math.min(0.9, (yellows / starts) * 0.45 + reds * 0.4).toFixed(2));
    if (cardPenalty <= -0.05) {
      factors.push({
        label: "Discipline impact",
        detail: `${yellows} YC${reds > 0 ? ` · ${reds} RC` : ""}`,
        delta: cardPenalty,
      });
    }

    const raw = base + factors.reduce((sum, f) => sum + f.delta, 0);
    return {
      score: Math.max(4.5, Math.min(9.5, Number(raw.toFixed(1)))),
      base,
      mode: "live",
      sourceLabel: `Derived from live ${liveData.seasonLabel || getCurrentSeasonLabel()} ESPN match stats`,
      factors,
    };
  }

  // Fallback transparent calculation from Match Centre pitch metrics
  const obv = Number(player?.obv);
  const comp = Number(player?.comp);
  const touches = Number(player?.touches);

  if (Number.isFinite(obv)) {
    const obvDelta = Number(Math.max(-0.4, Math.min(1.2, obv * 1.1)).toFixed(2));
    factors.push({ label: "On-Ball Value (OBV)", detail: `${obv >= 0 ? "+" : ""}${obv.toFixed(2)}`, delta: obvDelta });
  }
  if (Number.isFinite(comp)) {
    const compDelta = Number(Math.max(-0.5, Math.min(0.7, (comp - 80) * 0.035)).toFixed(2));
    if (Math.abs(compDelta) >= 0.05) {
      factors.push({ label: "Pass completion", detail: `${comp.toFixed(1)}%`, delta: compDelta });
    }
  }
  if (Number.isFinite(touches)) {
    const touchDelta = Number(Math.max(-0.2, Math.min(0.45, (touches - 45) * 0.01)).toFixed(2));
    if (Math.abs(touchDelta) >= 0.05) {
      factors.push({ label: "Ball involvement", detail: `${Math.round(touches)} touches/90`, delta: touchDelta });
    }
  }

  const raw = base + factors.reduce((sum, f) => sum + f.delta, 0);
  return {
    score: Math.max(5.0, Math.min(9.2, Number(raw.toFixed(1)))),
    base,
    mode: "model",
    sourceLabel: "Modeled from Match Centre pitch telemetry (awaiting live athlete splits)",
    factors,
  };
}

/**
 * 3. News <-> Match / Player cross-linking.
 * Finds real squad players and the active match opponent mentioned in a headline/summary.
 */
const AMBIGUOUS_SURNAMES = new Set([
  "city", "united", "west", "park", "hall", "king", "wood", "long", "gray",
  "ward", "hill", "cook", "cole", "shaw", "rice", "bell", "blue", "reds",
  "best", "love", "goal", "time", "game", "home", "back", "side", "line",
  "high", "last", "next", "more", "most", "open", "down", "over", "full",
]);

export function extractEntityLinks(article, { squadPlayers = [], activeMatch = null } = {}) {
  const headlineAndDeck = `${article?.title || ""} ${article?.summary || ""}`;
  const normText = normalizeText(headlineAndDeck);
  if (!normText) return { players: [], matchLink: null };

  const matchedPlayers = [];
  const seenIds = new Set();

  for (const player of squadPlayers) {
    if (!player?.name || !player?.id || seenIds.has(String(player.id))) continue;
    const normFull = normalizeText(player.name);
    if (normFull.length < 4) continue;

    // 1. Exact full name match
    const fullRegex = new RegExp(`\\b${escapeRegExp(normFull)}\\b`, "i");
    let matched = fullRegex.test(normText);

    // 2. Unambiguous surname match (length >= 5 and not a common English word)
    if (!matched) {
      const parts = normFull.split(" ");
      const surname = parts[parts.length - 1];
      if (surname && surname.length >= 5 && !AMBIGUOUS_SURNAMES.has(surname)) {
        const surnameRegex = new RegExp(`\\b${escapeRegExp(surname)}\\b`, "i");
        matched = surnameRegex.test(normText);
      }
    }

    if (matched) {
      seenIds.add(String(player.id));
      matchedPlayers.push(player);
      if (matchedPlayers.length >= 2) break;
    }
  }

  let matchLink = null;
  const oppName = activeMatch?.opponent || activeMatch?.awayTeam || "";
  if (oppName && activeMatch?.id) {
    const cleanOpp = oppName
      .replace(/\b(AFC|FC|CF|United|City|Hotspur|Albion|Town)\b/gi, "")
      .trim();
    const oppNorm = normalizeText(oppName);
    const shortOppNorm = normalizeText(cleanOpp);
    const hitsOpp =
      (oppNorm.length >= 4 && new RegExp(`\\b${escapeRegExp(oppNorm)}\\b`, "i").test(normText)) ||
      (shortOppNorm.length >= 5 && new RegExp(`\\b${escapeRegExp(shortOppNorm)}\\b`, "i").test(normText));

    if (hitsOpp) {
      matchLink = {
        label: `Match Centre: vs ${oppName}`,
        matchId: activeMatch.id,
      };
    }
  }

  return { players: matchedPlayers, matchLink };
}

/**
 * 4. Role-similarity scouting breakdown between target, benchmark, and full squad.
 */
export function explainRoleSimilarity(target, benchmark, axes = [], squadBenchmarks = []) {
  if (!target?.stats || !benchmark?.stats || !axes.length) return null;

  const comparisons = axes.map((axis) => {
    const tVal = Number(target.stats[axis.key] ?? 0);
    const bVal = Number(benchmark.stats[axis.key] ?? 0);
    return {
      key: axis.key,
      label: axis.label,
      targetVal: tVal,
      benchVal: bVal,
      delta: tVal - bVal,
      absDiff: Math.abs(tVal - bVal),
    };
  });

  const sortedByClosest = [...comparisons].sort((a, b) => a.absDiff - b.absDiff);
  const sortedByUpgrade = [...comparisons].sort((a, b) => b.delta - a.delta);
  const sortedByTradeOff = [...comparisons].sort((a, b) => a.delta - b.delta);

  const avgDiff = comparisons.reduce((s, c) => s + c.absDiff, 0) / comparisons.length;
  const similarity = Math.max(50, Math.min(99, Math.round(100 - avgDiff)));

  let closestSquadMirror = null;
  let bestScore = -1;
  for (const candidate of squadBenchmarks) {
    if (!candidate?.stats || candidate.id === benchmark.id) continue;
    const diff =
      axes.reduce(
        (s, axis) => s + Math.abs(Number(target.stats[axis.key] ?? 0) - Number(candidate.stats[axis.key] ?? 0)),
        0
      ) / axes.length;
    const score = Math.max(50, Math.min(99, Math.round(100 - diff)));
    if (score > bestScore) {
      bestScore = score;
      closestSquadMirror = { player: candidate, score };
    }
  }

  return {
    similarity,
    closestAxes: sortedByClosest.slice(0, 2),
    biggestUpgrade: sortedByUpgrade[0]?.delta > 0 ? sortedByUpgrade[0] : null,
    biggestTradeOff: sortedByTradeOff[0]?.delta < 0 ? sortedByTradeOff[0] : null,
    closestSquadMirror,
  };
}

/**
 * 5. Browser-local conditional tactical watch alerts.
 */
export const WATCH_METRIC_OPTIONS = [
  { id: "xgDiff", label: "xG Net Edge", op: "gte", unit: "", defaultThreshold: 0.5, step: 0.1, min: -2, max: 3 },
  { id: "ppda", label: "Defensive PPDA", op: "lte", unit: "", defaultThreshold: 8.5, step: 0.5, min: 4, max: 16 },
  { id: "fieldTilt", label: "Field Tilt %", op: "gte", unit: "%", defaultThreshold: 60, step: 1, min: 30, max: 85 },
  { id: "regains", label: "Press Regains", op: "gte", unit: "", defaultThreshold: 20, step: 1, min: 5, max: 35 },
  { id: "clubRank", label: "League Rank", op: "lte", unit: "", defaultThreshold: 4, step: 1, min: 1, max: 20 },
];

export const DEFAULT_WATCH_ALERTS = [
  {
    id: "default-xg-edge",
    metric: "xgDiff",
    op: "gte",
    threshold: 0.5,
    enabled: true,
  },
  {
    id: "default-ppda-press",
    metric: "ppda",
    op: "lte",
    threshold: 8.5,
    enabled: true,
  },
];

export function evaluateWatchAlerts(alerts = [], context = {}) {
  return alerts.map((alert) => {
    const meta = WATCH_METRIC_OPTIONS.find((m) => m.id === alert.metric);
    const currentValue = context[alert.metric];
    const hasValue = typeof currentValue === "number" && Number.isFinite(currentValue);
    const threshold = Number(alert.threshold);
    let triggered = false;

    if (alert.enabled && hasValue && Number.isFinite(threshold)) {
      triggered = alert.op === "lte" ? currentValue <= threshold : currentValue >= threshold;
    }

    const opSymbol = alert.op === "lte" ? "≤" : "≥";
    const formattedCurrent = hasValue
      ? alert.metric === "xgDiff"
        ? `${currentValue >= 0 ? "+" : ""}${currentValue.toFixed(2)}`
        : alert.metric === "ppda"
        ? currentValue.toFixed(1)
        : alert.metric === "clubRank"
        ? `#${Math.round(currentValue)}`
        : `${Math.round(currentValue)}${meta?.unit || ""}`
      : "—";

    const formattedTarget =
      alert.metric === "xgDiff"
        ? `${threshold >= 0 ? "+" : ""}${threshold.toFixed(1)}`
        : alert.metric === "ppda"
        ? threshold.toFixed(1)
        : alert.metric === "clubRank"
        ? `#${Math.round(threshold)}`
        : `${Math.round(threshold)}${meta?.unit || ""}`;

    return {
      ...alert,
      label: meta?.label || alert.metric,
      conditionText: `${opSymbol} ${formattedTarget}`,
      formattedCurrent,
      hasValue,
      triggered,
    };
  });
}
