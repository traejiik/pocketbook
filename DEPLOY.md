# Pocketbook — Homelab Deployment Runbook

Stack: Next.js 16 · React 19 · Node 24 Alpine · PostgreSQL 16 · Docker Compose · nginx-proxy-manager

## Topology

Production has exactly two services:

- `pocketbook-web` — Next.js plus a separately supervised UTC scheduler worker. The image also contains PostgreSQL 16 client tools for backups.
- `pocketbook-db` — PostgreSQL 16.

Keep one web replica. A second replica would start a second scheduler; horizontal scaling requires leader election and is intentionally unsupported.

The web supervisor generates a 256-bit token on each boot and shares it only with its two child processes. The worker uses that token to call the FX, insight, and recurring route handlers, keeping their cache invalidation inside Next.js. There is no external cron secret.

## Portainer environment

Paste `stack.env.example` into Stack → Environment variables → Advanced mode.

Required:

| Key | Example |
| --- | --- |
| `PB_AUTH_URL` | `https://pocketbook.yourdomain.com` |
| `PB_AUTH_SECRET` | output of `openssl rand -base64 32` |
| `PB_POSTGRES_PASSWORD` | output of `openssl rand -hex 32` |

Optional:

| Key | Default |
| --- | --- |
| `PB_OLLAMA_BASE_URL` | `http://ollama:11434` |
| `PB_DOCKER_DIR` | `/opt/docker` |
| `PB_LOG_LEVEL` | `info` (`debug` \| `info` \| `warn` \| `error` \| `silent`) |
| `PB_LOG_FORMAT` | `pretty` (or `json`) |
| `PB_LOG_REQUESTS` | on (`0` disables per-request lines) |

Do not add a Discord webhook, alert webhook, or scheduler secret to Portainer. Discord is configured only after authentication in Settings → Notifications.

## Persistent directories

Create the host directories if your Docker deployment does not create bind-mount sources automatically:

```bash
mkdir -p /opt/docker/pocketbook/{postgres,data,backups}
```

The image briefly starts its entrypoint as root to make `/data` and `/backups` writable by UID 1001, then re-execs as `nextjs`. All migrations, seed work, Next.js, scheduler jobs, and PostgreSQL client processes run unprivileged.

`/data` contains:

- `.env-cache` — last-known-good validated environment values, mode `0600`.
- `notifications.json` — the production Discord configuration file, mode `0600`.
- `jobs/<job>.json` — atomic occurrence and retry state.
- `last-backup.json` — structured backup health and last verified metadata.
- `startup-failures.log` — pre-supervisor startup diagnostics.

`/backups` contains verified `pocketbook-YYYYMMDD-HHMMSS.dump` archives.

## First deployment and upgrades

```bash
docker compose pull
docker compose up -d --remove-orphans
docker compose ps
docker compose logs -f pocketbook-web
```

`--remove-orphans` removes the former scheduler and backup sidecar containers while preserving the host-mounted database, data, and backup directories.

### Release channels

`PB_IMAGE_TAG` selects the image (default `latest`, the newest stable release). Set `PB_IMAGE_TAG=beta` to follow the rolling pre-release image, rebuilt on every merge into `feat/ui-rework` while the UI rework is in progress, or pin one build with `beta-<short-sha>` (or a stable version such as `3.1.0`). Betas can carry new migrations: take a backup (`Settings → Backups`, or the restore drill below) before switching, because returning to a stable image after a beta migration means restoring that backup, not just changing the tag.

On each boot, `pocketbook-web` waits for PostgreSQL, then runs `prisma migrate deploy`, the idempotent seed, and the FX-lock backfill **only when needed**. `prisma/bootstrap-check.js` decides each step: migrations run when a migration folder has no finished row in `_prisma_migrations` (or one is stuck unfinished, so Prisma reports it); the seed runs when settings or the Savings category is missing (the default FX pairs are added on a first start only, so a currency removed in Settings stays removed), or when `seed/transactions.csv` is present; the backfill runs when any transaction lacks a locked FX rate. Each skipped step logs `… up to date — skipping.`, and a failing check aborts startup under its usual stage name. Set `PB_FORCE_BOOTSTRAP=1` to run all three regardless. It then starts the supervisor, which places a blank line above and below the Next.js startup banner. If Next.js exits, the worker exits, or worker heartbeats stop, the supervisor terminates its sibling and exits so Docker restarts the service.

After one successful boot, missing allowlisted configuration can be filled from `/data/.env-cache`; live environment values always win. Discord is never read from or copied into this cache, and neither are the display and instance names, which are saved in Settings.

### First-run owner setup

On an instance without an account, Pocketbook prints a one-time code in the `[setup]` block of the container startup logs. Open `/setup` at your instance URL and enter the code, which is checked before you go on, then your account details. Anyone with the code can create the owner account while setup is pending, so keep the startup logs private.

The code expires after 30 minutes. Restarting during that window keeps the same code valid. If it is missing or expired, select **Get a new code** at `/setup` and check the newest `[setup]` block in `docker compose logs pocketbook-web`. Your other form entries stay in place. The operator can also issue a code from the CLI:

```sh
docker compose exec --user 1001:1001 pocketbook-web /app/entrypoint.sh owner setup-code
```

Running the command replaces any outstanding code. After setup, the code is consumed and future startups skip code issuance. Sign in with the password you chose. For a local dev database, run `pnpm prisma db seed` followed by `pnpm owner setup-code`.

### Owner password recovery

Use **Settings → Profile** when you know the current password. If you are locked out, set `PB_RESET_PASSWORD` for the web service in Compose or Portainer and recreate the container. The bundled Compose file passes it through from your stack variables. Startup resets the existing owner once and logs the outcome. Fresh databases still use `/setup` to create the owner.

After the reset, remove the variable and recreate the web container again. This clears the password from Docker’s container configuration and enables a future reset. A future reset requires a different value from the last successful startup reset. Changing the value in place or restarting with it still configured leaves the saved password alone.

To recover from a shell without storing a password in the container configuration, run the following from zsh with access to the deployment:

```zsh
IFS= read -rs new_password
printf '%s\n' "$new_password" | docker compose exec -T --user 1001:1001 -e PB_RESET_PASSWORD= pocketbook-web /app/entrypoint.sh owner reset-password
unset new_password
```

All methods require at least 12 characters and accept up to 72 UTF-8 bytes. A successful reset revokes every existing session and keeps the same owner and finance data. The recovery command requires exactly one owner. For automation, you can also pass `PB_RESET_PASSWORD` explicitly for the `docker compose exec` invocation. Use `pnpm owner reset-password` with the same input options for a local database.

### Upgrading to 3.5.0

Take a verified database backup and keep a copy of the matching 3.4.2 deployment configuration before deploying. 3.5.0 adds single-owner setup and weekly or multi-period recurring schedules; both migrations are one-way. If you followed the beta channel, set `PB_IMAGE_TAG` back to `latest` or remove it.

**Owner.** The owner migration preserves the current account ID, email, password hash, and finance data. Sign in again once because the new session validation expires legacy cookies. Remove `PB_SEED_USER_EMAIL`, `PB_SEED_USER_PASSWORD` and the bare aliases `SEED_USER_EMAIL`, `SEED_USER_PASSWORD` from the deployment environment and any mounted fallback file. The entrypoint ignores these keys and removes them when rewriting the app-managed cache.

**Names.** On the first boot after upgrading, Pocketbook copies legacy `PB_USER_DISPLAY_NAME` and `PB_INSTANCE_NAME` values into any missing names for the existing owner. Keep any configured values available for that boot. You can then remove them from the stack. **Settings → Profile** controls both names. If either is missing, the dashboard shows a dismissible prompt after sign-in.

**Recurring cadences.** The migration adds weekly schedules and sets the interval to 1 on existing monthly and annual rules, preserving the next due date, billing day, and ledger history. After upgrading, compare owner IDs, due dates, ledger counts, frozen FX values, and balances before testing scheduler jobs.

**Rollback.** To roll back, restore the pre-upgrade database backup and use the matching 3.4.2 image and deployment configuration. A 3.4.2 image uses environment-seeded credentials and expects the original cadence values. See [the restore drill](#restore-drill).

### Upgrading to 3.4.2

The recurring billing migration copies the day from each rule’s current `nextDue` into `anchorDay`, preserving scheduled dates and transaction history. Rules that already drifted need a manual check. The following read-only query lists candidates on each installation, including archived rules. A result can also be a rule legitimately billed on that day.

```sql
SELECT "name", "cycle", "nextDue", "anchorDay", "archived"
FROM "RecurringRule"
WHERE "anchorDay" BETWEEN 28 AND 30
ORDER BY "archived", "name";
```

Check active rules against the original billing schedule. Use **Billing day** in the recurring rule editor for future occurrences and edit **Next due** if the upcoming occurrence also needs correcting. Paused rules can be checked and corrected when you restore them.

## Scheduled operations

The worker evaluates fixed UTC schedules once per minute and runs due work serially:

| Job | Schedule | Setting |
| --- | --- | --- |
| Verified PostgreSQL backup | daily 02:30 | always |
| Frankfurter FX sync | daily 03:00 | `fxAutoSync` |
| Recurring reconciliation | daily 03:10 | always |
| Deletion of notifications older than 90 days | daily 03:12 | always |
| Insight | 03:15 on the 1st, 8th, 11th, 15th, 21st and 22nd | `insightsPerMonth` |

Insights cover a month up to a check-in day and are written the morning after. Settings offers none, 1 (the last day), 3 (the 10th, 20th and last day) or 4 (the 7th, 14th, 21st and last day) a month. The job wakes on every setting's mornings and skips the ones that are not its own.

On startup, Pocketbook catches up only the latest relevant state: the current backup, current FX state, the newest check-in day that is over, and idempotent recurring reconciliation. It does not replay every missed date. A missing successful occurrence retries every 15 minutes; only its first failure attempts a Discord failure notification.

Operational state is atomic under `/data/jobs`. If a state file is missing or corrupt, the latest occurrence is safely reconsidered; finance writes and recurring generation remain idempotent.

## Discord notifications

1. In Discord, create a webhook and copy its HTTPS URL.
2. Sign in to Pocketbook and open Settings → Notifications.
3. Open **Webhook and sender**. Enter the webhook, a name and, if you like, a public HTTPS picture URL.
4. Select **Send test**. The test uses what is in the fields, and is sent even while messages are off.
5. After the test succeeds, select **Save** within ten minutes. The first webhook you save turns **Send to Discord** on.
6. Back in Notifications, choose which messages you want. Each switch saves as soon as you press it.

Discord identity means the webhook URL, username, and avatar URL together. A new or changed identity must pass one successful test before Save persists it. A successful test returns a process-local signed receipt that expires after ten minutes and is held only in browser memory until Save, expiry, an identity edit, or Disconnect. A web-process restart invalidates an outstanding unsaved receipt, so run Send test again; verification already persisted with a saved identity survives restarts. Save validates that proof and sends no second Discord message. **Send to Discord** can only be turned on with a tested webhook, and can always be turned off. The switches never touch the identity, so they need no test.

The authenticated **Webhook and sender** page displays the saved webhook in an editable URL field and keeps it visible after Save. Treat it as a credential: anyone holding it can post to the Discord channel. Pocketbook does not log it, include it in toasts or errors, or expose it to unauthenticated clients. Disconnect removes the stored webhook and verification from `/data/notifications.json` and clears the current browser proof. A valid receipt is neither globally revoked nor single-use; its short expiry, signature, and exact identity binding are the security boundary. Discord requests disable mentions, use `wait=true`, and time out after five seconds. Notification failures never roll back finance or backup work.

Production uses `/data/notifications.json`. Direct development runs use the repository-local `.data/notifications.json`, which Git ignores. `PB_NOTIFICATION_CONFIG_PATH` is an explicit path override for development or diagnostics; it selects the file location but is not a webhook environment fallback.

Existing v1 notification files continue delivering after upgrade and migrate to the v2 schema in memory with no stored verification. Schema migration is separate from identity trust: explicit Test + Save can preserve the legacy identity into a verified v2 file, while Disconnect may instead write an unconfigured v2 file. An old identity is never silently marked trusted. Notification writes and Disconnect are serialised inside the web process, which relies on the supported single-`pocketbook-web`-replica topology described above.

The optional avatar remains a direct public HTTPS URL attached per outgoing message. Pocketbook never uploads it, uses ImgBB, or modifies the shared Discord webhook's default avatar.

The six event switches are system alerts, scheduled-job failures, recurring activity, insight ready, backup completed, and backup failed. Messages are fixed typed presets with live values; templates and arbitrary payloads are intentionally unsupported.

## iOS Shortcuts and API tokens

`/api/v1/transactions` and `/api/v1/categories` accept a bearer token instead of a session, so iOS Shortcuts can log transactions. Create tokens in **Settings → Devices**. Pocketbook stores only a SHA-256 of each token and shows the token once; disconnect the device there and the next request with its token gets a 401. Each token may make 60 requests a minute (kept in memory, which fits the single-replica topology).

The shortcut runs at payment time, wherever the phone is, so it must be able to reach `PB_AUTH_URL`:

| Option | How |
| --- | --- |
| **A′ (recommended)** | The shortcut connects Tailscale itself, waits two seconds for the tunnel, posts, then disconnects. Nothing is exposed publicly. |
| **D (fallback for any option)** | Shortcuts stops a shortcut outright when a request cannot connect, so the automation saves each payload to `Shortcuts/Pocketbook/outbox/` *before* posting and deletes the file once the server has answered. A second automation (home Wi-Fi, a time of day) posts whatever is left with the same `clientId`; the server ignores repeats. |
| **A** | Tailscale VPN On Demand, always on. Simplest, if the tunnel staying up is acceptable. |
| **B** | Expose only `/api/v1/*` through a path-allowlisting reverse proxy or Cloudflare Tunnel. Use only if neither VPN option works; Tailscale Funnel exposes the whole port. |

A payment in a currency Pocketbook does not track (40 RON) is converted to the anchor currency at that day's rate and marked for review, which needs outbound HTTPS to `api.frankfurter.dev`. Without a rate, or with an unclear currency, it is refused with a `systemAlerts` Discord message so it can be added by hand. Every `/api/v1/transactions` answer, refusals included, carries a one-line `message` ("Logged LIDL, 3490 Ft, under Groceries.", "… Check the category in Pocketbook.", "Already logged.", "Not logged: … Add it by hand.") that the shortcut shows as its notification, so it needs no If blocks.

## Database backups

Scheduled and manual backups share one implementation. It acquires a cross-process lock, runs `pg_dump` without a shell, passes the password only in the child environment, writes a `.partial` custom-format archive, verifies it with `pg_restore --list`, then atomically renames it to `.dump`. The newest 14 verified archives are retained. A run times out after 30 minutes; stale locks and partials are recovered safely.

Settings → Data shows whether the last backup is healthy, failed or running, plus its time, filename, size, the number kept, the next run, and an authenticated **Back up now** action. A failed attempt preserves the metadata for the last known-good archive. A backup cut short by a restart shows as failed after 31 minutes.

### Restore drill

Never test a restore against the live `pocketbook` database. Restore into a disposable database and compare representative counts:

```bash
# Choose an existing verified archive.
BACKUP_FILE=pocketbook-YYYYMMDD-HHMMSS.dump

# Create a disposable target.
docker compose exec pocketbook-db createdb -U pocketbook pocketbook_restore_drill

# Restore from the /backups mount available inside pocketbook-web.
docker compose exec pocketbook-web sh -lc \
  'PGPASSWORD="$PB_POSTGRES_PASSWORD" pg_restore \
    --host=pocketbook-db --username=pocketbook \
    --dbname=pocketbook_restore_drill "/backups/'"$BACKUP_FILE"'"'

# Compare representative row counts with the live database.
docker compose exec pocketbook-db psql -U pocketbook -d pocketbook -c \
  'select count(*) as live_transactions from "Transaction";'
docker compose exec pocketbook-db psql -U pocketbook -d pocketbook_restore_drill -c \
  'select count(*) as restored_transactions from "Transaction";'

# Remove only the disposable target after verification.
docker compose exec pocketbook-db dropdb -U pocketbook pocketbook_restore_drill
```

For an intentional real restore, stop the web service first, explicitly name the target database, take a fresh safety dump, and review the `pg_restore` flags. Pocketbook deliberately provides no restore button.

## Application logs

The web container logs every meaningful action to stdout, so `docker logs` is the primary diagnostic surface: sign-ins, requests, mutations, scheduled job outcomes, model generations, notification delivery, and errors. One event per line — timestamp, level, `[scope]`, then `key=value` fields.

| Scope | What it covers |
| --- | --- |
| `boot` | one startup banner: image version, Node, timezone, log settings, Ollama URL |
| `http` | one line per request that reaches the app (prefetches drop to `debug`) |
| `auth` | sign-in success and failure (never the password) |
| `db` | connection state |
| `transactions`, `recurring`, `categories`, `settings`, `import` | every mutation, with the values written |
| `insights`, `ollama` | generation lifecycle: prompt size, time to first token, token counts, `done_reason`, retries |
| `fx`, `notifications`, `backup` | rate syncs, Discord delivery outcomes, backup runs |
| `bell` | notifications saved in the app, and the daily deletion of old ones |
| `jobs`, `scheduler`, `supervisor` | scheduled occurrences, ticks, child process starts and exits |
| `error` | anything Next.js caught on the server, with the route it surfaced on |

```bash
docker logs -f pocketbook-web | grep '\[ollama\]'          # why a note was slow or empty
docker logs pocketbook-web | grep -E 'WARN|ERROR'           # only the problems
docker logs --since 30m pocketbook-web | grep '\[jobs\]'   # what the scheduler did
```

Warnings and errors go to stderr, everything else to stdout; errors carry an indented stack trace on the following lines. Secrets are redacted by field name and by pattern (passwords, `*token`, `*secret`, Discord webhook URLs), but transaction amounts and descriptions are logged verbatim — redact before sharing the output.

Set `PB_LOG_LEVEL=debug` while troubleshooting (prompt sizes, a 200-character preview of each generated note, per-pair FX updates, skipped notifications), `PB_LOG_LEVEL=warn` for a quiet instance, and `PB_LOG_FORMAT=json` when shipping into a log collector. `PB_LOG_REQUESTS=0` silences the per-request lines without touching the rest.

## Useful commands

```bash
docker compose logs -f pocketbook-web
docker compose logs -f pocketbook-db
docker compose ps
docker compose config
docker compose down                 # bind-mounted data persists
```

Avoid `docker compose down -v` unless you have confirmed the exact storage layout and intend to remove named volumes.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Login fails | `PB_AUTH_URL` and `PB_AUTH_SECRET` in Portainer |
| `validate-env` restart loop | required values missing from both Portainer and `/data/.env-cache` |
| `prisma-migrate` failure | `/data/startup-failures.log` and PostgreSQL health |
| Scheduler repeatedly exits | `docker compose logs pocketbook-web`; supervisor exits the whole service by design |
| Internal route returns 401 | only the worker can call it; a stale process or manual HTTP request has no current per-boot token |
| Backup says already running forever | upgrade to v2.11.0+ for stale-lock recovery; inspect `/tmp/pocketbook-backup.lock` inside the current container |
| Backup failed | Settings error, web logs, database reachability, and host free space |
| Insight is blank or slow | `docker logs pocketbook-web \| grep '[ollama]'` — check `doneReason`, `outputTokens`, `ttftMs`, and connection retries |
| Nothing in the log but the banner | `PB_LOG_LEVEL` set to `warn`/`error`/`silent`, or nothing has happened yet |
| Discord test fails | exact `https://discord.com/api/webhooks/...` URL, public avatar reachability, Discord permissions |
| Shortcut gets 401 | token revoked, mistyped, or sent anywhere but `Authorization: Bearer`; create a new one in Settings → Devices |
| Shortcut gets 429 | more than 60 requests a minute on one token, e.g. a queue replay loop |
| Notifications disappeared after redeploy | confirm the `/data` bind mount persists and contains `notifications.json` owned by UID 1001 |

Startup failures before the supervisor are appended to `${PB_DOCKER_DIR}/pocketbook/data/startup-failures.log`. Runtime child failures are visible in `pocketbook-web` logs and use the configured system-alert preset when enabled.
