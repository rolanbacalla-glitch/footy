"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  RefreshCw,
  ArrowUpRight,
  AlertCircle,
  Play,
  Newspaper,
  ShieldCheck,
  CheckCircle2,
  ChevronDown,
} from "lucide-react";
import { PREMIER_LEAGUE_MANAGERS } from "../../data/premierLeagueManagers";
import { extractEntityLinks } from "../../lib/tacticalInsights";
import { SlidingSegmentedTabs } from "./SlidingSegmentedTabs";
import ClubBadge from "./ClubBadge";

const REFRESH_INTERVAL_MS = 3 * 60 * 1000;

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

function getTierCueClass(tier) {
  if (tier === 1) return "text-[#D2F865]/85";
  if (tier === 2) return "text-[#8DA2F8]/85";
  if (tier === 3) return "text-[#E09F7D]/85";
  return "text-[#6F727C]";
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
  const shortTier = article.shortTier || (article.sourceTier === 1 ? "Major" : article.sourceTier === 2 ? "Press" : "");
  const tierColor = getTierCueClass(article.sourceTier);

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#8A8D96] leading-snug">
      <span className={`font-medium ${tagColor}`}>{tagLabel}</span>
      <span aria-hidden="true" className="text-white/20">
        ·
      </span>
      <span
        className="text-[#C8CBD2] font-medium truncate max-w-[180px]"
        title={article.tierLabel || undefined}
      >
        {article.publisher}
      </span>
      {shortTier && shortTier !== tagLabel && (
        <span
          className={`text-[11px] font-medium ${tierColor}`}
          title={article.tierLabel || undefined}
        >
          {shortTier}
        </span>
      )}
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
        <div className="lg:col-span-5 kpi-deck-card p-5 divide-y divide-white/[0.06] animate-pulse flex flex-col justify-between">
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

      <div className="kpi-deck-card divide-y divide-white/[0.06] animate-pulse">
        {[1, 2, 3].map((i) => (
          <div key={i} className="p-5 flex gap-4 justify-between">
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
  const [majorPressOnly, setMajorPressOnly] = useState(false);
  const [showRankingInfo, setShowRankingInfo] = useState(false);
  const [nowMs, setNowMs] = useState(0);

  const wireRef = useRef(null);
  const payloadRef = useRef(null);

  const loading = loadedClubId !== selectedClubId;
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

  const fetchNews = useCallback(
    async (forceRefresh = false) => {
      try {
        if (forceRefresh) setRefreshing(true);
        setError(null);
        const url = forceRefresh
          ? `/api/club-news?teamId=${encodeURIComponent(selectedClubId)}&refresh=1`
          : `/api/club-news?teamId=${encodeURIComponent(selectedClubId)}`;

        const res = await fetch(url);
        if (!res.ok) throw new Error(`Feed unavailable (HTTP ${res.status})`);
        const data = await res.json();
        setPayload(data);
        setNowMs(Date.now());
      } catch (err) {
        if (!payloadRef.current?.articles?.length) {
          setError(
            err?.message || `Unable to load latest ${clubInfo.name} news.`
          );
        }
      } finally {
        setLoadedClubId(selectedClubId);
        setRefreshing(false);
      }
    },
    [selectedClubId, clubInfo.name]
  );

  useEffect(() => {
    let active = true;

    async function loadNews(forceRefresh = false) {
      try {
        if (forceRefresh && active) setRefreshing(true);
        const url = forceRefresh
          ? `/api/club-news?teamId=${encodeURIComponent(selectedClubId)}&refresh=1`
          : `/api/club-news?teamId=${encodeURIComponent(selectedClubId)}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Feed unavailable (HTTP ${res.status})`);
        const data = await res.json();
        if (active) {
          setPayload(data);
          setNowMs(Date.now());
          setError(null);
        }
      } catch (err) {
        if (active && !payloadRef.current?.articles?.length) {
          setError(
            err?.message || `Unable to load latest ${clubInfo.name} news.`
          );
        }
      } finally {
        if (active) {
          setLoadedClubId(selectedClubId);
          setRefreshing(false);
        }
      }
    }

    loadNews(false);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") loadNews(true);
    }, REFRESH_INTERVAL_MS);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [selectedClubId, clubInfo.name]);

  const allArticles = useMemo(() => payload?.articles || [], [payload]);

  const filteredArticles = useMemo(() => {
    const base =
      selectedFeed === "all"
        ? allArticles
        : payload?.bySource?.[selectedFeed] || [];

    const byTrust = majorPressOnly
      ? base.filter((article) => (article.sourceTier || 4) <= 2)
      : base;

    const byTopic =
      selectedTopic === "all"
        ? byTrust
        : byTrust.filter((article) => article.category === selectedTopic);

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
  }, [allArticles, payload, selectedFeed, selectedTopic, sortMode, majorPressOnly]);

  const hiddenByFilterCount = useMemo(() => {
    if (!majorPressOnly) return 0;
    const base =
      selectedFeed === "all"
        ? allArticles
        : payload?.bySource?.[selectedFeed] || [];
    const byTopic =
      selectedTopic === "all"
        ? base
        : base.filter((article) => article.category === selectedTopic);
    return byTopic.filter((article) => (article.sourceTier || 4) > 2).length;
  }, [allArticles, payload, selectedFeed, selectedTopic, majorPressOnly]);

  const topStoriesPool = useMemo(() => {
    const stories = payload?.topStories || [];
    return majorPressOnly
      ? stories.filter((s) => (s.sourceTier || 4) <= 2)
      : stories;
  }, [payload, majorPressOnly]);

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
    const counts = payload?.categoryCounts || {};
    return [
      { id: "matchday", label: "Matchday", count: counts.matchday || 0 },
      { id: "transfers", label: "Transfers", count: counts.transfers || 0 },
      { id: "injuries", label: "Squad & Fitness", count: counts.injuries || 0 },
      { id: "video", label: "Video & Clips", count: counts.video || 0 },
    ].filter((t) => t.count > 0);
  }, [payload]);

  const handleSelectTopicFromSidebar = (topicId) => {
    setSelectedFeed("all");
    setSelectedTopic((prev) => (prev === topicId ? "all" : topicId));
    wireRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="w-full space-y-5">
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

          <div className="flex flex-wrap items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={() => setMajorPressOnly((prev) => !prev)}
              aria-pressed={majorPressOnly}
              className={`min-h-[30px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                majorPressOnly
                  ? "bg-[#D2F865]/15 border-[#D2F865]/40 text-[#D2F865]"
                  : "bg-white/[0.03] border-white/[0.08] text-[#B7BAC3] hover:text-white hover:bg-white/[0.07]"
              }`}
              title="Show only official club, major outlet, and established press stories"
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Major &amp; press only</span>
              {majorPressOnly && hiddenByFilterCount > 0 && (
                <span className="font-mono text-[10px] text-[#D2F865]/80">
                  (-{hiddenByFilterCount})
                </span>
              )}
            </button>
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
            {payload?.fetchedAt && (
              <span
                className="text-xs text-[#6F727C] font-mono tabular-nums whitespace-nowrap hidden md:inline"
                suppressHydrationWarning
              >
                Updated {formatRelativeTime(payload.fetchedAt, nowMs)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Loading State */}
      {loading && !payload && <NewsSkeleton />}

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
        <div className="kpi-deck-card p-10 text-center space-y-2">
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
              setMajorPressOnly(false);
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
              Tier 1 &amp; 2 reporting prioritized · multi-source coverage boosted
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
            <div className="lg:col-span-5 kpi-deck-card p-5 flex flex-col justify-between divide-y divide-white/[0.07]">
              {secondaryTopArticles.map((article) => (
                <article
                  key={article.id}
                  className="py-4 first:pt-0 last:pb-0 flex-1 flex flex-col justify-center group"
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

              <div className="kpi-deck-card divide-y divide-white/[0.06]">
                {wireArticles.map((article) => {
                  const hasThumb = Boolean(isSafeExternalUrl(article.imageUrl));
                  return (
                    <article
                      key={article.id}
                      className="p-4 sm:p-5 hover:bg-white/[0.025] transition-colors group"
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
        <aside className="xl:col-span-4 space-y-5">
          {/* Watch & Highlights (Only when real video stories exist) */}
          {videoClips.length > 0 && (
            <div className="kpi-deck-card p-5 space-y-4">
              <div className="flex items-baseline justify-between gap-2 pb-2.5 border-b border-white/[0.06]">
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
            <div className="kpi-deck-card p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-white pb-2.5 border-b border-white/[0.06]">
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
          <div className="kpi-deck-card p-5 space-y-3.5">
            <div className="flex items-center gap-2.5 pb-2.5 border-b border-white/[0.06]">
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

          {/* Live Sources & Transparency */}
          <div className="kpi-deck-card p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.06]">
              <h3 className="font-display text-sm font-semibold text-white">
                Sources & Transparency
              </h3>
              <ShieldCheck className="w-4 h-4 text-[#D2F865]/80 shrink-0" aria-hidden="true" />
            </div>

            {payload?.sourceSummary && (
              <div className="grid grid-cols-2 gap-2 text-[11px] pb-2 border-b border-white/[0.06]">
                <div className="flex justify-between gap-2">
                  <span className="text-[#8A8D96]">Major (T1)</span>
                  <span className="font-mono tabular-nums text-[#D2F865]">
                    {payload.sourceSummary.majorCount ?? 0}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8A8D96]">Press (T2)</span>
                  <span className="font-mono tabular-nums text-[#8DA2F8]">
                    {payload.sourceSummary.pressCount}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8A8D96]">Opinion/Rumor</span>
                  <span className="font-mono tabular-nums text-[#E09F7D]">
                    {payload.sourceSummary.opinionCount + payload.sourceSummary.aggregatorCount}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#8A8D96]">Corroborated</span>
                  <span className="font-mono tabular-nums text-white">
                    {payload.sourceSummary.corroboratedStories}
                  </span>
                </div>
              </div>
            )}

            <div className="divide-y divide-white/[0.06]">
              {(
                payload?.sourcesStatus || [
                  { id: "espn", name: "ESPN", ok: true, shortTier: "Major", tier: 1 },
                  { id: "bbc-sport", name: "BBC Sport", ok: true, shortTier: "Major", tier: 1 },
                  { id: "bbc-sport-pl", name: "BBC Sport PL", ok: true, shortTier: "Major", tier: 1 },
                  { id: "independent-pl", name: "The Independent", ok: true, shortTier: "Press", tier: 2 },
                  { id: "evening-standard", name: "Evening Standard", ok: true, shortTier: "Press", tier: 2 },
                  { id: "football365", name: "Football365", ok: true, shortTier: "Opinion", tier: 3 },
                  { id: "google-news", name: "Press Wire", ok: true, shortTier: "Wire", tier: 0 },
                ]
              ).map((s) => (
                <div
                  key={s.id}
                  className="py-2 first:pt-0.5 last:pb-0.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="text-white font-medium truncate block">
                      {s.name}
                    </span>
                    <span
                      className={`text-[10px] ${
                        s.tier === 1
                          ? "text-[#D2F865]/75"
                          : s.tier === 2
                          ? "text-[#8DA2F8]/75"
                          : s.tier === 3
                          ? "text-[#E09F7D]/75"
                          : "text-[#6F727C]"
                      }`}
                    >
                      {s.shortTier || s.tierLabel || "Feed"}
                      {s.role ? ` · ${s.role}` : ""}
                    </span>
                  </div>
                  <span
                    className={`font-mono text-[11px] tabular-nums shrink-0 ${
                      s.ok ? "text-[#8A8D96]" : "text-[#F26E7C]"
                    }`}
                  >
                    {s.ok
                      ? typeof s.count === "number"
                        ? `${s.count}${
                            typeof s.withImages === "number" && s.count > 0
                              ? ` (${s.withImages} img)`
                              : ""
                          }`
                        : "Synced"
                      : "Down"}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() => setShowRankingInfo((prev) => !prev)}
                className="w-full flex items-center justify-between gap-2 text-[11px] font-medium text-[#B7BAC3] hover:text-white transition-colors cursor-pointer"
              >
                <span>How stories are ranked</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    showRankingInfo ? "rotate-180" : ""
                  }`}
                />
              </button>
              {showRankingInfo && (
                <div className="mt-2 space-y-1.5 text-[11px] text-[#8A8D96] leading-relaxed">
                  <p>
                    <span className="text-[#D2F865]">Tier 1 (Club &amp; Major Outlets):</span>{" "}
                    Official club sites, BBC Sport, ESPN, Sky Sports, The Athletic, Guardian, Telegraph, Times, and Reuters rank first.
                  </p>
                  <p>
                    <span className="text-[#8DA2F8]">Tier 2 (Established Press):</span>{" "}
                    The Independent, Evening Standard, and major regional papers complement breaking coverage.
                  </p>
                  <p>
                    <span className="text-[#E09F7D]">Tier 3/4 (Opinion &amp; Aggregators):</span>{" "}
                    Football365, tabloids, and rumor blogs are labeled separately and kept out of Top Stories when major or press reporting exists.
                  </p>
                  <p>
                    Matching headlines from independent publishers are grouped under <span className="text-[#C8CBD2]">Also reported by</span> and boosted. No AI rewriting is applied; every link opens the original publisher.
                  </p>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
