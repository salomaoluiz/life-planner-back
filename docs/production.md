# Production runbook (TrueNAS + Portainer, via Tailscale)

Spec 031. Everything below the server line is done **by the owner**; the repos only provide the files and these snippets. Placeholders: `<HOST_IP>` (home server), `<generated-password>`, `<generated-secret>`. Never write real values in this file: the hostnames below use `example.com`, replace them with your own domain (keep the real one out of Git; this is an open source project). Database backups are **not** part of this stack: the owner's own automation covers `life_planner_prod` (add the new database to it).

| Piece                  | Value                                                                          |
| ---------------------- | ------------------------------------------------------------------------------ |
| API container / port   | `life-planner-back-prod` / host `1015` → 3000                                  |
| Web container / port   | `life-planner-web-prod` / host `1016` → 80 (frontend repo)                     |
| Hostnames              | `life-planner-api.example.com` → `:1015`, `life-planner.example.com` → `:1016` |
| Database / role        | `life_planner_prod` / `life_planner_prod` on `postgres_db` (17.5, port 8001)   |
| Staging (do not touch) | `life-planner-back`, port `1009`                                               |

## 1. Prerequisites

- Backend and frontend PRs of spec 031 merged to `main` (Portainer follows `refs/heads/main`).
- Tailscale up on the machine you operate from.
- Generate the secrets once and keep them in your password manager:

```bash
openssl rand -base64 48   # JWT_SECRET (must differ from staging's)
openssl rand -hex 24      # database password for life_planner_prod (hex: no characters that need URL-encoding)
```

## 2. Postgres (database, role, isolation)

Run as the Postgres superuser on `postgres_db`:

```sql
CREATE ROLE life_planner_prod LOGIN PASSWORD '<generated-password>';
CREATE DATABASE life_planner_prod OWNER life_planner_prod;
REVOKE CONNECT ON DATABASE life_planner_prod FROM PUBLIC;
```

Isolation the other way (staging's role must not reach production, and the new role must not reach staging):

```sql
SELECT datname, datacl FROM pg_database WHERE NOT datistemplate;
-- for the staging database, the default `postgres` database and every other database whose datacl has a "=Tc/..." (PUBLIC) entry:
REVOKE CONNECT ON DATABASE <staging_db> FROM PUBLIC;
```

The owner of a database keeps access after this. If an app connects with a role that is **not** the database owner, grant it explicitly first: `GRANT CONNECT ON DATABASE <db> TO <role>;`. A superuser (or any role with the `SUPERUSER` attribute, including a shared admin role) ignores these rules, so staging must connect with its own non-superuser role for the isolation to hold. This is the only step that changes permissions on a database that is not Life Planner's, so do it in a quiet moment and restart that app's container to confirm it still connects.

Proof (the first must work, the other two must be refused):

```bash
psql -h <HOST_IP> -p 8001 -U life_planner_prod -d life_planner_prod -c 'select 1'   # works
psql -h <HOST_IP> -p 8001 -U life_planner_prod -d <staging_db> -c 'select 1'        # permission denied
psql -h <HOST_IP> -p 8001 -U <staging_role>   -d life_planner_prod -c 'select 1'    # permission denied
```

## 3. Portainer stack `life-planner-prod-api`

Stacks → Add stack → **Repository**: `https://github.com/salomaoluiz/life-planner-back`, reference `refs/heads/main`, compose path `docker-compose.prod.yml`. Environment variables (stack environment only, never in Git):

| Variable                   | Value                                           |
| -------------------------- | ----------------------------------------------- |
| `DB_HOST`                  | `<HOST_IP>`                                     |
| `DB_PORT`                  | `8001`                                          |
| `DB_NAME`                  | `life_planner_prod`                             |
| `DB_USER`                  | `life_planner_prod`                             |
| `DB_PASSWORD`              | `<generated-password>`                          |
| `JWT_SECRET`               | `<generated-secret>`                            |
| `JWT_EXPIRES_IN`           | `3600`                                          |
| `SESSION_IDLE_TTL_SECONDS` | `172800`                                        |
| `CORS_ORIGINS`             | `https://life-planner.example.com`              |
| `LOKI_URL`                 | `http://<HOST_IP>:<loki-port>/loki/api/v1/push` |

Logs: the stack sends the container logs to Loki with the `loki` Docker log driver, set in the compose file so it does not depend on the server's `daemon.json`. The plugin must be installed and enabled on the server before deploying (`docker plugin ls` shows `loki:latest` with `ENABLED` `true`), otherwise the container does not start. In Grafana, query `{container_name="life-planner-back-prod"}`.

Optional pool tuning (spec 069; defaults apply when unset): `DB_POOL_MAX` (20), `DB_POOL_IDLE_TIMEOUT_MS` (30000), `DB_POOL_CONNECTION_TIMEOUT_MS` (0 = wait without limit), `DB_STATEMENT_TIMEOUT_MS` (0 = off). Sizing rule: API instances × `DB_POOL_MAX` ≤ 80% of the database server's `max_connections`. Rollback to the previous behaviour: `DB_POOL_MAX=10`.

Optional `FINANCE_MATERIALIZATION_GATE_TTL_MS` (spec 081, default 60000): how long a successful recurrence materialization check of an owner is remembered in memory; `0` turns the gate off (every finance read checks). Per instance, not shared.

Deploy. Expected: `life-planner-back-prod` running and `healthy`; the API log shows `prisma migrate deploy` applying every migration (the first start also creates the seeded system categories). A failed migration makes the container exit and restart in a loop: read the log, fix, redeploy. The API never serves on a half-migrated schema.

Sentry (spec 106): add `SENTRY_DSN`, `SENTRY_ENABLED=true`, `SENTRY_ENVIRONMENT=production` and optionally `SENTRY_TRACES_SAMPLE_RATE` (`0.1`) to the stack environment. For readable stack traces add the build variables `SENTRY_AUTH_TOKEN` (scopes: release and source map upload only), `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_URL`; they are used only while building the image. Without the token the build still succeeds and prints a warning. Rollback: unset `SENTRY_ENABLED`. Deploy the API before the web (CORS must accept the trace headers first). Details: `.claude/context/monitoring.md`.

Version check (spec 056): add `VERSION_REPO_API` and `VERSION_REPO_APP` (`owner/name` on GitHub) to the stack environment so the API can report the latest releases; optionally `GITHUB_TOKEN` (read-only, only raises the rate limit) and `VERSION_CHECK_TTL_SECONDS`. `APP_ENVIRONMENT` is fixed in the compose file (`production`).

## 4. Nginx and DNS

Two server blocks in the main Nginx, same pattern and wildcard certificate as the other services (copy the `ssl_*` lines from an existing block):

```nginx
server {
  listen 443 ssl;
  server_name life-planner-api.example.com;
  # ssl_certificate / ssl_certificate_key / ssl_* : copy from an existing service block
  location / {
    proxy_pass http://<HOST_IP>:1015;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}

server {
  listen 443 ssl;
  server_name life-planner.example.com;
  # ssl_* : same as above
  location / {
    proxy_pass http://<HOST_IP>:1016;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

Spec 072: the API compresses its own JSON responses (gzip/brotli from 1 KB), so the proxy must not compress them again: keep `gzip off;` in the API `location` (or `gzip_proxied off;`) and leave `proxy_buffering` at its default. Authenticated `GET`s answer `Cache-Control: private, no-cache`; do not add a proxy cache for the API.

Add both names in AdGuard / Tailscale DNS the way the other subdomains are. Then `nginx -t` and reload.

## 5. Verify the API

```bash
curl -s https://life-planner-api.example.com/api/health                        # ok
curl -s -o /dev/null -w '%{http_code}\n' https://life-planner-api.example.com/swagger   # 404
# a JWT from staging must be rejected by production:
curl -s -o /dev/null -w '%{http_code}\n' -H "Authorization: Bearer <staging-jwt>" \
  https://life-planner-api.example.com/api/v1/user/me                         # 401
```

## 6. Web stack, Android app, monitoring

- Web stack and the Android APK: see `Production` in the frontend README (`life-planner`).
- Monitoring: add `https://life-planner-api.example.com/api/health` to the targets of the existing Blackbox HTTP probe job in Prometheus (`<job name>` is whichever job probes the other services), reload Prometheus, check Grafana. Logs reach Loki through the `loki` log driver of each stack (`LOKI_URL`).
- Backups: handled by your own automation; confirm it includes `life_planner_prod` before go-live.

### Quotes (spec 104)

- Set `BRAPI_TOKEN` and `FINNHUB_TOKEN` in the stack environment (both optional: a missing token turns that market into manual values). `INVESTMENT_QUOTES_JOB_ENABLED=false` stops the hourly job; `INVESTMENT_QUOTES_MIN_INTERVAL_MS` (e.g. `14400000` for about 4 runs a day) skips ticks that come sooner than that after the last run of the same market (in memory, resets on restart).

### Notifications (spec 124)

- Generate the Web Push (VAPID) key pair once with `npx web-push generate-vapid-keys` and set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (a `mailto:` contact) in the stack environment; the public key is served to the web app by `GET /api/v1/notifications/web-push-key`. `EXPO_ACCESS_TOKEN` is optional (Expo enhanced push security). The native push credentials (APNs key, FCM v1) live in EAS, never in the repo.
- `NOTIFICATION_JOB_ENABLED` (default `true` here, `false` in staging) runs the tick every `NOTIFICATION_TICK_MINUTES` (1, 5, 10, 15, 20, 30 or 60) under a Postgres advisory lock, so a second API instance never runs it too. Rollback: set it to `false`; the tables and endpoints can stay.
- Set `NOTIFICATION_ACK_SECRET` (16+ random characters, e.g. `openssl rand -base64 32`) before enabling the tick job (spec 131): it signs the token each Web Push carries so the app can confirm the delivery; the API refuses to start without it while `NOTIFICATION_JOB_ENABLED` is true. Changing it makes confirmations of notices already sent fail (they are simply resent).
- Without the VAPID keys Web Push deliveries are retried and end as `FAILED`; Expo push works without extra variables. Logs never carry tokens, endpoints, keys or notice text.

## 7. Release and rollback

- **Release:** merge to `main` → wait for the `release` workflow (it tags `vX.Y.Z` and publishes the GitHub release; the API reports it as the latest version) → Portainer "Pull and redeploy" of the affected stack (API and web together when the API contract changes) → new APK only when the app changed. `main` must stay deployable: PRs merge green and migrations are additive.
- **Rollback of code:** `git revert` the bad commit on `main` (or point the stack at a tag you created on the last good commit, Portainer takes `refs/heads/...` or `refs/tags/...`) and "Pull and redeploy". Because migrations are additive, the older code keeps working on the newer schema.
- **Rollback of data:** restore from your backup automation.

## 8. pgvector (spec 116)

The stock name suggestions use the `vector` extension. Install it on every PostgreSQL server (production, staging and the local test database) **before** the release that carries migration `stock_item_base`, because `CREATE EXTENSION vector` needs it available (for example the `pgvector` package or an image that ships it). Then set `EMBEDDINGS_API_URL`, `EMBEDDINGS_API_KEY` and `EMBEDDINGS_MODEL` (an OpenAI-compatible embeddings endpoint, 1024 dimensions) and run `yarn stock:embeddings:backfill` once after the deploy; without a key the suggestions use trigram only. Take a backup first: the migration moves quantities into lots and drops the old columns, and it is not reversible.

## Stock shopping-mode event stream (spec 120)

`GET /api/v1/stock/shopping-lists/:id/events` is a long-lived `text/event-stream` response. The reverse proxy in front of the API must pass it without buffering and with a long read timeout (for example `proxy_buffering off;` and `proxy_read_timeout 3600s;` for that location; the API already sends `X-Accel-Buffering: no` and `Cache-Control: no-cache`). The API closes a stream after 30 minutes and the app reconnects. Without the change the app falls back to reconnect with `Last-Event-ID` replay, only with more delay.

## Stock barcode suggestions (spec 121)

Roll out with `LLM_API_KEY` empty first (Open Food Facts only), then set it. Variables of the API stack: `LLM_API_URL` (OpenRouter-compatible base URL), `LLM_API_KEY`, `LLM_MODEL_LIGHT`, `LLM_MODEL_SEARCH` (a model with web search), `LLM_DAILY_LIGHT_LIMIT` (50), `LLM_DAILY_SEARCH_LIMIT` (10), `LLM_USAGE_TIMEZONE`, `LLM_TIMEOUT_LIGHT_MS`, `LLM_TIMEOUT_SEARCH_MS`, `OPEN_FOOD_FACTS_URL`, `OPEN_FOOD_FACTS_TIMEOUT_MS`, `OPEN_FOOD_FACTS_USER_AGENT` (app name, version and your project URL; no personal email). Optional: `GOOGLE_AI_API_KEY` (+ `GOOGLE_AI_SEARCH_MODEL`, default `gemini-2.5-flash`) makes Google AI Studio (Google Search grounding) the fallback of the search call when OpenRouter cannot answer it (for example no OpenRouter credit for its web plugin). Before the migration, count duplicated codes per owner (`SELECT owner, owner_id, barcode, count(*) FROM stock_items WHERE barcode IS NOT NULL GROUP BY 1,2,3 HAVING count(*) > 1`): the migration keeps the code on the most recently updated item and moves it into the notes of the others.

## Files volume (spec 152)

Booking attachments are stored on the named volume `life-planner-files` (staging: `life-planner-files-staging`) mounted at `FILE_STORAGE_PATH` (`/data/files`). Before deploying: create the volume (the stack creates it on first deploy), set `FILE_URL_SECRET` (32+ random characters) in the stack environment, deploy the API, check `/health`, then ship the app. The directory is owned by the image's non-root user; if the volume is created elsewhere, `chown` it to that user. **Add the volume to your backup automation the same day**: the database dump does not contain the files. Restore = restore the volume content and the database from the same time (a file with no row is removed by the nightly sweep after `FILE_SWEEP_GRACE_MINUTES`; a row with no file answers 404). A later S3-compatible driver replaces the volume with a new `FILE_STORAGE_DRIVER` value and a one-off copy of the keys; the table and the keys stay the same. Optional tuning: `FILE_MAX_BYTES`, `FILE_OWNER_QUOTA_BYTES`, `TRIP_BOOKING_MAX_ATTACHMENTS`.

## Calendar feed secret (spec 153)

Set `TRAVEL_CALENDAR_FEED_SECRET` (32+ random characters) in the API stack before deploying: the API does not start without it. It signs the private calendar links (HMAC of the link id and version); rotating it makes every existing link answer 404 and travelers must subscribe again. The feed route lives behind the same network protection as the rest of the API: calendar apps that fetch on the device (Apple Calendar, ICSx⁵, Thunderbird, Outlook desktop) work and refresh while the device can reach the API; servers of Google Calendar and Outlook.com cannot reach a private API, so `TRAVEL_CALENDAR_GOOGLE_SUBSCRIBE_ENABLED` stays `false` unless only `/api/v1/travel/calendar/*` is exposed through a public proxy. Optional tuning: `TRAVEL_CALENDAR_FEED_RATE_PER_HOUR` (60), `TRAVEL_CALENDAR_FEED_MAX_EVENTS` (1000).

## Asset sectors backfill (spec 170)

After the release that carries migration `20261229100000_investment_review_limits_and_sector`, run `yarn investment:sectors:backfill` once on the API host (inside the API container: `docker exec <api-container> yarn investment:sectors:backfill`, with the same environment as the API). It fills the automatic sector (`AUTO`) of the stock and FII assets that have none, with one brapi `/quote/list` call per distinct ticker, counted in `market_data_usage` as a job call: it stops at the job quota threshold (85% of the monthly limit) and exits `1`; run it again after the quota resets, it only touches assets still without a sector. Manual sectors are never read or written. Without `BRAPI_TOKEN` nothing is written.
