"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CalendarDays,
  RefreshCw,
  Search,
  Tv,
  MapPin,
  ArrowUpRight,
} from "lucide-react";
import ClubBadge from "./ClubBadge";
import { SlidingSegmentedTabs } from "./SlidingSegmentedTabs";
import { PREMIER_LEAGUE_MANAGERS } from "../../data/premierLeagueManagers";

const COMP_PRIORITY = {
  PL: 1,
  UCL: 2,
  UEL: 3,
  UECL: 4,
  FAC: 5,
  EFL: 6,
  CS: 7,
};

function getLondonDateKey(dateObj = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(dateObj);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  return `${year}-${month}-${day}`;
}

function addDaysToKey(dateKey, deltaDays) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(
    dt.getUTCDate()
  ).padStart(2, "0")}`;
}

function formatDayMeta(dateKey, todayKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const [ty, tm, td] = todayKey.split("-").map(Number);
  const todayUtc = new Date(Date.UTC(ty, tm - 1, td, 12, 0, 0));
  const diffDays = Math.round((dt.getTime() - todayUtc.getTime()) / 86400000);

  const weekday = dt.toLocaleDateString("en-GB", {
    weekday: "short",
    timeZone: "UTC",
  });
  const dayNum = dt.toLocaleDateString("en-GB", {
    day: "numeric",
    timeZone: "UTC",
  });
  const fullLabel = dt.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const relativeLabel =
    diffDays === 0
      ? "Today"
      : diffDays === 1
      ? "Tomorrow"
      : diffDays === -1
      ? "Yesterday"
      : weekday;

  return { weekday, dayNum, fullLabel, relativeLabel, diffDays };
}

function formatUkTime(isoDate) {
  if (!isoDate) return "TBD";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "TBD";
  return d.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  });
}

function getKickoffSlotLabel(timeStr) {
  if (!timeStr || timeStr === "TBD") return "Time to be confirmed";
  const [hh, mm] = timeStr.split(":").map(Number);
  const mins = hh * 60 + (mm || 0);
  if (mins < 14 * 60) return "Early Kick-off";
  if (mins < 16 * 60 + 30) return "Afternoon Slot";
  if (mins < 19 * 60) return "Late Afternoon";
  return "Evening Kick-off";
}

function MatchRow({ match, selectedClubId, onOpenMatch }) {
  const isHomePl = Boolean(match.homeTeamId && PREMIER_LEAGUE_MANAGERS[match.homeTeamId]);
  const isAwayPl = Boolean(match.awayTeamId && PREMIER_LEAGUE_MANAGERS[match.awayTeamId]);
  const isSelectedClubInvolved =
    String(match.homeTeamId) === String(selectedClubId) ||
    String(match.awayTeamId) === String(selectedClubId);
  const canInspect = isHomePl || isAwayPl;

  const targetClubId = isSelectedClubInvolved
    ? String(selectedClubId)
    : isHomePl
    ? String(match.homeTeamId)
    : isAwayPl
    ? String(match.awayTeamId)
    : null;

  const isLive = Boolean(match.isLive);
  const isFinished = match.state === "post";
  const isUpcoming = match.state === "pre";
  const ukTime = formatUkTime(match.date);
  const isWinHome = isFinished && match.homeScore > match.awayScore;
  const isWinAway = isFinished && match.awayScore > match.homeScore;

  return (
    <button
      type="button"
      onClick={() => canInspect && onOpenMatch && onOpenMatch(targetClubId, match.id)}
      disabled={!canInspect}
      className={`group relative w-full text-left px-2 sm:px-3.5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4 transition-colors ${
        canInspect ? "cursor-pointer hover:bg-white/[0.035]" : "cursor-default"
      } ${isSelectedClubInvolved ? "bg-[#D2F865]/[0.05]" : ""}`}
    >
      {isSelectedClubInvolved && (
        <span
          aria-hidden="true"
          className="absolute left-0 top-0 bottom-0 w-0.5 bg-[#D2F865]"
        />
      )}
      {/* Left: Time / Live Clock / Full-Time Status */}
      <div className="sm:w-[88px] shrink-0 flex sm:flex-col items-center sm:items-start justify-between sm:justify-center gap-1">
        {isLive ? (
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#FF6B76] tabular-nums whitespace-nowrap">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FF2636] animate-ping" aria-hidden="true" />
            {match.displayClock || "LIVE"}
          </span>
        ) : match.isPostponed ? (
          <span className="font-mono text-xs font-medium text-[#F4BA5B] tabular-nums">
            P-P
          </span>
        ) : match.isCancelled ? (
          <span className="font-mono text-xs font-medium text-[#F2858E] tabular-nums">
            Canc.
          </span>
        ) : isFinished ? (
          <span className="font-mono text-xs font-medium text-[#B7BAC3] tabular-nums">
            {match.statusText || "FT"}
          </span>
        ) : (
          <span className="font-mono text-xs sm:text-[13px] font-semibold text-white tabular-nums">
            {ukTime}
          </span>
        )}
        <span className="text-[10px] text-[#6F727C] truncate sm:max-w-full">
          {match.competitionCode}
          {isSelectedClubInvolved && (
            <span className="text-[#D2F865]"> · Your club</span>
          )}
        </span>
      </div>

      {/* Centre: Scan-friendly symmetric matchup grid */}
      <div className="flex-1 min-w-0 grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 sm:gap-4">
        {/* Home */}
        <div className="flex items-center justify-end gap-2 sm:gap-2.5 min-w-0">
          <div className="min-w-0 text-right">
            <div
              className={`text-xs sm:text-sm truncate ${
                isLive || isWinHome || String(match.homeTeamId) === String(selectedClubId)
                  ? "font-semibold text-white"
                  : isFinished && isWinAway
                  ? "font-normal text-[#8A8D96]"
                  : "font-medium text-white/90"
              }`}
            >
              {match.homeTeam}
            </div>
            {match.homeRecord && (
              <div className="hidden md:block text-[10px] font-mono text-[#6F727C] tabular-nums">
                {match.homeRecord}
              </div>
            )}
          </div>
          <ClubBadge
            clubId={match.homeTeamId}
            name={match.homeTeam}
            shortName={match.homeShort}
            logoUrl={match.homeLogo}
            size="sm"
          />
        </div>

        {/* Score / Kickoff Anchor */}
        <div
          className={`min-w-[54px] sm:min-w-[64px] text-center font-mono tabular-nums ${
            isLive
              ? "px-2.5 py-1 rounded-full bg-[#FF2636]/15 border border-[#FF2636]/35 text-white text-sm font-bold"
              : isFinished
              ? "text-white text-sm sm:text-[15px] font-semibold tracking-tight"
              : "text-[#6F727C] text-xs font-medium"
          }`}
        >
          {isUpcoming && !match.isPostponed ? "vs" : match.isPostponed ? "—" : `${match.homeScore} – ${match.awayScore}`}
        </div>

        {/* Away */}
        <div className="flex items-center justify-start gap-2 sm:gap-2.5 min-w-0">
          <ClubBadge
            clubId={match.awayTeamId}
            name={match.awayTeam}
            shortName={match.awayShort}
            logoUrl={match.awayLogo}
            size="sm"
          />
          <div className="min-w-0 text-left">
            <div
              className={`text-xs sm:text-sm truncate ${
                isLive || isWinAway || String(match.awayTeamId) === String(selectedClubId)
                  ? "font-semibold text-white"
                  : isFinished && isWinHome
                  ? "font-normal text-[#8A8D96]"
                  : "font-medium text-white/90"
              }`}
            >
              {match.awayTeam}
            </div>
            {match.awayRecord && (
              <div className="hidden md:block text-[10px] font-mono text-[#6F727C] tabular-nums">
                {match.awayRecord}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right: Venue / Broadcast / Open cue */}
      <div className="hidden lg:flex items-center justify-end gap-3 w-[230px] shrink-0 text-[11px] text-[#8A8D96]">
        <div className="min-w-0 text-right">
          {match.venue && (
            <div className="flex items-center justify-end gap-1 truncate">
              <MapPin className="w-3 h-3 text-[#6F727C] shrink-0" />
              <span className="truncate">{match.venue}</span>
            </div>
          )}
          {match.broadcast && (
            <div className="flex items-center justify-end gap-1 text-[10px] text-[#6F727C] truncate mt-0.5">
              <Tv className="w-3 h-3 shrink-0" />
              <span className="truncate">{match.broadcast}</span>
            </div>
          )}
        </div>
        {canInspect && (
          <ArrowUpRight className="w-4 h-4 text-[#6F727C] group-hover:text-[#D2F865] shrink-0" />
        )}
      </div>
    </button>
  );
}

export default function ScoresFixturesView({
  selectedClub,
  onSelectMatch,
  onOpenClubSchedule,
}) {
  const todayKey = useMemo(() => getLondonDateKey(new Date()), []);
  const tomorrowKey = useMemo(() => addDaysToKey(todayKey, 1), [todayKey]);

  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [byDate, setByDate] = useState({});
  const [errorDate, setErrorDate] = useState(null);
  const [groupBy, setGroupBy] = useState("competition"); // "competition" | "time"
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "live" | "pre" | "post"
  const [compFilter, setCompFilter] = useState("all"); // "all" | "pl" | "cups" | "uefa"
  const [search, setSearch] = useState("");
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const dateInputRef = useRef(null);

  const [manualRefreshing, setManualRefreshing] = useState(false);

  const loadDate = useCallback(async (dateKey, { silent = false } = {}) => {
    if (!silent) {
      setManualRefreshing(true);
      setErrorDate((curr) => (curr === dateKey ? null : curr));
    }
    try {
      const res = await fetch(`/api/live-scores?date=${encodeURIComponent(dateKey)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setByDate((prev) => ({ ...prev, [dateKey]: json }));
      setErrorDate((curr) => (curr === dateKey ? null : curr));
    } catch {
      if (!silent) setErrorDate(dateKey);
    } finally {
      if (!silent) {
        setManualRefreshing(false);
      }
    }
  }, []);

  // Load selected date + silently prefetch Tomorrow so Today <-> Tomorrow is instant
  useEffect(() => {
    let cancelled = false;

    const fetchIntoCache = async (dateKey, isPrimary) => {
      try {
        const res = await fetch(`/api/live-scores?date=${encodeURIComponent(dateKey)}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!cancelled) {
          setByDate((prev) => ({ ...prev, [dateKey]: json }));
          if (isPrimary) setErrorDate((curr) => (curr === dateKey ? null : curr));
        }
      } catch {
        if (!cancelled && isPrimary) {
          setErrorDate(dateKey);
        }
      }
    };

    if (!byDate[selectedDate]) {
      fetchIntoCache(selectedDate, true);
    }
    if (selectedDate === todayKey && !byDate[tomorrowKey]) {
      fetchIntoCache(tomorrowKey, false);
    }

    return () => {
      cancelled = true;
    };
  }, [selectedDate, todayKey, tomorrowKey, byDate]);

  // Auto-refresh active day every 25s when live matches exist (or 60s for Today)
  const activePayload = byDate[selectedDate] || null;
  const activeHasLive = (activePayload?.liveCount || 0) > 0;
  useEffect(() => {
    if (selectedDate !== todayKey && !activeHasLive) return;
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      loadDate(selectedDate, { silent: true });
    }, activeHasLive ? 25000 : 60000);
    return () => clearInterval(interval);
  }, [selectedDate, todayKey, activeHasLive, loadDate]);

  // Rolling 7-day strip centered around today when near today, or around selectedDate
  const dateStrip = useMemo(() => {
    const anchor = (() => {
      const diff = formatDayMeta(selectedDate, todayKey).diffDays;
      return Math.abs(diff) <= 3 ? todayKey : selectedDate;
    })();
    return [-2, -1, 0, 1, 2, 3, 4].map((offset) => {
      const key = addDaysToKey(anchor, offset);
      return { key, ...formatDayMeta(key, todayKey) };
    });
  }, [selectedDate, todayKey]);

  const rawMatches = useMemo(() => activePayload?.matches || [], [activePayload]);
  const selectedMeta = useMemo(
    () => formatDayMeta(selectedDate, todayKey),
    [selectedDate, todayKey]
  );

  const counts = useMemo(() => {
    let live = 0;
    let pre = 0;
    let post = 0;
    for (const m of rawMatches) {
      if (m.isLive) live += 1;
      else if (m.state === "post") post += 1;
      else pre += 1;
    }
    return { all: rawMatches.length, live, pre, post };
  }, [rawMatches]);

  const filteredMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rawMatches.filter((m) => {
      if (statusFilter === "live" && !m.isLive) return false;
      if (statusFilter === "pre" && m.state !== "pre") return false;
      if (statusFilter === "post" && m.state !== "post") return false;
      if (compFilter === "pl" && m.competitionCode !== "PL") return false;
      if (compFilter === "uefa" && !m.isEuropean) return false;
      if (
        compFilter === "cups" &&
        !["FAC", "EFL", "CS"].includes(m.competitionCode)
      ) {
        return false;
      }
      if (q) {
        const hay = `${m.homeTeam} ${m.awayTeam} ${m.competition} ${m.venue || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rawMatches, statusFilter, compFilter, search]);

  const groupedSections = useMemo(() => {
    const map = new Map();
    if (groupBy === "time") {
      for (const m of filteredMatches) {
        const ukTime = formatUkTime(m.date);
        const key = `time-${ukTime}`;
        if (!map.has(key)) {
          map.set(key, {
            key,
            title: ukTime === "TBD" ? "Time TBC" : `${ukTime} UK`,
            subtitle: getKickoffSlotLabel(ukTime),
            order: ukTime === "TBD" ? "99:99" : ukTime,
            matches: [],
          });
        }
        map.get(key).matches.push(m);
      }
      return Array.from(map.values()).sort((a, b) => a.order.localeCompare(b.order));
    }

    for (const m of filteredMatches) {
      const key = m.competitionCode || m.competition;
      if (!map.has(key)) {
        map.set(key, {
          key,
          title: m.competition,
          subtitle: m.isEuropean ? "UEFA Competition" : m.competitionCode === "PL" ? "England · Top Flight" : "Domestic Cup",
          order: COMP_PRIORITY[m.competitionCode] ?? 99,
          matches: [],
        });
      }
      map.get(key).matches.push(m);
    }
    return Array.from(map.values()).sort(
      (a, b) => a.order - b.order || a.title.localeCompare(b.title)
    );
  }, [filteredMatches, groupBy]);

  const toggleGroup = (key) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const isLoading = !activePayload && errorDate !== selectedDate;
  const isRefreshing = manualRefreshing && Boolean(activePayload);
  const hasActiveFilters = statusFilter !== "all" || compFilter !== "all" || search.trim() !== "";
  const clubName = selectedClub?.name || "Club";

  return (
    <section
      aria-label="Scores and Fixtures daily schedule"
      className="space-y-5"
    >
      {/* Top Day Navigation Card (FotMob / Flashscore rolling strip + Jump to Date + Quick Club Link) */}
      <div className="glass-card-deep p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <h2 className="font-display text-lg font-semibold text-white tracking-tight">
                {selectedMeta.relativeLabel === "Today" ||
                selectedMeta.relativeLabel === "Tomorrow" ||
                selectedMeta.relativeLabel === "Yesterday"
                  ? `${selectedMeta.relativeLabel}'s Matches`
                  : "Matchday Schedule"}
              </h2>
              <span className="text-xs text-[#8A8D96]">{selectedMeta.fullLabel}</span>
              {activeHasLive && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-[#FF6B76] tabular-nums">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#FF2636] animate-ping" aria-hidden="true" />
                  {activePayload.liveCount} live now
                </span>
              )}
            </div>
            <p className="text-xs text-[#8A8D96] mt-0.5 tabular-nums">
              {isLoading
                ? "Loading all matches across Premier League, domestic cups, and UEFA…"
                : `${counts.all} ${counts.all === 1 ? "match" : "matches"} · All kick-off times in UK (GMT/BST)`}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {selectedDate !== todayKey && (
              <button
                type="button"
                onClick={() => setSelectedDate(todayKey)}
                className="min-h-[38px] px-3.5 rounded-full bg-[#D2F865]/14 hover:bg-[#D2F865]/22 border border-[#D2F865]/35 text-xs font-medium text-[#D2F865] transition-colors cursor-pointer whitespace-nowrap"
              >
                Back to Today
              </button>
            )}

            <button
              type="button"
              onClick={() => onOpenClubSchedule && onOpenClubSchedule()}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-xs font-medium text-[#D4D6DC] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{clubName} Season Schedule</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => loadDate(selectedDate)}
              disabled={isRefreshing || isLoading}
              aria-label="Refresh matches for selected date"
              className="w-9 h-9 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[#D4D6DC] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing || isLoading ? "animate-spin text-[#D2F865]" : ""}`}
              />
            </button>
          </div>
        </div>

        {/* Horizontal 7-Day Rolling Strip + Prev/Next + Native Calendar Picker */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(addDaysToKey(selectedDate, -1))}
            aria-label="Previous day"
            className="w-9 h-12 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.07] text-[#D4D6DC] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div
            role="tablist"
            aria-label="Select matchday date"
            className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto pb-0.5"
          >
            {dateStrip.map((day) => {
              const isSelected = day.key === selectedDate;
              const isToday = day.key === todayKey;
              const dayPayload = byDate[day.key];
              const matchCount = dayPayload?.totalCount;
              return (
                <button
                  key={day.key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedDate(day.key)}
                  className={`flex-1 min-w-[78px] min-h-[54px] px-2.5 py-1.5 rounded-xl border transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 whitespace-nowrap ${
                    isSelected
                      ? "bg-[#D2F865] text-[#0E100C] border-[#D2F865] font-semibold shadow-[0_6px_18px_-6px_rgba(210,248,101,0.55)]"
                      : isToday
                      ? "bg-white/[0.07] text-white border-[#D2F865]/35 hover:bg-white/[0.1]"
                      : "bg-white/[0.03] text-[#B7BAC3] border-white/[0.06] hover:bg-white/[0.07] hover:text-white"
                  }`}
                >
                  <span
                    className={`text-[10px] leading-none ${
                      isSelected ? "text-[#0E100C]/75 font-semibold" : "text-[#8A8D96]"
                    }`}
                  >
                    {day.relativeLabel}
                  </span>
                  <span className="font-mono text-xs tabular-nums leading-tight mt-0.5">
                    {day.dayNum}
                    {typeof matchCount === "number" && (
                      <span
                        className={`ml-1 text-[10px] ${
                          isSelected ? "text-[#0E100C]/65" : "text-[#6F727C]"
                        }`}
                      >
                        ({matchCount})
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setSelectedDate(addDaysToKey(selectedDate, 1))}
            aria-label="Next day"
            className="w-9 h-12 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.07] text-[#D4D6DC] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          {/* Compact Jump-to-Date Picker */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                if (dateInputRef.current?.showPicker) {
                  dateInputRef.current.showPicker();
                } else {
                  dateInputRef.current?.focus();
                  dateInputRef.current?.click();
                }
              }}
              aria-label="Jump to any date"
              title="Jump to date"
              className="w-10 h-12 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.07] text-[#D4D6DC] flex items-center justify-center transition-colors cursor-pointer"
            >
              <CalendarDays className="w-4 h-4" />
            </button>
            <input
              ref={dateInputRef}
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) {
                  setSelectedDate(e.target.value);
                }
              }}
              aria-label="Pick a specific date"
              className="sr-only"
              tabIndex={-1}
            />
          </div>
        </div>

        {/* Filter & Grouping Toolbar */}
        <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <SlidingSegmentedTabs
              tabs={[
                { id: "all", label: `All (${counts.all})` },
                { id: "live", label: `Live (${counts.live})` },
                { id: "pre", label: `Upcoming (${counts.pre})` },
                { id: "post", label: `Finished (${counts.post})` },
              ]}
              value={statusFilter}
              onChange={setStatusFilter}
              layoutId="scores-status-pill"
              ariaLabel="Filter matches by status"
              size="sm"
            />

            <SlidingSegmentedTabs
              tabs={[
                { id: "all", label: "All Comps" },
                { id: "pl", label: "PL" },
                { id: "cups", label: "Cups" },
                { id: "uefa", label: "UEFA" },
              ]}
              value={compFilter}
              onChange={setCompFilter}
              layoutId="scores-comp-pill"
              ariaLabel="Filter matches by competition"
              size="sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SlidingSegmentedTabs
              tabs={[
                { id: "competition", label: "By League" },
                { id: "time", label: "By Kick-off" },
              ]}
              value={groupBy}
              onChange={setGroupBy}
              layoutId="scores-group-pill"
              ariaLabel="Group matches by competition or kick-off time"
              size="sm"
            />

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#8A8D96] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search team…"
                aria-label="Search matches by team, competition, or venue"
                className="h-9 pl-8 pr-3 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs text-white placeholder:text-[#5E616B] focus:outline-none focus:border-[#D2F865]/50 w-36 sm:w-44"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Content: Loading / Error / Empty / Collapsible Grouped Accordions */}
      {isLoading ? (
        <div className="border-t border-b border-white/[0.06] divide-y divide-white/[0.05]">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="px-2 sm:px-3.5 py-4 flex items-center gap-4 animate-pulse">
              <div className="w-16 h-4 rounded bg-white/[0.07]" />
              <div className="flex-1 h-5 rounded bg-white/[0.05]" />
              <div className="w-32 h-4 rounded bg-white/[0.05] hidden lg:block" />
            </div>
          ))}
        </div>
      ) : errorDate === selectedDate && !activePayload ? (
        <div className="glass-card p-8 text-center space-y-3">
          <p className="text-sm text-white font-medium">
            Unable to load matches for {selectedMeta.fullLabel}.
          </p>
          <button
            type="button"
            onClick={() => loadDate(selectedDate)}
            className="px-4 py-2 rounded-full bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-medium text-white cursor-pointer"
          >
            Try again
          </button>
        </div>
      ) : groupedSections.length === 0 ? (
        <div className="glass-card p-10 text-center space-y-3">
          <p className="text-sm font-medium text-white">
            {rawMatches.length === 0
              ? `No Premier League, domestic cup, or UEFA matches scheduled on ${selectedMeta.fullLabel}.`
              : "No matches match your current filters."}
          </p>
          <div className="flex items-center justify-center gap-3 flex-wrap text-xs">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("all");
                  setCompFilter("all");
                  setSearch("");
                }}
                className="px-3.5 py-2 rounded-full bg-[#D2F865]/15 border border-[#D2F865]/35 text-[#D2F865] font-medium cursor-pointer"
              >
                Reset filters
              </button>
            )}
            {selectedDate !== tomorrowKey && (
              <button
                type="button"
                onClick={() => setSelectedDate(tomorrowKey)}
                className="px-3.5 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-white cursor-pointer"
              >
                Check Tomorrow
              </button>
            )}
            {selectedDate !== todayKey && (
              <button
                type="button"
                onClick={() => setSelectedDate(todayKey)}
                className="px-3.5 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-white cursor-pointer"
              >
                Back to Today
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-7 pt-1">
          {groupedSections.map((group) => {
            const isCollapsed = Boolean(collapsedGroups[group.key]);
            const groupLiveCount = group.matches.filter((m) => m.isLive).length;
            return (
              <div key={group.key}>
                <button
                  type="button"
                  onClick={() => toggleGroup(group.key)}
                  aria-expanded={!isCollapsed}
                  className="w-full px-2 sm:px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-white/[0.025] border-b border-white/[0.08] transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-baseline gap-2.5 min-w-0 flex-wrap">
                    <h3 className="font-display text-sm font-semibold text-white">
                      {group.title}
                    </h3>
                    <span className="text-[11px] text-[#8A8D96]">
                      {group.subtitle}
                    </span>
                    <span className="text-[11px] font-mono text-[#6F727C] tabular-nums">
                      · {group.matches.length}{" "}
                      {group.matches.length === 1 ? "match" : "matches"}
                    </span>
                    {groupLiveCount > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-[#FF6B76] tabular-nums">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#FF2636] animate-ping" aria-hidden="true" />
                        {groupLiveCount} live
                      </span>
                    )}
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-[#8A8D96] shrink-0 transition-transform duration-150 ${
                      isCollapsed ? "-rotate-90" : ""
                    }`}
                  />
                </button>

                {!isCollapsed && (
                  <div className="divide-y divide-white/[0.05] border-b border-white/[0.05]">
                    {group.matches.map((match) => (
                      <MatchRow
                        key={match.id}
                        match={match}
                        selectedClubId={selectedClub?.id}
                        onOpenMatch={onSelectMatch}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6F727C] px-1">
            <span>
              Select any Premier League fixture to open it directly in Match Centre.
            </span>
            <span className="font-mono tabular-nums" suppressHydrationWarning>
              {activePayload?.updatedAt
                ? `Updated ${new Date(activePayload.updatedAt).toLocaleTimeString("en-GB", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: "Europe/London",
                  })} UK`
                : ""}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
