"use client";

import React, { useMemo, useState } from "react";
import { Calendar, MapPin, Clock, Tv, ArrowUpRight } from "lucide-react";
import ClubBadge from "./ClubBadge";
import { SlidingSegmentedTabs } from "./SlidingSegmentedTabs";

function formatMonthKey(isoDate) {
  if (!isoDate) return "Scheduled";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "Scheduled";
  return d.toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "Europe/London",
  });
}

export default function FixturesView({
  selectedClub,
  liveSchedule,
  onSelectFixture,
  onOpenAllScores,
}) {
  const [scope, setScope] = useState("upcoming");
  const [venueFilter, setVenueFilter] = useState("all");
  const [compFilter, setCompFilter] = useState("all");

  const upcomingCount =
    (liveSchedule?.live?.length || 0) + (liveSchedule?.upcoming?.length || 0);
  const recentCount = liveSchedule?.recent?.length || 0;

  const filteredFixtures = useMemo(() => {
    const live = liveSchedule?.live || [];
    const upcoming = liveSchedule?.upcoming || [];
    const recent = liveSchedule?.recent || [];
    const baseList = scope === "upcoming" ? [...live, ...upcoming] : recent;
    return baseList.filter((fx) => {
      if (venueFilter === "home" && !fx.isHome) return false;
      if (venueFilter === "away" && fx.isHome) return false;
      if (compFilter === "pl") {
        const comp = String(fx.competition || "").toLowerCase();
        if (!comp.includes("premier")) return false;
      }
      if (compFilter === "cups") {
        const comp = String(fx.competition || "").toLowerCase();
        if (comp.includes("premier")) return false;
      }
      return true;
    });
  }, [liveSchedule, scope, venueFilter, compFilter]);

  const groupedByMonth = useMemo(() => {
    const groups = new Map();
    for (const fx of filteredFixtures) {
      const monthLabel = formatMonthKey(fx.date);
      if (!groups.has(monthLabel)) groups.set(monthLabel, []);
      groups.get(monthLabel).push(fx);
    }
    return Array.from(groups.entries());
  }, [filteredFixtures]);

  const clubName = selectedClub?.name || "Club";

  return (
    <section
      aria-label={`${clubName} full fixture calendar`}
      className="space-y-5"
    >
      {/* Top Filter & Controls Bar */}
      <div className="glass-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <SlidingSegmentedTabs
            tabs={[
              { id: "upcoming", label: `Upcoming (${upcomingCount})` },
              { id: "recent", label: `Results (${recentCount})` },
            ]}
            value={scope}
            onChange={setScope}
            layoutId="fixtures-scope-pill"
            ariaLabel="Toggle upcoming fixtures or recent results"
            size="sm"
          />

          <SlidingSegmentedTabs
            tabs={[
              { id: "all", label: "All Venues" },
              { id: "home", label: "Home" },
              { id: "away", label: "Away" },
            ]}
            value={venueFilter}
            onChange={setVenueFilter}
            layoutId="fixtures-venue-pill"
            ariaLabel="Filter fixtures by home or away"
            size="sm"
          />

          <SlidingSegmentedTabs
            tabs={[
              { id: "all", label: "All Comps" },
              { id: "pl", label: "Premier League" },
              { id: "cups", label: "Europe & Cups" },
            ]}
            value={compFilter}
            onChange={setCompFilter}
            layoutId="fixtures-comp-pill"
            ariaLabel="Filter fixtures by competition"
            size="sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 text-[11px] text-[#8A8D96] font-mono">
            <Calendar className="w-3.5 h-3.5 text-[#D2F865]" />
            <span>All kick-offs UK (GMT/BST)</span>
          </div>
          {onOpenAllScores && (
            <button
              type="button"
              onClick={onOpenAllScores}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-xs font-medium text-[#D4D6DC] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>All Teams Today</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Month-by-Month Fixture Groups */}
      {groupedByMonth.length === 0 ? (
        <div className="py-12 border-t border-b border-white/[0.06] text-center text-sm text-[#8A8D96]">
          No {scope === "upcoming" ? "upcoming fixtures" : "recent results"} match the selected filters.
        </div>
      ) : (
        <div className="space-y-8 pt-1">
          {groupedByMonth.map(([monthLabel, items]) => (
            <div key={monthLabel}>
              <div className="flex items-baseline justify-between px-1 pb-2.5 border-b border-white/[0.08]">
                <h2 className="font-display text-sm sm:text-base font-semibold text-white tracking-tight">
                  {monthLabel}
                </h2>
                <span className="font-mono text-[11px] text-[#8A8D96] tabular-nums">
                  {items.length} {items.length === 1 ? "match" : "matches"}
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 lg:gap-x-10">
                {items.map((fx) => {
                  const dateObj = fx.date ? new Date(fx.date) : null;
                  const dateStr =
                    dateObj && !Number.isNaN(dateObj.getTime())
                      ? dateObj.toLocaleDateString("en-GB", {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                          timeZone: "Europe/London",
                        })
                      : "TBC";
                  const timeStr =
                    dateObj && !Number.isNaN(dateObj.getTime())
                      ? dateObj.toLocaleTimeString("en-GB", {
                          hour: "2-digit",
                          minute: "2-digit",
                          timeZone: "Europe/London",
                        })
                      : "TBC";
                  const compLower = String(fx.competition || "").toLowerCase();
                  const derivedCode =
                    fx.competitionCode ||
                    (compLower.includes("champions")
                      ? "UCL"
                      : compLower.includes("conference")
                        ? "UECL"
                        : compLower.includes("europa")
                          ? "UEL"
                          : compLower.includes("fa cup")
                            ? "FAC"
                            : compLower.includes("efl") || compLower.includes("carabao") || compLower.includes("league cup")
                              ? "EFL"
                              : compLower.includes("community shield")
                                ? "CS"
                                : "PL");
                  const isEuropean =
                    fx.isEuropean ?? ["UCL", "UEL", "UECL"].includes(derivedCode);
                  const isCup = derivedCode !== "PL";
                  const oppName = fx.opponent || (fx.isHome ? fx.awayTeam : fx.homeTeam) || "Opponent";

                  const isLive = Boolean(fx.isLive);
                  const isFinished = scope === "recent" && !isLive;

                  return (
                    <button
                      key={fx.id}
                      type="button"
                      onClick={() => onSelectFixture && onSelectFixture(fx.id)}
                      className="w-full py-4 px-1.5 sm:px-2 border-b border-white/[0.06] hover:bg-white/[0.025] text-left flex items-center justify-between gap-3 group cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <ClubBadge
                          clubId={fx.opponentId}
                          name={oppName}
                          logoUrl={fx.opponentLogo}
                          size="md"
                          className="shrink-0"
                        />

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mb-0.5">
                            {(isLive || isFinished) && (
                              <>
                                <span
                                  className={`inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider shrink-0 ${
                                    isLive ? "text-[#FF4D5A] font-bold" : "text-[#8A8D96]"
                                  }`}
                                >
                                  {isLive && (
                                    <span
                                      className="relative flex h-1.5 w-1.5 shrink-0"
                                      aria-hidden="true"
                                    >
                                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF2636] opacity-75" />
                                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#FF2636]" />
                                    </span>
                                  )}
                                  <span>{isLive ? "Live" : "Finished"}</span>
                                </span>
                                <span className="text-white/20" aria-hidden="true">
                                  ·
                                </span>
                              </>
                            )}
                            <span
                              className={`font-mono text-[10px] font-semibold uppercase tracking-wider ${
                                isEuropean
                                  ? "text-[#A5B8FF]"
                                  : isCup
                                    ? "text-[#FCD38D]"
                                    : "text-[#B7BAC3]"
                              }`}
                            >
                              {derivedCode}
                            </span>
                            <span className="text-white/20" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-[10px] font-mono uppercase tracking-wider text-[#8A8D96]">
                              {fx.isHome ? "Home" : "Away"}
                            </span>
                            {fx.venue && (
                              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-[#6F727C] truncate ml-1">
                                <MapPin className="w-3 h-3 shrink-0" />
                                <span className="truncate max-w-[160px]">{fx.venue}</span>
                              </span>
                            )}
                          </div>

                          <div className="text-sm sm:text-[15px] font-semibold text-white group-hover:text-[#D2F865] transition-colors truncate">
                            {fx.isHome ? `${clubName} vs ${oppName}` : `${oppName} vs ${clubName}`}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5 text-[11px] text-[#8A8D96]">
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                              <Clock className="w-3 h-3 text-[#6F727C]" />
                              {dateStr} · {timeStr}
                            </span>
                            {fx.broadcast && scope === "upcoming" && (
                              <span className="inline-flex items-center gap-1 text-[#A5B8FF]/85">
                                <Tv className="w-3 h-3" />
                                {fx.broadcast}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {scope === "recent" && fx.score ? (
                          <span
                            className={`font-mono text-sm font-bold tabular-nums ${
                              fx.result === "W"
                                ? "text-[#A7E87A]"
                                : fx.result === "L"
                                  ? "text-[#F2858E]"
                                  : "text-white/85"
                            }`}
                          >
                            {fx.score}
                          </span>
                        ) : (
                          <ArrowUpRight className="w-4 h-4 text-[#6F727C] group-hover:text-[#D2F865] transition-colors" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
