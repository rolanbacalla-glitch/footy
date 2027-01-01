"use client";

import React, { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import ClubBadge from "./ClubBadge";
import { getSeasonLabelForDate } from "../../lib/season";

export const HISTORIC_MATCHES = [
  {
    id: "istanbul-2005",
    title: "2005 Istanbul UCL Final",
    opponent: "AC Milan",
    score: "3 – 3 (3 – 2 pens)",
    date: "25 May 2005",
    venue: "Atatürk Olympic Stadium",
    summary:
      "The Miracle of Istanbul. 3–0 down at half-time, Liverpool staged the greatest comeback in Champions League history with three goals in six furious minutes.",
    teamXg: 2.15,
    opponentXg: 2.84,
    ppda: 11.4,
    possession: 47,
    mvp: "Steven Gerrard",
    topPerformers: [
      {
        name: "Steven Gerrard",
        role: "Captain / CM",
        obv: 1.42,
        note: "Catalyst header 54', won penalty 60', shifted to RB",
      },
      {
        name: "Jerzy Dudek",
        role: "Goalkeeper",
        obv: 1.28,
        note: "Double Shevchenko save 118', two penalty stops",
      },
      {
        name: "Vladimír Šmicer",
        role: "Attacking Mid",
        obv: 0.88,
        note: "Long-range strike 56', scored crucial shootout pen",
      },
      {
        name: "Xabi Alonso",
        role: "Deep Playmaker",
        obv: 0.74,
        note: "Rebound penalty conversion 60', dictated tempo",
      },
      {
        name: "Jamie Carragher",
        role: "Centre Back",
        obv: 0.69,
        note: "Heroic cramp-stricken tackles during extra time",
      },
    ],
  },
  {
    id: "barca-2019",
    title: "2019 UCL Semi-Final (4–0)",
    opponent: "FC Barcelona",
    score: "4 – 0 (4 – 3 agg)",
    date: "7 May 2019",
    venue: "Anfield",
    summary:
      "Overcoming a 3–0 first-leg deficit without Salah or Firmino, Anfield witnessed relentless counter-pressing and one of football's most iconic corners.",
    teamXg: 3.48,
    opponentXg: 1.12,
    ppda: 6.8,
    possession: 56,
    mvp: "Trent Alexander-Arnold",
    topPerformers: [
      {
        name: "Trent Alexander-Arnold",
        role: "Right Back",
        obv: 1.68,
        note: "Vision for 4th goal corner, 2 assists, 4 key passes",
      },
      {
        name: "Georginio Wijnaldum",
        role: "Midfielder (Sub)",
        obv: 1.34,
        note: "2 goals in 122 seconds off the bench (54', 56')",
      },
      {
        name: "Divock Origi",
        role: "Forward",
        obv: 1.22,
        note: "Opening goal 7', decisive winner 79'",
      },
      {
        name: "Jordan Henderson",
        role: "Box-to-Box CM",
        obv: 0.95,
        note: "Relentless press, created Origi's first goal rebound",
      },
      {
        name: "Alisson Becker",
        role: "Goalkeeper",
        obv: 0.85,
        note: "Five world-class saves preserving the clean sheet",
      },
    ],
  },
  {
    id: "madrid-2019",
    title: "2019 Madrid UCL Final",
    opponent: "Tottenham Hotspur",
    score: "2 – 0",
    date: "1 June 2019",
    venue: "Estadio Metropolitano",
    summary:
      "Liverpool captured their 6th European Cup with disciplined defensive control and clinical transition execution.",
    teamXg: 1.74,
    opponentXg: 0.94,
    ppda: 8.9,
    possession: 36,
    mvp: "Virgil van Dijk",
    topPerformers: [
      {
        name: "Virgil van Dijk",
        role: "Centre Back",
        obv: 1.38,
        note: "UEFA Man of the Match, 0 times dribbled past, 100% aerial duels",
      },
      {
        name: "Alisson Becker",
        role: "Goalkeeper",
        obv: 1.12,
        note: "8 crucial saves without spilling a rebound",
      },
      {
        name: "Divock Origi",
        role: "Forward",
        obv: 0.81,
        note: "Decisive left-foot drive into the far corner 87'",
      },
      {
        name: "Mohamed Salah",
        role: "Right Wing",
        obv: 0.78,
        note: "High-pressure penalty converted in minute 2",
      },
      {
        name: "Joel Matip",
        role: "Centre Back",
        obv: 0.65,
        note: "Assist for Origi's sealer, composed back line",
      },
    ],
  },
  {
    id: "chelsea-2020",
    title: "2020 Premier League Coronation",
    opponent: "Chelsea",
    score: "5 – 3",
    date: "22 July 2020",
    venue: "Anfield",
    summary:
      "An electrifying 8-goal thriller crowned by lifting the Premier League trophy on the Kop.",
    teamXg: 2.82,
    opponentXg: 2.05,
    ppda: 9.1,
    possession: 50,
    mvp: "Naby Keïta / Alexander-Arnold",
    topPerformers: [
      {
        name: "Trent Alexander-Arnold",
        role: "Right Back",
        obv: 1.45,
        note: "30-yard free-kick, pinpoint assist for Firmino",
      },
      {
        name: "Naby Keïta",
        role: "Central Mid",
        obv: 1.18,
        note: "Long-range strike into the top corner 23'",
      },
      {
        name: "Roberto Firmino",
        role: "False 9",
        obv: 0.92,
        note: "Towering header, supreme link-up play",
      },
      {
        name: "Georginio Wijnaldum",
        role: "Central Mid",
        obv: 0.84,
        note: "Half-volley goal into the roof of the net 38'",
      },
      {
        name: "Alex Oxlade-Chamberlain",
        role: "Forward (Sub)",
        obv: 0.76,
        note: "Swept home rapid counter-attacking 5th goal 84'",
      },
    ],
  },
];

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
  const clubName = selectedClub?.name || activeMatch?.clubName || "Liverpool";
  const clubShort = selectedClub?.shortName || activeMatch?.clubShort || "LIV";

  const archiveMatches = React.useMemo(() => {
    const xi = activeMatch?.startingXI || [];
    const p1 = xi[9] || {
      name: selectedClub?.captain || "Club Captain",
      pos: "Forward",
    };
    const p2 = xi[7] || {
      name: `${clubShort} Playmaker`,
      pos: "Attacking Mid",
    };
    const p3 = xi[3] || {
      name: selectedClub?.captain || "Centre-Back",
      pos: "Centre Back",
    };
    const p4 = xi[5] || { name: `${clubShort} Pivot`, pos: "Central Mid" };
    const p5 = xi[0] || { name: `${clubShort} Keeper`, pos: "Goalkeeper" };

    // Always surface the most recently played matches first (PL + European)
    const sortedRecent = [...(recentMatches || [])]
      .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
      .slice(0, 6);

    const recentArchiveCards = sortedRecent.map((rm, idx) => {
      const hs = parseInt(rm.homeScore ?? "1", 10);
      const as = parseInt(rm.awayScore ?? "1", 10);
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
        venue: rm.venue || selectedClub?.stadium || "Premier League Stadium",
        summary: `Official ${getSeasonLabelForDate(rm.date)} ${compLabel} fixture at ${
          rm.venue || selectedClub?.stadium
        }. ${clubName} deployed ${selectedClub?.manager}'s ${
          selectedClub?.formation
        } system against ${rm.opponent}.`,
        teamXg: Number(Math.max(0.65, selfGoals * 0.85 + 0.55).toFixed(2)),
        opponentXg: Number(Math.max(0.45, oppGoals * 0.82 + 0.45).toFixed(2)),
        ppda: Number((6.8 + idx * 0.4).toFixed(1)),
        possession: rm.isHome ? 56 : 51,
        mvp: p1.name,
        topPerformers: [
          {
            name: p1.name,
            role: p1.pos || "Forward",
            obv: 1.34,
            note: `Spearheaded ${clubName}'s final-third transitions and box presence`,
          },
          {
            name: p2.name,
            role: p2.pos || "Playmaker",
            obv: 1.18,
            note: "Dictated half-space tempo and progressive pass creation",
          },
          {
            name: p3.name,
            role: p3.pos || "Centre Back",
            obv: 0.96,
            note: "Commanded defensive line and high-ball recoveries",
          },
          {
            name: p4.name,
            role: p4.pos || "Midfielder",
            obv: 0.84,
            note: "High counter-pressing regains in central zones",
          },
          {
            name: p5.name,
            role: p5.pos || "Goalkeeper",
            obv: 0.72,
            note: "Clean distribution and sweeper-keeper interventions",
          },
        ],
      };
    });

    if (recentArchiveCards.length > 0) {
      return recentArchiveCards;
    }

    const isLiverpool = String(selectedClub?.id || "364") === "364";
    return isLiverpool ? HISTORIC_MATCHES : [];
  }, [
    recentMatches,
    activeMatch?.startingXI,
    clubName,
    clubShort,
    selectedClub,
  ]);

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

  // Hydrate the selected archived match with real per-match ESPN telemetry when loaded
  const hasHydratedContext = Boolean(
    archiveMatchContext &&
      baseSelectedMatch &&
      archiveMatchContext.id === baseSelectedMatch.id
  );

  const selectedMatch = React.useMemo(() => {
    if (!hasHydratedContext || !archiveMatchContext) return baseSelectedMatch;

    const isClubHome =
      baseSelectedMatch.isHome ??
      archiveMatchContext.homeTeam?.toLowerCase() === clubName.toLowerCase();
    const realPossession = archiveMatchContext.liveStats?.possession
      ? isClubHome
        ? archiveMatchContext.liveStats.possession[0]
        : archiveMatchContext.liveStats.possession[1]
      : baseSelectedMatch.possession;
    const realShotsSelf = archiveMatchContext.liveStats?.shots
      ? isClubHome
        ? archiveMatchContext.liveStats.shots[0]
        : archiveMatchContext.liveStats.shots[1]
      : null;
    const realShotsOpp = archiveMatchContext.liveStats?.shots
      ? isClubHome
        ? archiveMatchContext.liveStats.shots[1]
        : archiveMatchContext.liveStats.shots[0]
      : null;
    const realSotSelf = archiveMatchContext.liveStats?.shotsOnTarget
      ? isClubHome
        ? archiveMatchContext.liveStats.shotsOnTarget[0]
        : archiveMatchContext.liveStats.shotsOnTarget[1]
      : null;
    const realSotOpp = archiveMatchContext.liveStats?.shotsOnTarget
      ? isClubHome
        ? archiveMatchContext.liveStats.shotsOnTarget[1]
        : archiveMatchContext.liveStats.shotsOnTarget[0]
      : null;
    const realTopPerformers =
      archiveMatchContext.topPerformers?.length > 0
        ? archiveMatchContext.topPerformers
        : baseSelectedMatch.topPerformers;
    const realScorers = isClubHome
      ? archiveMatchContext.homeScorers || []
      : archiveMatchContext.awayScorers || [];
    const oppScorers = isClubHome
      ? archiveMatchContext.awayScorers || []
      : archiveMatchContext.homeScorers || [];

    return {
      ...baseSelectedMatch,
      teamXg:
        typeof archiveMatchContext.metrics?.teamXg === "number"
          ? archiveMatchContext.metrics.teamXg
          : baseSelectedMatch.teamXg,
      opponentXg:
        typeof archiveMatchContext.metrics?.opponentXg === "number"
          ? archiveMatchContext.metrics.opponentXg
          : baseSelectedMatch.opponentXg,
      ppda:
        typeof archiveMatchContext.metrics?.ppda === "number"
          ? archiveMatchContext.metrics.ppda
          : baseSelectedMatch.ppda,
      possession: realPossession,
      shotsSelf: realShotsSelf,
      shotsOpp: realShotsOpp,
      sotSelf: realSotSelf,
      sotOpp: realSotOpp,
      clubScorers: realScorers,
      oppScorers,
      mvp: archiveMatchContext.mvp || realTopPerformers[0]?.name || baseSelectedMatch.mvp,
      topPerformers: realTopPerformers,
    };
  }, [baseSelectedMatch, hasHydratedContext, archiveMatchContext, clubName]);

  const getOutcomeStyles = (outcome) => {
    if (outcome === "L") {
      return {
        label: "LOSS",
        badge: "bg-[#F26E7C]/15 text-[#F26E7C] border-[#F26E7C]/35",
        score: "text-[#F26E7C]",
        accent: "border-l-[#F26E7C]/70",
      };
    }
    if (outcome === "D") {
      return {
        label: "DRAW",
        badge: "bg-[#F4BA5B]/15 text-[#F4BA5B] border-[#F4BA5B]/35",
        score: "text-[#F4BA5B]",
        accent: "border-l-[#F4BA5B]/70",
      };
    }
    return {
      label: "WIN",
      badge: "bg-[#D2F865]/15 text-[#D2F865] border-[#D2F865]/35",
      score: "text-[#D2F865]",
      accent: "border-l-[#D2F865]/70",
    };
  };

  if (!selectedMatch) {
    return (
      <div className="kpi-deck-card p-10 text-center space-y-2">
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
                className={`text-left p-5 rounded-[24px] transition-all cursor-pointer flex flex-col justify-between border border-l-2 outline-none focus-visible:ring-2 focus-visible:ring-[#D2F865]/60 ${
                  style.accent
                } ${
                  isSelected
                    ? "glass-crimson-card ring-1 ring-[#D2F865]/30"
                    : "glass-card hover:border-white/15"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#8A8D96] mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono tabular-nums shrink-0">{match.date}</span>
                      {typeof match.isHome === "boolean" && (
                        <span className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/[0.08] font-mono text-[10px] font-semibold uppercase tracking-wider text-white/75 shrink-0">
                          {match.isHome ? "HOME" : "AWAY"}
                        </span>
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
                      className={`px-2 py-0.5 rounded-full border font-mono text-[10px] font-bold uppercase tracking-wider shrink-0 ${style.badge}`}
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
                      const cachedXg = cachedMatch?.metrics?.teamXg;
                      return typeof cachedXg === "number" ? (
                        <span className="text-[#8A8D96]">
                          {clubShort} xG {cachedXg.toFixed(2)}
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

        {/* Tactical Reconstruction Card */}
        <div className="glass-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="font-display text-base font-semibold text-white">
                Tactical Reconstruction · {selectedMatch.title}
              </h3>
              {isLoadingContext && (
                <span className="text-[11px] text-[#8A8D96] animate-pulse">
                  Loading match telemetry…
                </span>
              )}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-[#D2F865] font-medium">
                MOTM: {isLoadingContext ? "Syncing…" : selectedMatch.mvp}
              </span>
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
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs pt-1 border-t border-white/[0.06]">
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

          <div className="space-y-4 pt-1">
            <div>
              <div className="flex justify-between text-xs mb-2 gap-2">
                <span className="text-[#8A8D96]">Expected Goals (xG)</span>
                <span className="font-mono text-white tabular-nums">
                  {clubShort} {selectedMatch.teamXg.toFixed(2)} –{" "}
                  {selectedMatch.opponentXg.toFixed(2)} {selectedMatch.opponent}
                  {typeof selectedMatch.selfGoals === "number" && (
                    <span
                      className={`ml-2 text-[11px] ${
                        selectedMatch.selfGoals - selectedMatch.teamXg >= 0
                          ? "text-[#A7E87A]"
                          : "text-[#F2858E]"
                      }`}
                    >
                      ({selectedMatch.selfGoals - selectedMatch.teamXg >= 0 ? "+" : ""}
                      {(selectedMatch.selfGoals - selectedMatch.teamXg).toFixed(2)} G−xG)
                    </span>
                  )}
                </span>
              </div>
              {(() => {
                const totalXg = selectedMatch.teamXg + selectedMatch.opponentXg;
                const homePct = totalXg > 0 ? (selectedMatch.teamXg / totalXg) * 100 : 50;
                const awayPct = totalXg > 0 ? (selectedMatch.opponentXg / totalXg) * 100 : 50;
                return (
                  <div className="w-full h-2 bg-white/[0.06] rounded-full overflow-hidden flex">
                    <div
                      className="bg-[#D2F865] h-full transition-all duration-500"
                      style={{ width: `${homePct}%` }}
                    />
                    <div
                      className="bg-white/25 h-full transition-all duration-500"
                      style={{ width: `${awayPct}%` }}
                    />
                  </div>
                );
              })()}
            </div>

            <div>
              <div className="flex justify-between text-xs mb-2">
                <span className="text-[#8A8D96]">Possession Control</span>
                <span className="font-mono text-white tabular-nums">
                  {selectedMatch.possession}%
                </span>
              </div>
              <div className="w-full h-2 bg-white/[0.06] rounded-full overflow-hidden">
                <div
                  className="bg-[#637AE0] h-full rounded-full transition-all duration-500"
                  style={{ width: `${selectedMatch.possession}%` }}
                />
              </div>
            </div>

            {selectedMatch.shotsSelf !== null && selectedMatch.shotsSelf !== undefined && (
              <div className="flex items-center justify-between text-xs pt-2 border-t border-white/[0.06] text-[#8A8D96]">
                <span>Total Shots (On Target)</span>
                <span className="font-mono text-white tabular-nums">
                  {clubShort} {selectedMatch.shotsSelf} ({selectedMatch.sotSelf ?? 0}) –{" "}
                  {selectedMatch.shotsOpp} ({selectedMatch.sotOpp ?? 0}) {selectedMatch.opponent}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right 4 Cols: OBV Leaderboard */}
      <div className="xl:col-span-4 space-y-5">
        <div className="glass-card p-5 grid grid-cols-2 divide-x divide-white/[0.07]">
          <div className="pr-4">
            <span className="text-[11px] text-[#8A8D96] block">
              Defensive PPDA
            </span>
            <span className="font-display text-2xl font-light text-[#D2F865] tabular-nums mt-1 block">
              {selectedMatch.ppda}
            </span>
          </div>
          <div className="pl-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#8A8D96] block">Final Score</span>
              <span
                className={`px-1.5 py-0.5 rounded-full border font-mono text-[9px] font-bold uppercase tracking-wider ${selectedOutcomeStyle.badge}`}
              >
                {selectedOutcomeStyle.label}
              </span>
            </div>
            <span className={`font-display text-xl font-medium tabular-nums mt-1.5 block ${selectedOutcomeStyle.score}`}>
              {selectedMatch.score}
            </span>
          </div>
        </div>

        <div className="glass-card p-5 space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
            <h3 className="font-display text-sm font-semibold text-white">
              On-Ball Value Leaders
            </h3>
            <span className="text-[11px] text-[#8A8D96]">Net OBV</span>
          </div>

          {isLoadingContext ? (
            <div className="divide-y divide-white/[0.06]">
              {[0, 1, 2, 3, 4].map((row) => (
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
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {selectedMatch.topPerformers.map((player, idx) => (
                <div key={idx} className="py-3 first:pt-0.5 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-white">
                      {idx + 1}. {player.name}
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#D2F865] tabular-nums shrink-0">
                      +{player.obv.toFixed(2)}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#8A8D96]">{player.role}</div>
                  <p className="text-xs text-[#B7BAC3]/80 leading-snug">
                    {player.note}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
