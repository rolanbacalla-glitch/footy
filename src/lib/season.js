// Shared dynamic season-label utilities (zero hardcoded season strings)

/**
 * Derive a football season label (e.g. "2026/27") from any Date / ISO string.
 * European club seasons roll over in July/August (month >= 6 in 0-indexed JS months).
 */
export function getSeasonLabelForDate(dateInput = new Date(), separator = "/") {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const validDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const year = validDate.getUTCFullYear();
  const month = validDate.getUTCMonth(); // 0 = Jan, 6 = Jul
  const startYear = month >= 6 ? year : year - 1;
  const endYearShort = String((startYear + 1) % 100).padStart(2, "0");
  return `${startYear}${separator}${endYearShort}`;
}

/**
 * Current season label based on system clock (used only as fallback when upstream feeds omit it).
 */
export function getCurrentSeasonLabel(separator = "/") {
  return getSeasonLabelForDate(new Date(), separator);
}

/**
 * Extract a "YYYY-YY" token from an upstream string like "2026-27 English Premier League".
 */
export function extractSeasonToken(raw = "") {
  if (!raw || typeof raw !== "string") return null;
  const match = raw.match(/\b(\d{4})[-/](\d{2})\b/);
  if (!match) return null;
  return `${match[1]}-${match[2]}`;
}

/**
 * Convert a token like "2026-27" or upstream label into display format "2026/27".
 */
export function formatSeasonLabel(raw = "", separator = "/") {
  const token = extractSeasonToken(raw);
  if (!token) return null;
  const [start, end] = token.split("-");
  return `${start}${separator}${end}`;
}

/**
 * Strip a leading season token from a competition display name.
 * e.g. "2026-27 English Premier League" -> "English Premier League"
 */
export function stripSeasonPrefix(compName = "") {
  if (!compName || typeof compName !== "string") return "";
  return compName.replace(/^\d{4}[-/]\d{2}\s+/, "").trim();
}

/**
 * Given a list of split objects with `displayName`, return the most recent "YYYY-YY" token.
 */
export function detectLatestSeasonToken(items = []) {
  let latest = null;
  for (const item of items) {
    const token = extractSeasonToken(item?.displayName || item?.name || "");
    if (!token) continue;
    if (!latest || token > latest) {
      latest = token;
    }
  }
  return latest;
}
