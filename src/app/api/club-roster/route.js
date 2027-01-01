import { NextResponse } from "next/server";
import { PREMIER_LEAGUE_MANAGERS } from "../../../data/premierLeagueManagers";
import { getClubRoster } from "../../../lib/espnRoster";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const rawTeamId = (searchParams.get("teamId") || "364").trim();
  const forceRefresh = searchParams.get("refresh") === "1";

  if (!PREMIER_LEAGUE_MANAGERS[rawTeamId]) {
    return NextResponse.json(
      { error: "Valid Premier League teamId query parameter required" },
      { status: 400 }
    );
  }

  try {
    const payload = await getClubRoster(rawTeamId, { forceRefresh });
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": forceRefresh
          ? "no-store"
          : "public, s-maxage=900, stale-while-revalidate=1800",
      },
    });
  } catch (err) {
    console.error(`Failed to fetch ESPN roster for team ${rawTeamId}:`, err);
    const club = PREMIER_LEAGUE_MANAGERS[rawTeamId];
    return NextResponse.json(
      {
        teamId: club.id,
        clubName: club.name,
        shortName: club.shortName,
        source: "Roster Feed Unavailable",
        isLive: false,
        updatedAt: new Date().toISOString(),
        count: 0,
        players: [],
      },
      { status: 200 }
    );
  }
}
