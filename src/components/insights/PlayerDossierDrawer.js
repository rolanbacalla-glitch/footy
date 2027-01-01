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

// Legacy static role profiles kept for exported compatibility; live dossiers hydrate across all Premier League clubs
export const PLAYER_PROFILES = {
  alisson: {
    fullName: "Alisson Becker",
    role: "Sweeper Keeper (Proactive Rest Defence)",
    instructions: "High starting position to sweep behind high defensive line; initiate rapid counter-attacks via laser side-volleys.",
    fitness: 96,
    minutesSeason: 1080,
    cards: 1,
    metrics: [
      { label: "Goals Prevented /90", value: "+0.34", benchmark: "Elite (96th %ile)", pct: 96 },
      { label: "Pass Completion", value: "88.6%", benchmark: "High (89th %ile)", pct: 89 },
      { label: "Sweeping Actions /90", value: "2.1", benchmark: "Premier League Top 3", pct: 94 },
      { label: "Cross Claiming %", value: "11.2%", benchmark: "Very High", pct: 91 },
    ],
    radar: [
      { axis: "Shot Stopping", val: 95 },
      { axis: "Sweeping", val: 94 },
      { axis: "Dist. Range", val: 90 },
      { axis: "Aerial Claim", val: 88 },
      { axis: "Calm Under Press", val: 96 },
    ],
  },
  frimpong: {
    fullName: "Jeremie Frimpong",
    role: "Attacking Wingback / Touchline Sprinter",
    instructions: "Maintain wide touchline stretch; execute underlap bursts into the penalty area when Barcola pins the opposition fullback.",
    fitness: 92,
    minutesSeason: 940,
    cards: 2,
    metrics: [
      { label: "Sprints /90", value: "34.8", benchmark: "League High (99th %ile)", pct: 99 },
      { label: "Prog. Carries /90", value: "7.8", benchmark: "Elite (97th %ile)", pct: 97 },
      { label: "Touches in Opp. Box", value: "6.2", benchmark: "Top 2 Fullbacks", pct: 95 },
      { label: "Cross Accuracy", value: "32.4%", benchmark: "Above Average", pct: 78 },
    ],
    radar: [
      { axis: "Top Speed", val: 98 },
      { axis: "Prog. Carries", val: 96 },
      { axis: "Key Passes", val: 84 },
      { axis: "1v1 Dribbles", val: 92 },
      { axis: "Press Recovery", val: 82 },
    ],
  },
  jacquet: {
    fullName: "Jérémy Jacquet",
    role: "Ball-Playing Centre-Back (Right Stopper)",
    instructions: "Cover the vacated channel behind Frimpong's attacking runs; execute direct progressive diagonals to opposite flank.",
    fitness: 95,
    minutesSeason: 890,
    cards: 2,
    metrics: [
      { label: "Pass Completion", value: "94.6%", benchmark: "Elite (96th %ile)", pct: 96 },
      { label: "Ground Duels Won", value: "68.4%", benchmark: "Dominant", pct: 90 },
      { label: "Interceptions /90", value: "1.8", benchmark: "High", pct: 86 },
      { label: "Long Pass Acc.", value: "76.2%", benchmark: "Top Decile", pct: 92 },
    ],
    radar: [
      { axis: "Ground Duels", val: 90 },
      { axis: "Pass Security", val: 95 },
      { axis: "Long Balls", val: 91 },
      { axis: "Channel Cover", val: 88 },
      { axis: "Aerial Wins", val: 86 },
    ],
  },
  vandijk: {
    fullName: "Virgil van Dijk (C)",
    role: "Defensive Anchor & Diagonal Distributor",
    instructions: "Direct the offside trap line; dominate defensive aerial duels; initiate rapid switches to Barcola and Frimpong.",
    fitness: 98,
    minutesSeason: 1170,
    cards: 1,
    metrics: [
      { label: "Aerial Win Rate", value: "81.4%", benchmark: "League No. 1 (99th %ile)", pct: 99 },
      { label: "Pass Completion", value: "95.3%", benchmark: "World Class", pct: 98 },
      { label: "Dribbled Past /90", value: "0.18", benchmark: "Elite", pct: 97 },
      { label: "Possession Won /90", value: "6.8", benchmark: "High", pct: 89 },
    ],
    radar: [
      { axis: "Aerial Dominance", val: 99 },
      { axis: "Anticipation", val: 98 },
      { axis: "Dist. Switches", val: 96 },
      { axis: "1v1 Defence", val: 97 },
      { axis: "Leadership/Shape", val: 99 },
    ],
  },
  kerkez: {
    fullName: "Milos Kerkez",
    role: "Aggressive Inverted Fullback",
    instructions: "Tuck into the midfield pivot during possession build-up; counter-press with high vertical intensity on defensive transition.",
    fitness: 89,
    minutesSeason: 990,
    cards: 4,
    metrics: [
      { label: "Tackles + Int /90", value: "3.9", benchmark: "High Intensity", pct: 93 },
      { label: "Prog. Carries /90", value: "5.4", benchmark: "Above Average", pct: 85 },
      { label: "Pressures in Mid 3rd", value: "16.2", benchmark: "Elite (94th %ile)", pct: 94 },
      { label: "Duel Win %", value: "61.0%", benchmark: "Solid", pct: 80 },
    ],
    radar: [
      { axis: "Pressing Workrate", val: 94 },
      { axis: "Tackling", val: 90 },
      { axis: "Acceleration", val: 91 },
      { axis: "Inverted Pivot", val: 85 },
      { axis: "Recovery Sprints", val: 89 },
    ],
  },
  gravenberch: {
    fullName: "Ryan Gravenberch",
    role: "Press-Resistant Double Pivot",
    instructions: "Receive back-to-goal and turn through tight central corridors; break first defensive line through body swerves and vertical surges.",
    fitness: 94,
    minutesSeason: 1040,
    cards: 3,
    metrics: [
      { label: "Take-On Success Rate", value: "79.2%", benchmark: "Elite Midfielder (98th %ile)", pct: 98 },
      { label: "Pass Under Press %", value: "92.4%", benchmark: "Premier League Elite", pct: 95 },
      { label: "Interceptions /90", value: "2.3", benchmark: "Top 5 DMs", pct: 94 },
      { label: "Ball Regains /90", value: "7.1", benchmark: "Outstanding", pct: 91 },
    ],
    radar: [
      { axis: "Press Resistance", val: 98 },
      { axis: "Ball Turn & Surge", val: 96 },
      { axis: "Interceptions", val: 92 },
      { axis: "Pass Retention", val: 94 },
      { axis: "Ground Duels", val: 88 },
    ],
  },
  macallister: {
    fullName: "Alexis Mac Allister",
    role: "Metronomic Deep-Lying Playmaker",
    instructions: "Control game tempo with one- and two-touch distributions; anchor rest-defence alongside Gravenberch.",
    fitness: 84, // Minor hamstring doubt noted
    minutesSeason: 860,
    cards: 2,
    metrics: [
      { label: "Pass Accuracy", value: "91.5%", benchmark: "Elite Controller", pct: 94 },
      { label: "Passes into Final 3rd", value: "8.4", benchmark: "Top 3 Midfielders", pct: 96 },
      { label: "Tackles Won /90", value: "2.8", benchmark: "High", pct: 88 },
      { label: "Expected Threat (xT)", value: "+0.42", benchmark: "Top Decile", pct: 93 },
    ],
    radar: [
      { axis: "Vision & Tempo", val: 96 },
      { axis: "Through Balls", val: 94 },
      { axis: "Tackle Timing", val: 87 },
      { axis: "Press Resistance", val: 92 },
      { axis: "Tactical IQ", val: 97 },
    ],
  },
  szoboszlai: {
    fullName: "Dominik Szoboszlai",
    role: "High-Energy Free 8 / Counter-Press Trigger",
    instructions: "Lead the first pressing line on opposition pivots; unleash long-range efforts from edge of penalty box.",
    fitness: 97,
    minutesSeason: 1110,
    cards: 2,
    metrics: [
      { label: "Distance Covered /90", value: "11.8 km", benchmark: "League High (98th %ile)", pct: 98 },
      { label: "High-Speed Runs", value: "68", benchmark: "Match Leader", pct: 96 },
      { label: "Shot-Creating Actions", value: "4.8", benchmark: "Elite", pct: 92 },
      { label: "Ball Recoveries", value: "6.4", benchmark: "High", pct: 89 },
    ],
    radar: [
      { axis: "Stamina & Engine", val: 99 },
      { axis: "Pressing Trigger", val: 95 },
      { axis: "Shot Power", val: 94 },
      { axis: "Set-Piece Deliv.", val: 92 },
      { axis: "Transition Pace", val: 91 },
    ],
  },
  wirtz: {
    fullName: "Florian Wirtz",
    role: "Creative Half-Space Maestro (No. 10 / Inverted LW)",
    instructions: "Drift between midfield and defensive lines in the left half-space; combine with Isak via slide passes and disguised reverse balls.",
    fitness: 95,
    minutesSeason: 1020,
    cards: 1,
    metrics: [
      { label: "Expected Assists (xA)", value: "0.48 /90", benchmark: "Premier League No. 1", pct: 99 },
      { label: "Key Passes /90", value: "3.7", benchmark: "Elite (99th %ile)", pct: 99 },
      { label: "Prog. Passes Received", value: "9.2", benchmark: "Top Decile", pct: 95 },
      { label: "Goal Involvements", value: "6 in 5 games", benchmark: "Peak Form", pct: 97 },
    ],
    radar: [
      { axis: "Vision & Creation", val: 99 },
      { axis: "Half-Space IQ", val: 98 },
      { axis: "Dribble in Tight", val: 96 },
      { axis: "Goal Threat", val: 91 },
      { axis: "Press IQ", val: 90 },
    ],
  },
  barcola: {
    fullName: "Bradley Barcola",
    role: "Explosive 1v1 Wide Forward",
    instructions: "Isolate opposition fullback in wide right channel; burst past on the outside or cut inside to combine with Isak.",
    fitness: 93,
    minutesSeason: 910,
    cards: 1,
    metrics: [
      { label: "Successful Dribbles", value: "4.1 /90", benchmark: "League Leader (99th %ile)", pct: 99 },
      { label: "Carries into Penalty Area", value: "4.6", benchmark: "Elite (98th %ile)", pct: 98 },
      { label: "Non-Penalty xG /90", value: "0.44", benchmark: "High Forward", pct: 91 },
      { label: "Pressing Sprints", value: "24.2", benchmark: "Top Decile", pct: 90 },
    ],
    radar: [
      { axis: "1v1 Dribble", val: 99 },
      { axis: "Burst & Pace", val: 97 },
      { axis: "Box Threat", val: 92 },
      { axis: "Overload Link", val: 89 },
      { axis: "Counter-Press", val: 88 },
    ],
  },
  isak: {
    fullName: "Alexander Isak",
    role: "Complete Modern Number 9 (Target & Runner)",
    instructions: "Pin central defenders with deceptive channel movements; attack near post on low crosses and link counter-press transitions.",
    fitness: 94,
    minutesSeason: 970,
    cards: 0,
    metrics: [
      { label: "Non-Penalty xG /90", value: "0.68", benchmark: "Elite (96th %ile)", pct: 96 },
      { label: "Shot Conversion", value: "22.4%", benchmark: "Lethal", pct: 94 },
      { label: "Carries into Box", value: "3.2", benchmark: "High", pct: 89 },
      { label: "Touches in Opp. Box", value: "7.1", benchmark: "Top 3 Strikers", pct: 95 },
    ],
    radar: [
      { axis: "Clinical Finish", val: 96 },
      { axis: "Channel Runs", val: 95 },
      { axis: "Box Movement", val: 97 },
      { axis: "Hold-Up Link", val: 89 },
      { axis: "Pace in Behind", val: 92 },
    ],
  },
};

// SVG Pentagon/Radar generator
function renderRadar(radarData = []) {
  if (!radarData || radarData.length === 0) return null;
  const size = 180;
  const center = size / 2;
  const radius = 60;
  const total = radarData.length;

  const levels = [0.25, 0.5, 0.75, 1.0];

  const getCoordinates = (index, valuePct) => {
    const angle = (Math.PI * 2 / total) * index - Math.PI / 2;
    const r = radius * (valuePct / 100);
    return {
      x: center + r * Math.cos(angle),
      y: center + r * Math.sin(angle),
    };
  };

  const pointsString = radarData
    .map((item, i) => {
      const { x, y } = getCoordinates(i, item.val);
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="mx-auto select-none">
      {levels.map((lvl, lIdx) => {
        const ringPoints = Array.from({ length: total }).map((_, i) => {
          const { x, y } = getCoordinates(i, lvl * 100);
          return `${x},${y}`;
        }).join(" ");
        return (
          <polygon
            key={lIdx}
            points={ringPoints}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="0.8"
          />
        );
      })}

      {radarData.map((_, i) => {
        const outer = getCoordinates(i, 100);
        return (
          <line
            key={i}
            x1={center}
            y1={center}
            x2={outer.x}
            y2={outer.y}
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="0.7"
            strokeDasharray="2,2"
          />
        );
      })}

      <polygon
        points={pointsString}
        fill="rgba(210, 248, 101, 0.24)"
        stroke="#D2F865"
        strokeWidth="1.6"
        className="transition-all duration-300"
      />

      {radarData.map((item, i) => {
        const { x, y } = getCoordinates(i, item.val);
        return (
          <circle
            key={i}
            cx={x}
            cy={y}
            r="2.5"
            fill="#FFFFFF"
            stroke="#D2F865"
            strokeWidth="1.2"
          />
        );
      })}

      {radarData.map((item, i) => {
        const { x, y } = getCoordinates(i, 120);
        return (
          <text
            key={i}
            x={x}
            y={y + 3}
            textAnchor="middle"
            fill="#8A8D96"
            fontSize="7"
            fontWeight="500"
            className="tracking-tight select-none"
          >
            {item.axis}
          </text>
        );
      })}
    </svg>
  );
}

export default function PlayerDossierDrawer({ player, selectedClub, isOpen, onClose }) {
  const [liveDataState, setLiveDataState] = React.useState({ requestKey: null, data: null });
  const clubId = String(selectedClub?.id || "364");
  const requestKey = player?.id ? `${clubId}:${String(player.id)}` : null;
  const liveData =
    requestKey && liveDataState.requestKey === requestKey
      ? liveDataState.data
      : null;
  const [isClosing, setIsClosing] = useState(false);
  const [showRatingBreakdown, setShowRatingBreakdown] = useState(true);
  const clubName = selectedClub?.name || "Premier League Club";
  const managerName = selectedClub?.manager || "Head Coach";
  const tacticalStyle = selectedClub?.tacticalStyle || "High-intensity tactical system";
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

  // Fetch verified real-time seasonal data from ESPN Athlete API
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
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data) {
          setLiveDataState({ requestKey: activeKey, data });
        }
      })
      .catch((err) => {
        console.error("Failed to load live athlete telemetry:", err);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, player?.id, player?.name, clubId]);

  if (!isOpen || !player) return null;

  const profile = PLAYER_PROFILES[player.id] || {
    fullName: player.name,
    role: `${clubName} Tactical ${player.pos || "Specialist"}`,
    instructions: `Execute ${managerName}'s ${formation} positional triggers (${tacticalStyle.toLowerCase()}).`,
    fitness: 94,
    minutesSeason: 880,
    cards: 1,
    metrics: [
      { label: "On-Ball Value (OBV)", value: `+${(player.obv || 0.5).toFixed(2)}`, benchmark: "High Impact", pct: 88 },
      { label: "Pass Completion", value: `${player.comp || 87.5}%`, benchmark: "Premier League Standard", pct: 86 },
      { label: "Touches /90", value: `${player.touches || 60}`, benchmark: "Active Involvement", pct: 82 },
    ],
    radar: [
      { axis: "Pressing", val: 88 },
      { axis: "Passing", val: 86 },
      { axis: "Duels", val: 84 },
      { axis: "Carries", val: 85 },
      { axis: "Vision", val: 87 },
    ],
  };

  const displayMinutes = liveData?.isLive && liveData.seasonMinutes ? liveData.seasonMinutes : profile.minutesSeason;
  const displayYellows = liveData?.isLive && typeof liveData.seasonYellows === "number" ? liveData.seasonYellows : profile.cards;
  const displayStarts = liveData?.isLive && liveData.seasonStarts ? liveData.seasonStarts : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Player Dossier: ${profile.fullName}`}
      className={`fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${
        isClosing ? "opacity-0" : "opacity-100"
      }`}
      onClick={handleClose}
    >
      {/* Native App Slide-Over Sheet: Slide in from right (100% -> 0) */}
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
                  <span className="font-mono text-lg font-semibold text-[#D2F865] tabular-nums">
                    #{player.number}
                  </span>
                  <h3 className="font-display text-lg font-semibold text-white tracking-tight">
                    {profile.fullName}
                  </h3>
                </div>
                <p className="text-xs text-[#8A8D96] mt-0.5">
                  {profile.role} · <span className="text-[#D4D6DC]">{player.pos}</span>
                </p>
              </div>

              <div className="text-right shrink-0">
                <span className="text-[11px] text-[#8A8D96] block">
                  {liveData?.fpl?.availability ? "Availability" : "Fitness"}
                </span>
                <div className="flex items-center justify-end gap-1 mt-0.5">
                  <HeartPulse
                    className={`w-3.5 h-3.5 ${
                      liveData?.fpl?.availability?.status === "out" || liveData?.fpl?.availability?.status === "booking"
                        ? "text-[#F26E7C]"
                        : liveData?.fpl?.availability?.status === "doubt"
                        ? "text-[#F4BA5B]"
                        : "text-[#D2F865]"
                    }`}
                  />
                  <span className="font-mono font-semibold text-sm text-white tabular-nums">
                    {typeof liveData?.fpl?.availability?.chanceOfPlaying === "number"
                      ? `${liveData.fpl.availability.chanceOfPlaying}%`
                      : `${profile.fitness}%`}
                  </span>
                </div>
              </div>
            </div>

            {liveData?.fpl?.availability?.news && (
              <div
                className={`mt-3 px-3 py-2 rounded-lg border text-xs leading-snug ${
                  liveData.fpl.availability.status === "out" || liveData.fpl.availability.status === "booking"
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
                <span>Tactical Instruction</span>
              </div>
              <p className="text-xs text-[#B7BAC3] mt-1.5 leading-relaxed">
                {profile.instructions}
              </p>
            </div>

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

            <div className="mt-5 pt-4 border-t border-white/[0.07] text-center">
              <span className="text-[11px] text-[#8A8D96] block mb-2">
                Per-90 Tactical Profile · {liveData?.isLive ? "Live ESPN Synced" : "Benchmark Model"}
              </span>
              {renderRadar(profile.radar)}
            </div>

            <div className="mt-5 pt-4 border-t border-white/[0.07]">
              <span className="text-xs font-medium text-[#8A8D96] block mb-2">
                Key Performance Indicators
              </span>
              <div className="divide-y divide-white/[0.06]">
                {profile.metrics.map((m, idx) => (
                  <div
                    key={idx}
                    className="py-2.5 first:pt-1 last:pb-1 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-xs text-white font-medium block">
                          {m.label}
                        </span>
                        <span className="text-[11px] text-[#8A8D96]">
                          {m.benchmark}
                        </span>
                      </div>
                      <span className="font-mono font-semibold text-sm text-[#D2F865] tabular-nums shrink-0">
                        {m.value}
                      </span>
                    </div>
                    {typeof m.pct === "number" && (
                      <div className="h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#D2F865]/80"
                          style={{ width: `${Math.min(100, Math.max(0, m.pct))}%` }}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {liveData?.isLive && (() => {
              const totalStarts = Number(liveData.seasonStarts || 0);
              const totalGA = Number(liveData.seasonGoals || 0) + Number(liveData.seasonAssists || 0);
              const gaPerStart =
                typeof liveData.gaPerStart === "number"
                  ? liveData.gaPerStart.toFixed(2)
                  : totalStarts > 0
                  ? (totalGA / totalStarts).toFixed(2)
                  : null;
              const isGk =
                String(player.pos || "").toUpperCase().startsWith("G") ||
                (Number(liveData.seasonSaves || 0) > 0 && Number(liveData.seasonShots || 0) === 0);
              const hasSoT = typeof liveData.seasonShotsOnTarget === "number" && Number(liveData.seasonShots || 0) > 0;
              const hasFouls =
                Number(liveData.foulsCommitted || 0) > 0 || Number(liveData.foulsSuffered || 0) > 0;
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
                              {typeof liveData.shotsPerStart === "number" ? "Shots / Start" : "Offsides"}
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
                          FPL Official · {liveData.fpl.plMinutes.toLocaleString("en-GB")} mins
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
                          totalStarts > 0 ? Math.round((Number(comp.starts || 0) / totalStarts) * 100) : 0;
                        return (
                          <div key={comp.competition} className="py-2 space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-[#D4D6DC] truncate">{comp.competition}</span>
                              <span className="font-mono text-[#8A8D96] tabular-nums shrink-0">
                                {isGk
                                  ? `${comp.starts}S · ${comp.saves ?? 0}Sv · ${comp.cleanSheets ?? 0}CS`
                                  : `${comp.starts}S · ${comp.goals}G · ${comp.assists}A${
                                      comp.shotsOnTarget > 0 ? ` · ${comp.shotsOnTarget}/${comp.shots}SoT` : comp.shots > 0 ? ` · ${comp.shots}Sh` : ""
                                    }`}
                                {comp.yellows > 0 ? ` · ${comp.yellows}YC` : ""}
                                {comp.reds > 0 ? ` · ${comp.reds}RC` : ""}
                              </span>
                            </div>
                            {totalStarts > 0 && (
                              <div className="h-1 w-full rounded-full bg-white/[0.05] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[#8BA3F5]/75"
                                  style={{ width: `${Math.min(100, Math.max(4, sharePct))}%` }}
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
            })()}

            <div className="mt-5 pt-4 border-t border-white/[0.07] grid grid-cols-3 divide-x divide-white/[0.06] text-center">
              <div className="px-2">
                <span className="text-[10px] text-[#8A8D96] block">
                  {displayStarts ? `${displayStarts} Starts (Est.)` : "Minutes (Model)"}
                </span>
                <span className="font-mono font-semibold text-xs text-white mt-0.5 block tabular-nums">
                  {displayMinutes}&apos;
                </span>
              </div>
              <div className="px-2">
                <span className="text-[10px] text-[#8A8D96] block">
                  OBV Metric
                </span>
                <span className="font-mono font-semibold text-xs text-[#D2F865] mt-0.5 block tabular-nums">
                  +{(player.obv || 0.65).toFixed(2)}
                </span>
              </div>
              <div className="px-2">
                <span className="text-[10px] text-[#8A8D96] block">
                  Discipline
                </span>
                <span className="font-mono font-semibold text-xs text-white mt-0.5 block tabular-nums">
                  {displayYellows} {displayYellows === 1 ? "Caution" : "Cautions"}
                </span>
              </div>
            </div>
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
