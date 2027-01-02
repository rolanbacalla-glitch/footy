"use client";

import React, { useEffect, useState, useMemo } from "react";
import {
  X,
  Zap,
  HeartPulse,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { computeTransparentRating } from "../../lib/tacticalInsights";
import { getCurrentSeasonLabel } from "../../lib/season";

export default function PlayerDossierDrawer({ player, selectedClub, isOpen, onClose }) {
  const [liveDataState, setLiveDataState] = useState({ requestKey: null, data: null });
  const clubId = String(selectedClub?.id || "364");
  const requestKey = player?.id ? `${clubId}:${String(player.id)}` : null;
  const isLoading = Boolean(isOpen && requestKey && liveDataState.requestKey !== requestKey);
  const liveData =
    requestKey && liveDataState.requestKey === requestKey
      ? liveDataState.data
      : null;
  const [isClosing, setIsClosing] = useState(false);
  const [showRatingBreakdown, setShowRatingBreakdown] = useState(true);
  const clubName = selectedClub?.name || "Premier League Club";
  const managerName = selectedClub?.manager || "Head Coach";
  const tacticalStyle = selectedClub?.tacticalStyle || "Premier League tactical setup";
  const formation = selectedClub?.formation || "4-2-3-1";

  const transparentRating = useMemo(
    () => (player ? computeTransparentRating(player, liveData) : null),
    [player, liveData]
  );

  const handleClose = React.useCallback(() => {
    setIsClosing(true);
    setTimeout(() => {
      setIsClosing(false);
      onClose();
    }, 220);
  }, [onClose]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") handleClose();
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleClose]);

  // Fetch live seasonal telemetry from ESPN Athlete API + Official FPL
  useEffect(() => {
    if (!isOpen || !player?.id) return;
    let cancelled = false;
    const activeKey = `${clubId}:${String(player.id)}`;
    const params = new URLSearchParams({
      playerId: String(player.id),
      teamId: clubId,
    });
    if (player.name) {
      params.set("playerName", String(player.name).slice(0, 64));
    }

    fetch(`/api/player-stats?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) {
          setLiveDataState({ requestKey: activeKey, data: data || { isLive: false } });
        }
      })
      .catch((err) => {
        console.error("Failed to load live athlete telemetry:", err);
        if (!cancelled) {
          setLiveDataState({ requestKey: activeKey, data: { isLive: false } });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, player?.id, player?.name, clubId]);

  if (!isOpen || !player) return null;

  const hasLiveStats = Boolean(liveData?.isLive);
  const displayMinutes =
    hasLiveStats && typeof liveData.seasonMinutes === "number"
      ? liveData.seasonMinutes
      : null;
  const displayStarts =
    hasLiveStats && typeof liveData.seasonStarts === "number"
      ? liveData.seasonStarts
      : null;
  const displayYellows =
    hasLiveStats && typeof liveData.seasonYellows === "number"
      ? liveData.seasonYellows
      : null;
  const displayReds =
    hasLiveStats && typeof liveData.seasonReds === "number"
      ? liveData.seasonReds
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Player Dossier: ${player.name}`}
      className={`fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${
        isClosing ? "opacity-0" : "opacity-100"
      }`}
      onClick={handleClose}
    >
      <div
        className={`relative w-full max-w-md h-full bg-[#111216]/95 backdrop-blur-2xl border-l border-white/[0.08] shadow-2xl overflow-y-auto p-6 flex flex-col justify-between ${
          isClosing ? "animate-slide-out-right" : "animate-slide-in-right"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <div className="flex items-center justify-between pb-4 border-b border-white/[0.07]">
            <span className="text-xs font-medium text-[#8A8D96]">
              Player Dossier · {liveData?.seasonLabel || getCurrentSeasonLabel()} Season
            </span>
            <button
              type="button"
              onClick={handleClose}
              className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-[#8A8D96] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Close dossier"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div>
            <div className="mt-4 flex items-start justify-between gap-3">
              <div>
                <div className="flex items-baseline gap-2">
                  {player.number !== undefined && player.number !== null && (
                    <span className="font-mono text-lg font-semibold text-[#D2F865] tabular-nums">
                      #{player.number}
                    </span>
                  )}
                  <h3 className="font-display text-lg font-semibold text-white tracking-tight">
                    {player.name}
                  </h3>
                </div>
                <p className="text-xs text-[#8A8D96] mt-0.5">
                  {clubName}
                  {player.pos ? (
                    <>
                      {" "}
                      · <span className="text-[#D4D6DC]">{player.pos}</span>
                    </>
                  ) : null}
                </p>
              </div>

              {liveData?.fpl?.availability && (
                <div className="text-right shrink-0">
                  <span className="text-[11px] text-[#8A8D96] block">Availability</span>
                  <div className="flex items-center justify-end gap-1 mt-0.5">
                    <HeartPulse
                      className={`w-3.5 h-3.5 ${
                        liveData.fpl.availability.status === "out" ||
                        liveData.fpl.availability.status === "booking"
                          ? "text-[#F26E7C]"
                          : liveData.fpl.availability.status === "doubt"
                          ? "text-[#F4BA5B]"
                          : "text-[#D2F865]"
                      }`}
                    />
                    <span className="font-mono font-semibold text-sm text-white tabular-nums">
                      {typeof liveData.fpl.availability.chanceOfPlaying === "number"
                        ? `${liveData.fpl.availability.chanceOfPlaying}%`
                        : liveData.fpl.availability.label || "Available"}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {liveData?.fpl?.availability?.news && (
              <div
                className={`mt-3 px-3 py-2 rounded-lg border text-xs leading-snug ${
                  liveData.fpl.availability.status === "out" ||
                  liveData.fpl.availability.status === "booking"
                    ? "bg-[#F26E7C]/10 border-[#F26E7C]/30 text-[#FFB8C0]"
                    : "bg-[#F4BA5B]/10 border-[#F4BA5B]/30 text-[#FCE1A6]"
                }`}
              >
                <span className="font-medium">Team news (FPL): </span>
                {liveData.fpl.availability.news}
              </div>
            )}

            <div className="mt-5 pt-4 border-t border-white/[0.07]">
              <div className="flex items-center gap-2 text-xs font-medium text-white">
                <Zap className="w-3.5 h-3.5 text-[#D2F865]" />
                <span>Club Tactical System</span>
              </div>
              <p className="text-xs text-[#B7BAC3] mt-1.5 leading-relaxed">
                {managerName} · {formation} — {tacticalStyle}.
              </p>
            </div>

            {isLoading ? (
              <div className="mt-5 pt-4 border-t border-white/[0.07] space-y-3 animate-pulse">
                <div className="h-3.5 w-40 rounded bg-white/[0.08]" />
                <div className="grid grid-cols-4 gap-2">
                  {[0, 1, 2, 3].map((idx) => (
                    <div key={idx} className="h-12 rounded-lg bg-white/[0.05]" />
                  ))}
                </div>
                <div className="h-3 w-52 rounded bg-white/[0.06]" />
                <div className="h-3 w-44 rounded bg-white/[0.05]" />
              </div>
            ) : (
              <>
                {transparentRating && (
                  <div className="mt-5 pt-4 border-t border-white/[0.07]">
                    <button
                      type="button"
                      onClick={() => setShowRatingBreakdown((prev) => !prev)}
                      aria-expanded={showRatingBreakdown}
                      className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div>
                        <span className="text-xs font-medium text-white block">
                          Transparent Rating Breakdown
                        </span>
                        <span className="text-[11px] text-[#8A8D96] block mt-0.5">
                          {transparentRating.sourceLabel}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-lg font-semibold text-[#D2F865] tabular-nums">
                          {transparentRating.score.toFixed(1)}
                        </span>
                        {showRatingBreakdown ? (
                          <ChevronUp className="w-3.5 h-3.5 text-[#8A8D96]" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-[#8A8D96]" />
                        )}
                      </div>
                    </button>

                    {showRatingBreakdown && (
                      <div className="mt-3 divide-y divide-white/[0.05] text-xs">
                        <div className="py-1.5 flex items-center justify-between text-[#8A8D96]">
                          <span>Baseline score</span>
                          <span className="font-mono tabular-nums text-white/80">
                            {transparentRating.base.toFixed(2)}
                          </span>
                        </div>
                        {transparentRating.factors.map((f) => (
                          <div key={f.label} className="py-1.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[#D4D6DC]">{f.label}</span>
                              {f.detail && (
                                <span className="text-[11px] text-[#7D808B] ml-1.5 tabular-nums">
                                  ({f.detail})
                                </span>
                              )}
                            </div>
                            <span
                              className={`font-mono font-medium tabular-nums shrink-0 ${
                                f.delta > 0
                                  ? "text-[#A7E87A]"
                                  : f.delta < 0
                                  ? "text-[#F2858E]"
                                  : "text-[#8A8D96]"
                              }`}
                            >
                              {f.delta > 0 ? `+${f.delta.toFixed(2)}` : f.delta.toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {hasLiveStats ? (
                  (() => {
                    const totalStarts = Number(liveData.seasonStarts || 0);
                    const totalGA =
                      Number(liveData.seasonGoals || 0) + Number(liveData.seasonAssists || 0);
                    const gaPerStart =
                      typeof liveData.gaPerStart === "number"
                        ? liveData.gaPerStart.toFixed(2)
                        : totalStarts > 0
                        ? (totalGA / totalStarts).toFixed(2)
                        : null;
                    const isGk =
                      String(player.pos || "").toUpperCase().startsWith("G") ||
                      (Number(liveData.seasonSaves || 0) > 0 &&
                        Number(liveData.seasonShots || 0) === 0);
                    const hasSoT =
                      typeof liveData.seasonShotsOnTarget === "number" &&
                      Number(liveData.seasonShots || 0) > 0;
                    const hasFouls =
                      Number(liveData.foulsCommitted || 0) > 0 ||
                      Number(liveData.foulsSuffered || 0) > 0;
                    const hasOffsides = Number(liveData.offsides || 0) > 0;

                    return (
                      <div className="mt-5 pt-4 border-t border-white/[0.07]">
                        <div className="flex items-center justify-between mb-2.5">
                          <span className="text-xs font-medium text-white">
                            {liveData.seasonLabel || getCurrentSeasonLabel()} Season Output
                          </span>
                          <span className="text-[11px] font-mono text-[#D2F865] tabular-nums">
                            {isGk
                              ? "Goalkeeper · Live"
                              : gaPerStart
                              ? `${gaPerStart} G+A/S · Live`
                              : "Live feed"}
                          </span>
                        </div>

                        {isGk ? (
                          <div className="grid grid-cols-4 divide-x divide-white/[0.06] text-center pb-3 border-b border-white/[0.06]">
                            <div className="px-1">
                              <span className="text-[10px] text-[#8A8D96] block">Starts</span>
                              <span className="font-mono text-sm font-semibold text-white tabular-nums mt-0.5 block">
                                {liveData.seasonStarts ?? 0}
                              </span>
                            </div>
                            <div className="px-1">
                              <span className="text-[10px] text-[#8A8D96] block">Saves</span>
                              <span className="font-mono text-sm font-semibold text-[#D2F865] tabular-nums mt-0.5 block">
                                {liveData.seasonSaves ?? 0}
                              </span>
                            </div>
                            <div className="px-1">
                              <span className="text-[10px] text-[#8A8D96] block">Clean Sh.</span>
                              <span className="font-mono text-sm font-semibold text-white tabular-nums mt-0.5 block">
                                {liveData.cleanSheets ?? 0}
                              </span>
                            </div>
                            <div className="px-1">
                              <span className="text-[10px] text-[#8A8D96] block">Conceded</span>
                              <span className="font-mono text-sm font-semibold text-white tabular-nums mt-0.5 block">
                                {liveData.goalsConceded ?? 0}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="grid grid-cols-4 divide-x divide-white/[0.06] text-center pb-3 border-b border-white/[0.06]">
                              <div className="px-1">
                                <span className="text-[10px] text-[#8A8D96] block">Starts</span>
                                <span className="font-mono text-sm font-semibold text-white tabular-nums mt-0.5 block">
                                  {liveData.seasonStarts ?? 0}
                                </span>
                              </div>
                              <div className="px-1">
                                <span className="text-[10px] text-[#8A8D96] block">Goals</span>
                                <span className="font-mono text-sm font-semibold text-[#D2F865] tabular-nums mt-0.5 block">
                                  {liveData.seasonGoals ?? 0}
                                </span>
                              </div>
                              <div className="px-1">
                                <span className="text-[10px] text-[#8A8D96] block">Assists</span>
                                <span className="font-mono text-sm font-semibold text-white tabular-nums mt-0.5 block">
                                  {liveData.seasonAssists ?? 0}
                                </span>
                              </div>
                              <div className="px-1">
                                <span className="text-[10px] text-[#8A8D96] block">Shots</span>
                                <span className="font-mono text-sm font-semibold text-white tabular-nums mt-0.5 block">
                                  {liveData.seasonShots ?? 0}
                                </span>
                              </div>
                            </div>

                            {(hasSoT || hasFouls || hasOffsides) && (
                              <div className="grid grid-cols-3 divide-x divide-white/[0.06] text-center py-2.5 border-b border-white/[0.06] text-[11px]">
                                <div className="px-1">
                                  <span className="text-[10px] text-[#8A8D96] block">On Target</span>
                                  <span className="font-mono text-xs text-white tabular-nums mt-0.5 block">
                                    {liveData.seasonShotsOnTarget ?? 0}
                                    {typeof liveData.shotsOnTargetPct === "number"
                                      ? ` (${liveData.shotsOnTargetPct}%)`
                                      : ""}
                                  </span>
                                </div>
                                <div className="px-1">
                                  <span className="text-[10px] text-[#8A8D96] block">Fouls C / W</span>
                                  <span className="font-mono text-xs text-white tabular-nums mt-0.5 block">
                                    {liveData.foulsCommitted ?? 0} / {liveData.foulsSuffered ?? 0}
                                  </span>
                                </div>
                                <div className="px-1">
                                  <span className="text-[10px] text-[#8A8D96] block">
                                    {typeof liveData.shotsPerStart === "number"
                                      ? "Shots / Start"
                                      : "Offsides"}
                                  </span>
                                  <span className="font-mono text-xs text-white tabular-nums mt-0.5 block">
                                    {typeof liveData.shotsPerStart === "number"
                                      ? liveData.shotsPerStart.toFixed(2)
                                      : liveData.offsides ?? 0}
                                  </span>
                                </div>
                              </div>
                            )}
                          </>
                        )}

                        {liveData.fpl && (
                          <div className="py-2.5 border-b border-white/[0.06]">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-[10px] font-medium text-[#8A8D96]">
                                Premier League Expected Output
                              </span>
                              <span className="text-[10px] font-mono text-[#6F727C]">
                                FPL Official ·{" "}
                                {Number(liveData.fpl.plMinutes || 0).toLocaleString("en-GB")} mins
                              </span>
                            </div>
                            <div className="grid grid-cols-4 divide-x divide-white/[0.06] text-center">
                              {isGk ? (
                                <>
                                  <div className="px-1">
                                    <span className="text-[10px] text-[#8A8D96] block">xGC</span>
                                    <span className="font-mono text-xs text-white tabular-nums mt-0.5 block">
                                      {liveData.fpl.plXgc ?? "—"}
                                    </span>
                                  </div>
                                  <div className="px-1">
                                    <span className="text-[10px] text-[#8A8D96] block">Saves</span>
                                    <span className="font-mono text-xs text-[#D2F865] tabular-nums mt-0.5 block">
                                      {liveData.fpl.plSaves ?? 0}
                                    </span>
                                  </div>
                                  <div className="px-1">
                                    <span className="text-[10px] text-[#8A8D96] block">Form</span>
                                    <span className="font-mono text-xs text-white tabular-nums mt-0.5 block">
                                      {liveData.fpl.plForm ?? "—"}
                                    </span>
                                  </div>
                                  <div className="px-1">
                                    <span className="text-[10px] text-[#8A8D96] block">Pts</span>
                                    <span className="font-mono text-xs text-white tabular-nums mt-0.5 block">
                                      {liveData.fpl.plPoints ?? 0}
                                    </span>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div className="px-1">
                                    <span className="text-[10px] text-[#8A8D96] block">xG</span>
                                    <span className="font-mono text-xs text-[#D2F865] tabular-nums mt-0.5 block">
                                      {liveData.fpl.plXg ?? "—"}
                                    </span>
                                  </div>
                                  <div className="px-1">
                                    <span className="text-[10px] text-[#8A8D96] block">xA</span>
                                    <span className="font-mono text-xs text-white tabular-nums mt-0.5 block">
                                      {liveData.fpl.plXa ?? "—"}
                                    </span>
                                  </div>
                                  <div className="px-1">
                                    <span className="text-[10px] text-[#8A8D96] block">xGI</span>
                                    <span className="font-mono text-xs text-white tabular-nums mt-0.5 block">
                                      {liveData.fpl.plXgi ?? "—"}
                                    </span>
                                  </div>
                                  <div className="px-1">
                                    <span className="text-[10px] text-[#8A8D96] block">Form</span>
                                    <span className="font-mono text-xs text-white tabular-nums mt-0.5 block">
                                      {liveData.fpl.plForm ?? "—"}
                                    </span>
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                        )}

                        {liveData.competitions?.length > 0 && (
                          <div className="mt-2.5 divide-y divide-white/[0.05]">
                            {liveData.competitions.map((comp) => {
                              const sharePct =
                                totalStarts > 0
                                  ? Math.round((Number(comp.starts || 0) / totalStarts) * 100)
                                  : 0;
                              return (
                                <div key={comp.competition} className="py-2 space-y-1">
                                  <div className="flex items-center justify-between gap-2 text-[11px]">
                                    <span className="text-[#D4D6DC] truncate">
                                      {comp.competition}
                                    </span>
                                    <span className="font-mono text-[#8A8D96] tabular-nums shrink-0">
                                      {isGk
                                        ? `${comp.starts}S · ${comp.saves ?? 0}Sv · ${comp.cleanSheets ?? 0}CS`
                                        : `${comp.starts}S · ${comp.goals}G · ${comp.assists}A${
                                            comp.shotsOnTarget > 0
                                              ? ` · ${comp.shotsOnTarget}/${comp.shots}SoT`
                                              : comp.shots > 0
                                              ? ` · ${comp.shots}Sh`
                                              : ""
                                          }`}
                                      {comp.yellows > 0 ? ` · ${comp.yellows}YC` : ""}
                                      {comp.reds > 0 ? ` · ${comp.reds}RC` : ""}
                                    </span>
                                  </div>
                                  {totalStarts > 0 && (
                                    <div className="h-1 w-full rounded-full bg-white/[0.05] overflow-hidden">
                                      <div
                                        className="h-full rounded-full bg-[#8BA3F5]/75"
                                        style={{
                                          width: `${Math.min(100, Math.max(4, sharePct))}%`,
                                        }}
                                      />
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()
                ) : (
                  <div className="mt-5 pt-4 border-t border-white/[0.07] space-y-1">
                    <p className="text-xs font-medium text-white">
                      No seasonal match statistics published yet
                    </p>
                    <p className="text-xs text-[#8A8D96] leading-relaxed">
                      Live seasonal statistics will appear here once ESPN or Official FPL publishes
                      recorded appearances for {player.name}.
                    </p>
                  </div>
                )}

                {hasLiveStats && (
                  <div className="mt-5 pt-4 border-t border-white/[0.07] grid grid-cols-3 divide-x divide-white/[0.06] text-center">
                    <div className="px-2">
                      <span className="text-[10px] text-[#8A8D96] block">
                        {liveData.seasonMinutesSource === "fpl"
                          ? "PL Minutes (FPL)"
                          : "Minutes"}
                      </span>
                      <span className="font-mono font-semibold text-xs text-white mt-0.5 block tabular-nums">
                        {displayMinutes !== null
                          ? `${displayMinutes.toLocaleString("en-GB")}'`
                          : "—"}
                      </span>
                    </div>
                    <div className="px-2">
                      <span className="text-[10px] text-[#8A8D96] block">Starts</span>
                      <span className="font-mono font-semibold text-xs text-[#D2F865] mt-0.5 block tabular-nums">
                        {displayStarts !== null ? displayStarts : "—"}
                      </span>
                    </div>
                    <div className="px-2">
                      <span className="text-[10px] text-[#8A8D96] block">Discipline</span>
                      <span className="font-mono font-semibold text-xs text-white mt-0.5 block tabular-nums">
                        {displayYellows !== null
                          ? `${displayYellows} YC${
                              displayReds && displayReds > 0 ? ` · ${displayReds} RC` : ""
                            }`
                          : "—"}
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="pt-4 border-t border-white/[0.07] mt-6">
          <button
            type="button"
            onClick={handleClose}
            className="w-full py-2.5 rounded-full bg-white/[0.07] hover:bg-white/[0.12] text-white text-xs font-medium transition-colors cursor-pointer"
          >
            Return to Pitch Canvas
          </button>
        </div>
      </div>
    </div>
  );
}
