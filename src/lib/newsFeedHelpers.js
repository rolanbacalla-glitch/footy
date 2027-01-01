import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import { PREMIER_LEAGUE_MANAGERS } from "../data/premierLeagueManagers";

export const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

export const MAX_HTML_BYTES = 96 * 1024;

export function setBoundedMap(map, key, value, maxEntries) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > maxEntries) {
    const oldestKey = map.keys().next().value;
    map.delete(oldestKey);
  }
}

export function getNewsSourcesForClub(teamId) {
  const club = PREMIER_LEAGUE_MANAGERS[teamId] || PREMIER_LEAGUE_MANAGERS["364"];
  const bbcSlug = club.bbcSlug || "football";
  const clubNameQuery = encodeURIComponent(`"${club.name}" football`);

  return [
    {
      id: "espn",
      feedGroup: "espn",
      name: "ESPN",
      kind: "espn-json",
      matchClubStrict: false,
      url: `https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/news?team=${encodeURIComponent(
        club.id
      )}&limit=16`,
    },
    {
      id: "bbc-sport",
      feedGroup: "bbc-sport",
      name: "BBC Sport",
      kind: "rss",
      matchClubStrict: false,
      url: `https://feeds.bbci.co.uk/sport/football/teams/${encodeURIComponent(
        bbcSlug
      )}/rss.xml`,
    },
    {
      id: "bbc-sport-pl",
      feedGroup: "bbc-sport",
      name: "BBC Sport PL",
      kind: "rss",
      matchClubStrict: true,
      url: "https://feeds.bbci.co.uk/sport/football/premier-league/rss.xml",
    },
    {
      id: "football365",
      feedGroup: "editorial",
      name: "Football365",
      kind: "rss",
      matchClubStrict: true,
      url: "https://www.football365.com/feed",
    },
    {
      id: "independent-pl",
      feedGroup: "editorial",
      name: "The Independent",
      kind: "rss",
      matchClubStrict: true,
      url: "https://www.independent.co.uk/sport/football/premier-league/rss",
    },
    {
      id: "evening-standard",
      feedGroup: "editorial",
      name: "Evening Standard",
      kind: "rss",
      matchClubStrict: true,
      url: "https://www.standard.co.uk/sport/football/rss",
    },
    {
      id: "google-news",
      feedGroup: "google-news",
      name: "Press Wire",
      kind: "rss",
      matchClubStrict: true,
      url: `https://news.google.com/rss/search?q=${clubNameQuery}&hl=en-GB&gl=GB&ceid=GB:en`,
    },
  ];
}

export function decodeHtmlEntities(input) {
  if (!input) return "";
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-fA-F]+);/g, (m, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff
        ? String.fromCodePoint(cp)
        : "";
    })
    .replace(/&#(\d+);/g, (m, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff
        ? String.fromCodePoint(cp)
        : "";
    })
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&rsquo;/g, "’")
    .replace(/&lsquo;/g, "‘")
    .replace(/&rdquo;/g, "”")
    .replace(/&ldquo;/g, "“")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&hellip;/g, "…");
}

function stripHtml(input) {
  if (!input) return "";
  return decodeHtmlEntities(input)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block, tagName) {
  const regex = new RegExp(
    `<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`,
    "i"
  );
  const match = block.match(regex);
  return match ? match[1].trim() : "";
}

export function isSafeHttpUrl(url) {
  if (!url || typeof url !== "string") return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function isPrivateIp(ip) {
  if (!ip) return true;
  let normalized = ip.trim().toLowerCase();
  if (normalized.startsWith("::ffff:")) {
    normalized = normalized.slice(7);
  }

  const version = net.isIP(normalized);
  if (version === 4) {
    const parts = normalized.split(".").map((n) => parseInt(n, 10));
    if (parts.length !== 4 || parts.some((p) => Number.isNaN(p))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  if (version === 6) {
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
    if (
      normalized.startsWith("fe8") ||
      normalized.startsWith("fe9") ||
      normalized.startsWith("fea") ||
      normalized.startsWith("feb")
    ) {
      return true;
    }
    if (normalized.startsWith("ff")) return true;
    return false;
  }

  return true;
}

export async function isPublicHttpUrl(rawUrl) {
  if (!isSafeHttpUrl(rawUrl)) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    const hostname = parsed.hostname.toLowerCase();
    if (
      !hostname ||
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal") ||
      hostname === "metadata.google.internal"
    ) {
      return false;
    }

    if (net.isIP(hostname) !== 0) {
      return !isPrivateIp(hostname);
    }

    const records = await dns.lookup(hostname, { all: true, verbatim: true });
    if (!records.length) return false;
    return records.every((rec) => !isPrivateIp(rec.address));
  } catch {
    return false;
  }
}

export function sanitizeImageUrl(candidateUrl, baseUrl) {
  if (!candidateUrl || typeof candidateUrl !== "string") return null;
  const cleaned = decodeHtmlEntities(candidateUrl).trim();
  if (!cleaned || cleaned.startsWith("data:") || cleaned.startsWith("javascript:")) {
    return null;
  }
  try {
    const resolved = baseUrl ? new URL(cleaned, baseUrl) : new URL(cleaned);
    if (resolved.protocol !== "https:" && resolved.protocol !== "http:") {
      return null;
    }
    const hostname = resolved.hostname.toLowerCase();
    if (
      hostname === "localhost" ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal") ||
      net.isIP(hostname) !== 0
    ) {
      return null;
    }
    const lowerPath = `${resolved.pathname}${resolved.search}`.toLowerCase();
    if (
      /\b(favicon|sprite|pixel|1x1|spacer|blank|placeholder|avatar|badge-only|tracking)\b/.test(
        lowerPath
      ) ||
      lowerPath.endsWith(".svg") ||
      lowerPath.endsWith(".ico")
    ) {
      return null;
    }
    if (resolved.protocol === "http:") {
      resolved.protocol = "https:";
    }
    return resolved.href;
  } catch {
    return null;
  }
}

function upgradeBbcThumbnail(rawUrl) {
  const safeOriginal = sanitizeImageUrl(rawUrl);
  if (!safeOriginal) return { imageUrl: null, fallbackImageUrl: null };
  if (safeOriginal.includes("ichef.bbci.co.uk/ace/standard/")) {
    const upgraded = safeOriginal.replace(
      /\/ace\/standard\/(?:240|320|480|624)\//,
      "/ace/standard/976/"
    );
    return {
      imageUrl: upgraded,
      fallbackImageUrl: upgraded !== safeOriginal ? safeOriginal : null,
    };
  }
  return { imageUrl: safeOriginal, fallbackImageUrl: null };
}

export function normalizePublisher(rawPublisher, feedId) {
  const cleaned = (rawPublisher || "").trim();
  if (!cleaned) {
    if (feedId === "bbc-sport" || feedId === "bbc-sport-pl") return "BBC Sport";
    if (feedId === "espn") return "ESPN";
    if (feedId === "football365") return "Football365";
    if (feedId === "independent-pl") return "The Independent";
    if (feedId === "evening-standard") return "Evening Standard";
    return "Press Wire";
  }
  const lower = cleaned.toLowerCase();
  if (lower === "bbc" || lower === "bbc.co.uk" || lower === "bbc sport pl") return "BBC Sport";
  if (lower === "espn.com" || lower === "espn fc") return "ESPN";
  if (lower === "football365.com") return "Football365";
  if (lower === "independent" || lower === "independent.co.uk") return "The Independent";
  if (lower === "standard" || lower === "standard.co.uk") return "Evening Standard";
  if (lower === "liverpoolfc.com") return "Liverpool FC";
  if (lower === "arsenal.com") return "Arsenal FC";
  if (lower === "chelseafc.com") return "Chelsea FC";
  if (lower === "manutd.com") return "Manchester United";
  if (lower === "mancity.com") return "Manchester City";
  if (lower === "tottenhamhotspur.com") return "Tottenham Hotspur";
  if (lower === "theathletic.com" || lower === "nytimes.com") return "The Athletic";
  return cleaned;
}

const PUBLISHER_TIERS = [
  { match: /bbc sport|bbc\.co\.uk|the athletic|reuters|associated press|sky sports|the guardian|espn/i, score: 24 },
  { match: /telegraph|the times|the independent|evening standard|financial times|liverpool fc|arsenal|chelsea|manchester united|manchester city|tottenham|newcastle|aston villa|brighton|everton|west ham|fulham|brentford|bournemouth|crystal palace|leeds|sunderland|coventry|ipswich|nottingham forest|hull/i, score: 20 },
  { match: /football365|the mirror|daily mail|daily express|talksport|fourfourtwo|goal\.com|90min|football\.london|liverpool echo|manchester evening news/i, score: 12 },
  { match: /sports mole|givemesport|footballtransfers|teamtalk|caughtoffside|empire of the kop|rousing the kop|hitc|tbr football|sport witness|toffeeweb|football insider/i, score: 4 },
];

function getPublisherScore(publisher, feedId) {
  if (feedId === "bbc-sport" || feedId === "bbc-sport-pl") return 26;
  if (feedId === "espn") return 25;
  if (feedId === "independent-pl" || feedId === "evening-standard") return 22;
  if (feedId === "football365") return 16;
  for (const tier of PUBLISHER_TIERS) {
    if (tier.match.test(publisher || "")) return tier.score;
  }
  return 8;
}

function classifyArticle(article) {
  if (article.isVideo) {
    return { category: "video", categoryLabel: "Video" };
  }
  const text = `${article.title} ${article.summary || ""}`.toLowerCase();

  if (
    /\b(transfer|transfers|sign|signing|signed|bid|target|contract|deal|loan|window|swap|release clause|medical|agree terms|eye move|wants to leave|rumors|rumours|€\d+m|£\d+m)\b/.test(
      text
    )
  ) {
    return { category: "transfers", categoryLabel: "Transfers" };
  }
  if (
    /\b(injury|injured|fitness|fit|ruled out|hamstring|knee|ankle|suspension|suspended|ban|training|return from|recovery|blow|sidelines|squad update)\b/.test(
      text
    )
  ) {
    return { category: "injuries", categoryLabel: "Squad & Fitness" };
  }
  if (
    /\b(highlights|match report|goal|goals|win|victory|comeback|defeat|draw|vs\.?|lineup|line-up|xi|var|referee|penalty|clean sheet|premier league|champions league|fa cup|carabao|europa|fixture|kick-off|preview|\d-\d)\b/.test(
      text
    )
  ) {
    return { category: "matchday", categoryLabel: "Matchday" };
  }
  return { category: "club", categoryLabel: "Club Update" };
}

export function computeImportanceScore(item, club, nowMs) {
  const ageHours = item.timestamp
    ? Math.max(0, (nowMs - item.timestamp) / (3600 * 1000))
    : 48;

  const recencyScore =
    ageHours <= 2
      ? 42
      : ageHours <= 6
      ? 36
      : ageHours <= 12
      ? 30
      : ageHours <= 24
      ? 23
      : ageHours <= 48
      ? 14
      : ageHours <= 96
      ? 7
      : 2;

  const sourceScore = getPublisherScore(item.publisher, item.feedId);
  const mediaScore = item.imageUrl ? 18 : 0;
  const deckScore = item.summary && item.summary.length >= 40 ? 6 : 0;

  const titleLower = item.title.toLowerCase();
  const clubLower = club.name.toLowerCase();
  const shortTokens = clubLower.split(/\s+/).filter((t) => t.length >= 4);
  const titleMentionsClub =
    titleLower.includes(clubLower) ||
    titleLower.includes(club.manager.toLowerCase()) ||
    shortTokens.some((t) => titleLower.includes(t));
  const relevanceScore = titleMentionsClub ? 12 : 0;

  const videoPenalty = item.isVideo ? -6 : 0;
  const isGenericRoundup =
    /transfer news live:|transfer rumors, news:|sutton's predictions/i.test(
      item.title
    );
  const roundupPenalty = isGenericRoundup ? -18 : 0;

  return Math.round(
    recencyScore +
      sourceScore +
      mediaScore +
      deckScore +
      relevanceScore +
      videoPenalty +
      roundupPenalty
  );
}

function extractRssThumbnail(rawItem) {
  const mediaThumb =
    rawItem.match(/<media:thumbnail\b[^>]*?\burl=["']([^"']+)["'][^>]*\/?>/i)?.[1] ||
    rawItem.match(/<media:content\b[^>]*?\burl=["']([^"']+)["'][^>]*\/?>/i)?.[1] ||
    rawItem.match(/<enclosure\b[^>]*?\btype=["']image\/[^"']*["'][^>]*?\burl=["']([^"']+)["']/i)?.[1] ||
    rawItem.match(/<enclosure\b[^>]*?\burl=["']([^"']+)["'][^>]*?\btype=["']image\/[^"']*["']/i)?.[1] ||
    rawItem.match(/<img\b[^>]*?\bsrc=["']([^"']+)["']/i)?.[1] ||
    "";

  if (!mediaThumb) return { imageUrl: null, fallbackImageUrl: null };
  return upgradeBbcThumbnail(mediaThumb);
}

export function parseRssItems(xml, sourceMeta) {
  if (!xml) return [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  const parsed = [];

  for (const rawItem of itemMatches) {
    const rawTitle = stripHtml(extractTag(rawItem, "title"));
    const rawLink = decodeHtmlEntities(extractTag(rawItem, "link")).trim();
    const rawPubDate = stripHtml(extractTag(rawItem, "pubDate"));
    const rawSourceTag = stripHtml(extractTag(rawItem, "source"));
    const rawDescription = stripHtml(extractTag(rawItem, "description"));

    if (!rawTitle || !isSafeHttpUrl(rawLink)) continue;

    let headline = rawTitle;
    let publisher = rawSourceTag || sourceMeta.name;

    if (sourceMeta.id === "google-news") {
      const dashIdx = rawTitle.lastIndexOf(" - ");
      if (dashIdx > 15) {
        const trailing = rawTitle.slice(dashIdx + 3).trim();
        if (!rawSourceTag && trailing.length <= 50) {
          publisher = trailing;
        }
        headline = rawTitle.slice(0, dashIdx).trim();
      }
    }

    publisher = normalizePublisher(publisher, sourceMeta.id);

    let summary = rawDescription;
    if (
      sourceMeta.id === "google-news" &&
      summary.toLowerCase().startsWith(headline.toLowerCase().slice(0, 26))
    ) {
      summary = "";
    }
    if (summary.length > 220) {
      summary = `${summary.slice(0, 217).trim()}…`;
    }

    const { imageUrl, fallbackImageUrl } = extractRssThumbnail(rawItem);

    const parsedDate = rawPubDate ? new Date(rawPubDate) : null;
    const timestamp =
      parsedDate && !Number.isNaN(parsedDate.getTime())
        ? parsedDate.getTime()
        : 0;

    const hash = crypto
      .createHash("sha256")
      .update(`${sourceMeta.id}:${rawLink}:${headline}`)
      .digest("hex")
      .slice(0, 20);

    const baseItem = {
      id: `${sourceMeta.id}-${hash}`,
      title: headline,
      summary,
      url: rawLink,
      originalUrl: rawLink,
      publisher,
      author: "",
      imageUrl,
      fallbackImageUrl,
      isVideo: false,
      feedId: sourceMeta.id,
      feedGroup: sourceMeta.feedGroup || sourceMeta.id,
      feedName: sourceMeta.name,
      matchClubStrict: Boolean(sourceMeta.matchClubStrict),
      publishedAt: timestamp ? new Date(timestamp).toISOString() : null,
      timestamp,
    };

    const { category, categoryLabel } = classifyArticle(baseItem);
    parsed.push({ ...baseItem, category, categoryLabel });
  }

  return parsed;
}

export function parseEspnItems(json, sourceMeta) {
  const articles = Array.isArray(json?.articles) ? json.articles : [];
  const parsed = [];

  for (const a of articles) {
    const title = typeof a?.headline === "string" ? a.headline.trim() : "";
    const rawLink = a?.links?.web?.href || a?.links?.mobile?.href || "";
    if (!title || !isSafeHttpUrl(rawLink)) continue;

    let summary = typeof a?.description === "string" ? a.description.trim() : "";
    if (summary.length > 220) {
      summary = `${summary.slice(0, 217).trim()}…`;
    }

    const images = Array.isArray(a?.images) ? a.images : [];
    const sortedImages = [...images]
      .filter((img) => img && typeof img.url === "string")
      .sort((x, y) => {
        const xArea = (Number(x.width) || 0) * (Number(x.height) || 0);
        const yArea = (Number(y.width) || 0) * (Number(y.height) || 0);
        return yArea - xArea;
      });
    const bestImage = sanitizeImageUrl(sortedImages[0]?.url);
    const secondImage = sanitizeImageUrl(sortedImages[1]?.url);

    const parsedDate = a?.published ? new Date(a.published) : null;
    const timestamp =
      parsedDate && !Number.isNaN(parsedDate.getTime())
        ? parsedDate.getTime()
        : 0;

    const isVideo = a?.type === "Media" || rawLink.includes("/video/");
    const author =
      typeof a?.byline === "string" && a.byline.toLowerCase() !== "espn"
        ? a.byline.trim()
        : "";

    const hash = crypto
      .createHash("sha256")
      .update(`espn:${rawLink}:${title}`)
      .digest("hex")
      .slice(0, 20);

    const baseItem = {
      id: `espn-${hash}`,
      title,
      summary,
      url: rawLink,
      originalUrl: rawLink,
      publisher: "ESPN",
      author,
      imageUrl: bestImage,
      fallbackImageUrl: secondImage && secondImage !== bestImage ? secondImage : null,
      isVideo,
      feedId: sourceMeta.id,
      feedGroup: sourceMeta.feedGroup || sourceMeta.id,
      feedName: sourceMeta.name,
      matchClubStrict: Boolean(sourceMeta.matchClubStrict),
      publishedAt: timestamp ? new Date(timestamp).toISOString() : null,
      timestamp,
    };

    const { category, categoryLabel } = classifyArticle(baseItem);
    parsed.push({ ...baseItem, category, categoryLabel });
  }

  return parsed;
}

export async function readHeadSnippet(
  response,
  maxBytes = MAX_HTML_BYTES,
  stopAtHeadEnd = true
) {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: false });
  let total = 0;
  let result = "";
  try {
    while (total < maxBytes) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      result += decoder.decode(value, { stream: true });
      if (
        stopAtHeadEnd &&
        (result.includes("</head>") || result.includes("</HEAD>"))
      ) {
        break;
      }
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  return result;
}

export async function safeFetchPublicHtml(url, maxRedirects = 2) {
  let currentUrl = url;
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const allowed = await isPublicHttpUrl(currentUrl);
    if (!allowed) return { ok: false, url: currentUrl, html: "" };

    const res = await fetch(currentUrl, {
      method: "GET",
      redirect: "manual",
      headers: {
        "User-Agent": BROWSER_UA,
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
      },
      signal: AbortSignal.timeout(2800),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) return { ok: false, url: currentUrl, html: "" };
      currentUrl = new URL(location, currentUrl).href;
      continue;
    }

    if (!res.ok) return { ok: false, url: currentUrl, html: "" };
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (!ct.includes("text/html") && !ct.includes("application/xhtml")) {
      return { ok: false, url: currentUrl, html: "" };
    }
    const html = await readHeadSnippet(res);
    return { ok: true, url: currentUrl, html };
  }
  return { ok: false, url: currentUrl, html: "" };
}

export function extractOgImage(html, pageUrl) {
  if (!html) return null;
  const patterns = [
    /<meta[^>]+(?:property=["']og:image:secure_url["']|property=["']og:image["']|name=["']twitter:image(?::src)?["'])[^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property=["']og:image:secure_url["']|property=["']og:image["']|name=["']twitter:image(?::src)?["'])/i,
    /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i,
  ];
  for (const re of patterns) {
    const match = html.match(re);
    if (match?.[1]) {
      const safe = sanitizeImageUrl(match[1], pageUrl);
      if (safe) return safe;
    }
  }
  return null;
}

const CLUB_RELEVANCE_ALIASES = {
  "359": ["arsenal", "gunners", "emirates stadium"],
  "362": ["aston villa", "villa park"],
  "349": ["bournemouth", "cherries"],
  "337": ["brentford", "bees"],
  "331": ["brighton", "seagulls"],
  "363": ["chelsea", "stamford bridge"],
  "388": ["coventry", "sky blues"],
  "384": ["crystal palace", "selhurst park"],
  "368": ["everton", "toffees", "goodison"],
  "370": ["fulham", "craven cottage", "cottagers"],
  "306": ["hull city", "mkm stadium"],
  "373": ["ipswich", "tractor boys", "portman road"],
  "357": ["leeds united", "leeds", "elland road"],
  "364": ["liverpool", "anfield"],
  "382": ["manchester city", "man city", "etihad"],
  "360": ["manchester united", "man united", "man utd", "old trafford"],
  "361": ["newcastle", "magpies", "st james"],
  "393": ["nottingham forest", "nottm forest", "city ground"],
  "366": ["sunderland", "black cats", "stadium of light"],
  "367": ["tottenham", "spurs"],
};

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesPhrase(text, phrase) {
  if (!phrase || phrase.length < 4) return false;
  const re = new RegExp(`\\b${escapeRegExp(phrase)}\\b`, "i");
  return re.test(text);
}

export function isRelevantStory(item, club) {
  if (!item.matchClubStrict) return true;
  const text = `${item.title} ${item.summary}`;
  const lowerClubName = (club.name || "").toLowerCase();
  const lowerManager = (club.manager || "").toLowerCase();
  const aliases = CLUB_RELEVANCE_ALIASES[club.id] || [];

  if (lowerClubName && matchesPhrase(text, lowerClubName)) return true;
  if (lowerManager && matchesPhrase(text, lowerManager)) return true;
  return aliases.some((alias) => matchesPhrase(text, alias));
}

function tokenizeForOverlap(text) {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4)
  );
}

export function isDuplicateHeadline(candidate, existingList) {
  const cTokens = tokenizeForOverlap(candidate.title);
  if (cTokens.size < 3) return false;

  for (const item of existingList) {
    const itemTokens = tokenizeForOverlap(item.title);
    if (itemTokens.size < 3) continue;

    let overlap = 0;
    for (const t of cTokens) {
      if (itemTokens.has(t)) overlap += 1;
    }
    const minSize = Math.min(cTokens.size, itemTokens.size);
    if (minSize > 0 && overlap / minSize >= 0.6) {
      const timeDiff = Math.abs(candidate.timestamp - item.timestamp);
      if (timeDiff <= 36 * 3600 * 1000) return true;
      if (overlap / minSize >= 0.75) return true;
    }
  }
  return false;
}
