"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  RefreshCw,
  ArrowUpRight,
  AlertCircle,
  Play,
  Newspaper,
  CheckCircle2,
  ArrowUp,
} from "lucide-react";
import { PREMIER_LEAGUE_MANAGERS } from "../../data/premierLeagueManagers";
import { extractEntityLinks } from "../../lib/tacticalInsights";
import { SlidingSegmentedTabs } from "./SlidingSegmentedTabs";
import ClubBadge from "./ClubBadge";

const DEFAULT_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
const MATCHDAY_REFRESH_INTERVAL_MS = 2 * 60 * 1000;
const BACKOFF_STEPS_MS = [60 * 1000, 2 * 60 * 1000, 5 * 60 * 1000, 10 * 60 * 1000];

function isMatchdayWindow(activeMatch, nowMs = Date.now()) {
  if (!activeMatch) return false;
  if (activeMatch.isLive) return true;
  if (!activeMatch.kickoffIso) return false;
  const koMs = new Date(activeMatch.kickoffIso).getTime();
  if (Number.isNaN(koMs)) return false;
  const diffMs = koMs - nowMs;
  // Tight cadence from 2h before kickoff through 3h after kickoff
  return diffMs <= 2 * 60 * 60 * 1000 && diffMs >= -3 * 60 * 60 * 1000;
}

function getJitteredDelay(baseMs) {
  const jitter = 0.9 + Math.random() * 0.2; // ±10% jitter to avoid thundering herds
  return Math.round(baseMs * jitter);
}

function countNewArticleIds(nextPayload, currentPayload) {
  if (!nextPayload || !currentPayload) return 0;
  const existingIds = new Set();
  for (const a of currentPayload.topStories || []) {
    if (a?.id) existingIds.add(a.id);
  }
  for (const a of currentPayload.articles || []) {
    if (a?.id) existingIds.add(a.id);
  }
  const seenNew = new Set();
  for (const a of [...(nextPayload.topStories || []), ...(nextPayload.articles || [])]) {
    if (a?.id && !existingIds.has(a.id)) seenNew.add(a.id);
  }
  return seenNew.size;
}

function formatCadenceCopy(payload) {
  const secs = Number(payload?.refreshIntervalSeconds) || 300;
  const mins = Math.max(1, Math.round(secs / 60));
  const mode = payload?.cadenceMode;
  if (mode === "matchday") {
    return `Auto-updates every ${mins} minutes during matchdays`;
  }
  if (mode === "overnight") {
    return `Auto-updates every ${mins} minutes overnight`;
  }
  return `Auto-updates every ${mins} minutes (faster on matchdays)`;
}

const FEED_TABS = [
  { id: "all", label: "All Sources" },
  { id: "espn", label: "ESPN" },
  { id: "bbc-sport", label: "BBC Sport" },
  { id: "editorial", label: "Editorial" },
  { id: "google-news", label: "Press Wire" },
];

const TOPIC_FILTERS = [
  { id: "all", label: "All" },
  { id: "matchday", label: "Matchday" },
  { id: "transfers", label: "Transfers" },
  { id: "injuries", label: "Squad & Fitness" },
  { id: "video", label: "Video" },
];

const SORT_TABS = [
  { id: "top", label: "Top" },
  { id: "latest", label: "Latest" },
];

function isSafeExternalUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function formatShortDateLondon(isoDate) {
  if (!isoDate) return "";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Europe/London",
  });
}

function formatUkDateTime(isoDate) {
  if (!isoDate) return "";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  });
}

function formatRelativeTime(isoDate, nowMs) {
  if (!isoDate) return "Recent";
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return "Recent";
  if (!nowMs) return formatShortDateLondon(isoDate);
  const diffMs = Math.max(0, nowMs - ts);
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatShortDateLondon(isoDate);
}

function getContentTagAccentClass(contentTag, category) {
  switch (contentTag) {
    case "Official":
    case "Confirmed":
      return "text-[#D2F865]";
    case "Match Report":
      return "text-[#8DA2F8]";
    case "Squad Update":
      return "text-[#F4BA5B]";
    case "Transfer Report":
      return "text-[#7FD1B9]";
    case "Transfer Rumor":
    case "Opinion":
      return "text-[#E09F7D]";
    case "Video":
      return "text-[#63B3BF]";
    case "Aggregator":
      return "text-[#8A8D96]";
    default:
      break;
  }
  switch (category) {
    case "transfers":
      return "text-[#D2F865]";
    case "matchday":
      return "text-[#8DA2F8]";
    case "injuries":
      return "text-[#F4BA5B]";
    case "video":
      return "text-[#63B3BF]";
    default:
      return "text-[#B7BAC3]";
  }
}

function ArticleThumbnail({
  article,
  clubInfo,
  className = "",
  priority = false,
  showPlayOverlay = true,
  compactFallback = false,
}) {
  const [failedUrls, setFailedUrls] = useState(() => ({}));

  const primary = isSafeExternalUrl(article.imageUrl) ? article.imageUrl : null;
  const fallback =
    isSafeExternalUrl(article.fallbackImageUrl) &&
    article.fallbackImageUrl !== primary
      ? article.fallbackImageUrl
      : null;

  const activeSrc =
    primary && !failedUrls[primary]
      ? primary
      : fallback && !failedUrls[fallback]
      ? fallback
      : null;

  const handleError = (src) => {
    setFailedUrls((prev) => ({ ...prev, [src]: true }));
  };

  if (!activeSrc) {
    return (
      <div
        className={`relative overflow-hidden flex items-center justify-center bg-[#181A20] ${className}`}
        style={{
          backgroundImage: `radial-gradient(circle at 80% 20%, ${clubInfo.primaryColor}33 0%, rgba(24, 26, 32, 0.96) 72%)`,
        }}
        aria-hidden="true"
      >
        <div className="flex flex-col items-center justify-center gap-1.5 px-3 text-center">
          <ClubBadge
            clubId={clubInfo.id}
            name={clubInfo.name}
            shortName={clubInfo.shortName}
            primaryColor={clubInfo.primaryColor}
            secondaryColor={clubInfo.secondaryColor}
            size={compactFallback ? "sm" : "md"}
          />
          {!compactFallback && (
            <span className="text-[11px] font-medium text-[#B7BAC3] line-clamp-1">
              {article.publisher}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#121318] ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={activeSrc}
        alt={article.title}
        referrerPolicy="no-referrer"
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        onError={() => handleError(activeSrc)}
        className="w-full h-full object-cover object-center transition-transform duration-300 ease-out group-hover:scale-[1.03]"
      />
      {showPlayOverlay && article.isVideo && (
        <span
          className="absolute inset-0 flex items-center justify-center bg-black/30 group-hover:bg-black/20 transition-colors"
          aria-hidden="true"
        >
          <span className="w-10 h-10 rounded-full bg-[#0E0F12]/85 border border-white/20 flex items-center justify-center text-[#D2F865] shadow-lg">
            <Play className="w-4 h-4 fill-current ml-0.5" />
          </span>
        </span>
      )}
    </div>
  );
}

function ArticleMetaLine({ article, nowMs, showAuthor = false }) {
  const tagLabel = article.contentTag || article.categoryLabel || "Club Update";
  const tagColor = getContentTagAccentClass(article.contentTag, article.category);

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#8A8D96] leading-snug">
      <span className={`font-medium ${tagColor}`}>{tagLabel}</span>
      <span aria-hidden="true" className="text-white/20">
        ·
      </span>
      <span className="text-[#C8CBD2] font-medium truncate max-w-[180px]">
        {article.publisher}
      </span>
      {showAuthor && article.author && (
        <>
          <span aria-hidden="true" className="text-white/20 hidden sm:inline">
            ·
          </span>
          <span className="hidden sm:inline truncate max-w-[140px]">
            {article.author}
          </span>
        </>
      )}
      <span aria-hidden="true" className="text-white/20">
        ·
      </span>
      <span className="font-mono tabular-nums whitespace-nowrap" suppressHydrationWarning>
        {formatRelativeTime(article.publishedAt, nowMs)}
      </span>
    </div>
  );
}

function CorroboratedLine({ article, compact = false }) {
  const list = Array.isArray(article?.corroboratedBy) ? article.corroboratedBy : [];
  if (list.length === 0) return null;

  return (
    <div
      className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-[#8A8D96] ${
        compact ? "pt-1.5" : "pt-2"
      }`}
    >
      <CheckCircle2 className="w-3 h-3 text-[#D2F865]/80 shrink-0" aria-hidden="true" />
      <span className="text-[#9CA0AA]">Also reported by</span>
      {list.slice(0, 3).map((src, idx) => (
        <React.Fragment key={`${src.publisher}-${idx}`}>
          {idx > 0 && <span className="text-white/20">,</span>}
          {isSafeExternalUrl(src.url) ? (
            <a
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#C8CBD2] hover:text-[#D2F865] hover:underline transition-colors"
              title={src.tierLabel || undefined}
            >
              {src.publisher}
            </a>
          ) : (
            <span className="text-[#C8CBD2]">{src.publisher}</span>
          )}
        </React.Fragment>
      ))}
      {list.length > 3 && (
        <span className="font-mono text-[#6F727C]">+{list.length - 3} more</span>
      )}
    </div>
  );
}

function NewsSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading club news">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 kpi-deck-card overflow-hidden animate-pulse">
          <div className="aspect-[16/9] bg-white/[0.06]" />
          <div className="p-6 space-y-3">
            <div className="h-3 w-44 bg-white/[0.08] rounded" />
            <div className="h-6 w-4/5 bg-white/[0.1] rounded" />
            <div className="h-4 w-full bg-white/[0.06] rounded" />
          </div>
        </div>
        <div className="lg:col-span-5 divide-y divide-white/[0.06] animate-pulse flex flex-col justify-between border-t border-b border-white/[0.06] lg:border-t-0 lg:border-b-0">
          {[1, 2, 3].map((i) => (
            <div key={i} className="py-4 first:pt-0 last:pb-0 flex gap-4">
              <div className="flex-1 space-y-2.5">
                <div className="h-3 w-28 bg-white/[0.08] rounded" />
                <div className="h-4 w-full bg-white/[0.1] rounded" />
                <div className="h-4 w-3/4 bg-white/[0.08] rounded" />
              </div>
              <div className="w-28 aspect-[16/10] rounded-xl bg-white/[0.06] shrink-0" />
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-b border-white/[0.06] divide-y divide-white/[0.06] animate-pulse">
        {[1, 2, 3].map((i) => (
          <div key={i} className="py-5 px-1 flex gap-4 justify-between">
            <div className="flex-1 space-y-2.5">
              <div className="h-3 w-36 bg-white/[0.08] rounded" />
              <div className="h-4 w-3/4 bg-white/[0.1] rounded" />
              <div className="h-3 w-full bg-white/[0.06] rounded" />
            </div>
            <div className="w-32 aspect-[16/10] rounded-xl bg-white/[0.06] shrink-0 hidden sm:block" />
          </div>
        ))}
      </div>
    </div>
  );
}

function EntityQuickLinks({
  article,
  squadPlayers,
  activeMatch,
  onOpenPlayer,
  onOpenMatchCentre,
  compact = false,
}) {
  if (!onOpenPlayer && !onOpenMatchCentre) return null;
  const { players, matchLink } = extractEntityLinks(article, {
    squadPlayers,
    activeMatch,
  });
  if (players.length === 0 && !matchLink) return null;

  return (
    <div
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] ${
        compact ? "pt-1.5" : "pt-2.5 mt-2 border-t border-white/[0.06]"
      }`}
    >
      {players.map((p) =>
        onOpenPlayer ? (
          <button
            key={p.id}
            type="button"
            onClick={() => onOpenPlayer(p)}
            className="text-[#D2F865]/90 hover:text-[#D2F865] hover:underline font-medium transition-colors cursor-pointer"
          >
            {p.name} dossier →
          </button>
        ) : null
      )}
      {matchLink && onOpenMatchCentre ? (
        <button
          type="button"
          onClick={onOpenMatchCentre}
          className="text-[#8BA3F5] hover:text-white hover:underline font-medium transition-colors cursor-pointer"
        >
          {matchLink.label} →
        </button>
      ) : null}
    </div>
  );
}

export default function ClubNewsView({
  selectedClubId = "364",
  activeMatch = null,
  onOpenPlayer = null,
  onOpenMatchCentre = null,
}) {
  const [payload, setPayload] = useState(null);
  const [loadedClubId, setLoadedClubId] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [selectedFeed, setSelectedFeed] = useState("all");
  const [selectedTopic, setSelectedTopic] = useState("all");
  const [sortMode, setSortMode] = useState("top");
  const [nowMs, setNowMs] = useState(0);
  const [pendingUpdate, setPendingUpdate] = useState(null);
  const [lastCheckedAt, setLastCheckedAt] = useState(null);

  const wireRef = useRef(null);
  const topRef = useRef(null);
  const payloadRef = useRef(null);
  const clientCacheRef = useRef(new Map());
  const inFlightRef = useRef(null);
  const failCountRef = useRef(0);
  const lastCheckMsRef = useRef(0);

  const isLiveMatch = Boolean(activeMatch?.isLive);
  const activeKickoffIso = activeMatch?.kickoffIso || "";
  const isCurrentClubPayload = payload?.teamId === selectedClubId;
  const loading = !isCurrentClubPayload && loadedClubId !== selectedClubId;
  const clubInfo =
    PREMIER_LEAGUE_MANAGERS[selectedClubId] || PREMIER_LEAGUE_MANAGERS["364"];

  const squadPlayers = useMemo(() => {
    const merged = [];
    const seen = new Set();
    const candidates = [
      ...(Array.isArray(activeMatch?.startingXI) ? activeMatch.startingXI : []),
      ...(Array.isArray(activeMatch?.fullSquad) ? activeMatch.fullSquad : []),
    ];
    for (const p of candidates) {
      if (!p?.id || !p?.name || seen.has(String(p.id))) continue;
      seen.add(String(p.id));
      merged.push(p);
    }
    return merged;
  }, [activeMatch]);

  useEffect(() => {
    payloadRef.current = payload;
  }, [payload]);

  useEffect(() => {
    const syncTimer = window.setTimeout(() => setNowMs(Date.now()), 0);
    const tickId = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => {
      window.clearTimeout(syncTimer);
      window.clearInterval(tickId);
    };
  }, []);

  const runNewsRequest = useCallback(
    async ({ mode = "background", clubId = selectedClubId, isActive = () => true } = {}) => {
      const requestKey = `${clubId}:${mode === "manual" ? "manual" : "swr"}`;
      if (inFlightRef.current && inFlightRef.current.key === requestKey) {
        return inFlightRef.current.promise;
      }

      const cachedEntry = clientCacheRef.current.get(clubId);
      const matchdayFlag = isMatchdayWindow(
        { isLive: isLiveMatch, kickoffIso: activeKickoffIso },
        Date.now()
      );
      const params = new URLSearchParams({ teamId: clubId });
      if (matchdayFlag) params.set("matchday", "1");
      if (mode === "manual") params.set("refresh", "1");

      const headers = {};
      if (mode !== "manual" && cachedEntry?.etag) {
        headers["If-None-Match"] = cachedEntry.etag;
      }

      const promise = (async () => {
        try {
          if (mode === "manual" && isActive()) setRefreshing(true);

          const res = await fetch(`/api/club-news?${params.toString()}`, {
            headers,
          });

          const checkedTs = Date.now();
          lastCheckMsRef.current = checkedTs;

          if (res.status === 304) {
            failCountRef.current = 0;
            if (isActive()) {
              setLastCheckedAt(new Date(checkedTs).toISOString());
              setNowMs(checkedTs);
              setError(null);
            }
            return { ok: true, notModified: true, payload: cachedEntry?.payload || null };
          }

          if (!res.ok) throw new Error(`Feed unavailable (HTTP ${res.status})`);
          const data = await res.json();
          const etag = res.headers.get("etag") || (data?.contentVersion ? `"${data.contentVersion}"` : null);

          failCountRef.current = 0;
          clientCacheRef.current.set(clubId, { payload: data, etag, checkedAt: checkedTs });

          if (!isActive()) return { ok: true, payload: data };

          const current = payloadRef.current;
          const isSameClub = current?.teamId === clubId;

          if (mode === "background" && isSameClub && current?.articles?.length > 0) {
            const newCount = countNewArticleIds(data, current);
            if (newCount > 0) {
              setPendingUpdate({ payload: data, newCount });
            } else {
              // Silent update when only corroboration/timestamps refreshed
              setPayload(data);
            }
          } else {
            setPayload(data);
            setPendingUpdate(null);
          }

          setLastCheckedAt(data?.fetchedAt || new Date(checkedTs).toISOString());
          setNowMs(checkedTs);
          setError(null);
          setLoadedClubId(clubId);
          return { ok: true, payload: data };
        } catch (err) {
          failCountRef.current = Math.min(failCountRef.current + 1, BACKOFF_STEPS_MS.length);
          if (isActive() && payloadRef.current?.teamId !== clubId && !cachedEntry?.payload?.articles?.length) {
            setError(err?.message || `Unable to load latest ${clubInfo.name} news.`);
          }
          if (isActive()) {
            setLoadedClubId(clubId);
          }
          return { ok: false, error: err };
        } finally {
          if (inFlightRef.current?.promise === promise) {
            inFlightRef.current = null;
          }
          if (isActive() && mode === "manual") {
            setRefreshing(false);
          }
        }
      })();

      inFlightRef.current = { key: requestKey, promise };
      return promise;
    },
    [selectedClubId, isLiveMatch, activeKickoffIso, clubInfo.name]
  );

  const fetchNews = useCallback(
    async (forceRefresh = false) => {
      await runNewsRequest({ mode: forceRefresh ? "manual" : "initial" });
    },
    [runNewsRequest]
  );

  const handleApplyPendingUpdate = useCallback(() => {
    if (!pendingUpdate?.payload) return;
    setPayload(pendingUpdate.payload);
    setPendingUpdate(null);
    setLastCheckedAt(pendingUpdate.payload.fetchedAt || new Date().toISOString());
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [pendingUpdate]);

  useEffect(() => {
    let active = true;
    let timeoutId = null;
    const matchInfo = { isLive: isLiveMatch, kickoffIso: activeKickoffIso };

    const getBaseIntervalMs = () => {
      if (failCountRef.current > 0) {
        return BACKOFF_STEPS_MS[Math.min(failCountRef.current - 1, BACKOFF_STEPS_MS.length - 1)];
      }
      const serverSeconds = Number(
        clientCacheRef.current.get(selectedClubId)?.payload?.refreshIntervalSeconds
      );
      if (Number.isFinite(serverSeconds) && serverSeconds >= 60) {
        return isMatchdayWindow(matchInfo, Date.now())
          ? Math.min(serverSeconds * 1000, MATCHDAY_REFRESH_INTERVAL_MS)
          : serverSeconds * 1000;
      }
      return isMatchdayWindow(matchInfo, Date.now())
        ? MATCHDAY_REFRESH_INTERVAL_MS
        : DEFAULT_REFRESH_INTERVAL_MS;
    };

    const scheduleNext = () => {
      if (timeoutId) window.clearTimeout(timeoutId);
      if (!active || document.hidden) return;
      const delay = getJitteredDelay(getBaseIntervalMs());
      timeoutId = window.setTimeout(async () => {
        if (!active || document.hidden) return;
        await runNewsRequest({
          mode: "background",
          clubId: selectedClubId,
          isActive: () => active,
        });
        scheduleNext();
      }, delay);
    };

    const cachedEntry = clientCacheRef.current.get(selectedClubId);
    const cacheHydrated = cachedEntry?.payload;
    if (cacheHydrated) {
      Promise.resolve().then(() => {
        if (!active) return;
        setPayload(cacheHydrated);
        setLoadedClubId(selectedClubId);
        setPendingUpdate(null);
        setLastCheckedAt(cacheHydrated.fetchedAt || null);
      });
    } else {
      Promise.resolve().then(() => {
        if (!active) return;
        setPendingUpdate(null);
      });
    }

    runNewsRequest({
      mode: cacheHydrated ? "background" : "initial",
      clubId: selectedClubId,
      isActive: () => active,
    }).finally(() => {
      scheduleNext();
    });

    const handleVisibilityOrFocus = () => {
      if (!active) return;
      if (document.hidden) {
        if (timeoutId) window.clearTimeout(timeoutId);
        return;
      }
      const elapsed = Date.now() - (lastCheckMsRef.current || 0);
      const minElapsed = isMatchdayWindow(matchInfo, Date.now())
        ? MATCHDAY_REFRESH_INTERVAL_MS * 0.75
        : DEFAULT_REFRESH_INTERVAL_MS * 0.75;
      if (elapsed >= minElapsed) {
        runNewsRequest({
          mode: "background",
          clubId: selectedClubId,
          isActive: () => active,
        }).finally(() => {
          scheduleNext();
        });
      } else {
        scheduleNext();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("focus", handleVisibilityOrFocus);

    return () => {
      active = false;
      if (timeoutId) window.clearTimeout(timeoutId);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("focus", handleVisibilityOrFocus);
    };
  }, [selectedClubId, isLiveMatch, activeKickoffIso, runNewsRequest]);

  const activePayload = isCurrentClubPayload ? payload : null;
  const allArticles = useMemo(() => activePayload?.articles || [], [activePayload]);

  const filteredArticles = useMemo(() => {
    const base =
      selectedFeed === "all"
        ? allArticles
        : activePayload?.bySource?.[selectedFeed] || [];

    const byTopic =
      selectedTopic === "all"
        ? base
        : base.filter((article) => article.category === selectedTopic);

    const sorted = [...byTopic];
    if (sortMode === "latest") {
      sorted.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    } else {
      sorted.sort(
        (a, b) =>
          (b.importanceScore || 0) - (a.importanceScore || 0) ||
          (b.timestamp || 0) - (a.timestamp || 0)
      );
    }
    return sorted;
  }, [allArticles, activePayload, selectedFeed, selectedTopic, sortMode]);

  const topStoriesPool = useMemo(() => activePayload?.topStories || [], [activePayload]);

  const showTopShowcase =
    selectedFeed === "all" &&
    selectedTopic === "all" &&
    sortMode === "top" &&
    topStoriesPool.length >= 2;

  const leadArticle = useMemo(() => {
    if (showTopShowcase) return topStoriesPool[0];
    return filteredArticles[0] || null;
  }, [showTopShowcase, topStoriesPool, filteredArticles]);

  const secondaryTopArticles = useMemo(() => {
    if (showTopShowcase) return topStoriesPool.slice(1, 4);
    return [];
  }, [showTopShowcase, topStoriesPool]);

  const wireArticles = useMemo(() => {
    const excluded = new Set();
    if (leadArticle?.id) excluded.add(leadArticle.id);
    for (const s of secondaryTopArticles) excluded.add(s.id);
    return filteredArticles.filter((a) => !excluded.has(a.id));
  }, [filteredArticles, leadArticle, secondaryTopArticles]);

  const videoClips = useMemo(
    () => allArticles.filter((a) => a.isVideo && a.imageUrl).slice(0, 2),
    [allArticles]
  );

  const topicBreakdown = useMemo(() => {
    const counts = activePayload?.categoryCounts || {};
    return [
      { id: "matchday", label: "Matchday", count: counts.matchday || 0 },
      { id: "transfers", label: "Transfers", count: counts.transfers || 0 },
      { id: "injuries", label: "Squad & Fitness", count: counts.injuries || 0 },
      { id: "video", label: "Video & Clips", count: counts.video || 0 },
    ].filter((t) => t.count > 0);
  }, [activePayload]);

  const handleSelectTopicFromSidebar = (topicId) => {
    setSelectedFeed("all");
    setSelectedTopic((prev) => (prev === topicId ? "all" : topicId));
    wireRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div ref={topRef} className="w-full space-y-5 scroll-mt-6">
      {/* Compact Unified Filter Toolbar */}
      <div className="kpi-deck-card p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <SlidingSegmentedTabs
            tabs={FEED_TABS}
            value={selectedFeed}
            onChange={setSelectedFeed}
            layoutId="news-feed-pill"
            ariaLabel="Filter news by source"
            size="md"
          />

          <button
            type="button"
            onClick={() => fetchNews(true)}
            disabled={refreshing}
            className="min-h-[38px] self-start sm:self-auto flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-xs font-medium text-white transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#D2F865] ${
                refreshing ? "animate-spin" : ""
              }`}
            />
            <span>{refreshing ? "Refreshing…" : "Refresh"}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
          <SlidingSegmentedTabs
            tabs={TOPIC_FILTERS}
            value={selectedTopic}
            onChange={setSelectedTopic}
            layoutId="news-topic-pill"
            ariaLabel="Filter news by topic"
            variant="glass"
            size="sm"
          />

          <div className="flex items-center gap-3 ml-auto">
            {selectedFeed === "all" && (
              <SlidingSegmentedTabs
                tabs={SORT_TABS}
                value={sortMode}
                onChange={setSortMode}
                layoutId="news-sort-pill"
                ariaLabel="Sort news stories"
                variant="glass"
                size="xs"
              />
            )}
            {activePayload?.fetchedAt && (
              <span
                className="text-xs text-[#6F727C] font-mono tabular-nums whitespace-nowrap hidden md:inline"
                suppressHydrationWarning
              >
                Updated {formatRelativeTime(lastCheckedAt || activePayload.fetchedAt, nowMs)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Non-disruptive New Stories Banner */}
      {pendingUpdate && pendingUpdate.newCount > 0 && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={handleApplyPendingUpdate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#D2F865]/15 hover:bg-[#D2F865]/25 border border-[#D2F865]/40 text-xs font-semibold text-[#D2F865] shadow-lg transition-colors cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {pendingUpdate.newCount} new{" "}
              {pendingUpdate.newCount === 1 ? "story" : "stories"} · Show latest
            </span>
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading && !activePayload && <NewsSkeleton />}

      {/* Error State */}
      {error && filteredArticles.length === 0 && (
        <div className="kpi-deck-card p-6 border-[#F26E7C]/30 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[#F26E7C] shrink-0 mt-0.5" />
          <div className="space-y-1.5">
            <h3 className="text-sm font-semibold text-white">
              News feeds temporarily unavailable
            </h3>
            <p className="text-xs text-[#8A8D96] leading-relaxed">{error}</p>
            <button
              type="button"
              onClick={() => fetchNews(true)}
              className="text-xs font-medium text-[#D2F865] hover:underline pt-1 cursor-pointer"
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {/* Empty State */}
      {!loading && filteredArticles.length === 0 && !error && (
        <div className="py-12 border-t border-b border-white/[0.06] text-center space-y-2">
          <Newspaper className="w-6 h-6 text-[#5E616B] mx-auto" />
          <p className="text-sm font-medium text-white">
            No stories match this filter.
          </p>
          <p className="text-xs text-[#8A8D96]">
            Try switching back to All Sources or All topics to see the latest {clubInfo.name} coverage.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedFeed("all");
              setSelectedTopic("all");
            }}
            className="mt-2 inline-flex items-center px-4 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.1] text-xs font-medium text-[#D2F865] transition-colors cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      )}

      {/* TIER 1 & TIER 2: Full-Width Top Stories Editorial Showcase */}
      {showTopShowcase && leadArticle && (
        <section aria-labelledby="top-stories-heading" className="space-y-3">
          <div className="flex items-baseline justify-between gap-2 px-1">
            <h2
              id="top-stories-heading"
              className="font-display text-base sm:text-lg font-semibold text-white tracking-tight"
            >
              Top Stories
            </h2>
            <span className="text-xs text-[#6F727C] tabular-nums">
              Ranked by club relevance, multi-source coverage &amp; recency
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Lead Hero Story (7 Columns) */}
            <article className="lg:col-span-7 kpi-deck-card overflow-hidden flex flex-col group">
              <a
                href={isSafeExternalUrl(leadArticle.url) ? leadArticle.url : "#"}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col h-full focus-visible:outline-none"
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#121318]">
                  <ArticleThumbnail
                    key={`${leadArticle.id}-${leadArticle.imageUrl || "none"}`}
                    article={leadArticle}
                    clubInfo={clubInfo}
                    priority
                    className="w-full h-full"
                  />
                  <div
                    className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#16181E] via-[#16181E]/40 to-transparent pointer-events-none"
                    aria-hidden="true"
                  />
                </div>

                <div className="p-5 sm:p-6 flex flex-col flex-1 justify-between gap-4">
                  <div className="space-y-2.5">
                    <ArticleMetaLine article={leadArticle} nowMs={nowMs} showAuthor />
                    <h3 className="font-display text-xl sm:text-[24px] font-semibold text-white tracking-[-0.02em] leading-snug text-balance group-hover:text-[#D2F865] transition-colors">
                      {leadArticle.title}
                    </h3>
                    {leadArticle.summary && (
                      <p className="text-sm text-[#B7BAC3] leading-relaxed line-clamp-2 max-w-[66ch]">
                        {leadArticle.summary}
                      </p>
                    )}
                  </div>

                  <div className="pt-3.5 border-t border-white/[0.06] flex items-center justify-between gap-3 text-xs text-[#8A8D96]">
                    <span className="inline-flex items-center gap-1.5 text-[#D4D6DC] group-hover:text-[#D2F865] transition-colors font-medium">
                      Read on {leadArticle.publisher}
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </span>
                    <span className="font-mono tabular-nums text-[#6F727C]" suppressHydrationWarning>
                      {formatUkDateTime(leadArticle.publishedAt)}
                    </span>
                  </div>
                </div>
              </a>
              <div className="px-5 sm:px-6 pb-4">
                <CorroboratedLine article={leadArticle} />
                <EntityQuickLinks
                  article={leadArticle}
                  squadPlayers={squadPlayers}
                  activeMatch={activeMatch}
                  onOpenPlayer={onOpenPlayer}
                  onOpenMatchCentre={onOpenMatchCentre}
                />
              </div>
            </article>

            {/* 3 Important Secondary Stories (5 Columns) */}
            <div className="lg:col-span-5 flex flex-col justify-between divide-y divide-white/[0.07] border-t border-white/[0.07] lg:border-t-0">
              {secondaryTopArticles.map((article) => (
                <article
                  key={article.id}
                  className="py-4 lg:first:pt-0 last:pb-0 flex-1 flex flex-col justify-center group"
                >
                  <a
                    href={isSafeExternalUrl(article.url) ? article.url : "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1 space-y-2">
                      <ArticleMetaLine article={article} nowMs={nowMs} />
                      <h3 className="text-[15px] font-semibold text-white leading-snug text-balance line-clamp-3 group-hover:text-[#D2F865] transition-colors">
                        {article.title}
                      </h3>
                      {article.summary && (
                        <p className="text-xs text-[#8A8D96] line-clamp-1 leading-relaxed hidden sm:block">
                          {article.summary}
                        </p>
                      )}
                    </div>

                    <ArticleThumbnail
                      key={`${article.id}-${article.imageUrl || "none"}`}
                      article={article}
                      clubInfo={clubInfo}
                      compactFallback
                      className="w-28 sm:w-32 aspect-[16/10] rounded-xl shrink-0"
                    />
                  </a>
                  <CorroboratedLine article={article} compact />
                  <EntityQuickLinks
                    article={article}
                    squadPlayers={squadPlayers}
                    activeMatch={activeMatch}
                    onOpenPlayer={onOpenPlayer}
                    onOpenMatchCentre={onOpenMatchCentre}
                    compact
                  />
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Non-Showcase Lead Story (When Filtered by Source/Topic or Sorted by Latest) */}
      {!showTopShowcase && leadArticle && (
        <article className="kpi-deck-card overflow-hidden group">
          <a
            href={isSafeExternalUrl(leadArticle.url) ? leadArticle.url : "#"}
            target="_blank"
            rel="noopener noreferrer"
            className={
              leadArticle.imageUrl
                ? "grid grid-cols-1 md:grid-cols-12 items-stretch"
                : "block p-6 sm:p-7"
            }
          >
            {leadArticle.imageUrl && (
              <div className="md:col-span-5 relative aspect-[16/9] md:aspect-auto md:min-h-[240px] bg-[#121318]">
                <ArticleThumbnail
                  key={`${leadArticle.id}-${leadArticle.imageUrl}`}
                  article={leadArticle}
                  clubInfo={clubInfo}
                  priority
                  className="w-full h-full"
                />
              </div>
            )}
            <div
              className={
                leadArticle.imageUrl
                  ? "md:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4"
                  : "space-y-3"
              }
            >
              <div className="space-y-2.5">
                <ArticleMetaLine article={leadArticle} nowMs={nowMs} showAuthor />
                <h3 className="font-display text-lg sm:text-2xl font-semibold text-white tracking-tight leading-snug text-balance group-hover:text-[#D2F865] transition-colors">
                  {leadArticle.title}
                </h3>
                {leadArticle.summary && (
                  <p className="text-sm text-[#B7BAC3] leading-relaxed line-clamp-3 max-w-[66ch]">
                    {leadArticle.summary}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-3 text-xs text-[#8A8D96]">
                <span className="inline-flex items-center gap-1.5 text-[#D4D6DC] group-hover:text-[#D2F865] transition-colors font-medium">
                  Read on {leadArticle.publisher}
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
                <span className="font-mono tabular-nums text-[#6F727C]" suppressHydrationWarning>
                  {formatUkDateTime(leadArticle.publishedAt)}
                </span>
              </div>
            </div>
          </a>
          <div className="px-5 sm:px-6 pb-4">
            <CorroboratedLine article={leadArticle} />
            <EntityQuickLinks
              article={leadArticle}
              squadPlayers={squadPlayers}
              activeMatch={activeMatch}
              onOpenPlayer={onOpenPlayer}
              onOpenMatchCentre={onOpenMatchCentre}
            />
          </div>
        </article>
      )}

      {/* TIER 3: Main 8-Col Wire + 4-Col Club Context Rail */}
      <div
        ref={wireRef}
        className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start scroll-mt-6"
      >
        {/* Left 8-Col Scannable Latest Wire */}
        <section
          aria-labelledby="latest-wire-heading"
          className="xl:col-span-8 space-y-3 min-w-0"
        >
          {wireArticles.length > 0 && (
            <>
              <div className="flex items-baseline justify-between gap-2 px-1">
                <h2
                  id="latest-wire-heading"
                  className="font-display text-base sm:text-lg font-semibold text-white tracking-tight"
                >
                  {showTopShowcase ? "Latest Wire" : "More Headlines"}
                </h2>
                <span className="text-xs font-mono tabular-nums text-[#6F727C]">
                  {wireArticles.length}{" "}
                  {wireArticles.length === 1 ? "story" : "stories"}
                </span>
              </div>

              <div className="border-t border-b border-white/[0.08] divide-y divide-white/[0.06]">
                {wireArticles.map((article) => {
                  const hasThumb = Boolean(isSafeExternalUrl(article.imageUrl));
                  return (
                    <article
                      key={article.id}
                      className="py-4 sm:py-5 px-1 sm:px-2 hover:bg-white/[0.025] transition-colors group"
                    >
                      <a
                        href={isSafeExternalUrl(article.url) ? article.url : "#"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-start justify-between gap-4 sm:gap-5"
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <ArticleMetaLine article={article} nowMs={nowMs} />
                          <h3 className="text-[15px] sm:text-base font-medium text-white leading-snug group-hover:text-[#D2F865] transition-colors">
                            {article.title}
                          </h3>
                          {article.summary && (
                            <p className="text-xs sm:text-[13px] text-[#8A8D96] line-clamp-2 leading-relaxed max-w-[65ch]">
                              {article.summary}
                            </p>
                          )}
                        </div>

                        {hasThumb ? (
                          <ArticleThumbnail
                            key={`${article.id}-${article.imageUrl}`}
                            article={article}
                            clubInfo={clubInfo}
                            compactFallback
                            className="w-24 sm:w-36 aspect-[16/10] rounded-xl shrink-0 mt-0.5"
                          />
                        ) : (
                          <ArrowUpRight className="w-4 h-4 shrink-0 text-[#5E616B] group-hover:text-[#D2F865] transition-colors mt-1" />
                        )}
                      </a>
                      <CorroboratedLine article={article} compact />
                      <EntityQuickLinks
                        article={article}
                        squadPlayers={squadPlayers}
                        activeMatch={activeMatch}
                        onOpenPlayer={onOpenPlayer}
                        onOpenMatchCentre={onOpenMatchCentre}
                        compact
                      />
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* Right 4-Col Club Context & Video Rail */}
        <aside className="xl:col-span-4 space-y-8 xl:pl-3">
          {/* Watch & Highlights (Only when real video stories exist) */}
          {videoClips.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-baseline justify-between gap-2 pb-2.5 border-b border-white/[0.08]">
                <h3 className="font-display text-sm font-semibold text-white">
                  Watch & Clips
                </h3>
                <span className="text-[11px] text-[#6F727C]">ESPN Video</span>
              </div>
              <div className="space-y-4">
                {videoClips.map((clip) => (
                  <a
                    key={clip.id}
                    href={isSafeExternalUrl(clip.url) ? clip.url : "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block space-y-2 group"
                  >
                    <ArticleThumbnail
                      key={`${clip.id}-${clip.imageUrl}`}
                      article={clip}
                      clubInfo={clubInfo}
                      className="w-full aspect-[16/9] rounded-xl"
                    />
                    <div className="space-y-1">
                      <h4 className="text-xs sm:text-[13px] font-medium text-white leading-snug line-clamp-2 group-hover:text-[#D2F865] transition-colors">
                        {clip.title}
                      </h4>
                      <span
                        className="block text-[11px] font-mono tabular-nums text-[#6F727C]"
                        suppressHydrationWarning
                      >
                        {formatRelativeTime(clip.publishedAt, nowMs)}
                      </span>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Clickable Topic Counts */}
          {topicBreakdown.length > 0 && (
            <div className="space-y-3">
              <h3 className="font-display text-sm font-semibold text-white pb-2.5 border-b border-white/[0.08]">
                Browse by Topic
              </h3>
              <div className="divide-y divide-white/[0.06]">
                {topicBreakdown.map((t) => {
                  const isActive = selectedTopic === t.id && selectedFeed === "all";
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleSelectTopicFromSidebar(t.id)}
                      className="w-full py-2.5 first:pt-0.5 last:pb-0.5 flex items-center justify-between gap-2 text-xs hover:text-[#D2F865] transition-colors cursor-pointer text-left"
                    >
                      <span
                        className={
                          isActive
                            ? "text-[#D2F865] font-medium"
                            : "text-[#D4D6DC] font-medium"
                        }
                      >
                        {t.label}
                      </span>
                      <span className="font-mono tabular-nums text-[#8A8D96]">
                        {t.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Club Technical Profile */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-2.5 pb-2.5 border-b border-white/[0.08]">
              <ClubBadge
                clubId={clubInfo.id}
                name={clubInfo.name}
                shortName={clubInfo.shortName}
                primaryColor={clubInfo.primaryColor}
                secondaryColor={clubInfo.secondaryColor}
                size="sm"
              />
              <h3 className="font-display text-sm font-semibold text-white">
                {clubInfo.name} Profile
              </h3>
            </div>
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between py-2 border-b border-white/[0.06]">
                <dt className="text-[#8A8D96]">Head Coach</dt>
                <dd className="text-white font-medium">{clubInfo.manager}</dd>
              </div>
              <div className="flex justify-between py-2 border-b border-white/[0.06]">
                <dt className="text-[#8A8D96]">Nationality</dt>
                <dd className="text-white">{clubInfo.nationality}</dd>
              </div>
              <div className="flex justify-between py-2 border-b border-white/[0.06]">
                <dt className="text-[#8A8D96]">Base Shape</dt>
                <dd className="font-mono text-[#D2F865]">{clubInfo.formation}</dd>
              </div>
            </dl>
            <p className="text-xs text-[#8A8D96] leading-relaxed pt-1">
              {clubInfo.tacticalStyle}
            </p>
          </div>

          {/* Live News Sources */}
          <div className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-white pb-2.5 border-b border-white/[0.08]">
              News Sources
            </h3>
            <div className="divide-y divide-white/[0.06]">
              {(
                activePayload?.sourcesStatus || [
                  { id: "espn", name: "ESPN", ok: true },
                  { id: "bbc-sport", name: "BBC Sport", ok: true },
                  { id: "bbc-sport-pl", name: "BBC Sport PL", ok: true },
                  { id: "independent-pl", name: "The Independent", ok: true },
                  { id: "evening-standard", name: "Evening Standard", ok: true },
                  { id: "google-news", name: "Press Wire", ok: true },
                ]
              ).map((s) => (
                <div
                  key={s.id}
                  className="py-2 first:pt-0.5 last:pb-0.5 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-white font-medium truncate">
                    {s.name}
                  </span>
                  <span
                    className={`font-mono text-[11px] tabular-nums shrink-0 ${
                      s.ok ? "text-[#8A8D96]" : "text-[#F26E7C]"
                    }`}
                  >
                    {s.ok
                      ? typeof s.count === "number"
                        ? `${s.count} matched`
                        : "Synced"
                      : "Down"}
                  </span>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-[#6F727C] leading-relaxed pt-2 border-t border-white/[0.06]">
              {formatCadenceCopy(activePayload)} from club feeds, BBC Sport, ESPN, The Independent, Evening Standard, and UK press wires. Article links open directly on the publisher site.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
