"use client";

import React, { useState, useMemo } from "react";
import { ArrowUpRight, Info, Trophy } from "lucide-react";
import { analyzeMomentumShifts } from "../../lib/tacticalInsights";
import TacticalWatchAlerts from "./TacticalWatchAlerts";

function deriveShortCode(name, fallback = "OPP") {
  if (!name || typeof name !== "string") return fallback;
  const cleaned = name
    .replace(/\b(FC|AFC|CF|SC|United|City|Hotspur|Albion|Wanderers|Town|Athletic)\b/gi, "")
    .trim();
  const source = cleaned || name.trim();
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words
      .map((w) => w[0])
      .join("")
      .slice(0, 3)
      .toUpperCase();
  }
  return source.slice(0, 3).toUpperCase();
}

function DualSplitRow({ label, clubValue, oppValue, clubShare, subtext }) {
  const safeShare = Math.max(4, Math.min(96, Number.isFinite(clubShare) ? clubShare : 50));
  const clubLeads = safeShare >= 50;

  return (
    <div className="space-y-2 py-3 first:pt-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-display text-sm font-semibold text-white tabular-nums">
          {clubValue}
        </span>
        <div className="text-center min-w-0">
          <span className="text-xs font-medium text-[#B7BAC3]">{label}</span>
          {subtext && (
            <span className="block text-[11px] text-[#7D808B] tabular-nums">
              {subtext}
            </span>
          )}
        </div>
        <span className="font-display text-sm font-medium text-[#9CA0AA] tabular-nums text-right">
          {oppValue}
        </span>
      </div>

      <div
        className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06] gap-[2px]"
        aria-hidden="true"
      >
        <div
          className={`h-full rounded-l-full transition-[width] duration-300 ${
            clubLeads ? "bg-[#D2F865]" : "bg-[#D2F865]/65"
          }`}
          style={{ width: `${safeShare}%` }}
        />
        <div
          className={`h-full rounded-r-full transition-[width] duration-300 ${
            clubLeads ? "bg-white/25" : "bg-[#F2858E]/75"
          }`}
          style={{ width: `${100 - safeShare}%` }}
        />
      </div>
    </div>
  );
}

export default function TacticalKpiDeck({
  activeMatch,
  selectedClub,
  liveFactData,
  onOpenStandings,
}) {
  const [activeWaveIdx, setActiveWaveIdx] = useState(null);
  const [openInfoId, setOpenInfoId] = useState(null);

  const clubShort =
    selectedClub?.shortName || activeMatch?.clubShort || "LIV";

  const isClubAway = Boolean(
    activeMatch?.awayTeam &&
      selectedClub?.name &&
      activeMatch.awayTeam.toLowerCase() === selectedClub.name.toLowerCase() &&
      activeMatch?.homeTeam?.toLowerCase() !== selectedClub.name.toLowerCase()
  );
  const clubIdx = isClubAway ? 1 : 0;
  const oppIdx = isClubAway ? 0 : 1;

  const oppShort = isClubAway
    ? activeMatch?.homeShort || deriveShortCode(activeMatch?.homeTeam)
    : activeMatch?.awayShort ||
      deriveShortCode(activeMatch?.awayTeam || activeMatch?.opponent);

  const metrics = activeMatch?.metrics || {
    teamXg: 2.18,
    opponentXg: 1.05,
    fieldTilt: 65.4,
    ppda: 7.4,
    counterPressRegains: 22,
  };

  const teamXg = Number(metrics.teamXg) || 0;
  const opponentXg = Number(metrics.opponentXg) || 0;
  const xgDiff = teamXg - opponentXg;
  const xgTotal = Math.max(0.01, teamXg + opponentXg);
  const xgClubShare = (teamXg / xgTotal) * 100;

  const fieldTilt = Math.max(0, Math.min(100, Number(metrics.fieldTilt) || 50));
  const oppTilt = 100 - fieldTilt;
  const tiltEdge = Math.round(fieldTilt - 50);

  const ppda = Number(metrics.ppda) || 10;
  // Scale inverted so lower PPDA (more aggressive pressing) sits closer to 100% (right)
  const ppdaPos = Math.max(4, Math.min(96, ((16 - ppda) / (16 - 4)) * 100));
  const ppdaLabel =
    ppda <= 8.5 ? "High press" : ppda <= 11.5 ? "Mid block" : "Low block";
  const ppdaPositive = ppda <= 9.5;

  const regains = Number(metrics.counterPressRegains) || 0;
  const regainsLabel =
    regains >= 20 ? "High" : regains >= 14 ? "Average" : "Low";
  const regainsPositive = regains >= 14;
  // 5 discrete intensity bands: <10, 10-13, 14-19, 20-24, 25+
  const regainsLevel =
    regains >= 25 ? 5 : regains >= 20 ? 4 : regains >= 14 ? 3 : regains >= 10 ? 2 : 1;

  const possession = activeMatch?.liveStats?.possession || [58, 42];
  const shots = activeMatch?.liveStats?.shots || [15, 8];
  const shotsOnTarget = activeMatch?.liveStats?.shotsOnTarget || [6, 3];
  const corners = activeMatch?.liveStats?.corners || [6, 3];

  const clubPoss = Number(possession[clubIdx]) || 0;
  const oppPoss = Number(possession[oppIdx]) || 0;
  const possTotal = Math.max(1, clubPoss + oppPoss);

  const clubShots = Number(shots[clubIdx]) || 0;
  const oppShots = Number(shots[oppIdx]) || 0;
  const clubSot = Number(shotsOnTarget[clubIdx]) || 0;
  const oppSot = Number(shotsOnTarget[oppIdx]) || 0;
  const shotsTotal = Math.max(1, clubShots + oppShots);
  const clubShotAcc = clubShots > 0 ? Math.round((clubSot / clubShots) * 100) : 0;

  const clubCorners = Number(corners[clubIdx]) || 0;
  const oppCorners = Number(corners[oppIdx]) || 0;
  const cornersTotal = Math.max(1, clubCorners + oppCorners);

  const selectedRank =
    liveFactData?.standings?.selected?.rank ??
    activeMatch?.standings?.selected?.rank;
  const selectedPts =
    liveFactData?.standings?.selected?.points ??
    activeMatch?.standings?.selected?.points;

  // Momentum wave points
  const momentumPoints = activeMatch?.momentumPoints?.length
    ? activeMatch.momentumPoints
    : [
        { min: 0, val: 28 },
        { min: 15, val: 58 },
        { min: 30, val: 46 },
        { min: 45, val: 64 },
        { min: 60, val: 48 },
        { min: 75, val: 88 },
        { min: 90, val: 66 },
      ];

  const mappedPts = momentumPoints.map((p, idx) => {
    const x =
      momentumPoints.length > 1
        ? 6 + (idx / (momentumPoints.length - 1)) * 208
        : 110;
    const clamped = Math.max(8, Math.min(96, Number(p.val) || 40));
    const y = 78 - (clamped / 100) * 60;
    return { ...p, x, y };
  });

  const wavePath = mappedPts.reduce((acc, p, i) => {
    if (i === 0) return `M ${p.x} ${p.y}`;
    const prev = mappedPts[i - 1];
    const cx = (prev.x + p.x) / 2;
    return `${acc} C ${cx} ${prev.y}, ${cx} ${p.y}, ${p.x} ${p.y}`;
  }, "");

  const waveArea = mappedPts.length
    ? `${wavePath} L ${mappedPts[mappedPts.length - 1].x} 84 L ${mappedPts[0].x} 84 Z`
    : "";

  const activeWavePoint =
    activeWaveIdx !== null && mappedPts[activeWaveIdx]
      ? mappedPts[activeWaveIdx]
      : null;

  const hasGoalMarker = mappedPts.some((p) => p.isGoal);

  const isLive = activeMatch?.type === "LIVE" || activeMatch?.isLive;
  const isMatchday =
    activeMatch?.type === "MATCHDAY" ||
    (activeMatch?.isMatchday && !activeMatch?.isLive);

  const momentumStatus = isLive
    ? "Live surge"
    : isMatchday
      ? "Projected"
      : "Full-time flow";

  const momentumShifts = useMemo(
    () => analyzeMomentumShifts(activeMatch, clubShort, oppShort),
    [activeMatch, clubShort, oppShort]
  );

  const watchContext = useMemo(
    () => ({
      xgDiff,
      ppda,
      fieldTilt,
      regains,
      clubRank: typeof selectedRank === "number" ? selectedRank : Number(selectedRank) || undefined,
    }),
    [xgDiff, ppda, fieldTilt, regains, selectedRank]
  );

  const kpiCards = [
    {
      id: "xg",
      label: "Expected Goals",
      value: teamXg.toFixed(2),
      delta: `${xgDiff >= 0 ? "+" : ""}${xgDiff.toFixed(2)} net`,
      positive: xgDiff >= 0,
      help: "Total quality of shots created. Higher means clearer scoring chances.",
      visual: (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] tabular-nums">
            <span className="text-[#D4D6DC]">
              {clubShort} <strong className="font-semibold text-white">{teamXg.toFixed(2)}</strong>
            </span>
            <span className="text-[#8A8D96]">
              {oppShort} {opponentXg.toFixed(2)}
            </span>
          </div>
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06] gap-[2px]">
            <div
              className={`h-full rounded-l-full ${xgDiff >= 0 ? "bg-[#D2F865]" : "bg-[#D2F865]/65"}`}
              style={{ width: `${Math.max(6, Math.min(94, xgClubShare))}%` }}
            />
            <div
              className={`h-full rounded-r-full ${xgDiff >= 0 ? "bg-white/25" : "bg-[#F2858E]/75"}`}
              style={{ width: `${Math.max(6, Math.min(94, 100 - xgClubShare))}%` }}
            />
          </div>
        </div>
      ),
    },
    {
      id: "tilt",
      label: "Field Tilt",
      value: `${Math.round(fieldTilt)}%`,
      delta: `${tiltEdge >= 0 ? "+" : ""}${tiltEdge}% edge`,
      positive: tiltEdge >= 0,
      help: "Share of final-third passes. Over 50% shows territorial control.",
      visual: (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] tabular-nums">
            <span className="text-[#D4D6DC]">
              {clubShort} <strong className="font-semibold text-white">{Math.round(fieldTilt)}%</strong>
            </span>
            <span className="text-[#8A8D96]">
              {oppShort} {Math.round(oppTilt)}%
            </span>
          </div>
          <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className={`h-full rounded-full ${tiltEdge >= 0 ? "bg-[#D2F865]" : "bg-[#F2858E]/80"}`}
              style={{ width: `${Math.max(6, Math.min(94, fieldTilt))}%` }}
            />
            <span
              aria-hidden="true"
              className="absolute top-0 bottom-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-[#0E0F12]/90"
            />
          </div>
        </div>
      ),
    },
    {
      id: "ppda",
      label: "Defensive PPDA",
      value: ppda.toFixed(1),
      delta: ppdaLabel,
      positive: ppdaPositive,
      help: "Opponent passes per defensive action. Lower values mean tighter pressing.",
      visual: (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-[#8A8D96]">
            <span>Passive (16)</span>
            <span>Intense (4)</span>
          </div>
          <div className="relative h-1.5 w-full rounded-full bg-white/[0.08]">
            <div
              className={`h-full rounded-full ${
                ppdaPositive ? "bg-[#D2F865]/80" : "bg-[#F4BA5B]/80"
              }`}
              style={{ width: `${ppdaPos}%` }}
            />
            <span
              aria-hidden="true"
              className="absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 -translate-x-1/2 rounded-full bg-white ring-2 ring-[#15171C]"
              style={{ left: `${ppdaPos}%` }}
            />
          </div>
        </div>
      ),
    },
    {
      id: "regains",
      label: "Press Regains",
      value: `${regains}`,
      delta: regainsLabel,
      positive: regainsPositive,
      help: "High turnovers won in the attacking third from pressing.",
      visual: (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-[#8A8D96] tabular-nums">
            <span>High turnovers</span>
            <span>20+ high</span>
          </div>
          <div className="grid grid-cols-5 gap-1" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((step) => (
              <span
                key={step}
                className={`h-1.5 rounded-full transition-colors ${
                  step <= regainsLevel
                    ? regainsPositive
                      ? "bg-[#D2F865]"
                      : "bg-[#F4BA5B]"
                    : "bg-white/[0.08]"
                }`}
              />
            ))}
          </div>
        </div>
      ),
    },
  ];

  return (
    <section aria-label="Match performance indicators" className="space-y-4">
      {/* Top Row: 4 Unified Obsidian KPI Cards (2×2 on phone/portrait, 1×4 on tablet landscape & desktop) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {kpiCards.map((card) => {
          const isInfoOpen = openInfoId === card.id;
          return (
            <div
              key={card.id}
              className="kpi-deck-card p-4 sm:p-5 flex flex-col justify-between gap-4 min-h-[148px]"
            >
              {/* Header row: clean title-case label + subtle accessible info toggle */}
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[13px] font-medium text-[#B7BAC3] leading-snug">
                  {card.label}
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setOpenInfoId((prev) => (prev === card.id ? null : card.id))
                  }
                  aria-expanded={isInfoOpen}
                  aria-label={`Explain ${card.label}`}
                  className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                    isInfoOpen
                      ? "bg-[#D2F865]/15 text-[#D2F865]"
                      : "text-[#6F727C] hover:text-white hover:bg-white/[0.06]"
                  }`}
                >
                  <Info className="w-3.5 h-3.5" strokeWidth={1.9} />
                </button>
              </div>

              {/* Primary value & contextual delta */}
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-3xl sm:text-[32px] font-semibold tracking-[-0.03em] text-white tabular-nums leading-none">
                  {card.value}
                </span>
                <span
                  className={`text-xs font-medium tabular-nums whitespace-nowrap ${
                    card.positive ? "text-[#D2F865]" : "text-[#F2858E]"
                  }`}
                >
                  {card.delta}
                </span>
              </div>

              {/* Visual scale / head-to-head comparison or inline explainer */}
              {isInfoOpen ? (
                <p className="text-[11px] leading-relaxed text-[#B7BAC3] pt-0.5">
                  {card.help}
                </p>
              ) : (
                card.visual
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Row: Unified Head-to-Head Match Stats + Match Momentum Wave */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left 7 cols: Single unified comparison panel with hairline dividers */}
        <div className="lg:col-span-7 kpi-deck-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px] font-medium text-[#8A8D96] pb-3 border-b border-white/[0.07]">
            <span className="text-white font-semibold tracking-wide">
              {clubShort}
            </span>
            <span>Match stats</span>
            <span className="tracking-wide">{oppShort}</span>
          </div>

          <div className="divide-y divide-white/[0.06] py-1">
            <DualSplitRow
              label="Possession"
              clubValue={`${clubPoss}%`}
              oppValue={`${oppPoss}%`}
              clubShare={(clubPoss / possTotal) * 100}
            />
            <DualSplitRow
              label="Shots (on target)"
              subtext={`${clubShotAcc}% accuracy`}
              clubValue={`${clubShots} (${clubSot})`}
              oppValue={`${oppShots} (${oppSot})`}
              clubShare={(clubShots / shotsTotal) * 100}
            />
            <DualSplitRow
              label="Corners"
              clubValue={clubCorners}
              oppValue={oppCorners}
              clubShare={(clubCorners / cornersTotal) * 100}
            />
          </div>

          <button
            type="button"
            onClick={onOpenStandings}
            className="mt-2 pt-3 border-t border-white/[0.07] flex items-center justify-between gap-3 text-left group cursor-pointer w-full"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Trophy className="w-3.5 h-3.5 text-[#D2F865] shrink-0" strokeWidth={1.9} />
              <span className="text-xs font-medium text-[#D4D6DC] group-hover:text-white transition-colors truncate">
                {clubShort} league standing
              </span>
            </div>
            <span className="flex items-center gap-1.5 text-xs font-medium text-white tabular-nums shrink-0">
              <span className="font-display text-sm font-semibold">
                {selectedRank ? `#${selectedRank}` : "Table"}
              </span>
              {selectedPts !== undefined && selectedPts !== null ? (
                <span className="text-[#8A8D96] font-normal">
                  {selectedPts} pts
                </span>
              ) : null}
              <ArrowUpRight className="w-3.5 h-3.5 text-[#8A8D96] group-hover:text-[#D2F865] transition-colors" />
            </span>
          </button>
        </div>

        {/* Right 5 cols: Interactive Match Momentum Wave */}
        <div className="lg:col-span-5 kpi-deck-card p-4 sm:p-5 flex flex-col justify-between min-h-[200px] overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-medium text-white">
                Match momentum
              </h3>
              <p className="text-[11px] text-[#7D808B] mt-0.5">
                {hasGoalMarker ? "Tap or hover curve · Coral dot = goal" : "Tap or hover curve for timeline"}
              </p>
            </div>
            <span className="text-xs font-mono text-[#D2F865] tabular-nums whitespace-nowrap shrink-0">
              {activeWavePoint
                ? `${activeWavePoint.min ?? "—"}' · ${activeWavePoint.event || momentumStatus}`
                : momentumStatus}
            </span>
          </div>

          <div className="relative w-full h-[108px] my-3">
            <svg
              role="img"
              aria-label={`Interactive match momentum curve for ${activeMatch?.title || clubShort}`}
              viewBox="0 0 220 84"
              preserveAspectRatio="none"
              className="w-full h-full overflow-visible"
              onMouseLeave={() => setActiveWaveIdx(null)}
            >
              <defs>
                <linearGradient id="limeMomentumFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#D2F865" stopOpacity="0.34" />
                  <stop offset="72%" stopColor="#D2F865" stopOpacity="0.06" />
                  <stop offset="100%" stopColor="#D2F865" stopOpacity="0" />
                </linearGradient>
              </defs>
              {/* Neutral 50% horizontal guide */}
              <line
                x1="4"
                y1="48"
                x2="216"
                y2="48"
                stroke="rgba(255,255,255,0.09)"
                strokeWidth="0.9"
                strokeDasharray="3,3"
              />
              {/* HT vertical reference line */}
              <line
                x1="110"
                y1="10"
                x2="110"
                y2="82"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="0.9"
                strokeDasharray="2.5,2.5"
              />
              {waveArea && <path d={waveArea} fill="url(#limeMomentumFill)" />}
              {wavePath && (
                <path
                  d={wavePath}
                  fill="none"
                  stroke="#D2F865"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              )}
              {mappedPts.map((p, idx) => {
                const isSelected = activeWavePoint === p;
                return (
                  <g
                    key={idx}
                    className="cursor-pointer"
                    onMouseEnter={() => setActiveWaveIdx(idx)}
                    onClick={() => setActiveWaveIdx(idx)}
                  >
                    <rect x={p.x - 16} y="0" width="32" height="84" fill="transparent" />
                    {(p.isGoal || isSelected) && (
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={p.isGoal ? "3.8" : "3"}
                        fill={p.isGoal ? "#F2858E" : "#FFFFFF"}
                        stroke="#141518"
                        strokeWidth="1.1"
                      />
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono text-[#7D808B] tabular-nums">
            <span>0&apos;</span>
            <span>45&apos; HT</span>
            <span>90&apos;</span>
          </div>
        </div>
      </div>

      {/* Why Momentum Shifted — Plain-English Inflection Callouts */}
      {momentumShifts.length > 0 && (
        <div className="kpi-deck-card p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2.5 border-b border-white/[0.06]">
            <h3 className="text-[13px] font-medium text-white">
              Why momentum shifted
            </h3>
            <span className="text-[11px] text-[#7D808B]">
              {isLive || !isMatchday
                ? "Select a swing to highlight it on the curve"
                : "Projected turning points · Select to inspect"}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:divide-x md:divide-white/[0.06]">
            {momentumShifts.map((shift, idx) => {
              const isSelected = activeWaveIdx === shift.index;
              const deltaColor =
                shift.kind === "goal" || shift.direction === "up"
                  ? "text-[#D2F865]"
                  : "text-[#F2858E]";
              return (
                <button
                  key={`${shift.minLabel}-${idx}`}
                  type="button"
                  onClick={() => setActiveWaveIdx(shift.index)}
                  className={`text-left space-y-1 transition-colors cursor-pointer ${
                    idx > 0 ? "md:pl-4" : ""
                  } ${isSelected ? "opacity-100" : "opacity-85 hover:opacity-100"}`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={`font-mono text-xs font-semibold tabular-nums ${deltaColor}`}>
                      {shift.minLabel}
                    </span>
                    <span className={`font-mono text-[11px] tabular-nums ${deltaColor}`}>
                      {shift.delta >= 0 ? `+${shift.delta}` : shift.delta} pts
                    </span>
                  </div>
                  <p className="text-xs font-medium text-white leading-snug">
                    {shift.title}
                  </p>
                  <p className="text-[11px] text-[#8A8D96] leading-relaxed">
                    {shift.reason}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Browser-local Conditional Tactical Watch Alerts */}
      <TacticalWatchAlerts
        clubId={String(selectedClub?.id || activeMatch?.teamId || "364")}
        clubShort={clubShort}
        context={watchContext}
      />
    </section>
  );
}
