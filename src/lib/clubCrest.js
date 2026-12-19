/**
 * Official dark-surface club crest resolver.
 *
 * All surfaces in this app use dark obsidian backgrounds (#0E0F12–#16181D).
 * Per club brand guidelines (e.g. Liverpool FC, Tottenham Hotspur, Nottingham
 * Forest, Juventus, Newcastle United, Everton), dark UI contexts should render
 * official dark-mode / monochrome-white assets instead of adding artificial
 * white glow halos around light-mode logos.
 *
 * ESPN CDN exposes official 500x500 transparent RGBA dark-background variants
 * at `/i/teamlogos/soccer/500-dark/{id}.png`. Verified against all 20 Premier
 * League clubs and 99 UEFA European clubs: only the 5 IDs below return 404 on
 * `500-dark` and should go straight to `/500/{id}.png`.
 */

const ESPN_DARK_PREFIX = "https://a.espncdn.com/i/teamlogos/soccer/500-dark/";
const ESPN_DEFAULT_PREFIX = "https://a.espncdn.com/i/teamlogos/soccer/500/";

export const NO_DARK_ESPN_IDS = new Set([
  "388", // Coventry City
  "436", // Fenerbahce
  "620", // SK Brann
  "2990", // Lech Poznan
  "8089", // CSU Craiova
]);

function extractEspnIdFromUrl(url) {
  if (!url || typeof url !== "string") return null;
  const match = url.match(/a\.espncdn\.com\/i\/teamlogos\/soccer\/(?:500(?:-dark)?|default-team-logo-\d+)\/(\d+)\.png/i);
  return match ? match[1] : null;
}

/**
 * Returns the preferred official ESPN dark-background crest URL for a club ID.
 * Falls back directly to the default `500` URL for clubs known to have no
 * `500-dark` variant.
 */
export function getEspnCrestUrl(teamId, { preferDark = true } = {}) {
  const id = teamId !== undefined && teamId !== null ? String(teamId).trim() : "";
  if (!/^\d+$/.test(id)) return null;
  if (preferDark && !NO_DARK_ESPN_IDS.has(id)) {
    return `${ESPN_DARK_PREFIX}${id}.png`;
  }
  return `${ESPN_DEFAULT_PREFIX}${id}.png`;
}

/**
 * Returns an ordered cascade of crest URLs for dark-mode rendering:
 *   1. Official `500-dark` transparent PNG (when available)
 *   2. Default `500` transparent PNG (fallback for cup/unlisted clubs)
 * Deduplicated and guaranteed to preserve non-ESPN custom URLs.
 */
export function resolveCrestCandidates(clubId, logoUrl) {
  const candidates = [];
  const pushUnique = (u) => {
    if (u && typeof u === "string" && !candidates.includes(u)) {
      candidates.push(u);
    }
  };

  const urlId = extractEspnIdFromUrl(logoUrl);
  const resolvedId =
    (clubId !== undefined && clubId !== null && /^\d+$/.test(String(clubId).trim())
      ? String(clubId).trim()
      : null) || urlId;

  if (logoUrl && !logoUrl.includes("a.espncdn.com/i/teamlogos/soccer/")) {
    pushUnique(logoUrl);
  }

  if (resolvedId) {
    if (!NO_DARK_ESPN_IDS.has(resolvedId)) {
      pushUnique(`${ESPN_DARK_PREFIX}${resolvedId}.png`);
    }
    pushUnique(`${ESPN_DEFAULT_PREFIX}${resolvedId}.png`);
  } else if (logoUrl) {
    pushUnique(logoUrl);
  }

  return candidates;
}

/**
 * Extracts the best dark-background logo URL from an ESPN API `team` object.
 * Prefers `logos` entries tagged `rel: ["full", "dark"]`, then upgrades
 * standard `500/{id}.png` URLs to `500-dark/{id}.png` unless excluded.
 */
export function extractPreferredDarkLogo(team) {
  if (!team) return null;
  const teamId = team.id !== undefined && team.id !== null ? String(team.id).trim() : null;
  const logos = Array.isArray(team.logos) ? team.logos : [];

  const explicitDark = logos.find(
    (l) => l?.href && Array.isArray(l.rel) && l.rel.includes("dark")
  );
  if (explicitDark?.href) {
    const darkId = extractEspnIdFromUrl(explicitDark.href);
    if (!darkId || !NO_DARK_ESPN_IDS.has(darkId)) {
      return explicitDark.href;
    }
  }

  if (teamId && /^\d+$/.test(teamId)) {
    return getEspnCrestUrl(teamId, { preferDark: true });
  }

  const raw = logos[0]?.href || team.logo || null;
  if (!raw) return null;
  const rawId = extractEspnIdFromUrl(raw);
  if (rawId) {
    return getEspnCrestUrl(rawId, { preferDark: true });
  }
  return raw;
}
