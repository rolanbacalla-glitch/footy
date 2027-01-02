"use client";

import React, { useState, useMemo } from "react";
import { ArrowUpRight, Clock, Info, Trophy } from "lucide-react";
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
    selectedClub?.shortName || activeMatch?.clubShort || "CLB";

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

  const isLive = Boolean(activeMatch?.type === "LIVE" || activeMatch?.isLive);
  const isCompleted = activeMatch?.type === "RECENT";
  const isPreMatch = !isLive && !isCompleted;

  const liveStats = !isPreMatch ? activeMatch?.liveStats || null : null;
  const possession = Array.isArray(liveStats?.possession) ? liveStats.possession : null;
  const shots = Array.isArray(liveStats?.shots) ? liveStats.shots : null;
  const shotsOnTarget = Array.isArray(liveStats?.shotsOnTarget) ? liveStats.shotsOnTarget : null;
  const corners = Array.isArray(liveStats?.corners) ? liveStats.corners : null;
  const fouls = Array.isArray(liveStats?.fouls) ? liveStats.fouls : null;
  const saves = Array.isArray(liveStats?.saves) ? liveStats.saves : null;

  const clubPoss = possession ? Number(possession[clubIdx]) : null;
  const oppPoss = possession ? Number(possession[oppIdx]) : null;
  const possTotal = clubPoss !== null && oppPoss !== null ? Math.max(1, clubPoss + oppPoss) : 100;

  const clubShots = shots ? Number(shots[clubIdx]) : null;
  const oppShots = shots ? Number(shots[oppIdx]) : null;
  const clubSot = shotsOnTarget ? Number(shotsOnTarget[clubIdx]) : null;
  const oppSot = shotsOnTarget ? Number(shotsOnTarget[oppIdx]) : null;
  const shotsTotal = clubShots !== null && oppShots !== null ? Math.max(1, clubShots + oppShots) : 1;
  const clubShotAcc =
    clubShots !== null && clubShots > 0 && clubSot !== null
      ? Math.round((clubSot / clubShots) * 100)
      : null;

  const clubCorners = corners ? Number(corners[clubIdx]) : null;
  const oppCorners = corners ? Number(corners[oppIdx]) : null;
  const cornersTotal =
    clubCorners !== null && oppCorners !== null ? Math.max(1, clubCorners + oppCorners) : 1;

  const clubFouls = fouls ? Number(fouls[clubIdx]) : null;
  const oppFouls = fouls ? Number(fouls[oppIdx]) : null;
  const clubSaves = saves ? Number(saves[clubIdx]) : null;
  const oppSaves = saves ? Number(saves[oppIdx]) : null;

  const hasAnyStats = Boolean(
    possession || shots || shotsOnTarget || corners || fouls || saves
  );

  const selectedRank =
    liveFactData?.standings?.selected?.rank ??
    activeMatch?.standings?.selected?.rank;
  const selectedPts =
    liveFactData?.standings?.selected?.points ??
    activeMatch?.standings?.selected?.points;

  // Strictly real event-based momentum points (never fabricated pre-match)
  const momentumPoints =
    !isPreMatch && Array.isArray(activeMatch?.momentumPoints) && activeMatch.momentumPoints.length >= 2
      ? activeMatch.momentumPoints
      : [];

  const mappedPts = momentumPoints.map((p, idx) => {
    const x =
      momentumPoints.length > 1
        ? 6 + (idx / (momentumPoints.length - 1)) * 208
        : 110;
    const clamped = Math.max(8, Math.min(96, Number(p.val) || 50));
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
  const momentumStatus = isLive ? "Live flow" : "Full-time flow";

  const momentumShifts = useMemo(
    () => analyzeMomentumShifts(activeMatch, clubShort, oppShort),
    [activeMatch, clubShort, oppShort]
  );

  const watchContext = useMemo(
    () => ({
      isPreMatch,
      possession: !isPreMatch && clubPoss !== null ? clubPoss : undefined,
      shots: !isPreMatch && clubShots !== null ? clubShots : undefined,
      shotsOnTarget: !isPreMatch && clubSot !== null ? clubSot : undefined,
      corners: !isPreMatch && clubCorners !== null ? clubCorners : undefined,
      clubRank: typeof selectedRank === "number" ? selectedRank : Number(selectedRank) || undefined,
    }),
    [isPreMatch, clubPoss, clubShots, clubSot, clubCorners, selectedRank]
  );

  // Build KPI tiles strictly from real published match boxscore stats
  const kpiCards = useMemo(() => {
    if (isPreMatch || !hasAnyStats) return [];
    const cards = [];

    if (clubPoss !== null && oppPoss !== null) {
      const diff = clubPoss - oppPoss;
      cards.push({
        id: "possession",
        label: "Possession",
        value: `${clubPoss}%`,
        delta: `${diff >= 0 ? "+" : ""}${diff}% edge`,
        positive: diff >= 0,
        help: "Official share of ball possession recorded by the match feed.",
        visual: (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] tabular-nums">
              <span className="text-[#D4D6DC]">
                {clubShort} <strong className="font-semibold text-white">{clubPoss}%</strong>
              </span>
              <span className="text-[#8A8D96]">
                {oppShort} {oppPoss}%
              </span>
            </div>
            <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06] gap-[2px]">
              <div
                className={`h-full rounded-l-full ${diff >= 0 ? "bg-[#D2F865]" : "bg-[#D2F865]/65"}`}
                style={{ width: `${Math.max(6, Math.min(94, (clubPoss / possTotal) * 100))}%` }}
              />
              <div
                className={`h-full rounded-r-full ${diff >= 0 ? "bg-white/25" : "bg-[#F2858E]/75"}`}
                style={{ width: `${Math.max(6, Math.min(94, (oppPoss / possTotal) * 100))}%` }}
              />
            </div>
          </div>
        ),
      });
    }

    if (clubShots !== null && oppShots !== null) {
      const diff = clubShots - oppShots;
      cards.push({
        id: "shots",
        label: "Total Shots",
        value: `${clubShots}`,
        delta: `${diff >= 0 ? "+" : ""}${diff} vs ${oppShort}`,
        positive: diff >= 0,
        help: "Total goal attempts recorded for each side in this match.",
        visual: (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] tabular-nums">
              <span className="text-[#D4D6DC]">
                {clubShort} <strong className="font-semibold text-white">{clubShots}</strong>
              </span>
              <span className="text-[#8A8D96]">
                {oppShort} {oppShots}
              </span>
            </div>
            <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06] gap-[2px]">
              <div
                className={`h-full rounded-l-full ${diff >= 0 ? "bg-[#D2F865]" : "bg-[#D2F865]/65"}`}
                style={{ width: `${Math.max(6, Math.min(94, (clubShots / shotsTotal) * 100))}%` }}
              />
              <div
                className={`h-full rounded-r-full ${diff >= 0 ? "bg-white/25" : "bg-[#F2858E]/75"}`}
                style={{ width: `${Math.max(6, Math.min(94, (oppShots / shotsTotal) * 100))}%` }}
              />
            </div>
          </div>
        ),
      });
    }

    if (clubSot !== null && oppSot !== null) {
      const diff = clubSot - oppSot;
      const sotTotal = Math.max(1, clubSot + oppSot);
      cards.push({
        id: "sot",
        label: "Shots on Target",
        value: `${clubSot}`,
        delta: clubShotAcc !== null ? `${clubShotAcc}% accuracy` : `${diff >= 0 ? "+" : ""}${diff} net`,
        positive: diff >= 0,
        help: "Attempts testing the goalkeeper or resulting in a goal.",
        visual: (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] tabular-nums">
              <span className="text-[#D4D6DC]">
                {clubShort} <strong className="font-semibold text-white">{clubSot}</strong>
              </span>
              <span className="text-[#8A8D96]">
                {oppShort} {oppSot}
              </span>
            </div>
            <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06] gap-[2px]">
              <div
                className={`h-full rounded-l-full ${diff >= 0 ? "bg-[#D2F865]" : "bg-[#D2F865]/65"}`}
                style={{ width: `${Math.max(6, Math.min(94, (clubSot / sotTotal) * 100))}%` }}
              />
              <div
                className={`h-full rounded-r-full ${diff >= 0 ? "bg-white/25" : "bg-[#F2858E]/75"}`}
                style={{ width: `${Math.max(6, Math.min(94, (oppSot / sotTotal) * 100))}%` }}
              />
            </div>
          </div>
        ),
      });
    }

    if (clubCorners !== null && oppCorners !== null) {
      const diff = clubCorners - oppCorners;
      cards.push({
        id: "corners",
        label: "Corners Won",
        value: `${clubCorners}`,
        delta: `${diff >= 0 ? "+" : ""}${diff} vs ${oppShort}`,
        positive: diff >= 0,
        help: "Attacking corner kicks won during the match.",
        visual: (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] tabular-nums">
              <span className="text-[#D4D6DC]">
                {clubShort} <strong className="font-semibold text-white">{clubCorners}</strong>
              </span>
              <span className="text-[#8A8D96]">
                {oppShort} {oppCorners}
              </span>
            </div>
            <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06] gap-[2px]">
              <div
                className={`h-full rounded-l-full ${diff >= 0 ? "bg-[#D2F865]" : "bg-[#D2F865]/65"}`}
                style={{ width: `${Math.max(6, Math.min(94, (clubCorners / cornersTotal) * 100))}%` }}
              />
              <div
                className={`h-full rounded-r-full ${diff >= 0 ? "bg-white/25" : "bg-[#F2858E]/75"}`}
                style={{ width: `${Math.max(6, Math.min(94, (oppCorners / cornersTotal) * 100))}%` }}
              />
            </div>
          </div>
        ),
      });
    }

    return cards;
  }, [
    isPreMatch,
    hasAnyStats,
    clubPoss,
    oppPoss,
    possTotal,
    clubShots,
    oppShots,
    shotsTotal,
    clubSot,
    oppSot,
    clubShotAcc,
    clubCorners,
    oppCorners,
    cornersTotal,
    clubShort,
    oppShort,
  ]);

  // ── Pre-Match State: Never display placeholder KPIs, fake splits, or fake momentum shifts ──
  if (isPreMatch) {
    return (
      <section aria-label="Pre-match telemetry status" className="space-y-4">
        <div className="pt-4 border-t border-white/[0.08] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <Clock className="w-4 h-4 text-[#D2F865] shrink-0 mt-0.5" strokeWidth={1.9} />
              <div className="min-w-0 space-y-1">
                <h3 className="text-sm font-semibold text-white">
                  Live match telemetry will go live once the game starts
                </h3>
                <p className="text-xs text-[#8A8D96] leading-relaxed max-w-2xl">
                  Possession, shots, shots on target, corners, match momentum, and turning-point breakdowns populate automatically from the official live match feed after kick-off
                  {activeMatch?.date ? ` (${activeMatch.date})` : ""}. No placeholder figures are shown before play begins.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenStandings}
              className="inline-flex items-center gap-2 text-xs font-medium text-[#D4D6DC] hover:text-white transition-colors cursor-pointer shrink-0 self-start sm:self-center"
            >
              <Trophy className="w-3.5 h-3.5 text-[#D2F865] shrink-0" strokeWidth={1.9} />
              <span className="tabular-nums">
                {clubShort}{" "}
                <strong className="font-display font-semibold text-white">
                  {selectedRank ? `#${selectedRank}` : "Table"}
                </strong>
                {selectedPts !== undefined && selectedPts !== null ? ` · ${selectedPts} pts` : ""}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#8A8D96]" />
            </button>
          </div>
        </div>

        <TacticalWatchAlerts
          clubId={String(selectedClub?.id || activeMatch?.teamId || "364")}
          clubShort={clubShort}
          context={watchContext}
        />
      </section>
    );
  }

  return (
    <section aria-label="Match performance indicators" className="space-y-4">
      {/* Top Row: Real Match KPI Tiles */}
      {kpiCards.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {kpiCards.map((card) => {
            const isInfoOpen = openInfoId === card.id;
            return (
              <div
                key={card.id}
                className="kpi-deck-card p-4 sm:p-5 flex flex-col justify-between gap-4 min-h-[148px]"
              >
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
      )}

      {/* Bottom Row: Head-to-Head Match Stats + Match Momentum Wave */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 kpi-deck-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px] font-medium text-[#8A8D96] pb-3 border-b border-white/[0.07]">
            <span className="text-white font-semibold tracking-wide">
              {clubShort}
            </span>
            <span>Match stats</span>
            <span className="tracking-wide">{oppShort}</span>
          </div>

          {hasAnyStats ? (
            <div className="divide-y divide-white/[0.06] py-1">
              {clubPoss !== null && oppPoss !== null && (
                <DualSplitRow
                  label="Possession"
                  clubValue={`${clubPoss}%`}
                  oppValue={`${oppPoss}%`}
                  clubShare={(clubPoss / possTotal) * 100}
                />
              )}
              {clubShots !== null && oppShots !== null && (
                <DualSplitRow
                  label="Shots (on target)"
                  subtext={clubShotAcc !== null ? `${clubShotAcc}% accuracy` : null}
                  clubValue={clubSot !== null ? `${clubShots} (${clubSot})` : `${clubShots}`}
                  oppValue={oppSot !== null ? `${oppShots} (${oppSot})` : `${oppShots}`}
                  clubShare={(clubShots / shotsTotal) * 100}
                />
              )}
              {clubCorners !== null && oppCorners !== null && (
                <DualSplitRow
                  label="Corners"
                  clubValue={clubCorners}
                  oppValue={oppCorners}
                  clubShare={(clubCorners / cornersTotal) * 100}
                />
              )}
              {clubFouls !== null && oppFouls !== null && (
                <DualSplitRow
                  label="Fouls committed"
                  clubValue={clubFouls}
                  oppValue={oppFouls}
                  clubShare={(clubFouls / Math.max(1, clubFouls + oppFouls)) * 100}
                />
              )}
              {clubSaves !== null && oppSaves !== null && (
                <DualSplitRow
                  label="Goalkeeper saves"
                  clubValue={clubSaves}
                  oppValue={oppSaves}
                  clubShare={(clubSaves / Math.max(1, clubSaves + oppSaves)) * 100}
                />
              )}
            </div>
          ) : (
            <div className="py-6 text-xs text-[#8A8D96]">
              {activeMatch?.isLoadingContext
                ? "Syncing live match statistics from the official feed..."
                : "Detailed boxscore statistics have not been published by the match feed yet."}
            </div>
          )}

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

        {/* Right 5 cols: Event-Driven Match Momentum Wave (real match events only) */}
        <div className="lg:col-span-5 kpi-deck-card p-4 sm:p-5 flex flex-col justify-between min-h-[200px] overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-medium text-white">
                Match momentum
              </h3>
              <p className="text-[11px] text-[#7D808B] mt-0.5">
                {mappedPts.length >= 2
                  ? hasGoalMarker
                    ? "Derived from recorded match events · Coral dot = goal"
                    : "Tap or hover curve for event timeline"
                  : isLive
                  ? "Updates automatically as goals or key incidents occur"
                  : "Recorded event timeline"}
              </p>
            </div>
            {mappedPts.length >= 2 && (
              <span className="text-xs font-mono text-[#D2F865] tabular-nums whitespace-nowrap shrink-0">
                {activeWavePoint
                  ? `${activeWavePoint.min ?? "—"}' · ${activeWavePoint.event || momentumStatus}`
                  : momentumStatus}
              </span>
            )}
          </div>

          {mappedPts.length >= 2 ? (
            <>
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
                  <line
                    x1="4"
                    y1="48"
                    x2="216"
                    y2="48"
                    stroke="rgba(255,255,255,0.09)"
                    strokeWidth="0.9"
                    strokeDasharray="3,3"
                  />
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
            </>
          ) : (
            <div className="my-auto py-6 text-xs text-[#8A8D96] leading-relaxed">
              {isLive
                ? "No goals or major turning-point incidents recorded yet. The momentum curve will build live as events happen."
                : "No major scoring or card turning points were recorded in the public match feed for this fixture."}
            </div>
          )}
        </div>
      </div>

      {/* Why Momentum Shifted — Strictly Real Match Events */}
      {momentumShifts.length > 0 && (
        <div className="pt-4 border-t border-white/[0.08] space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1">
            <h3 className="text-[13px] font-medium text-white">
              Why momentum shifted
            </h3>
            <span className="text-[11px] text-[#7D808B]">
              Select a recorded turning point to highlight it on the curve
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:divide-x md:divide-white/[0.06]">
            {momentumShifts.map((shift, idx) => {
              const isSelected = activeWaveIdx === shift.index;
              const deltaColor =
                shift.direction === "up" ? "text-[#D2F865]" : "text-[#F2858E]";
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

      {/* Browser-local Conditional Match Watch Alerts */}
      <TacticalWatchAlerts
        clubId={String(selectedClub?.id || activeMatch?.teamId || "364")}
        clubShort={clubShort}
        context={watchContext}
      />
    </section>
  );
}
