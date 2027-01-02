# PocketBase Layer 2 Cache Setup

The app runs with a two-layer cache:
- **Layer 1 (In-Memory RAM):** Sub-millisecond warm reads inside the Next.js server.
- **Layer 2 (PocketBase):** Persistent snapshots across restarts, redeploys, and upstream feed outages.

If the collections below are not imported yet (or server env vars are unset), the app automatically falls back to Layer 1 + live upstream feeds with no errors.

## 1. Import Collections
1. Open your PocketBase Admin UI (`https://pb.rolanbacalla.online/_/`).
2. Go to **Settings → Import collections**.
3. Upload or paste `/pocketbase/collections_schema.json`.
4. Leave **Merge** enabled (do not delete existing `users` collection) and click **Review → Confirm and import**.

All three collections are locked to **server/superuser-only** API rules (`null`):
- `news_cache` — Latest processed news snapshot per club (`team_id` unique)
- `og_metadata_cache` — Resolved Google News article URLs & thumbnail images (`url_hash` unique)
- `club_data_cache` — League standings, club schedules, and all 20 club squad rosters (`cache_key` unique)

## 2. Configure Server Environment Variables
Add these server-only variables in your deployment host (e.g. Coolify) — never prefix with `NEXT_PUBLIC_`:

```env
POCKETBASE_ADMIN_EMAIL=your-superuser@example.com
POCKETBASE_ADMIN_PASSWORD=your-superuser-password
CRON_SYNC_SECRET=a-random-secret-at-least-16-chars
```

Alternatively, you can provide a scoped long-lived superuser token via `POCKETBASE_CACHE_TOKEN`.

## 3. Pre-Warm All 20 Clubs (Optional Cron)
Run a scheduled task (every 5–10 minutes) to keep both Layer 1 and Layer 2 warm so visitors never wait for upstream scraping:

```bash
curl -X POST https://your-domain.example/api/cache/warm \
  -H "Authorization: Bearer $CRON_SYNC_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"targets":["standings","rosters","schedules","news"]}'
```
