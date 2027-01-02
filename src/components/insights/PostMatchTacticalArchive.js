"use client";

import React, { useState } from "react";
import { SlidingSegmentedTabs } from "./SlidingSegmentedTabs";

export default function PostMatchTacticalArchive({
  match,
  selectedClub,
  isLoading = false,
}) {
  const [activeShotId, setActiveShotId] = useState(null);
  const [filterOutcome, setFilterOutcome] = useState("all");

  const clubName =
    selectedClub?.name || match?.clubName || match?.homeTeam || "Club";
  const matchContextLabel = match?.title
    ? `${match.title}${match.score ? ` (${match.score})` : ""}`
    : null;

  // Strictly real recorded goal/shot events from the live match feed (zero placeholder shots)
  const rawShots = isLoading
    ? []
    : Array.isArray(match?.shots)
    ? match.shots
    : [];

  const shots = rawShots.map((s, idx) => ({
    ...s,
    id: s.id ?? `shot-${idx}`,
    xG:
      typeof s.xG === "number"
        ? s.xG
        : typeof s.xg === "number"
        ? s.xg
        : null,
    min: s.min || s.minute || "",
  }));

  const hasXgValues = shots.some((s) => typeof s.xG === "number");

  const filteredShots =
    filterOutcome === "all"
      ? shots
      : shots.filter((s) => s.outcome === filterOutcome);

  const selectedShot =
    filteredShots.find((s) => s.id === activeShotId) ||
    filteredShots[0] ||
    shots[0] ||
    null;

  const totalXg = hasXgValues
    ? shots.reduce((acc, s) => acc + (typeof s.xG === "number" ? s.xG : 0), 0)
    : null;
  const totalGoals = shots.filter((s) => s.outcome === "goal").length;

  return (
    <section className="glass-card-deep p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.06]">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-display text-base sm:text-lg font-semibold text-white tracking-tight">
              {clubName} Post-Match Goal &amp; Shot Map
            </h2>
            {matchContextLabel && (
              <span className="font-mono text-[11px] text-[#D2F865] tabular-nums">
                {matchContextLabel}
              </span>
            )}
            {isLoading && (
              <span className="text-[11px] text-[#8A8D96] animate-pulse">
                Syncing match data…
              </span>
            )}
          </div>
          <p className="text-xs text-[#8A8D96] mt-0.5 tabular-nums">
            {isLoading
              ? "Loading official match event feed…"
              : shots.length > 0
              ? hasXgValues && totalXg !== null
                ? `${totalGoals} ${totalGoals === 1 ? "goal" : "goals"} · ${shots.length} recorded ${shots.length === 1 ? "attempt" : "attempts"} · ${totalXg.toFixed(2)} xG`
                : `${totalGoals} recorded ${totalGoals === 1 ? "goal" : "goals"} from official ESPN match events`
              : "No club goal events recorded in the official feed for this fixture."}
          </p>
        </div>

        {shots.some((s) => s.outcome !== "goal") && (
          <SlidingSegmentedTabs
            tabs={[
              { id: "all", label: "All" },
              { id: "goal", label: "Goals" },
              { id: "saved", label: "Saved" },
              { id: "missed", label: "Off Target" },
            ]}
            value={filterOutcome}
            onChange={setFilterOutcome}
            layoutId="archive-shots-pill"
            ariaLabel="Filter shots by outcome"
            size="sm"
          />
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-5">
        {/* Attacking Half SVG */}
        <div className="lg:col-span-8 relative rounded-[20px] overflow-hidden bg-[#0C1310] border border-white/[0.06] p-3 aspect-[16/10] flex items-center justify-center">
          <svg viewBox="50 0 55 68" className="w-full h-full select-none">
            <rect x="50" y="0" width="55" height="68" fill="#0D1612" />
            {[5, 6, 7, 8, 9].map((i) => (
              <rect
                key={i}
                x={i * 10.5}
                y="0"
                width="5.25"
                height="68"
                fill="#FFFFFF"
                fillOpacity={i % 2 === 0 ? "0.018" : "0.004"}
              />
            ))}

            <g stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="0.38" fill="none">
              <line x1="52.5" y1="2" x2="52.5" y2="66" />
              <path d="M 52.5 24.85 A 9.15 9.15 0 0 1 52.5 43.15" />
              <line x1="52.5" y1="2" x2="103" y2="2" />
              <line x1="52.5" y1="66" x2="103" y2="66" />
              <line x1="103" y1="2" x2="103" y2="66" />
              <rect x="86.5" y="13.84" width="16.5" height="40.32" />
              <rect x="97.5" y="24.84" width="5.5" height="18.32" />
              <path d="M 86.5 28.5 A 9.15 9.15 0 0 0 86.5 39.5" />
              <circle cx="94" cy="34" r="0.45" fill="#FFFFFF" fillOpacity="0.6" stroke="none" />
              <rect x="103" y="30.34" width="1.5" height="7.32" strokeOpacity="0.45" />
            </g>

            {filteredShots.map((shot) => {
              const isSelected = selectedShot?.id === shot.id;
              const radius =
                typeof shot.xG === "number"
                  ? 1.6 + Math.min(Math.max(shot.xG * 3.8, 0.9), 3.4)
                  : 2.3;
              const fill =
                shot.outcome === "goal"
                  ? "#D2F865"
                  : shot.outcome === "saved"
                  ? "#F4BA5B"
                  : "#F26E7C";

              return (
                <g
                  key={shot.id}
                  onClick={() => setActiveShotId(shot.id)}
                  className="cursor-pointer"
                >
                  <line
                    x1={shot.x}
                    y1={shot.y}
                    x2={103}
                    y2={34}
                    stroke={shot.outcome === "goal" ? "#D2F865" : "#FFFFFF"}
                    strokeOpacity={isSelected ? "0.55" : "0.14"}
                    strokeWidth={isSelected ? "0.7" : "0.28"}
                    strokeDasharray={shot.outcome === "goal" ? undefined : "1,1"}
                  />

                  {isSelected && (
                    <circle
                      cx={shot.x}
                      cy={shot.y}
                      r={radius + 1}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="0.4"
                      strokeOpacity="0.85"
                    />
                  )}

                  <circle
                    cx={shot.x}
                    cy={shot.y}
                    r={radius}
                    fill={fill}
                    stroke={isSelected ? "#FFFFFF" : "rgba(0,0,0,0.5)"}
                    strokeWidth={isSelected ? "0.55" : "0.25"}
                  />

                  {typeof shot.xG === "number" && shot.xG >= 0.15 ? (
                    <text
                      x={shot.x}
                      y={shot.y + 0.45}
                      textAnchor="middle"
                      fill="#0E100C"
                      fontSize="1.08"
                      fontWeight="700"
                      className="pointer-events-none select-none font-mono"
                    >
                      {shot.xG.toFixed(2)}
                    </text>
                  ) : shot.min ? (
                    <text
                      x={shot.x}
                      y={shot.y + 0.45}
                      textAnchor="middle"
                      fill="#0E100C"
                      fontSize="1.05"
                      fontWeight="700"
                      className="pointer-events-none select-none font-mono"
                    >
                      {shot.min}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Shot Inspector */}
        <div className="lg:col-span-4 lg:border-l lg:border-white/[0.06] lg:pl-6 pt-4 lg:pt-0 border-t lg:border-t-0 border-white/[0.06] flex flex-col justify-between">
          {selectedShot ? (
            <div>
              <div className="flex items-center justify-between text-xs text-[#8A8D96]">
                <span className="font-mono text-white font-semibold">
                  {selectedShot.min || "Match event"}
                </span>
                <span
                  className={`capitalize font-medium ${
                    selectedShot.outcome === "goal"
                      ? "text-[#D2F865]"
                      : selectedShot.outcome === "saved"
                      ? "text-[#F4BA5B]"
                      : "text-[#F26E7C]"
                  }`}
                >
                  {selectedShot.outcome}
                </span>
              </div>

              <h3 className="font-display text-base font-semibold text-white mt-3">
                {selectedShot.player}
              </h3>

              {typeof selectedShot.xG === "number" && (
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="font-display text-4xl font-light text-[#D2F865] tabular-nums">
                    {selectedShot.xG.toFixed(2)}
                  </span>
                  <span className="text-xs text-[#8A8D96]">Expected Goal (xG)</span>
                </div>
              )}

              {selectedShot.desc && (
                <p className="text-xs text-[#B7BAC3] mt-4 leading-relaxed">
                  {selectedShot.desc}
                </p>
              )}
            </div>
          ) : isLoading ? (
            <div className="my-auto space-y-3 py-6">
              <div className="h-3 w-24 rounded bg-white/[0.08] animate-pulse" />
              <div className="h-5 w-44 rounded bg-white/[0.1] animate-pulse" />
              <p className="text-xs text-[#8A8D96] pt-2">
                Syncing official match events…
              </p>
            </div>
          ) : (
            <div className="text-center text-xs text-[#8A8D96] my-auto py-6 leading-relaxed">
              {shots.length === 0
                ? "No club goals were recorded in the official match feed for this fixture. Full non-goal shot coordinates are not published by the public feed."
                : "No events match the selected outcome filter."}
            </div>
          )}

          <div className="mt-5 pt-3 border-t border-white/[0.06] text-[11px] text-[#6F727C]">
            Approximate finish zones derived from official ESPN match commentary
          </div>
        </div>
      </div>

      {/* Interactive Event Log */}
      {!isLoading && filteredShots.length > 0 && (
        <div className="mt-5 pt-4 border-t border-white/[0.06]">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-medium text-[#8A8D96]">
              Recorded Events ({filteredShots.length})
            </span>
            <span className="text-[11px] text-[#6F727C]">
              Select any event to highlight on pitch
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {filteredShots.map((shot) => {
              const isSelected = selectedShot?.id === shot.id;
              const outcomeColor =
                shot.outcome === "goal"
                  ? "text-[#D2F865]"
                  : shot.outcome === "saved"
                  ? "text-[#F4BA5B]"
                  : "text-[#F26E7C]";
              return (
                <button
                  key={shot.id}
                  type="button"
                  onClick={() => setActiveShotId(shot.id)}
                  aria-pressed={isSelected}
                  className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    isSelected
                      ? "bg-[#D2F865]/[0.09] border-[#D2F865]/40 text-white"
                      : "bg-white/[0.02] border-white/[0.06] text-[#B7BAC3] hover:bg-white/[0.05]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs">
                      {shot.min && (
                        <span className="font-mono font-semibold text-white tabular-nums shrink-0">
                          {shot.min}
                        </span>
                      )}
                      <span className="truncate font-medium">{shot.player}</span>
                    </div>
                    <span className={`text-[10px] capitalize ${outcomeColor}`}>
                      {shot.outcome}
                    </span>
                  </div>
                  {typeof shot.xG === "number" && (
                    <span className="font-mono text-xs font-semibold text-white tabular-nums shrink-0">
                      {shot.xG.toFixed(2)} xG
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
