"use client";

import React, { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import ClubBadge from "./ClubBadge";
import { getSeasonLabelForDate } from "../../lib/season";

export default function TimeMachineView({
  selectedClub,
  recentMatches = [],
  activeMatch,
  selectedArchiveMatchId = null,
  onSelectArchiveMatch = null,
  archiveMatchContext = null,
  archiveContextByKey = null,
  isLoadingContext = false,
  onOpenInMatchCentre = null,
}) {
  const clubName = selectedClub?.name || activeMatch?.clubName || "Club";
  const clubShort = selectedClub?.shortName || activeMatch?.clubShort || "CLB";

  const archiveMatches = React.useMemo(() => {
    const sortedRecent = [...(recentMatches || [])]
      .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
      .slice(0, 10);

    return sortedRecent.map((rm, idx) => {
      const hs = parseInt(rm.homeScore ?? "0", 10);
      const as = parseInt(rm.awayScore ?? "0", 10);
      const isHome = Boolean(rm.isHome);
      const selfGoals = isHome ? hs : as;
      const oppGoals = isHome ? as : hs;
      const outcome =
        selfGoals > oppGoals ? "W" : selfGoals < oppGoals ? "L" : "D";
      const compLabel = rm.competition || "Premier League";
      return {
        id: rm.id || `archive-${idx}`,
        isLiveEvent: String(rm.id || "").startsWith("espn-"),
        title: `${clubName} ${isHome ? "vs" : "at"} ${rm.opponent}`,
        opponent: rm.opponent,
        opponentId: rm.opponentId || null,
        opponentLogo: rm.opponentLogo || null,
        competition: compLabel,
        isHome,
        outcome,
        selfGoals,
        oppGoals,
        score: `${selfGoals} – ${oppGoals}`,
        date: new Date(rm.date).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "Europe/London",
        }),
        venue: rm.venue || selectedClub?.stadium || "Stadium",
        summary: `Official ${getSeasonLabelForDate(rm.date)} ${compLabel} fixture at ${
          rm.venue || selectedClub?.stadium || "the match venue"
        }.`,
      };
    });
  }, [recentMatches, clubName, selectedClub]);

  const [localSelectedMatchId, setLocalSelectedMatchId] = useState(null);
  const activeSelectedId = selectedArchiveMatchId || localSelectedMatchId;
  const handleSelectMatch = (id) => {
    setLocalSelectedMatchId(id);
    if (onSelectArchiveMatch) onSelectArchiveMatch(id);
  };

  const baseSelectedMatch =
    archiveMatches.find((m) => m.id === activeSelectedId) ||
    archiveMatches[0] ||
    null;

  const hasHydratedContext = Boolean(
    archiveMatchContext &&
      baseSelectedMatch &&
      archiveMatchContext.id === baseSelectedMatch.id
  );

  const selectedMatch = React.useMemo(() => {
    if (!baseSelectedMatch) return null;
    if (!hasHydratedContext || !archiveMatchContext) {
      return {
        ...baseSelectedMatch,
        hydrated: false,
        possessionSelf: null,
        possessionOpp: null,
        shotsSelf: null,
        shotsOpp: null,
        sotSelf: null,
        sotOpp: null,
        cornersSelf: null,
        cornersOpp: null,
        foulsSelf: null,
        foulsOpp: null,
        savesSelf: null,
        savesOpp: null,
        clubScorers: [],
        oppScorers: [],
        mvp: null,
        topPerformers: [],
      };
    }

    const isClubHome =
      baseSelectedMatch.isHome ??
      archiveMatchContext.homeTeam?.toLowerCase() === clubName.toLowerCase();

    const pickPair = (pair) => {
      if (!Array.isArray(pair) || pair.length < 2) return [null, null];
      const selfVal = isClubHome ? pair[0] : pair[1];
      const oppVal = isClubHome ? pair[1] : pair[0];
      return [
        typeof selfVal === "number" ? selfVal : null,
        typeof oppVal === "number" ? oppVal : null,
      ];
    };

    const [possessionSelf, possessionOpp] = pickPair(
      archiveMatchContext.liveStats?.possession
    );
    const [shotsSelf, shotsOpp] = pickPair(archiveMatchContext.liveStats?.shots);
    const [sotSelf, sotOpp] = pickPair(
      archiveMatchContext.liveStats?.shotsOnTarget
    );
    const [cornersSelf, cornersOpp] = pickPair(
      archiveMatchContext.liveStats?.corners
    );
    const [foulsSelf, foulsOpp] = pickPair(archiveMatchContext.liveStats?.fouls);
    const [savesSelf, savesOpp] = pickPair(archiveMatchContext.liveStats?.saves);

    const realTopPerformers = Array.isArray(archiveMatchContext.topPerformers)
      ? archiveMatchContext.topPerformers
      : [];
    const realScorers = isClubHome
      ? archiveMatchContext.homeScorers || []
      : archiveMatchContext.awayScorers || [];
    const oppScorers = isClubHome
      ? archiveMatchContext.awayScorers || []
      : archiveMatchContext.homeScorers || [];

    return {
      ...baseSelectedMatch,
      hydrated: true,
      possessionSelf,
      possessionOpp,
      shotsSelf,
      shotsOpp,
      sotSelf,
      sotOpp,
      cornersSelf,
      cornersOpp,
      foulsSelf,
      foulsOpp,
      savesSelf,
      savesOpp,
      clubScorers: realScorers,
      oppScorers,
      mvp: archiveMatchContext.mvp || realTopPerformers[0]?.name || null,
      topPerformers: realTopPerformers,
    };
  }, [baseSelectedMatch, hasHydratedContext, archiveMatchContext, clubName]);

  const getOutcomeStyles = (outcome) => {
    if (outcome === "L") {
      return {
        label: "LOSS",
        text: "text-[#F26E7C]",
        score: "text-[#F26E7C]",
      };
    }
    if (outcome === "D") {
      return {
        label: "DRAW",
        text: "text-[#F4BA5B]",
        score: "text-[#F4BA5B]",
      };
    }
    return {
      label: "WIN",
      text: "text-[#D2F865]",
      score: "text-[#D2F865]",
    };
  };

  if (!selectedMatch) {
    return (
      <div className="py-12 border-t border-b border-white/[0.06] text-center space-y-2">
        <p className="text-sm font-medium text-white">
          No recent completed matches found for {clubName}.
        </p>
        <p className="text-xs text-[#8A8D96]">
          Check back after the next full-time result or switch clubs to browse match archives.
        </p>
      </div>
    );
  }

  const selectedOutcomeStyle = getOutcomeStyles(selectedMatch.outcome || "W");
  const isFetchingSelected = isLoadingContext || !selectedMatch.hydrated;
  const hasAnyBoxStats =
    selectedMatch.possessionSelf !== null ||
    selectedMatch.shotsSelf !== null ||
    selectedMatch.cornersSelf !== null ||
    selectedMatch.foulsSelf !== null ||
    selectedMatch.savesSelf !== null;

  return (
    <div className="w-full grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left 8 Cols: Archive Selector & Breakdown */}
      <div className="xl:col-span-8 space-y-5 min-w-0">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {archiveMatches.map((match) => {
            const isSelected = selectedMatch.id === match.id;
            const style = getOutcomeStyles(match.outcome || "W");
            const canOpenInMatchCentre = Boolean(
              match.isLiveEvent && onOpenInMatchCentre
            );

            return (
              <div
                role="button"
                tabIndex={0}
                key={match.id}
                onClick={() => handleSelectMatch(match.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleSelectMatch(match.id);
                  }
                }}
                aria-pressed={isSelected}
                className={`text-left p-5 rounded-[24px] transition-all cursor-pointer flex flex-col justify-between border outline-none focus-visible:ring-2 focus-visible:ring-[#D2F865]/60 ${
                  isSelected
                    ? "glass-crimson-card ring-1 ring-[#D2F865]/30"
                    : "glass-card hover:border-white/15"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#8A8D96] mb-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono tabular-nums shrink-0">{match.date}</span>
                      {typeof match.isHome === "boolean" && (
                        <>
                          <span className="text-white/20" aria-hidden="true">·</span>
                          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-white/75 shrink-0">
                            {match.isHome ? "HOME" : "AWAY"}
                          </span>
                        </>
                      )}
                    </div>
                    <span className="truncate ml-1">{match.venue}</span>
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <ClubBadge
                        clubId={selectedClub?.id}
                        name={clubName}
                        shortName={clubShort}
                        primaryColor={selectedClub?.primaryColor}
                        secondaryColor={selectedClub?.secondaryColor}
                        size="sm"
                      />
                      <h3 className="font-display text-base font-semibold text-white tracking-tight truncate">
                        {match.title}
                      </h3>
                      <ClubBadge
                        clubId={match.opponentId}
                        name={match.opponent}
                        logoUrl={match.opponentLogo}
                        size="xs"
                      />
                    </div>
                    <span
                      className={`font-mono text-[10px] font-bold uppercase tracking-wider shrink-0 mt-1 ${style.text}`}
                    >
                      {style.label}
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2.5 mt-2">
                    <span className={`font-display text-2xl font-light tabular-nums ${style.score}`}>
                      {match.score}
                    </span>
                    <span className="text-xs text-[#8A8D96]">
                      {clubShort} {match.isHome === false ? "away at" : "vs"} {match.opponent}
                    </span>
                  </div>

                  <p className="text-xs text-[#B7BAC3] line-clamp-2 leading-relaxed mt-2.5">
                    {match.summary}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-mono tabular-nums min-w-0 truncate">
                    {isSelected ? (
                      <>
                        <span className="w-1.5 h-1.5 rounded-full bg-[#D2F865] shrink-0" />
                        <span className="text-[#D2F865] font-semibold">Viewing</span>
                      </>
                    ) : (() => {
                      const cachedMatch =
                        archiveContextByKey && selectedClub?.id
                          ? archiveContextByKey[`${selectedClub.id}:${match.id}`]
                          : null;
                      const cachedPoss = cachedMatch?.liveStats?.possession;
                      const possVal = Array.isArray(cachedPoss)
                        ? match.isHome
                          ? cachedPoss[0]
                          : cachedPoss[1]
                        : null;
                      return typeof possVal === "number" ? (
                        <span className="text-[#8A8D96]">
                          {clubShort} {possVal}% poss
                        </span>
                      ) : (
                        <span className="text-[#8A8D96] truncate">
                          {match.competition || "Premier League"}
                        </span>
                      );
                    })()}
                  </span>

                  {canOpenInMatchCentre ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenInMatchCentre(match.id);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 -mr-1.5 rounded-lg text-white/90 hover:text-[#D2F865] hover:bg-white/[0.06] font-medium transition-colors cursor-pointer"
                    >
                      Open in Match Centre
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#D2F865]" />
                    </button>
                  ) : (
                    <span className="text-[#8A8D96] font-medium">
                      {isSelected ? "Active" : "Select"}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Official Match Breakdown Card */}
        <div className="glass-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="font-display text-base font-semibold text-white">
                Match Breakdown · {selectedMatch.title}
              </h3>
              {isFetchingSelected && (
                <span className="text-[11px] text-[#8A8D96] animate-pulse">
                  Loading official match stats…
                </span>
              )}
            </div>
            <div className="flex items-center gap-3">
              {selectedMatch.mvp && !isFetchingSelected && (
                <span className="text-xs text-[#D2F865] font-medium">
                  Top Contributor: {selectedMatch.mvp}
                </span>
              )}
              {selectedMatch.isLiveEvent && onOpenInMatchCentre && (
                <button
                  type="button"
                  onClick={() => onOpenInMatchCentre(selectedMatch.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-white hover:text-[#D2F865] transition-colors cursor-pointer"
                >
                  Open in Match Centre
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#D2F865]" />
                </button>
              )}
            </div>
          </div>

          <p className="text-sm text-[#B7BAC3] leading-relaxed">
            {selectedMatch.summary}
          </p>

          {(selectedMatch.clubScorers?.length > 0 || selectedMatch.oppScorers?.length > 0) && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs pt-2 border-t border-white/[0.06]">
              {selectedMatch.clubScorers?.length > 0 && (
                <div className="text-white/90">
                  <span className="text-[#8A8D96] mr-1.5">{clubShort} Goals:</span>
                  {selectedMatch.clubScorers.map((s, i) => (
                    <span key={`${s.player}-${i}`} className="font-medium">
                      {s.player}{" "}
                      <span className="font-mono text-[#D2F865] tabular-nums">{s.min}</span>
                      {i < selectedMatch.clubScorers.length - 1 ? ", " : ""}
                    </span>
                  ))}
                </div>
              )}
              {selectedMatch.oppScorers?.length > 0 && (
                <div className="text-white/75">
                  <span className="text-[#8A8D96] mr-1.5">{selectedMatch.opponent}:</span>
                  {selectedMatch.oppScorers.map((s, i) => (
                    <span key={`${s.player}-${i}`}>
                      {s.player}{" "}
                      <span className="font-mono text-white/55 tabular-nums">{s.min}</span>
                      {i < selectedMatch.oppScorers.length - 1 ? ", " : ""}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {isFetchingSelected ? (
            <div className="space-y-3 pt-2 animate-pulse">
              <div className="h-2.5 w-full rounded-full bg-white/[0.06]" />
              <div className="h-2.5 w-full rounded-full bg-white/[0.06]" />
              <div className="h-4 w-56 rounded bg-white/[0.05]" />
            </div>
          ) : hasAnyBoxStats ? (
            <div className="space-y-4 pt-1">
              {selectedMatch.possessionSelf !== null && (
                <div>
                  <div className="flex justify-between text-xs mb-2">
                    <span className="text-[#8A8D96]">Possession</span>
                    <span className="font-mono text-white tabular-nums">
                      {clubShort} {selectedMatch.possessionSelf}% –{" "}
                      {selectedMatch.possessionOpp ?? 100 - selectedMatch.possessionSelf}%{" "}
                      {selectedMatch.opponent}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-white/[0.06] rounded-full overflow-hidden flex">
                    <div
                      className="bg-[#D2F865] h-full transition-all duration-500"
                      style={{ width: `${selectedMatch.possessionSelf}%` }}
                    />
                    <div
                      className="bg-white/25 h-full transition-all duration-500"
                      style={{
                        width: `${selectedMatch.possessionOpp ?? 100 - selectedMatch.possessionSelf}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {selectedMatch.shotsSelf !== null && (
                <div>
                  <div className="flex justify-between text-xs mb-2 gap-2">
                    <span className="text-[#8A8D96]">Shots (On Target)</span>
                    <span className="font-mono text-white tabular-nums">
                      {clubShort} {selectedMatch.shotsSelf}
                      {selectedMatch.sotSelf !== null ? ` (${selectedMatch.sotSelf})` : ""} –{" "}
                      {selectedMatch.shotsOpp ?? 0}
                      {selectedMatch.sotOpp !== null ? ` (${selectedMatch.sotOpp})` : ""}{" "}
                      {selectedMatch.opponent}
                    </span>
                  </div>
                  {(() => {
                    const totalShots =
                      (selectedMatch.shotsSelf || 0) + (selectedMatch.shotsOpp || 0);
                    const selfPct =
                      totalShots > 0 ? ((selectedMatch.shotsSelf || 0) / totalShots) * 100 : 50;
                    const oppPct = totalShots > 0 ? 100 - selfPct : 50;
                    return (
                      <div className="w-full h-2 bg-white/[0.06] rounded-full overflow-hidden flex">
                        <div
                          className="bg-[#637AE0] h-full transition-all duration-500"
                          style={{ width: `${selfPct}%` }}
                        />
                        <div
                          className="bg-white/25 h-full transition-all duration-500"
                          style={{ width: `${oppPct}%` }}
                        />
                      </div>
                    );
                  })()}
                </div>
              )}

              {(selectedMatch.cornersSelf !== null ||
                selectedMatch.foulsSelf !== null ||
                selectedMatch.savesSelf !== null) && (
                <div className="divide-y divide-white/[0.06] pt-1 border-t border-white/[0.06] text-xs">
                  {selectedMatch.cornersSelf !== null && (
                    <div className="py-2 flex items-center justify-between text-[#8A8D96]">
                      <span>Corners</span>
                      <span className="font-mono text-white tabular-nums">
                        {clubShort} {selectedMatch.cornersSelf} – {selectedMatch.cornersOpp ?? 0}{" "}
                        {selectedMatch.opponent}
                      </span>
                    </div>
                  )}
                  {selectedMatch.savesSelf !== null && (
                    <div className="py-2 flex items-center justify-between text-[#8A8D96]">
                      <span>Goalkeeper Saves</span>
                      <span className="font-mono text-white tabular-nums">
                        {clubShort} {selectedMatch.savesSelf} – {selectedMatch.savesOpp ?? 0}{" "}
                        {selectedMatch.opponent}
                      </span>
                    </div>
                  )}
                  {selectedMatch.foulsSelf !== null && (
                    <div className="py-2 flex items-center justify-between text-[#8A8D96]">
                      <span>Fouls Committed</span>
                      <span className="font-mono text-white tabular-nums">
                        {clubShort} {selectedMatch.foulsSelf} – {selectedMatch.foulsOpp ?? 0}{" "}
                        {selectedMatch.opponent}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-[#8A8D96] pt-2 border-t border-white/[0.06]">
              Detailed boxscore statistics were not published by the public match feed for this
              fixture.
            </p>
          )}
        </div>
      </div>

      {/* Right 4 Cols: Match Summary & Recorded Contributors */}
      <div className="xl:col-span-4 space-y-6">
        <div className="glass-card p-5 grid grid-cols-2 divide-x divide-white/[0.07]">
          <div className="pr-4">
            <span className="text-[11px] text-[#8A8D96] block">
              {selectedMatch.possessionSelf !== null
                ? "Possession"
                : selectedMatch.shotsSelf !== null
                ? "Club Shots"
                : "Match Feed"}
            </span>
            <span className="font-display text-2xl font-light text-[#D2F865] tabular-nums mt-1 block">
              {isFetchingSelected
                ? "…"
                : selectedMatch.possessionSelf !== null
                ? `${selectedMatch.possessionSelf}%`
                : selectedMatch.shotsSelf !== null
                ? selectedMatch.shotsSelf
                : "FT"}
            </span>
          </div>
          <div className="pl-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#8A8D96] block">Final Score</span>
              <span
                className={`font-mono text-[10px] font-bold uppercase tracking-wider ${selectedOutcomeStyle.text}`}
              >
                {selectedOutcomeStyle.label}
              </span>
            </div>
            <span className={`font-display text-xl font-medium tabular-nums mt-1.5 block ${selectedOutcomeStyle.score}`}>
              {selectedMatch.score}
            </span>
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.08]">
            <h3 className="font-display text-sm font-semibold text-white">
              Recorded Match Contributors
            </h3>
            <span className="text-[11px] text-[#8A8D96]">ESPN Boxscore</span>
          </div>

          {isFetchingSelected ? (
            <div className="divide-y divide-white/[0.06]">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="py-3 first:pt-0.5 last:pb-0 space-y-1.5 animate-pulse">
                  <div className="flex items-center justify-between gap-2">
                    <div className="h-3.5 w-32 rounded bg-white/[0.08]" />
                    <div className="h-3 w-12 rounded bg-[#D2F865]/20" />
                  </div>
                  <div className="h-2.5 w-20 rounded bg-white/[0.05]" />
                  <div className="h-2.5 w-48 rounded bg-white/[0.05]" />
                </div>
              ))}
            </div>
          ) : selectedMatch.topPerformers.length > 0 ? (
            <div className="divide-y divide-white/[0.06]">
              {selectedMatch.topPerformers.map((player, idx) => {
                const shotCount = player.shotsTotal ?? player.shots ?? 0;
                const badge =
                  player.goals > 0
                    ? `${player.goals}G${player.assists > 0 ? ` ${player.assists}A` : ""}`
                    : player.assists > 0
                    ? `${player.assists}A`
                    : player.saves > 0
                    ? `${player.saves} SV`
                    : shotCount > 0
                    ? `${shotCount} Sh`
                    : null;
                return (
                  <div key={`${player.name}-${idx}`} className="py-3 first:pt-0.5 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-white">
                        {idx + 1}. {player.name}
                      </span>
                      {badge && (
                        <span className="font-mono text-xs font-semibold text-[#D2F865] tabular-nums shrink-0">
                          {badge}
                        </span>
                      )}
                    </div>
                    {player.role && (
                      <div className="text-[11px] text-[#8A8D96]">{player.role}</div>
                    )}
                    {player.note && (
                      <p className="text-xs text-[#B7BAC3]/80 leading-snug">
                        {player.note}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="py-4 text-xs text-[#8A8D96]">
              Individual player boxscore statistics were not published for this match.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
