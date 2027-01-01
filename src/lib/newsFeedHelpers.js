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
  if (lower === "bbc" || lower === "bbc.co.uk" || lower === "bbc sport pl" || lower === "bbc sport news" || lower === "bbc.com") return "BBC Sport";
  if (lower === "espn.com" || lower === "espn fc" || lower === "espn uk" || lower === "espn.co.uk") return "ESPN";
  if (lower === "football365.com") return "Football365";
  if (lower === "independent" || lower === "independent.co.uk" || lower === "the independent uk") return "The Independent";
  if (
    lower === "standard" ||
    lower === "standard.co.uk" ||
    lower === "the standard" ||
    lower === "london standard" ||
    lower === "london evening standard"
  ) {
    return "Evening Standard";
  }
  if (lower === "liverpoolfc.com" || lower === "liverpool football club") return "Liverpool FC";
  if (lower === "arsenal.com" || lower === "arsenal football club") return "Arsenal FC";
  if (lower === "chelseafc.com" || lower === "chelsea football club") return "Chelsea FC";
  if (lower === "manutd.com" || lower === "manchester united football club") return "Manchester United";
  if (lower === "mancity.com" || lower === "manchester city football club") return "Manchester City";
  if (lower === "tottenhamhotspur.com" || lower === "tottenham hotspur football club") return "Tottenham Hotspur";
  if (lower === "newcastleunited.com" || lower === "nufc.co.uk" || lower === "newcastle united fc") return "Newcastle United";
  if (lower === "avfc.co.uk" || lower === "aston villa fc") return "Aston Villa";
  if (lower === "evertonfc.com" || lower === "everton fc" || lower === "everton football club") return "Everton";
  if (lower === "whufc.com" || lower === "west ham united fc") return "West Ham United";
  if (lower === "fulhamfc.com" || lower === "fulham football club") return "Fulham FC";
  if (lower === "brightonandhovealbion.com" || lower === "brighton & hove albion fc") return "Brighton & Hove Albion";
  if (lower === "brentfordfc.com" || lower === "brentford football club") return "Brentford FC";
  if (lower === "afcb.co.uk" || lower === "afc bournemouth fc") return "AFC Bournemouth";
  if (lower === "cpfc.co.uk" || lower === "crystal palace fc") return "Crystal Palace";
  if (lower === "leedsunited.com" || lower === "leeds united | official website" || lower === "leeds united fc") return "Leeds United";
  if (lower === "safc.com" || lower === "sunderland afc") return "Sunderland AFC";
  if (lower === "ccfc.co.uk" || lower === "coventry city football club" || lower === "coventry city fc") return "Coventry City";
  if (lower === "itfc.co.uk" || lower === "ipswich town football club") return "Ipswich Town FC";
  if (lower === "nottinghamforest.co.uk" || lower === "nottingham forest football club") return "Nottingham Forest FC";
  if (lower === "wearehullcity.co.uk" || lower === "hull city afc" || lower === "hull city fc") return "Hull City";
  if (lower === "theathletic.com" || lower === "nytimes.com") return "The Athletic";
  if (lower === "skysports.com" || lower === "sky sports news" || lower === "sky sports football") return "Sky Sports";
  if (lower === "telegraph.co.uk" || lower === "the daily telegraph" || lower === "daily telegraph") return "The Telegraph";
  if (lower === "theguardian.com" || lower === "guardian") return "The Guardian";
  if (lower === "thetimes.com" || lower === "thetimes.co.uk" || lower === "the sunday times") return "The Times";
  if (lower === "mirror.co.uk" || lower === "daily mirror" || lower === "mirror football") return "The Mirror";
  if (lower === "express.co.uk" || lower === "daily express sport") return "Daily Express";
  if (lower === "dailymail.co.uk" || lower === "mail online" || lower === "mailonline") return "Daily Mail";
  if (lower === "vavel.com") return "VAVEL";
  if (lower === "football.london") return "Football London";
  return cleaned;
}

const OFFICIAL_CLUB_PATTERN =
  /^(liverpool|arsenal|chelsea|manchester united|manchester city|tottenham hotspur|newcastle united|aston villa|brighton & hove albion|brighton|everton|west ham united|fulham|brentford|afc bournemouth|bournemouth|crystal palace|leeds united|sunderland|coventry city|ipswich town|nottingham forest|hull city|premierleague\.com|premier league)(\s+(fc|afc|football club))?$/i;

const TIER1_PUBLISHERS =
  /\b(bbc sport|bbc|the athletic|the new york times|reuters|associated press|pa media|sky sports|the guardian|espn|the telegraph|telegraph|the times|financial times|itv sport|tnt sports)\b/i;

const TIER2_PUBLISHERS =
  /\b(the independent|independent|the i paper|evening standard|london standard|liverpool echo|manchester evening news|sunderland echo|chronicle live|newcastle chronicle|shields gazette|birmingham mail|birmingham live|yorkshire evening post|yorkshire post|leeds live|hull live|nottingham post|coventry telegraph|coventry live|the coventry observer|east anglian daily times|ipswich star|sussex express|sussexworld|the argus|bournemouth echo|west london sport|south london press|hamhigh|lancashire telegraph|the northern echo|getreading|irish times|scotsman|herald|bbc radio|dazn|bein sports|yahoo sports|racing post)\b/i;

const TIER3_OPINION_PUBLISHERS =
  /\b(football365|the mirror|daily mirror|mirror|daily mail|daily express|express|the sun|talksport|fourfourtwo|goal\.com|goal|90min|football\.london|football london|metro|daily star|football fancast|we ain't got no history|roker report|cartilage free captain|spurs web|aston villa review)\b/i;

const TIER4_AGGREGATOR_PUBLISHERS =
  /\b(sports mole|givemesport|footballtransfers|teamtalk|caughtoffside|empire of the kop|rousing the kop|hitc|tbr football|sport witness|toffeeweb|football insider|liverpool\.com|bavarian football works|yardbarker|clutchpoints|onefootball|tribal football|footy accumulator|anfield watch|anfield index|pain in the arsenal|just arsenal|the chelsea chronicle|football ground guide|sportsgambler|ladbrokes|oddschecker|dave\.sport|vital football|3 added minutes|football league world|goodison news|vavel|sportytv)\b/i;

export function getSourceFeedMetadata(feedId) {
  switch (feedId) {
    case "bbc-sport":
      return {
        tier: 1,
        tierLabel: "Tier 1 · Verified",
        shortTier: "Verified",
        trustGroup: "verified",
        role: "Club RSS feed",
      };
    case "bbc-sport-pl":
      return {
        tier: 1,
        tierLabel: "Tier 1 · Verified",
        shortTier: "Verified",
        trustGroup: "verified",
        role: "Premier League RSS",
      };
    case "espn":
      return {
        tier: 1,
        tierLabel: "Tier 1 · Verified",
        shortTier: "Verified",
        trustGroup: "verified",
        role: "Structured JSON feed",
      };
    case "independent-pl":
      return {
        tier: 2,
        tierLabel: "Tier 2 · Press",
        shortTier: "Press",
        trustGroup: "press",
        role: "National press RSS",
      };
    case "evening-standard":
      return {
        tier: 2,
        tierLabel: "Tier 2 · Press",
        shortTier: "Press",
        trustGroup: "press",
        role: "London press RSS",
      };
    case "football365":
      return {
        tier: 3,
        tierLabel: "Tier 3 · Opinion/Rumor",
        shortTier: "Opinion",
        trustGroup: "opinion",
        role: "Editorial & rumor blog",
      };
    case "google-news":
    default:
      return {
        tier: 0,
        tierLabel: "Mixed · Per Publisher",
        shortTier: "Wire",
        trustGroup: "mixed",
        role: "Multi-publisher wire",
      };
  }
}

export function getSourceMeta(publisher, feedId) {
  const pub = (publisher || "").trim();

  if (feedId === "bbc-sport" || feedId === "bbc-sport-pl" || feedId === "espn") {
    return {
      tier: 1,
      tierLabel: "Tier 1 · Verified",
      shortTier: "Verified",
      trustGroup: "verified",
      isOfficialClub: false,
    };
  }
  if (feedId === "independent-pl" || feedId === "evening-standard") {
    return {
      tier: 2,
      tierLabel: "Tier 2 · Press",
      shortTier: "Press",
      trustGroup: "press",
      isOfficialClub: false,
    };
  }
  if (feedId === "football365") {
    return {
      tier: 3,
      tierLabel: "Tier 3 · Opinion/Rumor",
      shortTier: "Opinion",
      trustGroup: "opinion",
      isOfficialClub: false,
    };
  }

  if (OFFICIAL_CLUB_PATTERN.test(pub)) {
    return {
      tier: 1,
      tierLabel: "Official Club",
      shortTier: "Official",
      trustGroup: "verified",
      isOfficialClub: true,
    };
  }
  if (TIER1_PUBLISHERS.test(pub)) {
    return {
      tier: 1,
      tierLabel: "Tier 1 · Verified",
      shortTier: "Verified",
      trustGroup: "verified",
      isOfficialClub: false,
    };
  }
  if (TIER2_PUBLISHERS.test(pub)) {
    return {
      tier: 2,
      tierLabel: "Tier 2 · Press",
      shortTier: "Press",
      trustGroup: "press",
      isOfficialClub: false,
    };
  }
  if (TIER3_OPINION_PUBLISHERS.test(pub)) {
    return {
      tier: 3,
      tierLabel: "Tier 3 · Opinion/Rumor",
      shortTier: "Opinion",
      trustGroup: "opinion",
      isOfficialClub: false,
    };
  }
  if (TIER4_AGGREGATOR_PUBLISHERS.test(pub)) {
    return {
      tier: 4,
      tierLabel: "Unverified Aggregator",
      shortTier: "Aggregator",
      trustGroup: "aggregator",
      isOfficialClub: false,
    };
  }

  return {
    tier: 4,
    tierLabel: "Unverified Source",
    shortTier: "Unverified",
    trustGroup: "aggregator",
    isOfficialClub: false,
  };
}

function getPublisherScore(publisher, feedId) {
  const meta = getSourceMeta(publisher, feedId);
  if (meta.isOfficialClub) return 32;
  if (meta.tier === 1) {
    if (feedId === "bbc-sport" || feedId === "bbc-sport-pl") return 30;
    if (feedId === "espn") return 29;
    return 28;
  }
  if (meta.tier === 2) return 20;
  if (meta.tier === 3) return feedId === "football365" ? 8 : 7;
  return 2;
}

const OPINION_CLICKBAIT_REGEX =
  /\b(brain-melt|reaches decision|reach decision|dream january|could make \d+|greenlights|green light|in line to make|swoop|mailbox|mediawatch|16 conclusions|winners and losers|power rankings|sutton's predictions|transfer gossip|transfer news live:|transfer rumors, news:|fans fume|slam|slams|slammed|furious|blasts|stunning|shock move|crazy)\b/i;

const SPECULATIVE_TRANSFER_REGEX =
  /\b(reaches decision|reach decision|linked with|eyeing|eyes move|wants to leave|considering|interested in|could sign|could sell|plot|plots|raid|swoop|rumor|rumour|rumors|rumours|gossip|speculation|urged to sign|told to sign|greenlights|in line to make)\b/i;

const CONFIRMED_TRANSFER_REGEX =
  /\b(signs|signed|completes|completed|announces|announced|officially|joins|joined|agrees deal|agree deal|confirmed|permanent deal|contract extension|new contract|signs new|loan deal agreed|recalled from loan)\b/i;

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

export function getContentTag(article, sourceMeta) {
  if (article.isVideo) return "Video";
  const meta = sourceMeta || getSourceMeta(article.publisher, article.feedId);
  if (meta.isOfficialClub) return "Official";

  const title = article.title || "";
  const isOpinionHeadline =
    /\b(opinion|column|verdict|why |should |mailbox|mediawatch|16 conclusions|winners and losers|power rankings|predictions|brain-melt|analysis:)\b/i.test(
      title
    );

  if (article.category === "transfers") {
    if (meta.tier <= 2 && CONFIRMED_TRANSFER_REGEX.test(title) && !SPECULATIVE_TRANSFER_REGEX.test(title)) {
      return "Confirmed";
    }
    if (meta.tier >= 3 || SPECULATIVE_TRANSFER_REGEX.test(title)) {
      return "Transfer Rumor";
    }
    return "Transfer Report";
  }

  if (meta.trustGroup === "aggregator") {
    return isOpinionHeadline ? "Opinion" : "Unverified";
  }

  if (meta.trustGroup === "opinion" || isOpinionHeadline) {
    return "Opinion";
  }

  if (article.category === "injuries") return "Squad Update";
  if (article.category === "matchday") return "Match Report";
  return "Report";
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

  const meta = getSourceMeta(item.publisher, item.feedId);
  const sourceScore = getPublisherScore(item.publisher, item.feedId);
  const mediaScore = item.imageUrl ? 14 : 0;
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
  const opinionPenalty =
    OPINION_CLICKBAIT_REGEX.test(item.title) && !meta.isOfficialClub ? -16 : 0;

  const extraSources = Math.max(0, (item.corroborationCount || 1) - 1);
  const tier12Corroborators = Array.isArray(item.corroboratedBy)
    ? item.corroboratedBy.filter((c) => c.sourceTier <= 2).length
    : 0;
  const corroborationBoost =
    Math.min(extraSources, 3) * 8 + Math.min(tier12Corroborators, 2) * 4;

  return Math.round(
    recencyScore +
      sourceScore +
      mediaScore +
      deckScore +
      relevanceScore +
      corroborationBoost +
      videoPenalty +
      roundupPenalty +
      opinionPenalty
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
    const sourceMetaInfo = getSourceMeta(baseItem.publisher, baseItem.feedId);
    const contentTag = getContentTag({ ...baseItem, category }, sourceMetaInfo);
    parsed.push({
      ...baseItem,
      category,
      categoryLabel,
      sourceTier: sourceMetaInfo.tier,
      tierLabel: sourceMetaInfo.tierLabel,
      shortTier: sourceMetaInfo.shortTier,
      trustGroup: sourceMetaInfo.trustGroup,
      isOfficialClub: sourceMetaInfo.isOfficialClub,
      contentTag,
    });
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
    const sourceMetaInfo = getSourceMeta(baseItem.publisher, baseItem.feedId);
    const contentTag = getContentTag({ ...baseItem, category }, sourceMetaInfo);
    parsed.push({
      ...baseItem,
      category,
      categoryLabel,
      sourceTier: sourceMetaInfo.tier,
      tierLabel: sourceMetaInfo.tierLabel,
      shortTier: sourceMetaInfo.shortTier,
      trustGroup: sourceMetaInfo.trustGroup,
      isOfficialClub: sourceMetaInfo.isOfficialClub,
      contentTag,
    });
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

const CLUSTER_STOPWORDS = new Set([
  "with", "from", "that", "this", "have", "will", "would", "could", "should",
  "after", "before", "about", "over", "into", "more", "than", "when", "what",
  "says", "said", "make", "made", "back", "next", "last", "first", "news",
  "live", "report", "update", "premier", "league", "football", "club", "team",
  "players", "player", "season", "match", "game", "transfer", "transfers",
  "january", "summer", "window", "amid", "latest", "here", "just", "their",
  "been", "they", "them", "very", "also", "against", "under", "still",
]);

function tokenizeForOverlap(text, excludeTokens = null) {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(
        (w) =>
          w.length >= 4 &&
          !CLUSTER_STOPWORDS.has(w) &&
          !(excludeTokens && excludeTokens.has(w))
      )
  );
}

function buildClubExcludeTokens(club) {
  const excluded = new Set();
  if (!club) return excluded;
  const parts = `${club.name || ""} ${club.manager || ""}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4);
  for (const p of parts) excluded.add(p);
  const aliases = CLUB_RELEVANCE_ALIASES[club.id] || [];
  for (const alias of aliases) {
    for (const w of alias.toLowerCase().split(/\s+/)) {
      if (w.length >= 4) excluded.add(w);
    }
  }
  return excluded;
}

export function findDuplicateClusterIndex(candidate, existingList, club = null) {
  const excludeTokens = buildClubExcludeTokens(club);
  const cTokens = tokenizeForOverlap(candidate.title, excludeTokens);
  if (cTokens.size < 3) return -1;

  for (let i = 0; i < existingList.length; i += 1) {
    const item = existingList[i];
    const itemTokens = tokenizeForOverlap(item.title, excludeTokens);
    if (itemTokens.size < 3) continue;

    let overlap = 0;
    for (const t of cTokens) {
      if (itemTokens.has(t)) overlap += 1;
    }
    const minSize = Math.min(cTokens.size, itemTokens.size);
    const ratio = minSize > 0 ? overlap / minSize : 0;
    const unionSize = cTokens.size + itemTokens.size - overlap;
    const jaccard = unionSize > 0 ? overlap / unionSize : 0;
    const timeDiff = Math.abs((candidate.timestamp || 0) - (item.timestamp || 0));

    if (
      (overlap >= 3 && ratio >= 0.6 && timeDiff <= 48 * 3600 * 1000) ||
      (overlap >= 4 && jaccard >= 0.5)
    ) {
      return i;
    }
  }
  return -1;
}

export function isDuplicateHeadline(candidate, existingList, club = null) {
  return findDuplicateClusterIndex(candidate, existingList, club) !== -1;
}
