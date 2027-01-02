"use client";

import React from "react";
import { Clock, Radar } from "lucide-react";
import { getTeamManagerInfo } from "../../data/premierLeagueManagers";

export default function TacticalRadarCard({ activeMatch, selectedClub }) {
  const club =
    selectedClub ||
    getTeamManagerInfo(activeMatch?.teamId || "364") ||
    getTeamManagerInfo("364");
  const isLive = Boolean(activeMatch?.type === "LIVE" || activeMatch?.isLive);
  const isCompleted = activeMatch?.type === "RECENT";
  const opponentName = activeMatch?.opponent || activeMatch?.awayTeam || "Opponent";
  const liveStats = activeMatch?.liveStats || null;

  // Never show fabricated pressing/speed/set-piece figures before kick-off or when live stats are unavailable
  if ((!isLive && !isCompleted) || !liveStats) {
    return (
      <div className="pt-4 border-t border-white/[0.07] flex items-start gap-3">
        <Clock className="w-4 h-4 text-[#D2F865] shrink-0 mt-0.5" />
        <div className="min-w-0">
          <h3 className="text-xs font-semibold text-white">
            Match Comparison · {club.shortName} vs {opponentName}
          </h3>
          <p className="text-xs text-[#8A8D96] mt-1 leading-relaxed">
            Head-to-head match statistics (possession, shots, shots on target, corners, and saves) will go live once the game starts.
          </p>
        </div>
      </div>
    );
  }

  const isClubHome =
    String(activeMatch?.homeTeam || "").toLowerCase() === club.name.toLowerCase();
  const pickPair = (pair) => {
    if (!Array.isArray(pair) || pair.length < 2) return null;
    const clubVal = isClubHome ? pair[0] : pair[1];
    const oppVal = isClubHome ? pair[1] : pair[0];
    if (typeof clubVal !== "number" || typeof oppVal !== "number") return null;
    return { clubVal, oppVal };
  };

  const rows = [
    { label: "Possession", pair: pickPair(liveStats.possession), suffix: "%" },
    { label: "Total Shots", pair: pickPair(liveStats.shots), suffix: "" },
    { label: "Shots on Target", pair: pickPair(liveStats.shotsOnTarget), suffix: "" },
    { label: "Corners Won", pair: pickPair(liveStats.corners), suffix: "" },
    { label: "Goalkeeper Saves", pair: pickPair(liveStats.saves), suffix: "" },
  ].filter((r) => r.pair !== null);

  if (rows.length === 0) return null;

  return (
    <div className="pt-4 border-t border-white/[0.07] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Radar className="w-3.5 h-3.5 text-[#D2F865]" />
          <span>Match Comparison</span>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium">
          <span className="flex items-center gap-1.5 text-white">
            <span className="w-2 h-2 rounded-full bg-[#D2F865]" />
            {club.shortName}
          </span>
          <span className="flex items-center gap-1.5 text-[#8A8D96]">
            <span className="w-2 h-2 rounded-full bg-white/35" />
            {opponentName}
          </span>
        </div>
      </div>

      <div className="space-y-2.5">
        {rows.map((row) => {
          const total = Math.max(1, row.pair.clubVal + row.pair.oppVal);
          const clubPct = Math.round((row.pair.clubVal / total) * 100);
          return (
            <div key={row.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="font-mono font-semibold text-[#D2F865]">
                  {row.pair.clubVal}
                  {row.suffix}
                </span>
                <span className="text-[11px] text-[#8A8D96]">{row.label}</span>
                <span className="font-mono font-semibold text-white/80">
                  {row.pair.oppVal}
                  {row.suffix}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden flex">
                <div
                  className="h-full bg-[#D2F865]"
                  style={{ width: `${clubPct}%` }}
                />
                <div
                  className="h-full bg-white/25"
                  style={{ width: `${100 - clubPct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
