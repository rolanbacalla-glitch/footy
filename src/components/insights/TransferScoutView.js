"use client";

import React, { useState, useEffect, useMemo } from "react";
import { ChevronDown, Search } from "lucide-react";
import { PREMIER_LEAGUE_MANAGERS } from "../../data/premierLeagueManagers";
import { getCurrentSeasonLabel } from "../../lib/season";

const POSITION_GROUPS = [
  { id: "ALL", label: "All" },
  { id: "GK", label: "GK" },
  { id: "DEF", label: "DEF" },
  { id: "MID", label: "MID" },
  { id: "FWD", label: "FWD" },
];

function getPositionGroup(pos = "") {
  const p = String(pos || "").toUpperCase().trim();
  if (p === "G" || p === "GK" || p.includes("GOAL")) return "GK";
  if (
    p === "D" ||
    p === "CB" ||
    p === "LB" ||
    p === "RB" ||
    p === "WB" ||
    p === "LWB" ||
    p === "RWB" ||
    p.includes("DEF") ||
    p.includes("BACK")
  ) {
    return "DEF";
  }
  if (
    p === "F" ||
    p === "ST" ||
    p === "CF" ||
    p === "LW" ||
    p === "RW" ||
    p.includes("FORW") ||
    p.includes("STRIK") ||
    p.includes("WING")
  ) {
    return "FWD";
  }
  return "MID";
}

function isGoalkeeperPlayer(player, stats) {
  if (getPositionGroup(player?.pos) === "GK") return true;
  if (Number(stats?.seasonSaves || 0) > 0 && Number(stats?.seasonShots || 0) === 0) {
    return true;
  }
  return false;
}

export default function TransferScoutView({ selectedClub, activeMatch }) {
  const clubId = String(selectedClub?.id || "364");
  const clubName = selectedClub?.name || activeMatch?.clubName || "Club";
  const clubShort = selectedClub?.shortName || activeMatch?.clubShort || "CLB";

  const allClubs = useMemo(
    () =>
      Object.values(PREMIER_LEAGUE_MANAGERS).sort((a, b) =>
        a.name.localeCompare(b.name)
      ),
    []
  );

  // Default comparison club is another Premier League club (never same as active club)
  const defaultCompareClubId = useMemo(() => {
    const fallback = allClubs.find((c) => c.id !== clubId);
    return fallback ? fallback.id : clubId;
  }, [allClubs, clubId]);

  const [compareClubChoice, setCompareClubChoice] = useState({
    forClubId: null,
    targetClubId: null,
  });
  const compareClubId =
    compareClubChoice.forClubId === clubId &&
    compareClubChoice.targetClubId &&
    PREMIER_LEAGUE_MANAGERS[compareClubChoice.targetClubId]
      ? compareClubChoice.targetClubId
      : defaultCompareClubId;

  const compareClub = PREMIER_LEAGUE_MANAGERS[compareClubId] || allClubs[0];

  // Live ESPN roster state for both clubs
  const [clubRosterState, setClubRosterState] = useState({
    teamId: null,
    players: [],
    isLive: false,
    loading: true,
  });
  const [compareRosterState, setCompareRosterState] = useState({
    teamId: null,
    players: [],
    isLive: false,
    loading: true,
  });

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/club-roster?teamId=${encodeURIComponent(clubId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        setClubRosterState({
          teamId: clubId,
          players: Array.isArray(data?.players) ? data.players : [],
          isLive: Boolean(data?.isLive && Array.isArray(data?.players) && data.players.length > 0),
          loading: false,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setClubRosterState({ teamId: clubId, players: [], isLive: false, loading: false });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [clubId]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/club-roster?teamId=${encodeURIComponent(compareClubId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        setCompareRosterState({
          teamId: compareClubId,
          players: Array.isArray(data?.players) ? data.players : [],
          isLive: Boolean(data?.isLive && Array.isArray(data?.players) && data.players.length > 0),
          loading: false,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setCompareRosterState({
            teamId: compareClubId,
            players: [],
            isLive: false,
            loading: false,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [compareClubId]);

  const ownPlayers = useMemo(
    () => (clubRosterState.teamId === clubId ? clubRosterState.players : []),
    [clubRosterState, clubId]
  );
  const comparePlayers = useMemo(
    () => (compareRosterState.teamId === compareClubId ? compareRosterState.players : []),
    [compareRosterState, compareClubId]
  );

  const isLoadingOwnRoster = clubRosterState.teamId !== clubId;
  const isLoadingCompareRoster = compareRosterState.teamId !== compareClubId;

  // Player selections scoped to each team
  const [ownSelection, setOwnSelection] = useState({ teamId: null, playerId: null });
  const [compareSelection, setCompareSelection] = useState({ teamId: null, playerId: null });

  const pickDefaultOutfield = (list) =>
    list.find((p) => getPositionGroup(p.pos) !== "GK") || list[0] || null;

  const ownPlayer = useMemo(() => {
    if (ownSelection.teamId === clubId && ownSelection.playerId) {
      const match = ownPlayers.find((p) => String(p.id) === String(ownSelection.playerId));
      if (match) return match;
    }
    return pickDefaultOutfield(ownPlayers);
  }, [ownSelection, clubId, ownPlayers]);

  const comparePlayer = useMemo(() => {
    if (compareSelection.teamId === compareClubId && compareSelection.playerId) {
      const match = comparePlayers.find(
        (p) => String(p.id) === String(compareSelection.playerId)
      );
      if (match) return match;
    }
    return pickDefaultOutfield(comparePlayers);
  }, [compareSelection, compareClubId, comparePlayers]);

  // Live ESPN + Official FPL seasonal stats for both selected players
  const [ownStatsState, setOwnStatsState] = useState({ key: null, data: null });
  const [compareStatsState, setCompareStatsState] = useState({ key: null, data: null });

  const ownStatsKey = ownPlayer?.id ? `${clubId}:${String(ownPlayer.id)}` : null;
  const compareStatsKey = comparePlayer?.id
    ? `${compareClubId}:${String(comparePlayer.id)}`
    : null;

  useEffect(() => {
    if (!ownPlayer?.id || !ownStatsKey) return;
    let cancelled = false;
    const params = new URLSearchParams({
      playerId: String(ownPlayer.id),
      teamId: clubId,
    });
    if (ownPlayer.name) params.set("playerName", String(ownPlayer.name).slice(0, 64));

    fetch(`/api/player-stats?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) {
          setOwnStatsState({ key: ownStatsKey, data: data || { isLive: false } });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setOwnStatsState({ key: ownStatsKey, data: { isLive: false } });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [ownPlayer?.id, ownPlayer?.name, clubId, ownStatsKey]);

  useEffect(() => {
    if (!comparePlayer?.id || !compareStatsKey) return;
    let cancelled = false;
    const params = new URLSearchParams({
      playerId: String(comparePlayer.id),
      teamId: compareClubId,
    });
    if (comparePlayer.name) {
      params.set("playerName", String(comparePlayer.name).slice(0, 64));
    }

    fetch(`/api/player-stats?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) {
          setCompareStatsState({ key: compareStatsKey, data: data || { isLive: false } });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCompareStatsState({ key: compareStatsKey, data: { isLive: false } });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [comparePlayer?.id, comparePlayer?.name, compareClubId, compareStatsKey]);

  const ownStats = ownStatsKey && ownStatsState.key === ownStatsKey ? ownStatsState.data : null;
  const compareStats =
    compareStatsKey && compareStatsState.key === compareStatsKey
      ? compareStatsState.data
      : null;
  const isLoadingOwnStats = Boolean(ownStatsKey && ownStatsState.key !== ownStatsKey);
  const isLoadingCompareStats = Boolean(
    compareStatsKey && compareStatsState.key !== compareStatsKey
  );

  // Real squad directory filters (applied to comparison club's live ESPN roster)
  const [posFilter, setPosFilter] = useState("ALL");
  const [maxAge, setMaxAge] = useState(40);
  const [searchQuery, setSearchQuery] = useState("");

  const resetFilters = () => {
    setPosFilter("ALL");
    setMaxAge(40);
    setSearchQuery("");
  };
  const filtersModified = posFilter !== "ALL" || maxAge !== 40 || searchQuery.trim() !== "";

  const filteredCompareSquad = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return comparePlayers.filter((p) => {
      if (posFilter !== "ALL" && getPositionGroup(p.pos) !== posFilter) return false;
      if (typeof p.age === "number" && p.age > maxAge) return false;
      if (q) {
        const hay = `${p.name || ""} ${p.nationality || ""} ${p.posName || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [comparePlayers, posFilter, maxAge, searchQuery]);

  const bothGk =
    isGoalkeeperPlayer(comparePlayer, compareStats) &&
    isGoalkeeperPlayer(ownPlayer, ownStats);

  // Build strictly real head-to-head stat rows from ESPN & Official FPL
  const comparisonRows = useMemo(() => {
    const aLive = compareStats?.isLive ? compareStats : null;
    const bLive = ownStats?.isLive ? ownStats : null;
    const aFpl = aLive?.fpl || null;
    const bFpl = bLive?.fpl || null;

    const toNum = (val) => {
      if (val === null || val === undefined || val === "") return null;
      const n = Number(val);
      return Number.isFinite(n) ? n : null;
    };

    if (bothGk) {
      return [
        { label: "Season Starts (ESPN)", a: toNum(aLive?.seasonStarts), b: toNum(bLive?.seasonStarts), decimals: 0 },
        { label: "Saves (ESPN)", a: toNum(aLive?.seasonSaves), b: toNum(bLive?.seasonSaves), decimals: 0 },
        { label: "Clean Sheets (ESPN)", a: toNum(aLive?.cleanSheets), b: toNum(bLive?.cleanSheets), decimals: 0 },
        { label: "Goals Conceded (ESPN)", a: toNum(aLive?.goalsConceded), b: toNum(bLive?.goalsConceded), decimals: 0, lowerBetter: true },
        { label: "PL Minutes (FPL)", a: toNum(aFpl?.plMinutes), b: toNum(bFpl?.plMinutes), decimals: 0 },
        { label: "PL Expected Conceded (xGC)", a: toNum(aFpl?.plXgc), b: toNum(bFpl?.plXgc), decimals: 2, lowerBetter: true },
        { label: "PL Form (FPL)", a: toNum(aFpl?.plForm), b: toNum(bFpl?.plForm), decimals: 1 },
      ];
    }

    return [
      { label: "Season Starts (ESPN)", a: toNum(aLive?.seasonStarts), b: toNum(bLive?.seasonStarts), decimals: 0 },
      { label: "Goals (ESPN)", a: toNum(aLive?.seasonGoals), b: toNum(bLive?.seasonGoals), decimals: 0 },
      { label: "Assists (ESPN)", a: toNum(aLive?.seasonAssists), b: toNum(bLive?.seasonAssists), decimals: 0 },
      { label: "Shots (ESPN)", a: toNum(aLive?.seasonShots), b: toNum(bLive?.seasonShots), decimals: 0 },
      { label: "Shots on Target %", a: toNum(aLive?.shotsOnTargetPct), b: toNum(bLive?.shotsOnTargetPct), decimals: 0, suffix: "%" },
      { label: "PL Minutes (FPL)", a: toNum(aFpl?.plMinutes), b: toNum(bFpl?.plMinutes), decimals: 0 },
      { label: "PL Expected Goals (xG)", a: toNum(aFpl?.plXg), b: toNum(bFpl?.plXg), decimals: 2 },
      { label: "PL Expected Assists (xA)", a: toNum(aFpl?.plXa), b: toNum(bFpl?.plXa), decimals: 2 },
      { label: "PL Expected Involvements (xGI)", a: toNum(aFpl?.plXgi), b: toNum(bFpl?.plXgi), decimals: 2 },
      { label: "PL Form (FPL)", a: toNum(aFpl?.plForm), b: toNum(bFpl?.plForm), decimals: 1 },
    ];
  }, [compareStats, ownStats, bothGk]);

  const formatMetricVal = (val, decimals = 0, suffix = "") => {
    if (val === null || val === undefined) return "—";
    if (decimals === 0) return `${Math.round(val).toLocaleString("en-GB")}${suffix}`;
    return `${val.toFixed(decimals)}${suffix}`;
  };

  const seasonLabel =
    compareStats?.seasonLabel || ownStats?.seasonLabel || getCurrentSeasonLabel();

  return (
    <div className="w-full space-y-4">
      <p className="text-xs text-[#8A8D96] px-1">
        Live {seasonLabel} head-to-head player comparison powered directly by ESPN seasonal splits
        and Official Premier League (FPL) expected output. No modelled ratings or placeholder values.
      </p>

      <div className="w-full grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left 8 Cols: Live Club & Player Selectors + Side-by-Side Comparison */}
        <div className="xl:col-span-8 space-y-5 min-w-0">
          <div className="glass-card p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Target / Comparison Club + Player */}
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="select-compare-club"
                  className="text-xs font-medium text-[#D2F865] block mb-1.5"
                >
                  Comparison Club
                </label>
                <div className="relative">
                  <select
                    id="select-compare-club"
                    value={compareClubId}
                    onChange={(e) => {
                      const nextClubId = e.target.value;
                      setCompareClubChoice({ forClubId: clubId, targetClubId: nextClubId });
                      setCompareSelection({ teamId: nextClubId, playerId: null });
                    }}
                    className="w-full min-h-[42px] bg-[#14151A] text-white text-xs font-medium py-2 pl-4 pr-9 rounded-full border border-white/[0.09] appearance-none focus:outline-none focus:border-[#D2F865]/60 cursor-pointer"
                  >
                    {allClubs.map((c) => (
                      <option key={c.id} value={c.id} className="bg-[#14151A]">
                        {c.name} ({c.shortName})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#8A8D96] absolute right-3.5 top-3 pointer-events-none" />
                </div>
              </div>

              <div>
                <label
                  htmlFor="select-compare-player"
                  className="text-[11px] font-medium text-[#8A8D96] block mb-1.5"
                >
                  {compareClub?.shortName || "Club"} Player
                  {comparePlayers.length > 0 && (
                    <span className="ml-1.5 tabular-nums">· {comparePlayers.length} squad</span>
                  )}
                </label>
                <div className="relative">
                  <select
                    id="select-compare-player"
                    value={comparePlayer?.id || ""}
                    disabled={isLoadingCompareRoster || comparePlayers.length === 0}
                    onChange={(e) =>
                      setCompareSelection({ teamId: compareClubId, playerId: e.target.value })
                    }
                    className="w-full min-h-[42px] bg-[#14151A] text-white text-xs font-medium py-2 pl-4 pr-9 rounded-full border border-white/[0.09] appearance-none focus:outline-none focus:border-[#D2F865]/60 cursor-pointer disabled:opacity-50"
                  >
                    {comparePlayers.length === 0 ? (
                      <option value="" className="bg-[#14151A]">
                        {isLoadingCompareRoster ? "Loading live squad…" : "No squad available"}
                      </option>
                    ) : (
                      comparePlayers.map((p) => (
                        <option key={p.id} value={p.id} className="bg-[#14151A]">
                          {p.name}
                          {p.jersey ? ` (#${p.jersey})` : ""} · {p.posName || p.pos}
                          {p.age ? ` · ${p.age}` : ""}
                        </option>
                      ))
                    )}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#8A8D96] absolute right-3.5 top-3 pointer-events-none" />
                </div>
                {comparePlayer && (
                  <p className="text-[11px] text-[#6F727C] mt-1.5 pl-1 tabular-nums">
                    {compareClub?.name}
                    {comparePlayer.nationality ? ` · ${comparePlayer.nationality}` : ""}
                    {comparePlayer.age ? ` · Age ${comparePlayer.age}` : ""}
                  </p>
                )}
              </div>
            </div>

            {/* Selected Club Squad Player */}
            <div className="space-y-3">
              <div>
                <span className="text-xs font-medium text-[#8BA3F5] block mb-1.5">
                  Active Club
                </span>
                <div className="min-h-[42px] px-4 rounded-full bg-white/[0.03] border border-white/[0.07] flex items-center justify-between text-xs text-white font-medium">
                  <span className="truncate">{clubName}</span>
                  <span className="font-mono text-[11px] text-[#8A8D96]">{clubShort}</span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="select-own-player"
                  className="text-[11px] font-medium text-[#8A8D96] block mb-1.5"
                >
                  {clubShort} Player
                  {ownPlayers.length > 0 && (
                    <span className="ml-1.5 tabular-nums">· {ownPlayers.length} squad</span>
                  )}
                </label>
                <div className="relative">
                  <select
                    id="select-own-player"
                    value={ownPlayer?.id || ""}
                    disabled={isLoadingOwnRoster || ownPlayers.length === 0}
                    onChange={(e) =>
                      setOwnSelection({ teamId: clubId, playerId: e.target.value })
                    }
                    className="w-full min-h-[42px] bg-[#14151A] text-white text-xs font-medium py-2 pl-4 pr-9 rounded-full border border-white/[0.09] appearance-none focus:outline-none focus:border-[#8BA3F5]/60 cursor-pointer disabled:opacity-50"
                  >
                    {ownPlayers.length === 0 ? (
                      <option value="" className="bg-[#14151A]">
                        {isLoadingOwnRoster ? "Loading live squad…" : "No squad available"}
                      </option>
                    ) : (
                      ownPlayers.map((p) => (
                        <option key={p.id} value={p.id} className="bg-[#14151A]">
                          {p.name}
                          {p.jersey ? ` (#${p.jersey})` : ""} · {p.posName || p.pos}
                          {p.age ? ` · ${p.age}` : ""}
                        </option>
                      ))
                    )}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#8A8D96] absolute right-3.5 top-3 pointer-events-none" />
                </div>
                {ownPlayer && (
                  <p className="text-[11px] text-[#6F727C] mt-1.5 pl-1 tabular-nums">
                    {clubName}
                    {ownPlayer.nationality ? ` · ${ownPlayer.nationality}` : ""}
                    {ownPlayer.age ? ` · Age ${ownPlayer.age}` : ""}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Live Head-to-Head Output Table */}
          <div className="glass-card-deep p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.06]">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  {seasonLabel} Head-to-Head Output
                </h2>
                <p className="text-xs text-[#8A8D96] mt-0.5">
                  Recorded season totals from ESPN Athlete Splits &amp; Official FPL
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <span className="flex items-center gap-1.5 text-white font-medium">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#D2F865]" />
                  {comparePlayer?.name || "—"}
                </span>
                <span className="flex items-center gap-1.5 text-[#B7BAC3] font-medium">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#637AE0]" />
                  {ownPlayer?.name || "—"}
                </span>
              </div>
            </div>

            {isLoadingCompareStats || isLoadingOwnStats ? (
              <div className="space-y-4 py-2 animate-pulse">
                {[0, 1, 2, 3, 4, 5].map((idx) => (
                  <div key={idx} className="space-y-2">
                    <div className="flex justify-between">
                      <div className="h-3 w-36 rounded bg-white/[0.08]" />
                      <div className="h-3 w-20 rounded bg-white/[0.06]" />
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/[0.05]" />
                  </div>
                ))}
              </div>
            ) : !compareStats?.isLive && !ownStats?.isLive ? (
              <div className="py-10 text-center space-y-1.5">
                <p className="text-sm font-medium text-white">
                  Live seasonal statistics are not yet published for either selected player.
                </p>
                <p className="text-xs text-[#8A8D96]">
                  Choose another squad player from the directory to compare recorded season output.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.05]">
                {comparisonRows.map((row) => {
                  const hasA = row.a !== null;
                  const hasB = row.b !== null;
                  const maxVal = Math.max(row.a || 0, row.b || 0, 0.01);
                  const pctA = hasA ? Math.min(100, ((row.a || 0) / maxVal) * 100) : 0;
                  const pctB = hasB ? Math.min(100, ((row.b || 0) / maxVal) * 100) : 0;
                  const aLeads =
                    hasA && hasB
                      ? row.lowerBetter
                        ? row.a < row.b
                        : row.a > row.b
                      : false;
                  const bLeads =
                    hasA && hasB
                      ? row.lowerBetter
                        ? row.b < row.a
                        : row.b > row.a
                      : false;

                  return (
                    <div key={row.label} className="py-3 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                          className={`font-mono tabular-nums ${
                            aLeads ? "text-[#D2F865] font-semibold" : "text-white/90"
                          }`}
                        >
                          {formatMetricVal(row.a, row.decimals, row.suffix)}
                        </span>
                        <span className="text-[#8A8D96] text-center">{row.label}</span>
                        <span
                          className={`font-mono tabular-nums ${
                            bLeads ? "text-[#8BA3F5] font-semibold" : "text-white/90"
                          }`}
                        >
                          {formatMetricVal(row.b, row.decimals, row.suffix)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden flex justify-end">
                          <div
                            className="h-full rounded-full bg-[#D2F865] transition-all duration-300"
                            style={{ width: `${pctA}%` }}
                          />
                        </div>
                        <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#637AE0] transition-all duration-300"
                            style={{ width: `${pctB}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Availability & Discipline Footnote */}
            {(compareStats?.isLive || ownStats?.isLive) && (
              <div className="pt-4 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1">
                  <span className="text-[11px] text-[#D2F865] font-medium block">
                    {comparePlayer?.name} ({compareClub?.shortName})
                  </span>
                  <p className="text-[#8A8D96] tabular-nums">
                    {compareStats?.isLive
                      ? `Discipline: ${compareStats.seasonYellows ?? 0} YC · ${compareStats.seasonReds ?? 0} RC${
                          compareStats.fpl?.availability?.label
                            ? ` · ${compareStats.fpl.availability.label}`
                            : ""
                        }`
                      : "No seasonal splits recorded yet"}
                  </p>
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] text-[#8BA3F5] font-medium block">
                    {ownPlayer?.name} ({clubShort})
                  </span>
                  <p className="text-[#8A8D96] tabular-nums">
                    {ownStats?.isLive
                      ? `Discipline: ${ownStats.seasonYellows ?? 0} YC · ${ownStats.seasonReds ?? 0} RC${
                          ownStats.fpl?.availability?.label
                            ? ` · ${ownStats.fpl.availability.label}`
                            : ""
                        }`
                      : "No seasonal splits recorded yet"}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right 4 Cols: Live Squad Filters & Directory */}
        <div className="xl:col-span-4 space-y-5">
          <div className="glass-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-white">
                {compareClub?.shortName || "Club"} Squad Filters
              </h3>
              {filtersModified && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-[11px] text-[#D2F865] hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="space-y-4 text-xs">
              {/* Search by name or nationality */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#8A8D96] absolute left-3.5 top-3 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search player or nationality…"
                  aria-label="Search squad player or nationality"
                  className="w-full min-h-[38px] bg-[#14151A] text-white placeholder-[#6F727C] text-xs py-2 pl-9 pr-3 rounded-full border border-white/[0.09] focus:outline-none focus:border-[#D2F865]/60"
                />
              </div>

              {/* Position Group Selector */}
              <div>
                <span className="text-[#B7BAC3] block mb-2">Position</span>
                <div className="grid grid-cols-5 gap-1.5">
                  {POSITION_GROUPS.map((grp) => {
                    const active = posFilter === grp.id;
                    return (
                      <button
                        key={grp.id}
                        type="button"
                        onClick={() => setPosFilter(grp.id)}
                        aria-pressed={active}
                        className={`py-1.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                          active
                            ? "bg-[#D2F865] text-[#0E100C] border-[#D2F865]"
                            : "bg-white/[0.03] text-[#9A9DA6] border-white/[0.08] hover:text-white"
                        }`}
                      >
                        {grp.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Max Age Slider (Real ESPN Roster Ages) */}
              <div>
                <div className="flex justify-between mb-2">
                  <label htmlFor="slider-max-age" className="text-[#B7BAC3]">
                    Max Age Ceiling
                  </label>
                  <span className="font-mono text-white tabular-nums">
                    &le; {maxAge} yrs
                  </span>
                </div>
                <input
                  id="slider-max-age"
                  type="range"
                  min="18"
                  max="40"
                  step="1"
                  value={maxAge}
                  onChange={(e) => setMaxAge(parseInt(e.target.value, 10))}
                  className="w-full cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* Live Squad List */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.08]">
              <h3 className="font-display text-sm font-semibold text-white">
                {compareClub?.name} Squad ({filteredCompareSquad.length})
              </h3>
              <span className="text-[11px] text-[#8A8D96]">ESPN Roster</span>
            </div>

            {isLoadingCompareRoster ? (
              <div className="divide-y divide-white/[0.05] animate-pulse">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <div key={idx} className="py-3 space-y-1.5">
                    <div className="h-3.5 w-36 rounded bg-white/[0.08]" />
                    <div className="h-2.5 w-28 rounded bg-white/[0.05]" />
                  </div>
                ))}
              </div>
            ) : filteredCompareSquad.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#8A8D96] space-y-2.5">
                <p>No squad players match these filters.</p>
                {filtersModified && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-[#D2F865] hover:underline cursor-pointer"
                  >
                    Reset filters
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-white/[0.05] max-h-[460px] overflow-y-auto pr-1">
                {filteredCompareSquad.map((candidate) => {
                  const isSelected = String(comparePlayer?.id) === String(candidate.id);
                  return (
                    <div key={candidate.id} className="py-1 first:pt-0 last:pb-0">
                      <button
                        type="button"
                        onClick={() =>
                          setCompareSelection({
                            teamId: compareClubId,
                            playerId: String(candidate.id),
                          })
                        }
                        aria-pressed={isSelected}
                        className={`w-full text-left px-2.5 py-2.5 rounded-xl transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[#D2F865]/[0.08]"
                            : "hover:bg-white/[0.04]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors ${
                                isSelected
                                  ? "bg-[#D2F865] shadow-[0_0_8px_rgba(210,248,101,0.7)]"
                                  : "bg-white/20"
                              }`}
                              aria-hidden="true"
                            />
                            <span
                              className={`text-sm truncate ${
                                isSelected
                                  ? "font-semibold text-white"
                                  : "font-medium text-white/90"
                              }`}
                            >
                              {candidate.name}
                            </span>
                          </span>
                          {candidate.jersey && (
                            <span className="font-mono text-xs text-[#D2F865] tabular-nums shrink-0">
                              #{candidate.jersey}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between text-xs text-[#8A8D96] mt-1 pl-3.5">
                          <span className="truncate">
                            {candidate.posName || candidate.pos || "Squad"}
                            {candidate.nationality ? ` · ${candidate.nationality}` : ""}
                          </span>
                          {typeof candidate.age === "number" && (
                            <span className="font-mono text-white/80 tabular-nums shrink-0">
                              Age {candidate.age}
                            </span>
                          )}
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
