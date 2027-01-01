"use client";

import React, { useState, useEffect, useRef } from "react";
import { MotionConfig } from "motion/react";
import { ArrowLeft, History } from "lucide-react";
import SidebarNav from "../components/insights/SidebarNav";
import { SlidingTabPanel } from "../components/insights/SlidingSegmentedTabs";
import WorkspaceHeader from "../components/insights/WorkspaceHeader";
import AuthModal from "../components/insights/AuthModal";
import LiveMatchTicker from "../components/insights/LiveMatchTicker";
import LiveScoreboard from "../components/insights/LiveScoreboard";
import PitchCanvas from "../components/insights/PitchCanvas";
import TacticalKpiDeck from "../components/insights/TacticalKpiDeck";
import FixturesTimelineRail from "../components/insights/FixturesTimelineRail";
import StandingsTable from "../components/insights/StandingsTable";
import ClubNewsView from "../components/insights/ClubNewsView";
import PostMatchTacticalArchive from "../components/insights/PostMatchTacticalArchive";
import TimeMachineView from "../components/insights/TimeMachineView";
import TransferScoutView from "../components/insights/TransferScoutView";
import PlayerDossierDrawer from "../components/insights/PlayerDossierDrawer";
import FixturesView from "../components/insights/FixturesView";
import ScoresFixturesView from "../components/insights/ScoresFixturesView";
import Footer from "../components/insights/Footer";
import {
  MATCHDAY_PHASES,
  getMatchdayPhase,
  isLineupConfirmed,
} from "../components/insights/PreMatchPanel";
import { MATCH_LIBRARY } from "../data/matchLibrary";
import { PREMIER_LEAGUE_MANAGERS } from "../data/premierLeagueManagers";

const VALID_TABS = [
  "boot-room",
  "scores-fixtures",
  "standings",
  "club-news",
  "match-archives",
  "transfer-scout",
  "fixtures",
];

function getLocalDateKey(dateObj = new Date()) {
  return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, "0")}-${String(
    dateObj.getDate()
  ).padStart(2, "0")}`;
}

function getCalendarDayDiff(isoDate) {
  if (!isoDate) return null;
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const targetMid = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const nowMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((targetMid.getTime() - nowMid.getTime()) / 86400000);
}

function isSameCalendarDay(isoDate) {
  return getCalendarDayDiff(isoDate) === 0;
}

function isTodayOrTomorrow(isoDate) {
  const diff = getCalendarDayDiff(isoDate);
  return diff === 0 || diff === 1;
}

function isTodayOrYesterday(isoDate) {
  const diff = getCalendarDayDiff(isoDate);
  return diff === 0 || diff === -1;
}

function resolveTabName(raw) {
  if (!raw) return null;
  const clean = String(raw).replace(/^#/, "").toLowerCase().trim();
  if (VALID_TABS.includes(clean)) return clean;
  if (
    clean === "scores" ||
    clean === "scores-fixtures" ||
    clean === "today" ||
    clean === "tomorrow" ||
    clean === "matchday" ||
    clean === "all-matches"
  )
    return "scores-fixtures";
  if (clean === "table" || clean === "league-table") return "standings";
  if (clean === "calendar" || clean === "schedule") return "fixtures";
  if (clean === "time-machine" || clean === "archives" || clean === "archive")
    return "match-archives";
  if (clean === "news" || clean === "clubnews") return "club-news";
  if (clean === "scout" || clean === "transfers") return "transfer-scout";
  return null;
}

export default function FootballInsightsDashboard() {
  const [activeTab, setActiveTabState] = useState("boot-room");
  const [selectedClubId, setSelectedClubIdState] = useState("364");
  const hasHydratedPrefsRef = useRef(false);

  // Hydrate persisted tab & club preferences after mount so SSR and initial client render match.
  useEffect(() => {
    const fromHash = resolveTabName(window.location.hash);
    let fromQuery = null;
    try {
      const urlParams = new URLSearchParams(window.location.search);
      fromQuery = resolveTabName(urlParams.get("tab"));
    } catch {
      // Ignore
    }
    let fromStorage = null;
    let storedClub = null;
    try {
      fromStorage = resolveTabName(localStorage.getItem("football_active_tab"));
      storedClub = localStorage.getItem("football_selected_club");
    } catch {
      // Storage unavailable
    }

    const nextTab = fromHash || fromQuery || fromStorage;
    const validClub =
      storedClub && PREMIER_LEAGUE_MANAGERS[storedClub] ? storedClub : null;

    hasHydratedPrefsRef.current = true;
    queueMicrotask(() => {
      if (nextTab && nextTab !== "boot-room") {
        setActiveTabState(nextTab);
      }
      if (validClub && validClub !== "364") {
        setSelectedClubIdState(validClub);
      }
    });
  }, []);

  const selectedClub =
    PREMIER_LEAGUE_MANAGERS[selectedClubId] || PREMIER_LEAGUE_MANAGERS["364"];

  const [selectedMatchId, setSelectedMatchId] = useState(MATCH_LIBRARY[0].id);
  const [user, setUser] = useState(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.authenticated || !data?.user) return;
        setUser(data.user);
        if (
          data.user.favourite_club &&
          PREMIER_LEAGUE_MANAGERS[data.user.favourite_club]
        ) {
          setSelectedClubIdState(data.user.favourite_club);
        }
      })
      .catch(() => {
        // Offline or PocketBase unavailable; keep guest mode
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAuthSuccess = (authenticatedUser) => {
    setUser(authenticatedUser);
    if (
      authenticatedUser?.favourite_club &&
      PREMIER_LEAGUE_MANAGERS[authenticatedUser.favourite_club]
    ) {
      setSelectedClubId(authenticatedUser.favourite_club);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore network errors on sign out
    } finally {
      setUser(null);
    }
  };
  const [overlayMode, setOverlayMode] = useState("pass"); // "pass" | "heat" | "shots" | "hub"
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [countdownSeconds, setCountdownSeconds] = useState(86400);
  const [previewOffset, setPreviewOffset] = useState(null);
  const [realCountdown, setRealCountdown] = useState(null);
  const [liveSchedule, setLiveSchedule] = useState({ live: [], upcoming: [], recent: [] });
  const [clubContextMatch, setClubContextMatch] = useState(null);
  const [liveFactData, setLiveFactData] = useState(null);
  const [archiveSelectedMatchId, setArchiveSelectedMatchId] = useState(null);
  const [archiveContextByKey, setArchiveContextByKey] = useState({});

  const currentPhase = getMatchdayPhase(countdownSeconds);

  const setSelectedClubId = (clubId) => {
    const validId = String(clubId || "364");
    setSelectedClubIdState(validId);
    setSelectedPlayer(null);
    setClubContextMatch(null);
    setArchiveSelectedMatchId(null);
    setLiveSchedule({ live: [], upcoming: [], recent: [] });
    if (validId === "364") {
      setSelectedMatchId(MATCH_LIBRARY[0].id);
    } else {
      setSelectedMatchId("");
    }
    try {
      localStorage.setItem("football_selected_club", validId);
    } catch {
      // Ignore
    }
    if (user) {
      fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ favourite_club: validId }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.user) {
            setUser(data.user);
          }
        })
        .catch(() => {
          // Keep local preference active if network sync fails
        });
    }
  };

  // Fetch club schedule from ESPN live endpoint with automatic 30-second polling interval
  useEffect(() => {
    let cancelled = false;
    const fetchSchedule = () => {
      fetch(`/api/schedule?teamId=${selectedClubId}`)
        .then((res) => res.json())
        .then((data) => {
          if (!cancelled && data && data.isLive) {
            const live = data.live || [];
            const up = data.upcoming || [];
            const rec = data.recent || [];
            setLiveSchedule({ live, upcoming: up, recent: rec });
            if (live.length > 0) {
              setSelectedMatchId((prev) =>
                prev && prev.startsWith("espn-") ? prev : live[0].id
              );
            } else {
              const firstMatch = up[0] || rec[0];
              if (firstMatch) {
                setSelectedMatchId((prev) =>
                  prev && prev.startsWith("espn-") ? prev : firstMatch.id
                );
              }
            }
          }
        })
        .catch((err) => console.error("Error fetching live schedule:", err));
    };

    fetchSchedule();
    const pollInterval = setInterval(fetchSchedule, 30000);

    return () => {
      cancelled = true;
      clearInterval(pollInterval);
    };
  }, [selectedClubId]);

  // Fetch full tactical club context
  useEffect(() => {
    let cancelled = false;
    const eventQuery =
      selectedMatchId && selectedMatchId.startsWith("espn-")
        ? `&eventId=${encodeURIComponent(selectedMatchId)}`
        : "";

    fetch(`/api/club-context?teamId=${selectedClubId}${eventQuery}`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data && !data.error) {
          setClubContextMatch(data);
        }
      })
      .catch((err) =>
        console.error("Error fetching club tactical context:", err)
      );
    return () => {
      cancelled = true;
    };
  }, [selectedClubId, selectedMatchId]);

  // Fetch live facts & league rank summary (covering day before, matchday, and day after)
  useEffect(() => {
    let cancelled = false;
    const localDate = getLocalDateKey();
    fetch(
      `/api/live-fixtures?teamId=${encodeURIComponent(selectedClubId)}&date=${encodeURIComponent(
        localDate
      )}`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json) setLiveFactData(json);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedClubId]);

  // Determine the active archived match (most recent played fixture by default)
  const latestRecentArchiveId = (() => {
    const rec = liveSchedule.recent || [];
    if (rec.length === 0) return null;
    const sorted = [...rec].sort(
      (a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
    );
    return sorted[0]?.id || null;
  })();

  const effectiveArchiveMatchId = archiveSelectedMatchId || latestRecentArchiveId;
  const archiveCacheKey =
    effectiveArchiveMatchId && String(effectiveArchiveMatchId).startsWith("espn-")
      ? `${selectedClubId}:${effectiveArchiveMatchId}`
      : null;
  const hasCachedArchiveContext = Boolean(
    archiveCacheKey && archiveContextByKey[archiveCacheKey]
  );

  // Fetch per-match ESPN telemetry for the selected archived match (cached per club+event)
  useEffect(() => {
    if (activeTab !== "match-archives" && activeTab !== "time-machine") return;
    if (!archiveCacheKey || !effectiveArchiveMatchId || hasCachedArchiveContext) return;

    let cancelled = false;
    fetch(
      `/api/club-context?teamId=${encodeURIComponent(selectedClubId)}&eventId=${encodeURIComponent(
        effectiveArchiveMatchId
      )}`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && !data.error) {
          setArchiveContextByKey((prev) => ({
            ...prev,
            [archiveCacheKey]: data,
          }));
        }
      })
      .catch((err) => console.error("Error fetching archived match context:", err));

    return () => {
      cancelled = true;
    };
  }, [
    activeTab,
    selectedClubId,
    effectiveArchiveMatchId,
    archiveCacheKey,
    hasCachedArchiveContext,
  ]);

  // Pre-match countdown ticker
  useEffect(() => {
    const interval = setInterval(() => {
      setCountdownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Sync URL hash with active tab after client preference hydration
  useEffect(() => {
    if (hasHydratedPrefsRef.current && window.location.hash !== `#${activeTab}`) {
      window.history.replaceState(null, "", `#${activeTab}`);
    }
    const handleHashChange = () => {
      const newTab = resolveTabName(window.location.hash);
      if (newTab) setActiveTabState(newTab);
    };
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, [activeTab]);

  const [workspaceDir, setWorkspaceDir] = useState(1);

  const setActiveTab = (tabId) => {
    const valid = resolveTabName(tabId) || tabId;
    const curIdx = VALID_TABS.indexOf(activeTab);
    const nextIdx = VALID_TABS.indexOf(valid);
    if (curIdx >= 0 && nextIdx >= 0 && curIdx !== nextIdx) {
      setWorkspaceDir(nextIdx > curIdx ? 1 : -1);
    }
    setActiveTabState(valid);
    try {
      localStorage.setItem("football_active_tab", valid);
      if (window.location.hash !== `#${valid}`) {
        window.history.replaceState(null, "", `#${valid}`);
      }
    } catch {
      // Ignore
    }
  };

  const handlePreviewPhase = (secondsBeforeKickoff) => {
    if (previewOffset === null) setRealCountdown(countdownSeconds);
    setPreviewOffset(secondsBeforeKickoff);
    setCountdownSeconds(secondsBeforeKickoff);
  };

  const handleResetPreview = () => {
    setCountdownSeconds(realCountdown ?? 16155);
    setPreviewOffset(null);
  };

  const handleSelectPhaseById = (phaseId) => {
    const found = MATCHDAY_PHASES.find((p) => p.id === phaseId);
    if (found && Number.isFinite(found.at)) {
      handlePreviewPhase(found.at);
      setOverlayMode("hub");
    }
  };

  // Build activeMatch with synchronous fallback
  const activeMatch = (() => {
    if (
      selectedClubId === "364" &&
      !String(selectedMatchId).startsWith("espn-")
    ) {
      const libMatch =
        MATCH_LIBRARY.find((m) => m.id === selectedMatchId) || MATCH_LIBRARY[0];
      return {
        ...libMatch,
        teamId: "364",
        clubName: selectedClub.name,
        clubShort: selectedClub.shortName,
        city: selectedClub.city,
        capacity: selectedClub.capacity,
        mainStand: selectedClub.mainStand,
        anthem: selectedClub.anthem,
        lat: selectedClub.lat,
        lon: selectedClub.lon,
        selectedManager: selectedClub.manager,
        selectedFormation: selectedClub.formation,
        selectedStyle: selectedClub.tacticalStyle,
        selectedCaptain: selectedClub.captain,
        fullSquad: clubContextMatch?.fullSquad || [],
        standings: clubContextMatch?.standings || null,
      };
    }

    if (
      clubContextMatch &&
      String(clubContextMatch.teamId) === String(selectedClubId) &&
      (!selectedMatchId ||
        !String(selectedMatchId).startsWith("espn-") ||
        clubContextMatch.id === selectedMatchId)
    ) {
      return clubContextMatch;
    }

    const liveFixture = liveSchedule.live?.[0] || null;
    const nextFixture = liveSchedule.upcoming[0];
    const recentFixture = liveSchedule.recent[0];
    const targetFixture =
      (selectedMatchId && selectedMatchId.startsWith("espn-")
        ? (liveSchedule.live || [])
            .concat(liveSchedule.upcoming)
            .concat(liveSchedule.recent)
            .find((f) => f.id === selectedMatchId)
        : null) ||
      liveFixture ||
      nextFixture ||
      recentFixture;

    const clubLiveFactData =
      liveFactData && String(liveFactData.teamId) === String(selectedClubId)
        ? liveFactData
        : null;
    const isExplicitRecentSelection = Boolean(
      targetFixture && targetFixture.isUpcoming === false && !targetFixture.isLive
    );
    const liveOverride =
      !isExplicitRecentSelection &&
      clubLiveFactData?.activeLiveMatch &&
      (!targetFixture ||
        targetFixture.id === clubLiveFactData.activeLiveMatch.id ||
        targetFixture.isLive)
        ? clubLiveFactData.activeLiveMatch
        : null;
    const matchdayOverride =
      !isExplicitRecentSelection &&
      !liveOverride &&
      clubLiveFactData?.matchdayFixture &&
      (!targetFixture || targetFixture.id === clubLiveFactData.matchdayFixture.id)
        ? clubLiveFactData.matchdayFixture
        : null;
    const isMatchLive = Boolean(targetFixture?.isLive || liveOverride?.isLive);
    const rawKickoffIso =
      liveOverride?.date ||
      matchdayOverride?.date ||
      targetFixture?.date ||
      (!isExplicitRecentSelection ? clubLiveFactData?.nextFixture?.date : null) ||
      null;
    const isTodayUpcoming =
      !isMatchLive &&
      !isExplicitRecentSelection &&
      Boolean(
        matchdayOverride ||
          (targetFixture?.isUpcoming !== false && isTodayOrTomorrow(rawKickoffIso))
      );

    const oppName = targetFixture?.opponent || matchdayOverride?.awayTeam || "Opponent";
    const oppInfo = Object.values(PREMIER_LEAGUE_MANAGERS).find(
      (c) => c.name.toLowerCase() === oppName.toLowerCase()
    ) || {
      name: oppName,
      shortName: oppName
        .replace(/[^A-Za-z ]/g, "")
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w[0])
        .join("")
        .slice(0, 3)
        .toUpperCase() || "OPP",
      stadium: targetFixture?.venue || `${oppName} Stadium`,
      city: selectedClub.city,
      capacity: "45,000",
      mainStand: "Main Stand",
      anthem: `${oppName} Anthem`,
      lat: selectedClub.lat,
      lon: selectedClub.lon,
    };

    const isHome = targetFixture?.isHome ?? true;
    const homeInfo = isHome ? selectedClub : oppInfo;
    const awayInfo = isHome ? oppInfo : selectedClub;
    const formattedDate = rawKickoffIso
      ? new Date(rawKickoffIso).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Europe/London",
        })
      : "Upcoming Matchday";

    return {
      id: targetFixture?.id || matchdayOverride?.id || `club-${selectedClubId}`,
      teamId: selectedClubId,
      clubName: selectedClub.name,
      clubShort: selectedClub.shortName,
      type: isMatchLive ? "LIVE" : targetFixture?.isUpcoming !== false ? "MATCHDAY" : "RECENT",
      isLive: isMatchLive,
      isMatchday: !isMatchLive && targetFixture?.isUpcoming !== false,
      isMatchdayToday: isTodayUpcoming,
      kickoffIso: rawKickoffIso,
      broadcast: liveOverride?.broadcast || matchdayOverride?.broadcast || targetFixture?.broadcast || liveFactData?.nextFixture?.broadcast || null,
      competitionCode: liveOverride?.competitionCode || matchdayOverride?.competitionCode || targetFixture?.competitionCode || null,
      title: `${liveOverride?.homeTeam || matchdayOverride?.homeTeam || homeInfo.name} vs ${liveOverride?.awayTeam || matchdayOverride?.awayTeam || awayInfo.name}`,
      opponent: oppName,
      competition: liveOverride?.competition || matchdayOverride?.competition || targetFixture?.competition || "Premier League",
      date: formattedDate,
      venue: liveOverride?.venue || matchdayOverride?.venue || targetFixture?.venue || homeInfo.stadium,
      city: homeInfo.city,
      capacity: homeInfo.capacity,
      mainStand: homeInfo.mainStand,
      anthem: homeInfo.anthem,
      lat: homeInfo.lat,
      lon: homeInfo.lon,
      score: isMatchLive
        ? `${liveOverride?.homeScore ?? targetFixture?.homeScore ?? 0} - ${liveOverride?.awayScore ?? targetFixture?.awayScore ?? 0}`
        : targetFixture?.isUpcoming
        ? null
        : targetFixture?.statusText,
      homeScore: isMatchLive ? (liveOverride?.homeScore ?? targetFixture?.homeScore ?? 0) : targetFixture?.homeScore,
      awayScore: isMatchLive ? (liveOverride?.awayScore ?? targetFixture?.awayScore ?? 0) : targetFixture?.awayScore,
      minute: liveOverride?.displayClock || targetFixture?.displayClock || undefined,
      homeTeam: liveOverride?.homeTeam || matchdayOverride?.homeTeam || homeInfo.name,
      awayTeam: liveOverride?.awayTeam || matchdayOverride?.awayTeam || awayInfo.name,
      homeShort: homeInfo.shortName,
      awayShort: awayInfo.shortName,
      selectedManager: selectedClub.manager,
      selectedFormation: selectedClub.formation,
      selectedStyle: selectedClub.tacticalStyle,
      selectedCaptain: selectedClub.captain,
      statusText: targetFixture?.statusText || "Matchday Preview",
      expectedShape: `${selectedClub.formation} (${selectedClub.manager})`,
      keyTacticalBattle: `${selectedClub.captain} orchestrating ${selectedClub.formation} build-up against ${oppInfo.name}`,
      metrics: {
        teamXg: 2.18,
        opponentXg: 1.05,
        fieldTilt: 64.5,
        ppda: 7.4,
        counterPressRegains: 22,
      },
      startingXI: [
        { id: "gk", name: `${selectedClub.shortName} Goalkeeper`, number: 1, pos: "GK", x: 11, y: 34, touches: 44, obv: 0.31, comp: 89 },
        { id: "rb", name: `${selectedClub.shortName} Right-Back`, number: 2, pos: "RB", x: 28, y: 56, touches: 68, obv: 0.42, comp: 88 },
        { id: "rcb", name: `${selectedClub.shortName} Stopper`, number: 5, pos: "RCB", x: 24, y: 42, touches: 76, obv: 0.48, comp: 93 },
        { id: "lcb", name: selectedClub.captain, number: 4, pos: "LCB", x: 24, y: 26, touches: 84, obv: 0.64, comp: 94 },
        { id: "lb", name: `${selectedClub.shortName} Left-Back`, number: 3, pos: "LB", x: 28, y: 12, touches: 70, obv: 0.44, comp: 87 },
        { id: "rdm", name: `${selectedClub.shortName} Pivot`, number: 6, pos: "RDM", x: 44, y: 43, touches: 78, obv: 0.52, comp: 91 },
        { id: "ldm", name: `${selectedClub.shortName} Controller`, number: 8, pos: "LDM", x: 44, y: 25, touches: 74, obv: 0.55, comp: 90 },
        { id: "cam", name: `${selectedClub.shortName} Playmaker`, number: 10, pos: "CAM", x: 64, y: 34, touches: 66, obv: 0.68, comp: 86 },
        { id: "rw", name: `${selectedClub.shortName} Right Wing`, number: 7, pos: "RW", x: 76, y: 54, touches: 56, obv: 0.59, comp: 82 },
        { id: "st", name: `${selectedClub.shortName} Striker`, number: 9, pos: "ST", x: 85, y: 34, touches: 46, obv: 0.72, comp: 80 },
        { id: "lw", name: `${selectedClub.shortName} Left Wing`, number: 11, pos: "LW", x: 76, y: 14, touches: 58, obv: 0.57, comp: 83 },
      ],
      passLinks: [
        { from: "lcb", to: "rcb", count: 28 },
        { from: "lcb", to: "lb", count: 22 },
        { from: "rcb", to: "rb", count: 20 },
        { from: "lcb", to: "ldm", count: 24 },
        { from: "rdm", to: "ldm", count: 26 },
        { from: "rdm", to: "cam", count: 22 },
        { from: "cam", to: "lw", count: 18 },
        { from: "cam", to: "rw", count: 19 },
        { from: "cam", to: "st", count: 15 },
      ],
      shots: [
        { id: "s1", x: 89, y: 34, outcome: "goal", xg: 0.42, xG: 0.42, min: "24'", player: selectedClub.captain },
        { id: "s2", x: 82, y: 42, outcome: "saved", xg: 0.24, xG: 0.24, min: "51'", player: `${selectedClub.shortName} Playmaker` },
      ],
    };
  })();

  const clubLiveFactData =
    liveFactData && String(liveFactData.teamId) === String(selectedClubId)
      ? liveFactData
      : null;

  const [nowMs, setNowMs] = useState(0);
  const recentFullTimeMatch = clubLiveFactData?.recentFullTimeMatch || null;
  const recentFullTimeHideMs = recentFullTimeMatch?.hideAtIso
    ? new Date(recentFullTimeMatch.hideAtIso).getTime()
    : null;

  useEffect(() => {
    const syncTimer = setTimeout(() => setNowMs(Date.now()), 0);
    if (!recentFullTimeHideMs || Number.isNaN(recentFullTimeHideMs)) {
      return () => clearTimeout(syncTimer);
    }
    const remaining = recentFullTimeHideMs - Date.now();
    if (remaining <= 0) {
      return () => clearTimeout(syncTimer);
    }
    const hideTimer = setTimeout(() => setNowMs(Date.now()), remaining + 1000);
    return () => {
      clearTimeout(syncTimer);
      clearTimeout(hideTimer);
    };
  }, [recentFullTimeHideMs]);

  const isWithinPostMatchWindow = Boolean(
    (recentFullTimeMatch &&
      (recentFullTimeMatch.dayOffset === 0 ||
        recentFullTimeMatch.dayOffset === -1 ||
        (recentFullTimeHideMs &&
          !Number.isNaN(recentFullTimeHideMs) &&
          nowMs <= recentFullTimeHideMs))) ||
      (liveSchedule.recent?.[0]?.date &&
        isTodayOrYesterday(liveSchedule.recent[0].date))
  );

  const isTodayLive = Boolean(
    (activeMatch?.isLive &&
      (!activeMatch?.kickoffIso || isSameCalendarDay(activeMatch.kickoffIso))) ||
      (clubLiveFactData?.activeLiveMatch?.isLive &&
        (!clubLiveFactData.activeLiveMatch.date ||
          isSameCalendarDay(clubLiveFactData.activeLiveMatch.date)))
  );

  const isMatchdayOrDayBefore = Boolean(
    !isTodayLive &&
      ((clubLiveFactData?.matchdayFixture?.state === "pre" &&
        clubLiveFactData?.matchdayFixture?.date &&
        (clubLiveFactData.matchdayFixture.dayOffset === 0 ||
          clubLiveFactData.matchdayFixture.dayOffset === 1 ||
          isTodayOrTomorrow(clubLiveFactData.matchdayFixture.date))) ||
        (liveSchedule.upcoming?.[0]?.date &&
          isTodayOrTomorrow(liveSchedule.upcoming[0].date)) ||
        (clubLiveFactData?.nextFixture?.state === "pre" &&
          clubLiveFactData?.nextFixture?.date &&
          isTodayOrTomorrow(clubLiveFactData.nextFixture.date)))
  );

  // Display scoreboard across the 3-day match window: day before, matchday (pre/live/post), and day after
  const shouldShowScoreboard = Boolean(
    isTodayLive || isMatchdayOrDayBefore || isWithinPostMatchWindow
  );

  const matchdayKickoffIso =
    clubLiveFactData?.matchdayFixture?.date ||
    (liveSchedule.upcoming?.[0]?.date &&
    isTodayOrTomorrow(liveSchedule.upcoming[0].date)
      ? liveSchedule.upcoming[0].date
      : null) ||
    (clubLiveFactData?.nextFixture?.date &&
    isTodayOrTomorrow(clubLiveFactData.nextFixture.date)
      ? clubLiveFactData.nextFixture.date
      : null) ||
    activeMatch?.kickoffIso ||
    null;

  const isDayBeforeMatch = Boolean(
    isMatchdayOrDayBefore &&
      (clubLiveFactData?.matchdayFixture?.isDayBefore ||
        getCalendarDayDiff(matchdayKickoffIso) === 1)
  );

  const currentScoreboardMatchId =
    clubLiveFactData?.activeLiveMatch?.id ||
    clubLiveFactData?.matchdayFixture?.id ||
    clubLiveFactData?.recentFullTimeMatch?.id ||
    null;

  const isViewingArchivedMatchInCentre = Boolean(
    activeMatch?.type === "RECENT" &&
      activeMatch?.id &&
      activeMatch.id !== currentScoreboardMatchId
  );

  const defaultCurrentMatchId =
    clubLiveFactData?.activeLiveMatch?.id ||
    liveSchedule.live?.[0]?.id ||
    clubLiveFactData?.matchdayFixture?.id ||
    liveSchedule.upcoming?.[0]?.id ||
    clubLiveFactData?.recentFullTimeMatch?.id ||
    liveSchedule.recent?.[liveSchedule.recent.length - 1]?.id ||
    MATCH_LIBRARY[0].id;

  const handleReturnToCurrentMatchday = () => {
    const cached = archiveContextByKey[`${selectedClubId}:${defaultCurrentMatchId}`] || null;
    setClubContextMatch(cached);
    setSelectedMatchId(defaultCurrentMatchId);
    setSelectedPlayer(null);
  };

  const handleSelectMatchInCentre = (matchId) => {
    const cached = archiveContextByKey[`${selectedClubId}:${matchId}`] || null;
    if (cached) {
      setClubContextMatch(cached);
    } else if (clubContextMatch && clubContextMatch.id !== matchId) {
      setClubContextMatch(null);
    }
    setSelectedMatchId(matchId);
    setSelectedPlayer(null);
  };

  const handleOpenDailyMatch = (clubId, matchId) => {
    const validClubId = clubId && PREMIER_LEAGUE_MANAGERS[String(clubId)] ? String(clubId) : selectedClubId;
    if (String(validClubId) !== String(selectedClubId)) {
      setSelectedClubIdState(validClubId);
      setArchiveSelectedMatchId(null);
      setLiveSchedule({ live: [], upcoming: [], recent: [] });
      try {
        localStorage.setItem("football_selected_club", validClubId);
      } catch {
        // Ignore
      }
    }
    const cached = archiveContextByKey[`${validClubId}:${matchId}`] || null;
    setClubContextMatch(cached);
    setSelectedMatchId(matchId);
    setSelectedPlayer(null);
    setActiveTab("boot-room");
  };

  const lineupStatus =
    activeMatch?.type === "RECENT"
      ? "confirmed"
      : activeMatch?.type === "MATCHDAY" || activeMatch?.isMatchday || isMatchdayOrDayBefore
      ? isLineupConfirmed(currentPhase.id)
        ? "confirmed"
        : "predicted"
      : null;

  return (
    <MotionConfig reducedMotion="user">
    <div className="relative min-h-screen w-full bg-[#141518] text-[#F2F3F5] overflow-x-clip">
      {/* Subtle Ambient Liquid Glass Backlight Pools (Low-intensity, calm atmospheric depth) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-0"
      >
        <div className="absolute -top-[180px] left-[16%] w-[520px] h-[520px] rounded-full bg-[#637AE0]/[0.07] blur-[140px]" />
        <div className="absolute top-[38%] right-[12%] w-[480px] h-[480px] rounded-full bg-[#D2F865]/[0.05] blur-[150px]" />
        <div className="absolute -bottom-[140px] left-[32%] w-[560px] h-[560px] rounded-full bg-[#4594A1]/[0.06] blur-[150px]" />
      </div>

      {/* 1. Slim Obsidian Left Rail (Desktop) & Clean Mobile Top Bar */}
      <SidebarNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        selectedClub={selectedClub}
        onOpenCalendar={() => setActiveTab("fixtures")}
      />

      {/* 2. Main Fluid Workspace Canvas (Offset cleanly for the 76px desktop rail & mobile bottom tab bar) */}
      <main className="relative z-10 md:pl-[76px] min-h-screen flex flex-col">
        <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 pt-4 pb-24 md:py-8 flex-1 flex flex-col gap-4 sm:gap-6">
          {/* Clean Workspace Header Row: Title + Subtitle (Left) & Club Selector Pill (Right) */}
          <WorkspaceHeader
            activeTab={activeTab}
            selectedClubId={selectedClubId}
            setSelectedClubId={setSelectedClubId}
            user={user}
            onOpenAuthModal={() => setIsAuthModalOpen(true)}
            onLogout={handleLogout}
          />
          <AuthModal
            isOpen={isAuthModalOpen}
            onClose={() => setIsAuthModalOpen(false)}
            onAuthSuccess={handleAuthSuccess}
            defaultClubId={selectedClubId}
          />

          {/* Shared Multi-Match Live Ticker (Final Day & European Matchnights) */}
          <LiveMatchTicker
            selectedClubId={selectedClubId}
            onSelectClub={(id) => {
              setSelectedClubId(id);
              setActiveTab("boot-room");
            }}
          />

          {/* ═══ ACTIVE WORKSPACE PANEL (Apple HIG Directional Slide Transition) ═══ */}
          <SlidingTabPanel
            activeKey={activeTab}
            direction={workspaceDir}
            axis="y"
            distance={12}
          >
          {/* ═══ TAB 1: MATCH CENTRE (Clean 2-Column Analytical Canvas + Fixtures Timeline Rail) ═══ */}
          {activeTab === "boot-room" && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* Main Left-Centre 8/9 Cols: Live / Matchday Countdown Scoreboard + Hero Pitch Visualisation + 4 Stacked Atmospheric KPI Deck */}
              <div className="xl:col-span-8 2xl:col-span-9 space-y-6 min-w-0">
                {isViewingArchivedMatchInCentre ? (
                  <div className="glass-card px-4 py-3 flex flex-wrap items-center justify-between gap-3 border border-[#D2F865]/20">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#D2F865]/12 border border-[#D2F865]/30 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#D2F865] shrink-0">
                        <History className="w-3 h-3" />
                        Archive Replay
                      </span>
                      <span className="text-sm font-medium text-white truncate">
                        {activeMatch.homeTeam}
                        {activeMatch.score ? (
                          <span className="mx-2 font-mono text-[#D2F865] tabular-nums">
                            {activeMatch.score}
                          </span>
                        ) : (
                          <span className="mx-1.5 text-[#8A8D96]">vs</span>
                        )}
                        {activeMatch.awayTeam}
                      </span>
                      <span className="hidden sm:inline text-xs text-[#8A8D96] truncate">
                        · {activeMatch.competition} · {activeMatch.date}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleReturnToCurrentMatchday}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.1] text-xs font-medium text-white hover:text-[#D2F865] transition-colors cursor-pointer shrink-0"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Return to Current Matchday
                    </button>
                  </div>
                ) : (
                  shouldShowScoreboard && (
                    <LiveScoreboard
                      activeMatch={
                        matchdayKickoffIso
                          ? {
                              ...activeMatch,
                              kickoffIso: activeMatch?.kickoffIso || matchdayKickoffIso,
                              isMatchdayToday: isMatchdayOrDayBefore && !isDayBeforeMatch,
                              isDayBeforeMatch,
                            }
                          : activeMatch
                      }
                      selectedClub={selectedClub}
                      initialLiveFactData={clubLiveFactData}
                    />
                  )
                )}

                <PitchCanvas
                  activeMatch={activeMatch}
                  selectedClub={selectedClub}
                  overlayMode={overlayMode}
                  setOverlayMode={setOverlayMode}
                  selectedPlayer={selectedPlayer}
                  setSelectedPlayer={setSelectedPlayer}
                  lineupStatus={lineupStatus}
                  matchdayPhase={currentPhase.id}
                  countdownSeconds={countdownSeconds}
                  onPreviewPhase={handlePreviewPhase}
                  isPreviewing={previewOffset !== null}
                  onResetPreview={handleResetPreview}
                />

                <TacticalKpiDeck
                  activeMatch={activeMatch}
                  selectedClub={selectedClub}
                  liveFactData={liveFactData}
                  onOpenStandings={() => setActiveTab("standings")}
                />
              </div>

              {/* Right 4/3 Cols: Matchday & Fixtures Timeline Rail */}
              <div className="xl:col-span-4 2xl:col-span-3 min-w-0">
                <FixturesTimelineRail
                  selectedClub={selectedClub}
                  liveSchedule={liveSchedule}
                  activeMatch={activeMatch}
                  selectedMatchId={selectedMatchId}
                  onSelectMatch={(id) => {
                    handleSelectMatchInCentre(id);
                  }}
                  onOpenCalendar={() => setActiveTab("fixtures")}
                  matchdayPhase={currentPhase.id}
                  onSelectPhasePreview={handleSelectPhaseById}
                />
              </div>
            </div>
          )}

          {/* ═══ TAB 2: ALL-CLUB DAILY SCORES & FIXTURES ═══ */}
          {activeTab === "scores-fixtures" && (
            <ScoresFixturesView
              selectedClub={selectedClub}
              onSelectMatch={handleOpenDailyMatch}
              onOpenClubSchedule={() => setActiveTab("fixtures")}
            />
          )}

          {/* ═══ TAB 3: DEDICATED FULL-WIDTH LEAGUE TABLE ═══ */}
          {activeTab === "standings" && (
            <StandingsTable
              selectedClubId={selectedClubId}
              onSelectClub={(id) => setSelectedClubId(id)}
            />
          )}

          {/* ═══ TAB 3: CLUB NEWS WIRE ═══ */}
          {activeTab === "club-news" && (
            <ClubNewsView
              selectedClubId={selectedClubId}
              activeMatch={activeMatch}
              onOpenPlayer={(player) => setSelectedPlayer(player)}
              onOpenMatchCentre={() => {
                setActiveTab("boot-room");
                if (typeof window !== "undefined") {
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
            />
          )}

          {/* ═══ TAB 4: MATCH ARCHIVES ═══ */}
          {(activeTab === "match-archives" || activeTab === "time-machine") && (() => {
            const syncedArchiveContext = archiveCacheKey
              ? archiveContextByKey[archiveCacheKey] || null
              : null;
            const selectedRecentFixture =
              (liveSchedule.recent || []).find((m) => m.id === effectiveArchiveMatchId) ||
              null;
            const selectedArchiveSummary = selectedRecentFixture
              ? (() => {
                  const isHome = Boolean(selectedRecentFixture.isHome);
                  const homeTeam = isHome
                    ? selectedClub.name
                    : selectedRecentFixture.opponent;
                  const awayTeam = isHome
                    ? selectedRecentFixture.opponent
                    : selectedClub.name;
                  const scoreStr =
                    selectedRecentFixture.homeScore !== null &&
                    selectedRecentFixture.homeScore !== undefined &&
                    selectedRecentFixture.awayScore !== null &&
                    selectedRecentFixture.awayScore !== undefined
                      ? `${selectedRecentFixture.homeScore} - ${selectedRecentFixture.awayScore}`
                      : selectedRecentFixture.statusText || null;
                  return {
                    id: selectedRecentFixture.id,
                    teamId: selectedClubId,
                    type: "RECENT",
                    clubName: selectedClub.name,
                    clubShort: selectedClub.shortName,
                    homeTeam,
                    awayTeam,
                    opponent: selectedRecentFixture.opponent,
                    title: `${homeTeam} vs ${awayTeam}`,
                    score: scoreStr,
                    competition: selectedRecentFixture.competition || "Premier League",
                    venue: selectedRecentFixture.venue || selectedClub.stadium,
                    shots: [],
                  };
                })()
              : null;
            const isLoadingArchiveContext = Boolean(
              effectiveArchiveMatchId &&
                String(effectiveArchiveMatchId).startsWith("espn-") &&
                !syncedArchiveContext
            );

            return (
              <div className="space-y-6">
                <PostMatchTacticalArchive
                  match={syncedArchiveContext || selectedArchiveSummary}
                  selectedClub={selectedClub}
                  isLoading={isLoadingArchiveContext}
                />
                <TimeMachineView
                  selectedClub={selectedClub}
                  recentMatches={liveSchedule.recent}
                  activeMatch={activeMatch}
                  selectedArchiveMatchId={effectiveArchiveMatchId}
                  onSelectArchiveMatch={(id) => setArchiveSelectedMatchId(id)}
                  archiveMatchContext={syncedArchiveContext}
                  archiveContextByKey={archiveContextByKey}
                  isLoadingContext={isLoadingArchiveContext}
                  onOpenInMatchCentre={(matchId) => {
                    handleSelectMatchInCentre(matchId);
                    if (overlayMode === "hub") {
                      setOverlayMode("pass");
                    }
                    setActiveTab("boot-room");
                    if (typeof window !== "undefined") {
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }
                  }}
                />
              </div>
            );
          })()}

          {/* ═══ TAB 5: TRANSFER SCOUT ═══ */}
          {activeTab === "transfer-scout" && (
            <TransferScoutView
              selectedClub={selectedClub}
              activeMatch={activeMatch}
            />
          )}

          {/* ═══ TAB 6: CLUB SEASON SCHEDULE ═══ */}
          {activeTab === "fixtures" && (
            <FixturesView
              selectedClub={selectedClub}
              liveSchedule={liveSchedule}
              onSelectFixture={(id) => {
                handleSelectMatchInCentre(id);
                setActiveTab("boot-room");
              }}
              onOpenAllScores={() => setActiveTab("scores-fixtures")}
            />
          )}
          </SlidingTabPanel>

          {/* Quiet Utility Footer */}
          <Footer />
        </div>
      </main>

      {/* Slide-over Tactical Player Dossier Drawer */}
      <PlayerDossierDrawer
        player={selectedPlayer}
        selectedClub={selectedClub}
        isOpen={Boolean(selectedPlayer)}
        onClose={() => setSelectedPlayer(null)}
      />
    </div>
    </MotionConfig>
  );
}
