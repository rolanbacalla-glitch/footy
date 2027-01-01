"use client";

import React, { useState, useEffect, useCallback } from "react";
import { RefreshCw, Search, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { PREMIER_LEAGUE_MANAGERS } from "../../data/premierLeagueManagers";
import { SlidingSegmentedTabs } from "./SlidingSegmentedTabs";
import ClubBadge from "./ClubBadge";
import { getCurrentSeasonLabel } from "../../lib/season";

function SortHeader({ label, sortKey, activeKey, direction, onSort, className = "" }) {
  const isActive = activeKey === sortKey;
  return (
    <th className={`py-3 px-2 text-right font-mono ${className}`}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center justify-end gap-1 transition-colors cursor-pointer whitespace-nowrap ${
          isActive ? "text-[#D2F865]" : "text-[#8A8D96] hover:text-white"
        }`}
        aria-label={`Sort by ${label}`}
      >
        <span>{label}</span>
        {isActive ? (
          direction === "asc" ? (
            <ArrowUp className="w-3 h-3 shrink-0" />
          ) : (
            <ArrowDown className="w-3 h-3 shrink-0" />
          )
        ) : (
          <ArrowUpDown className="w-2.5 h-2.5 opacity-40 shrink-0" />
        )}
      </button>
    </th>
  );
}

export default function StandingsTable({ selectedClubId = "364", onSelectClub }) {
  const [standings, setStandings] = useState([]);
  const [livePlMatches, setLivePlMatches] = useState([]);
  const [source, setSource] = useState("Live Premier League Feed");
  const [seasonLabel, setSeasonLabel] = useState(() => getCurrentSeasonLabel());
  const [lastUpdated, setLastUpdated] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [zoneFilter, setZoneFilter] = useState("all"); // "all" | "europe" | "relegation"
  const [tableView, setTableView] = useState("classic"); // "classic" | "pace"
  const [sortConfig, setSortConfig] = useState({ key: "rank", dir: "asc" });
  const [search, setSearch] = useState("");

  const handleSort = useCallback((key) => {
    setSortConfig((prev) => {
      if (prev.key === key) {
        return { key, dir: prev.dir === "desc" ? "asc" : "desc" };
      }
      return { key, dir: key === "rank" || key === "losses" || key === "gaPerGame" ? "asc" : "desc" };
    });
  }, []);

  const fetchStandings = useCallback(() => {
    setIsLoading(true);
    fetch("/api/standings")
      .then((res) => res.json())
      .then((data) => {
        if (data && data.standings) {
          setStandings(data.standings);
          setSource(data.source || "Live Standings Feed");
          if (data.seasonLabel) setSeasonLabel(data.seasonLabel);
          setLastUpdated(data.lastUpdated);
        }
      })
      .catch((err) => {
        console.error("Failed to load live standings:", err);
        setSource("Feed temporarily unavailable");
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, []);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      fetchStandings();
    }, 0);

    const interval = setInterval(() => {
      fetchStandings();
    }, 3 * 60 * 1000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [fetchStandings]);

  // Poll shared /api/live-scores for "As It Stands" live Premier League table updates
  useEffect(() => {
    let mounted = true;
    const fetchLivePl = async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        const res = await fetch("/api/live-scores");
        if (!res.ok) return;
        const data = await res.json();
        const plLive = (data.liveMatches || []).filter((m) => m.competitionCode === "PL");
        if (mounted) setLivePlMatches(plLive);
      } catch {
        // Silent fallback
      }
    };
    fetchLivePl();
    const interval = setInterval(fetchLivePl, livePlMatches.length > 0 ? 20000 : 60000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [livePlMatches.length]);

  const effectiveStandings = React.useMemo(() => {
    const withDerived = standings.map((team) => {
      const liveMatch = livePlMatches.find(
        (m) => String(m.homeTeamId) === String(team.id) || String(m.awayTeamId) === String(team.id)
      );
      let next = team;
      if (liveMatch) {
        const isHome = String(liveMatch.homeTeamId) === String(team.id);
        const teamGoals = Number(isHome ? liveMatch.homeScore : liveMatch.awayScore) || 0;
        const oppGoals = Number(isHome ? liveMatch.awayScore : liveMatch.homeScore) || 0;
        const isWin = teamGoals > oppGoals;
        const isDraw = teamGoals === oppGoals;
        const isLoss = teamGoals < oppGoals;
        const livePtsDelta = isWin ? 3 : isDraw ? 1 : 0;
        const liveGdDelta = teamGoals - oppGoals;
        const baseGd = Number(team.goalDiff ?? team.goalDifference ?? 0);
        next = {
          ...team,
          played: Number(team.played || 0) + 1,
          wins: Number(team.wins || 0) + (isWin ? 1 : 0),
          draws: Number(team.draws || 0) + (isDraw ? 1 : 0),
          losses: Number(team.losses || 0) + (isLoss ? 1 : 0),
          goalsFor: Number(team.goalsFor || 0) + teamGoals,
          goalsAgainst: Number(team.goalsAgainst || 0) + oppGoals,
          goalDiff: baseGd + liveGdDelta,
          points: Number(team.points || 0) + livePtsDelta,
          isLiveInPlay: true,
          liveScoreLabel: `${liveMatch.homeShort} ${liveMatch.homeScore}–${liveMatch.awayScore} ${liveMatch.awayShort}`,
          liveClockLabel: liveMatch.displayClock || "LIVE",
        };
      }
      const played = Number(next.played || 0);
      const pts = Number(next.points || 0);
      const gf = Number(next.goalsFor || 0);
      const ga = Number(next.goalsAgainst || 0);
      const gd = Number(next.goalDiff ?? 0);
      const ppg = played > 0 ? pts / played : 0;
      return {
        ...next,
        ppg,
        gfPerGame: played > 0 ? gf / played : 0,
        gaPerGame: played > 0 ? ga / played : 0,
        gdPerGame: played > 0 ? gd / played : 0,
        pace38: Math.round(ppg * 38),
      };
    });

    if (livePlMatches.length === 0) return withDerived;

    return withDerived
      .sort(
        (a, b) =>
          Number(b.points || 0) - Number(a.points || 0) ||
          Number(b.goalDiff ?? 0) - Number(a.goalDiff ?? 0) ||
          Number(b.goalsFor || 0) - Number(a.goalsFor || 0)
      )
      .map((team, idx) => {
        const nextRank = idx + 1;
        const origRank = Number(team.rank || nextRank);
        return {
          ...team,
          rank: nextRank,
          rankChange: origRank - nextRank,
        };
      });
  }, [standings, livePlMatches]);

  const selectedTeamInfo =
    PREMIER_LEAGUE_MANAGERS[selectedClubId] || PREMIER_LEAGUE_MANAGERS["364"];
  const selectedRow = effectiveStandings.find((t) => String(t.id) === String(selectedClubId));

  const filteredRows = React.useMemo(() => {
    const base = effectiveStandings.filter((team) => {
      if (zoneFilter === "europe" && team.rank > 6) return false;
      if (zoneFilter === "relegation" && team.rank < 15) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          team.name?.toLowerCase().includes(q) ||
          team.manager?.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const mult = sortConfig.dir === "asc" ? 1 : -1;
    return [...base].sort((a, b) => {
      const av = Number(a[sortConfig.key] ?? 0);
      const bv = Number(b[sortConfig.key] ?? 0);
      if (av !== bv) return (av - bv) * mult;
      return (Number(a.rank || 0) - Number(b.rank || 0));
    });
  }, [effectiveStandings, zoneFilter, search, sortConfig]);

  const colCount = tableView === "classic" ? 10 : 8;

  return (
    <section
      aria-label="Premier League standings"
      className="glass-card-deep p-5 sm:p-6 space-y-5"
    >
      {/* Top Bar: Clean Title, Filters & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-white/[0.06]">
        <div>
          <div className="flex items-baseline gap-3 flex-wrap">
            <h2 className="font-display text-lg font-semibold text-white tracking-tight">
              {seasonLabel} Premier League Table
            </h2>
            {livePlMatches.length > 0 && (
              <span className="inline-flex items-center gap-1.5 text-[#FF6B76] font-mono text-[11px] font-semibold tabular-nums">
                <span className="h-1.5 w-1.5 rounded-full bg-[#FF2636] animate-ping" aria-hidden="true" />
                As it stands · {livePlMatches.length} live
              </span>
            )}
            {selectedRow && (
              <span className="text-xs font-mono text-[#D2F865] tabular-nums">
                {selectedTeamInfo.shortName} #{selectedRow.rank} · {selectedRow.points} pts · {selectedRow.ppg.toFixed(2)} PPG
              </span>
            )}
          </div>
          <p className="text-xs text-[#8A8D96] mt-1">
            {source}
            {lastUpdated && (
              <>
                <span aria-hidden="true" className="mx-2 text-white/20">
                  ·
                </span>
                <span className="font-mono tabular-nums" suppressHydrationWarning>
                  Updated{" "}
                  {new Date(lastUpdated).toLocaleTimeString("en-GB", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: "Europe/London",
                  })}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Table Mode Switcher: Classic vs Per-Game Pace */}
          <SlidingSegmentedTabs
            tabs={[
              { id: "classic", label: "Classic" },
              { id: "pace", label: "Per-Game & Pace" },
            ]}
            value={tableView}
            onChange={setTableView}
            layoutId="standings-mode-pill"
            ariaLabel="Switch table stat view"
            size="sm"
          />

          {/* Zone Filter */}
          <SlidingSegmentedTabs
            tabs={[
              { id: "all", label: "All 20" },
              { id: "europe", label: "Top 6" },
              { id: "relegation", label: "Bottom 6" },
            ]}
            value={zoneFilter}
            onChange={setZoneFilter}
            layoutId="standings-zone-pill"
            ariaLabel="Filter table by league zone"
            size="sm"
          />

          {/* Search Input */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#8A8D96] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter club…"
              aria-label="Filter clubs by name or head coach"
              className="h-9 pl-8 pr-3 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs text-white placeholder:text-[#5E616B] focus:outline-none focus:border-[#D2F865]/50 w-40"
            />
          </div>

          <button
            type="button"
            onClick={fetchStandings}
            disabled={isLoading}
            aria-label="Refresh league standings"
            className="w-9 h-9 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[#D4D6DC] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-[#D2F865]" : ""}`}
            />
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-white/[0.06] text-[11px] font-medium text-[#8A8D96]">
              <th className="py-3 pl-3 pr-2 w-14 text-center">
                <button
                  type="button"
                  onClick={() => handleSort("rank")}
                  className={`inline-flex items-center gap-0.5 cursor-pointer ${
                    sortConfig.key === "rank" ? "text-[#D2F865]" : "hover:text-white"
                  }`}
                >
                  Pos
                </button>
              </th>
              <th className="py-3 px-3">Club &amp; Head Coach</th>
              <SortHeader label="P" sortKey="played" activeKey={sortConfig.key} direction={sortConfig.dir} onSort={handleSort} className="w-12" />
              {tableView === "classic" ? (
                <>
                  <SortHeader label="W" sortKey="wins" activeKey={sortConfig.key} direction={sortConfig.dir} onSort={handleSort} className="w-12" />
                  <SortHeader label="D" sortKey="draws" activeKey={sortConfig.key} direction={sortConfig.dir} onSort={handleSort} className="w-12" />
                  <SortHeader label="L" sortKey="losses" activeKey={sortConfig.key} direction={sortConfig.dir} onSort={handleSort} className="w-12" />
                  <th className="hidden md:table-cell py-3 px-2 text-right font-mono w-16 text-[#8A8D96]">GF:GA</th>
                  <SortHeader label="GD" sortKey="goalDiff" activeKey={sortConfig.key} direction={sortConfig.dir} onSort={handleSort} className="w-14" />
                  <SortHeader label="PPG" sortKey="ppg" activeKey={sortConfig.key} direction={sortConfig.dir} onSort={handleSort} className="hidden lg:table-cell w-16" />
                </>
              ) : (
                <>
                  <SortHeader label="GF/G" sortKey="gfPerGame" activeKey={sortConfig.key} direction={sortConfig.dir} onSort={handleSort} className="w-16" />
                  <SortHeader label="GA/G" sortKey="gaPerGame" activeKey={sortConfig.key} direction={sortConfig.dir} onSort={handleSort} className="w-16" />
                  <SortHeader label="GD/G" sortKey="gdPerGame" activeKey={sortConfig.key} direction={sortConfig.dir} onSort={handleSort} className="w-16" />
                  <SortHeader label="PPG" sortKey="ppg" activeKey={sortConfig.key} direction={sortConfig.dir} onSort={handleSort} className="w-16" />
                  <SortHeader label="38G Pace" sortKey="pace38" activeKey={sortConfig.key} direction={sortConfig.dir} onSort={handleSort} className="w-24" />
                </>
              )}
              <SortHeader label="Pts" sortKey="points" activeKey={sortConfig.key} direction={sortConfig.dir} onSort={handleSort} className="pl-2 pr-4 w-16 text-white" />
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04]">
            {isLoading && standings.length === 0 ? (
              Array.from({ length: 8 }).map((_, idx) => (
                <tr key={`skel-${idx}`} className="animate-pulse">
                  <td colSpan={colCount} className="py-3.5 px-3">
                    <div className="h-4 bg-white/[0.05] rounded-lg w-full" />
                  </td>
                </tr>
              ))
            ) : filteredRows.length === 0 ? (
              <tr>
                <td colSpan={colCount} className="py-10 text-center text-xs text-[#8A8D96]">
                  No clubs match your current filter.{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setZoneFilter("all");
                    }}
                    className="text-[#D2F865] hover:underline ml-1 cursor-pointer"
                  >
                    Reset filters
                  </button>
                </td>
              </tr>
            ) : (
              filteredRows.map((team) => {
                const rank = team.rank;
                const isSelected = String(team.id) === String(selectedClubId);
                const rankDelta = Number(team.rankChange || 0);
                const zoneLabel =
                  rank <= 4
                    ? "UCL"
                    : rank === 5
                    ? "UEL"
                    : rank === 6
                    ? "UECL"
                    : rank >= 18
                    ? "REL"
                    : null;

                return (
                  <tr
                    key={team.id || team.name}
                    onClick={() => onSelectClub && team.id && onSelectClub(String(team.id))}
                    className={`transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#D2F865]/[0.08] text-white"
                        : "hover:bg-white/[0.03] text-[#D4D6DC]"
                    }`}
                  >
                    <td className="py-3 pl-3 pr-2 text-center font-mono tabular-nums text-xs font-semibold">
                      <div className="inline-flex items-center gap-1 justify-center">
                        <span
                          className={
                            isSelected
                              ? "text-[#D2F865]"
                              : rank <= 4
                              ? "text-[#8BA3F5]"
                              : rank >= 18
                              ? "text-[#F26E7C]"
                              : "text-[#8A8D96]"
                          }
                        >
                          {team.rank}
                        </span>
                        {rankDelta !== 0 && (
                          <span
                            className={`text-[9px] font-medium ${
                              rankDelta > 0 ? "text-[#A7E87A]" : "text-[#F2858E]"
                            }`}
                            title={`${rankDelta > 0 ? "Up" : "Down"} ${Math.abs(rankDelta)} place${Math.abs(rankDelta) === 1 ? "" : "s"}`}
                          >
                            {rankDelta > 0 ? `▲${rankDelta}` : `▼${Math.abs(rankDelta)}`}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        <ClubBadge clubId={team.id} name={team.name} shortName={team.shortName} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-sm ${
                                isSelected ? "font-semibold text-white" : "font-medium text-white/90"
                              }`}
                            >
                              {team.name}
                            </span>
                            {zoneLabel && (
                              <span className="text-[10px] font-mono text-[#6F727C]">
                                {zoneLabel}
                              </span>
                            )}
                            {team.deductions ? (
                              <span className="text-[10px] font-mono text-[#F4BA5B]">
                                ({team.deductions > 0 ? `-${team.deductions}` : team.deductions} pts)
                              </span>
                            ) : null}
                            {team.isLiveInPlay && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-[#FF6B76] tabular-nums whitespace-nowrap">
                                <span className="h-1.5 w-1.5 rounded-full bg-[#FF2636] animate-ping" aria-hidden="true" />
                                {team.liveScoreLabel} ({team.liveClockLabel})
                              </span>
                            )}
                          </div>
                          {team.manager && (
                            <div className="text-[11px] text-[#8A8D96] mt-0.5">
                              {team.manager}
                              {team.formation && (
                                <span className="font-mono text-[#6F727C]">
                                  {" "}
                                  · {team.formation}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-2 text-right font-mono tabular-nums text-xs text-[#8A8D96]">
                      {team.played}
                    </td>

                    {tableView === "classic" ? (
                      <>
                        <td className="py-3 px-2 text-right font-mono tabular-nums text-xs text-[#A7E87A]">
                          {team.wins}
                        </td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums text-xs text-[#8A8D96]">
                          {team.draws}
                        </td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums text-xs text-[#F2858E]">
                          {team.losses}
                        </td>
                        <td className="hidden md:table-cell py-3 px-2 text-right font-mono tabular-nums text-xs text-[#8A8D96]">
                          {team.goalsFor ?? "—"}:{team.goalsAgainst ?? "—"}
                        </td>
                        <td
                          className={`py-3 px-2 text-right font-mono tabular-nums text-xs font-medium ${
                            team.goalDiff > 0
                              ? "text-[#A7E87A]"
                              : team.goalDiff < 0
                              ? "text-[#F2858E]"
                              : "text-[#8A8D96]"
                          }`}
                        >
                          {team.goalDiff > 0 ? `+${team.goalDiff}` : team.goalDiff}
                        </td>
                        <td className="hidden lg:table-cell py-3 px-2 text-right font-mono tabular-nums text-xs text-[#B7BAC3]">
                          {team.ppg.toFixed(2)}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-3 px-2 text-right font-mono tabular-nums text-xs text-[#A7E87A]">
                          {team.gfPerGame.toFixed(2)}
                        </td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums text-xs text-[#F2858E]">
                          {team.gaPerGame.toFixed(2)}
                        </td>
                        <td
                          className={`py-3 px-2 text-right font-mono tabular-nums text-xs font-medium ${
                            team.gdPerGame > 0
                              ? "text-[#A7E87A]"
                              : team.gdPerGame < 0
                              ? "text-[#F2858E]"
                              : "text-[#8A8D96]"
                          }`}
                        >
                          {team.gdPerGame > 0 ? `+${team.gdPerGame.toFixed(2)}` : team.gdPerGame.toFixed(2)}
                        </td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums text-xs text-[#D2F865]">
                          {team.ppg.toFixed(2)}
                        </td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums text-xs text-white/90">
                          {team.pace38} pts
                        </td>
                      </>
                    )}

                    <td className="py-3 pl-2 pr-4 text-right font-mono tabular-nums text-sm font-semibold text-white">
                      {team.points}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Quiet Legend & Guidance */}
      <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A8D96]">
        <span>Select any club row to switch active club · Click column headers to sort</span>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[#6F727C]">
          <span>UCL 1–4</span>
          <span>·</span>
          <span>UEL 5</span>
          <span>·</span>
          <span>UECL 6</span>
          <span>·</span>
          <span>REL 18–20</span>
        </div>
      </div>
    </section>
  );
}
