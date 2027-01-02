import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { PREMIER_LEAGUE_MANAGERS } from "../../../../data/premierLeagueManagers";
import { getClubRoster } from "../../../../lib/espnRoster";

export const dynamic = "force-dynamic";

const ALLOWED_TARGETS = new Set(["standings", "rosters", "schedules", "news"]);
const ALL_CLUB_IDS = Object.keys(PREMIER_LEAGUE_MANAGERS);
const BATCH_SIZE = 2;
const BATCH_DELAY_MS = 250;
const WARM_TIMEOUT_MS = 12000;

function isAuthorized(request) {
  const configuredSecret = process.env.CRON_SYNC_SECRET;
  if (!configuredSecret || configuredSecret.trim().length < 16) {
    return { ok: false, status: 503, error: "CRON_SYNC_SECRET is not configured on the server." };
  }

  const authHeader = request.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const supplied = match?.[1]?.trim() || "";
  if (!supplied) {
    return { ok: false, status: 401, error: "Missing Bearer authorization token." };
  }

  const expectedBuf = Buffer.from(configuredSecret.trim(), "utf8");
  const suppliedBuf = Buffer.from(supplied, "utf8");
  if (
    expectedBuf.length !== suppliedBuf.length ||
    !timingSafeEqual(expectedBuf, suppliedBuf)
  ) {
    return { ok: false, status: 401, error: "Invalid authorization token." };
  }

  return { ok: true };
}

function getSafeLocalBaseUrl() {
  const rawPort = Number(process.env.PORT);
  const port = Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535 ? rawPort : 3000;
  return `http://127.0.0.1:${port}`;
}

async function warmInBatches(items, worker) {
  const summary = { ok: 0, failed: 0 };
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    if (i > 0) {
      await new Promise((resolve) => setTimeout(resolve, BATCH_DELAY_MS));
    }
    const batch = items.slice(i, i + BATCH_SIZE);
    const settled = await Promise.allSettled(batch.map(worker));
    for (const r of settled) {
      if (r.status === "fulfilled" && r.value) summary.ok += 1;
      else summary.failed += 1;
    }
  }
  return summary;
}

export async function POST(request) {
  const auth = isAuthorized(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body = {};
  try {
    const text = await request.text();
    if (text) body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const requestedTargets = Array.isArray(body?.targets)
    ? body.targets.filter((t) => typeof t === "string" && ALLOWED_TARGETS.has(t))
    : ["standings", "rosters", "schedules", "news"];
  const targets = requestedTargets.length > 0 ? requestedTargets : [];

  if (targets.length === 0) {
    return NextResponse.json(
      { error: "No valid cache targets requested (standings, rosters, schedules, news)." },
      { status: 400 }
    );
  }

  const teamIds = Array.isArray(body?.teamIds)
    ? Array.from(
        new Set(
          body.teamIds
            .map((id) => String(id || "").trim())
            .filter((id) => Boolean(PREMIER_LEAGUE_MANAGERS[id]))
        )
      )
    : ALL_CLUB_IDS;

  if (teamIds.length === 0) {
    return NextResponse.json({ error: "No valid Premier League teamIds provided." }, { status: 400 });
  }

  const baseUrl = getSafeLocalBaseUrl();
  const startedAt = Date.now();
  const results = {};

  if (targets.includes("standings")) {
    try {
      const res = await fetch(`${baseUrl}/api/standings`, {
        signal: AbortSignal.timeout(WARM_TIMEOUT_MS),
      });
      results.standings = { ok: res.ok ? 1 : 0, failed: res.ok ? 0 : 1 };
    } catch {
      results.standings = { ok: 0, failed: 1 };
    }
  }

  if (targets.includes("rosters")) {
    results.rosters = await warmInBatches(teamIds, async (teamId) => {
      const roster = await getClubRoster(teamId, { forceRefresh: false });
      return Boolean(roster?.players?.length);
    });
  }

  if (targets.includes("schedules")) {
    results.schedules = await warmInBatches(teamIds, async (teamId) => {
      const res = await fetch(
        `${baseUrl}/api/schedule?teamId=${encodeURIComponent(teamId)}`,
        { signal: AbortSignal.timeout(WARM_TIMEOUT_MS) }
      );
      return res.ok;
    });
  }

  if (targets.includes("news")) {
    results.news = await warmInBatches(teamIds, async (teamId) => {
      const res = await fetch(
        `${baseUrl}/api/club-news?teamId=${encodeURIComponent(teamId)}`,
        { signal: AbortSignal.timeout(WARM_TIMEOUT_MS) }
      );
      return res.ok;
    });
  }

  return NextResponse.json({
    ok: true,
    teamsRequested: teamIds.length,
    targets,
    durationMs: Date.now() - startedAt,
    results,
  });
}
