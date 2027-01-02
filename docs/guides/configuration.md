# Configuration

What to set before the first start, how the owner account is created, and where Discord goes. Everything else, such as the main currency, exchange rates and insights, is under **Settings** in the app.

With the bundled `docker-compose.yml`, put the values in `.env` beside it, or in Portainer under **Stack → Environment variables**. Recreate the web container after changing one:

```bash
docker compose up -d
```

## Variables

Only three have no default: `PB_AUTH_URL`, `PB_AUTH_SECRET` and `PB_POSTGRES_PASSWORD`.

### Docker Compose itself

Docker Compose reads these to choose the image and the folders. They never reach a container.

| Variable | Default | What it does |
| --- | --- | --- |
| `PB_IMAGE_TAG` | `latest` | The image: `latest`, `beta`, one build as `beta-<sha>`, or an exact version. See [release channels](deploy.md#release-channels) |
| `PB_DOCKER_DIR` | `/opt/docker` | The folder on the host that holds the database, app data and backups |

### `pocketbook-db`

| Variable | Default | What it does |
| --- | --- | --- |
| `PB_POSTGRES_PASSWORD` | none, required | The password the database is created with. Generate one with `openssl rand -hex 32` |

The bundled file fixes the database's user and name to `pocketbook`, in both services. Setting `PB_POSTGRES_USER` or `PB_POSTGRES_DB` in `.env` changes nothing there; they matter only in a Compose file of your own.

### `pocketbook-web`, required

| Variable | Example | What it does |
| --- | --- | --- |
| `PB_AUTH_URL` | `https://pocketbook.yourdomain.com` | The address you open Pocketbook at |
| `PB_AUTH_SECRET` | `openssl rand -base64 32` | Signs your session |
| `PB_POSTGRES_PASSWORD` | the same as the database's | Connects to the database |
| `AUTH_TRUST_HOST` | `true` | Lets you sign in behind a proxy or on a name such as `pocketbook.home`. The bundled file sets it |

### `pocketbook-web`, optional

| Variable | Default | What it does |
| --- | --- | --- |
| `PB_OLLAMA_BASE_URL` | `http://ollama:11434` | Where your Ollama answers. Read on the first start only, see [below](#the-ollama-address) |
| `PB_LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error` or `silent` |
| `PB_LOG_FORMAT` | `pretty` | `pretty`, or `json` for a log collector |
| `PB_LOG_REQUESTS` | `1` | `0` leaves out the line for each request |
| `PB_LOG_COLOR` | `0` | `1` colours the level in pretty logs |

### `pocketbook-web`, for one boot

Set one of these, recreate the container, then take it out again.

| Variable | What it does |
| --- | --- |
| `PB_RESET_PASSWORD` | Resets the owner's password. See [owner password recovery](deploy.md#owner-password-recovery) |
| `PB_FORCE_BOOTSTRAP` | `1` runs the migrations, the seed and the exchange-rate backfill even when nothing needs them |
| `PB_USER_DISPLAY_NAME`, `PB_INSTANCE_NAME` | For an upgrade from before 3.5.0: copied into names that are not saved yet. Both names live in **Settings → Profile** |

### `pocketbook-web`, only in your own Compose file

The bundled file does not pass these on, so add the ones you need to its `environment:` block.

| Variable | Default | What it does |
| --- | --- | --- |
| `TZ` | UTC | When "today" and the month roll over, such as `Europe/Budapest`. Scheduled jobs stay on UTC |
| `PB_NOTIFICATION_CONFIG_PATH` | `/data/notifications.json` | Where the Discord settings are kept |
| `PB_ENV_CACHE` | `/data/.env-cache` | Where the last working settings are kept |
| `PB_FAIL_LOG` | `/data/startup-failures.log` | Where failed starts are written down |
| `PB_POSTGRES_HOST` | `pocketbook-db` | The database host that backups connect to |

### Local development

`pnpm dev` runs without the container's startup script, so it needs the full database address.

| Variable | Example |
| --- | --- |
| `PB_DATABASE_URL` | `postgresql://pocketbook:<password>@localhost:5432/pocketbook` |
| `PB_AUTH_URL` | `http://localhost:3000` |
| `PB_AUTH_SECRET` | `openssl rand -base64 32` |
| `PB_OLLAMA_BASE_URL` | `http://localhost:11434` |

## A Compose file of your own

The web service needs these. Each alternate name also works as a container variable.

```yaml
environment:
  PB_AUTH_URL: "${PB_AUTH_URL:-}"                     # Alternate: AUTH_URL
  PB_AUTH_SECRET: "${PB_AUTH_SECRET:-}"               # Alternate: AUTH_SECRET
  PB_POSTGRES_PASSWORD: "${PB_POSTGRES_PASSWORD:-}"   # Alternate: POSTGRES_PASSWORD
  PB_POSTGRES_USER: pocketbook                        # The same as the database service's
  PB_POSTGRES_DB: pocketbook
  PB_OLLAMA_BASE_URL: "${PB_OLLAMA_BASE_URL:-}"       # Alternate: OLLAMA_BASE_URL
  AUTH_TRUST_HOST: "true"
  NODE_ENV: production
```

Keep `/data` and `/backups` on the host, and run one web container only. [Deployment](deploy.md#topology) says why.

## When variables go missing

After every successful start, the address, the secret, the Ollama address and the database password are saved to `.env-cache` on the `/data` volume, readable by the app only. If a later redeploy arrives without them, the startup script fills in what is missing. A value you do set always wins.

## The Ollama address

`PB_OLLAMA_BASE_URL` is read when the database is first set up, and saved with the settings. Changing the variable later does not change the saved address. To move to another Ollama host, update it in the database:

```bash
docker compose exec pocketbook-db psql -U pocketbook -d pocketbook \
  -c "update \"AppSettings\" set \"ollamaUrl\" = 'http://homelab.local:11434'"
```

**Settings → Insights** shows whether the saved address answers.

## The setup code

On an instance without an account, Pocketbook prints a one-time code in the `[setup]` block of the container startup logs. Open `/setup` at your instance URL and enter the code, which is checked before you go on, then your account details. Anyone with the code can create the owner account while setup is pending, so keep the startup logs private.

The code expires after 30 minutes. Restarting during that window keeps the same code valid. If it is missing or expired, select **Get a new code** at `/setup` and check the newest `[setup]` block in `docker compose logs pocketbook-web`. Your other form entries stay in place. The operator can also issue a code from the CLI:

```sh
docker compose exec --user 1001:1001 pocketbook-web /app/entrypoint.sh owner setup-code
```

Running the command replaces any outstanding code. After setup, the code is consumed and future startups skip code issuance. Sign in with the password you chose. For a local dev database, run `pnpm prisma db seed` followed by `pnpm owner setup-code`.

## Discord messages

1. In Discord, create a webhook and copy its HTTPS URL.
2. Sign in to Pocketbook and open Settings → Notifications.
3. Open **Webhook Configuration**. Enter the webhook, a name and, if you like, a public HTTPS picture URL.
4. Select **Send test**. The test uses what is in the fields, and is sent even while messages are off.
5. After the test succeeds, select **Save** within ten minutes. The first webhook you save turns **Enable Discord** on.
6. Back in Notifications, choose which messages you want. Each switch saves as soon as you press it.

Discord identity means the webhook URL, username, and avatar URL together. A new or changed identity must pass one successful test before Save persists it. A successful test returns a process-local signed receipt that expires after ten minutes and is held only in browser memory until Save, expiry, an identity edit, or Disconnect. A web-process restart invalidates an outstanding unsaved receipt, so run Send test again; verification already persisted with a saved identity survives restarts. Save validates that proof and sends no second Discord message. **Enable Discord** can only be turned on with a tested webhook, and can always be turned off. The switches never touch the identity, so they need no test.

The authenticated **Webhook Configuration** page displays the saved webhook in an editable URL field and keeps it visible after Save. Treat it as a credential: anyone holding it can post to the Discord channel. Pocketbook does not log it, show it in a message or an error, or expose it to unauthenticated clients. Disconnect removes the stored webhook and verification from `/data/notifications.json` and clears the current browser proof. A valid receipt is neither globally revoked nor single-use; its short expiry, signature, and exact identity binding are the security boundary. Discord requests disable mentions, use `wait=true`, and time out after five seconds. Notification failures never roll back finance or backup work.

Production uses `/data/notifications.json`. Direct development runs use the repository-local `.data/notifications.json`, which Git ignores. `PB_NOTIFICATION_CONFIG_PATH` is an explicit path override for development or diagnostics; it selects the file location but is not a webhook environment fallback.

Existing v1 notification files continue delivering after upgrade and migrate to the v2 schema in memory with no stored verification. Schema migration is separate from identity trust: explicit Test + Save can preserve the legacy identity into a verified v2 file, while Disconnect may instead write an unconfigured v2 file. An old identity is never silently marked trusted. Notification writes and Disconnect are serialised inside the web process, which relies on the supported single-`pocketbook-web`-replica topology described in [Deployment](deploy.md#topology).

The optional avatar remains a direct public HTTPS URL attached per outgoing message. Pocketbook never uploads it, uses ImgBB, or modifies the shared Discord webhook's default avatar.

There are six kinds of message: system alerts, failed jobs, backup failed, recurring logged, insight ready and backup done. Messages are fixed typed presets with live values; templates and arbitrary payloads are intentionally unsupported.
