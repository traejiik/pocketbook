<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/wordmark-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="public/wordmark-light.svg">
  <img alt="Pocketbook" src="public/wordmark-dark.svg" width="280">
</picture>

### A calm, self-hosted personal finance tracker — with private, local AI insights.

Replace the spreadsheet. Keep your data on your own hardware. Let a local LLM read your month back to you.

[![License: MIT](https://img.shields.io/badge/License-MIT-2A6FDB.svg?style=flat-square)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Self-hosted](https://img.shields.io/badge/Self--hosted-Docker-2496ED?style=flat-square&logo=docker&logoColor=white)](#-quick-start)
[![GitHub stars](https://img.shields.io/github/stars/traejiik/pocketbook?style=flat-square&color=5C8AFA)](https://github.com/traejiik/pocketbook/stargazers)

</div>

---

## What is Pocketbook?

Most finance apps want your bank login, a monthly subscription, and a copy of every transaction you've ever made — on *their* servers. **Pocketbook wants none of that.**

It's a single-user, self-hosted money tracker that replaces a manual budgeting spreadsheet with something fast, dense, and trustworthy. You run it on your own homelab, log in with your own credentials, and your financial history never leaves your machine. Every month, a **local Ollama model** reads your numbers and writes you a short, plain-English note about where your money actually went — no cloud, no API keys, no data sold.

Numbers lead. Surfaces recede. A single calm blue is reserved for what matters.

<div align="center">

![Pocketbook dashboard](docs/screenshots/dashboard.png)

</div>

---

## ✨ Highlights

- **🔒 Yours alone** — one owner, claimed once with a setup code from the web container logs. No multi-tenant logic or telemetry. Self-hosted with Docker Compose.
- **🧠 Private AI insights** — commentary on your month, up to four times a month or whenever you ask, streamed token-by-token from your own Ollama instance. It never calls out to a third party, and the app works fine if the model is offline.
- **💱 Multi-currency, done right** — HUF-first with USD/EUR/GBP support, ECB rates auto-synced daily, triangulated conversion, and honest handling of amounts it can't convert.
- **🔁 Recurring & installments** — subscriptions, rent, and installment plans tracked with idempotent auto-logging and reconciled counters. Paid a bill early? Log it early and the rule skips that due date instead of logging it twice.
- **↪️ Month carry-over** — each month opens with the previous months' net, derived from the ledger rather than posted as a transaction, so editing history never leaves a stale balance. An optional opening balance in Settings anchors the running total to what you actually held when you started logging, and any category can be left out of the balance (transfers, reimbursements) without changing its Net.
- **🐷 Savings that add up** — every savings category is a pot. The Savings page shows the total and how it grew over the last twelve months, a tile for each pot and a month-by-month history. Tap a month or a pot and the whole page follows; withdrawals are recorded as their own type, so they lower the pot and return to your balance without ever counting as income.
- **📅 Coming up** — what's leaving your account in the next 7 or 30 days, with a countdown in the menu from three days before.
- **⚡ Fast and honest UI** — optimistic writes, skeletons instead of spinners, tabular numerics on every figure, dark-mode-first, and a real `⌘K` search.
- **📥 One-way CSV import** — bootstrap from your old spreadsheet in one shot.
- **💾 Verified backups & Discord alerts** — scheduled operations, backup health, and per-event Discord controls live in Settings without extra sidecar containers.
- **📱 Installable PWA** — add to home screen and run in a standalone window.

---

## 📸 A closer look

### Transactions — dense, searchable, optimistic

One month at a time, like a statement: what it comes to, how it built up day by day, and every transaction under its date. Filter by type, category or a search and the figure follows. Adding and editing are optimistic, and roll back cleanly if the server says no.

![Transactions](docs/screenshots/transactions.png)

### Quick entry — a slide-over sheet, anywhere

Press `N` to log a transaction without leaving the page. The amount comes first, then description, category, date and an optional note. Paying a bill ahead of time? **Log recurring early** counts it as that rule's next payment. As you type the description, an **auto-file rule** picks the category for you (and says so), and a merchant you always file the same way marks its usual category as **Suggested** without choosing it. Picking a chip yourself always wins. Move a transaction to another category on the Transactions page and Pocketbook offers to **Remember** that merchant's category for next time.

![New transaction sheet](docs/screenshots/transaction-sheet.png)

### Recurring rules — subscriptions & installments

One page of tiles: what is left each month, the next rule due with the days counting down, the coming 7 or 30 days, subscriptions and savings with their yearly cost, and how far each installment plan has come. Choose weekly, fortnightly, monthly, quarterly, yearly, or a custom interval in weeks, months, or years. From three days before a rule is due, the menu counts down under Recurring.

![Recurring rules](docs/screenshots/recurring.png)

### Categories — by type, with what stands out

Expenses, Income and Savings open like drawers, each with its last three months and its largest category first. Under them, what stands out: the category you use most, the one furthest from its usual amount by the 10th, the 20th or the end of the month, and what costs the same every month.

![Categories](docs/screenshots/categories.png)

### AI Insights — your month, narrated locally

Each note is three cards: what moved, what was behind it, and what to do, with the figures drawn beside the words. Choose how many you get a month, step back through earlier months, or write one now and watch it arrive as your Ollama model streams it.

![AI Insights](docs/screenshots/insights.png)

### Settings — operations, notifications, FX, security & the local LLM

Pick your main currency, set a starting balance, say which category holds your subscriptions, choose which currencies to track and whether each rate updates daily or is set by hand, choose which messages go to Discord and who they are from, inspect or run verified backups, change your password, connect devices for iOS Shortcuts, and choose which Ollama model writes your insights.

![Settings](docs/screenshots/settings.png)

---

## 🧱 Tech stack

| Layer | Choice |
| --- | --- |
| **Framework** | Next.js 16.2.6 (App Router) · React 19.2.6 · TypeScript 6 |
| **Styling** | Tailwind CSS 4.3 via CSS-first `@theme` tokens in `app/globals.css` |
| **Components** | shadcn v4 registry style · local Base UI-backed primitives · custom finance charts/SVGs |
| **Database** | PostgreSQL 16 + Prisma 7.8 |
| **Auth** | Auth.js v5 (`next-auth@beta`, credentials provider, single user) |
| **Forms** | react-hook-form + zod |
| **AI** | Local Ollama — `PB_OLLAMA_BASE_URL` in deploy env, passed to the app as `OLLAMA_BASE_URL` |
| **FX rates** | [frankfurter.dev](https://frankfurter.dev) (ECB feed), auto-synced daily |
| **Runtime / deploy** | Node 24 Alpine · supervised Next.js + UTC scheduler · PostgreSQL 16 client tools · pnpm 12.6.0 · Docker Compose · GHCR image releases |

**Architecture in one line:** server components read from Prisma directly → pass props → Server Actions mutate → `revalidatePath` + `revalidateTag` refresh. The only REST routes are for Auth.js, SSE insights streaming, scheduler-only sync endpoints authenticated by an ephemeral per-boot token shared inside `pocketbook-web`, and the bearer-token `/api/v1` surface that iOS Shortcuts use to log transactions. No client-side data fetching for initial renders.

The heavier aggregation reads (KPIs, expenses-by-category, monthly trend, upcoming renewals, category stats, categories by month, recurring budget, savings summary, month carry-over) are cached between requests with `unstable_cache` and invalidated by tag on write — see `lib/cache.ts`.

---

## 🚀 Quick start

Pocketbook ships as a Docker image. The setup instructions below apply to 3.5.0 and later images. You need **Docker + Docker Compose** and a reachable **Ollama** instance (optional — the app runs without it).

```bash
# 1. Clone and copy the env template
git clone https://github.com/traejiik/pocketbook.git
cd pocketbook
cp .env.example .env

# 2. Fill in .env (see the table below). Generate secrets with:
#    openssl rand -base64 32   # PB_AUTH_SECRET

# 3. Start the latest stable release
docker compose up -d

# 4. On a fresh instance, find the [setup] block in the startup logs
docker compose logs pocketbook-web

# 5. Open /setup at PB_AUTH_URL, create the owner, then sign in
```

On boot, the `pocketbook-web` container prepares `/data` and `/backups` as root, immediately re-execs as UID 1001, builds `PB_DATABASE_URL`, runs `prisma migrate deploy`, the idempotent seed, and the FX-lock backfill (each only when a quick startup check finds work for it; `PB_FORCE_BOOTSTRAP=1` runs all three), then starts a PID-1 supervisor. The supervisor generates a per-boot internal job token and runs Next.js plus a separate UTC scheduler process. If either child exits or the worker stops heartbeating, the container exits so Docker can restart it.

The setup code expires after 30 minutes and can be used once. Keep the code private while setup is pending because anyone with the code can create the owner account. If the code is missing or expired, select **Get a new code** at `/setup` and check the web container logs for the newest `[setup]` block. The [first-run setup instructions](DEPLOY.md#first-run-owner-setup) also cover the operator CLI. Existing owners keep their account, password, and data when upgrading and sign in again once. See the [deployment runbook](DEPLOY.md#owner-password-recovery) for recovery.

After every successful boot the validated environment configuration is persisted to `.env-cache` on the `/data` volume (`chmod 600`); if a later redeploy arrives without variables, the entrypoint restores only the missing values. Discord configuration is separate: enter the webhook in authenticated Settings. Production stores it in `/data/notifications.json`; a direct development run stores it in `.data/notifications.json`; and `PB_NOTIFICATION_CONFIG_PATH` can explicitly override either location. The file is written with mode `0600`, and the webhook is never imported from environment variables.

Before Pocketbook saves a new or changed Discord identity, **Send test** must succeed for the current unsaved webhook URL, username, and avatar URL. That successful test creates a process-signed receipt which stays only in browser memory for ten minutes; editing the identity, letting it expire, saving, or disconnecting clears it. Restarting the web process also invalidates an outstanding unsaved receipt, so run Send test again; verification already persisted with a saved identity survives restarts. Save validates the receipt and persists the settings without sending a second Discord message. Each notification switch saves as soon as you press it and needs no test. **Send to Discord** can only be turned on with a tested webhook.

The authenticated Settings page displays the saved webhook in an editable URL field and keeps it visible after Save. Treat it as a credential: anyone holding it can post to the Discord channel. Pocketbook does not log it, include it in toasts or errors, or expose it to unauthenticated clients; Disconnect removes the stored webhook and its verification. Legacy v1 notification files continue delivering and migrate to the v2 schema in memory, but their identity is not silently trusted. Explicit Test + Save can preserve that legacy identity into a verified v2 file; Disconnect may instead write an unconfigured v2 file.

An avatar is an optional direct public HTTPS image URL sent with each Pocketbook message. Pocketbook does not upload images, integrate with ImgBB, or change the shared Discord webhook's default avatar.

### Configuration

Set the public URL, Auth.js secret, and database password in `.env` or Portainer’s stack variables. Generate the secret with `openssl rand -base64 32`. The database user, name, and password must match the database service. Use the following `environment:` block under the web service when writing a custom Compose file. Each alternate name is accepted as a container variable and can replace its corresponding primary entry.

```yaml
environment:
  # Required
  PB_AUTH_URL: "${PB_AUTH_URL:-}"                     # Alternate: AUTH_URL
  PB_AUTH_SECRET: "${PB_AUTH_SECRET:-}"               # Alternate: AUTH_SECRET
  PB_POSTGRES_PASSWORD: "${PB_POSTGRES_PASSWORD:-}"   # Alternate: POSTGRES_PASSWORD
  PB_POSTGRES_USER: pocketbook
  PB_POSTGRES_DB: pocketbook
  AUTH_TRUST_HOST: "true"

  # Optional
  PB_OLLAMA_BASE_URL: "${PB_OLLAMA_BASE_URL:-http://ollama:11434}" # Alternate: OLLAMA_BASE_URL. Initial URL.
  PB_LOG_LEVEL: "${PB_LOG_LEVEL:-info}"                # debug, info, warn, error, silent
  PB_LOG_FORMAT: "${PB_LOG_FORMAT:-pretty}"           # pretty or json
  PB_LOG_REQUESTS: "${PB_LOG_REQUESTS:-1}"            # 0 hides incoming HTTP request lines
  PB_LOG_COLOR: "${PB_LOG_COLOR:-0}"                  # 1 adds color to pretty logs

  # Advanced. Uncomment the settings you use.
  # PB_FORCE_BOOTSTRAP: "1"                           # Force migrations, seed, and FX backfill on boot
  # PB_RESET_PASSWORD: "${PB_RESET_PASSWORD:-}"      # One-time owner password reset on startup
  # PB_NOTIFICATION_CONFIG_PATH: "/data/notifications.json"
  # PB_ENV_CACHE: "/data/.env-cache"
  # PB_FAIL_LOG: "/data/startup-failures.log"
  # PB_POSTGRES_HOST: "pocketbook-db"                  # Database host used by backups
  # TZ: "Europe/Budapest"                             # Web timezone: when "today" and the current month roll over. The scheduler uses UTC.
```

Recreate the web container after changing its environment. Manage both names under **Settings → Profile**. On upgrade, the first boot copies any legacy `PB_USER_DISPLAY_NAME` or `PB_INSTANCE_NAME` values into missing saved names. Keep those values available for that boot, then remove them from the stack. See [`.env.example`](.env.example) and the [deployment runbook](DEPLOY.md).

If you’re locked out, set `PB_RESET_PASSWORD` and recreate the web container. After the reset, remove the variable and recreate the container again. A future startup reset requires a different value from the last startup reset. See [owner password recovery](DEPLOY.md#owner-password-recovery).

### Integrated operations

Production uses two containers: `pocketbook-web` and `pocketbook-db`. The web image schedules fixed UTC jobs serially: verified backup at 02:30, FX sync at 03:00, recurring reconciliation at 03:10, deletion of notifications older than 90 days at 03:12, and an insight at 03:15 on the morning after a check-in day. Startup catches up only the latest relevant state; failed occurrences retry every 15 minutes and emit at most one Discord failure notification per occurrence.

Backups are custom-format PostgreSQL archives written through `.partial`, checked with `pg_restore --list`, atomically promoted to `.dump`, and retained to the newest 14 under `${PB_DOCKER_DIR}/pocketbook/backups`. Settings shows health and supports an authenticated manual run. Restore remains a deliberate CLI workflow—see [`DEPLOY.md`](DEPLOY.md#restore-drill).

### Logs

Everything the server does is logged to stdout, so `docker logs -f pocketbook-web` shows requests, mutations, scheduled jobs, model generations, delivery attempts, and errors — one event per line, with a timestamp, a level, a `[scope]`, and `key=value` fields:

```
2026-09-01T21:03:11.412Z INFO  [ollama] generate finished model=qwen3.5:4b ms=104213 ttftMs=8123 chars=1840 doneReason=stop promptTokens=1180 outputTokens=604 tokensPerSec=6.1
2026-09-01T21:03:11.481Z INFO  [insights] insight generation ok coversTo=2026-08-31 model=qwen3.5:4b source=on-demand id=clx… chars=840 cards=3 heard=true ms=104802
2026-09-01T21:07:44.019Z INFO  [transactions] transaction created description="Spar groceries" amount=−8450 currency=HUF type=EXPENSE date=2026-09-01
```

Filter by scope — `boot`, `http`, `auth`, `db`, `transactions`, `recurring`, `categories`, `settings`, `import`, `insights`, `ollama`, `fx`, `bell`, `notifications`, `backup`, `jobs`, `scheduler`, `supervisor`, `error`:

```bash
docker logs -f pocketbook-web | grep '\[ollama\]'     # model behaviour: timings, token counts, retries
docker logs pocketbook-web | grep -E 'WARN|ERROR'      # just the problems
```

Treat container logs as private. The `[setup]` block contains the one-time owner code, and application events can include amounts, descriptions, and category IDs. The application logger redacts passwords, secrets, tokens, and Discord webhooks by field name and by pattern. `PB_LOG_LEVEL=warn` keeps only problems; `PB_LOG_LEVEL=debug` adds prompt sizes, a 200-character preview of each generated note, per-rate FX updates, and router prefetches.

---

## 🧠 Private AI insights (Ollama)

Pocketbook connects to an **existing** Ollama instance — it does not run Ollama itself. Point `PB_OLLAMA_BASE_URL` at your container or machine; Docker passes it into the app as `OLLAMA_BASE_URL`:

```
PB_OLLAMA_BASE_URL=http://homelab.local:11434
```

Recommended models to pull on your Ollama host: `llama3.1:8b`, `mistral:7b`, `qwen2.5:14b`.

If Ollama is unreachable the app still works — your earlier notes stay, and Insights says so when a new one can't be written. Nothing about your finances ever leaves your network.

---

## 📱 iOS Shortcuts (`/api/v1`)

A shortcut can log a transaction from your iPhone, including a Wallet automation that runs after every Apple Pay payment. Create a token in **Settings → Devices** (it is shown once), then send:

```bash
curl -X POST https://pocketbook.example/api/v1/transactions \
  -H "Authorization: Bearer pb_…" -H "Content-Type: application/json" \
  -d '{"clientId":"wallet-2026-12-06T14:03-visa-lidl-3490","amount":"3 490 Ft","merchant":"LIDL","source":"wallet","date":"2026-12-06"}'
```

- `amount` may be a locale string ("3 490 Ft", "€12,50", "$4.99") or a number with `currency`. HUF, EUR, USD and GBP are logged as they are.
- A payment in another currency ("40,00 RON", "40 lei", "249 Kč") is converted to your anchor currency at that day's reference rate and logged. The list shows it like any foreign payment (−40 RON, ≈ 2738 Ft), with a small grey dot for "converted automatically". Your bank's rate differs a little, so it is always marked for review. If there is no rate, or the currency is unclear ("kr", a bare "¥", currencies with three decimals), it is refused with a Discord alert so the payment is not lost silently.
- `clientId` is required and makes retries safe: the same key returns the first row (`200 { duplicate: true }`).
- Every answer, errors included, carries `message`, one line a shortcut can show as its notification ("Logged LIDL, 3490 Ft, under Groceries.", "Not logged: … Add it by hand.").
- The category comes from `categoryId` / `categoryName`, else your auto-file rules, else past filing (marked for review), else **Uncategorised** (marked for review).
- A payment for a recurring rule (same currency after any conversion, matching name, within 3%) is logged as that rule's charge instead of a second row.
- Rows filed on a guess show an amber dot. On Transactions, an alert counts them and **Review** filters to them; edit one to fix its category, or **Mark all reviewed** when the guesses were right.
- `GET /api/v1/categories?type=EXPENSE` lists categories for a picker. Tokens can be revoked at any time; requests are limited to 60 a minute per token.

Step-by-step builds (the Wallet automation, an outbox replay for payments made while Pocketbook was unreachable, and an optional Siri shortcut) are under **Settings → Devices**, in **Set up Shortcuts**. Pocketbook must be reachable from the phone when the shortcut runs; see DEPLOY.md.

---

## 📥 CSV import and export

**Import (Settings → Data).** Choose a CSV and Pocketbook parses it on the server without writing anything, then opens a review sheet with three tabs. **To sort** asks where rows without a category belong, **Ready** lists what will be imported, and **Skipped** lists duplicates (already in Pocketbook, repeated in the file, or a rule already logged that day) and lines that can't be read, with the reason. You can untick any row or change its category; nothing is saved until you press *Import N transactions*. The commit runs in one database transaction, re-checks duplicates, freezes each row's FX rate and reconciles installment counters.

```csv
date,description,amount,currency,type,category,recurring_rule_name,note
2026-01-05,Salary,450000,HUF,INCOME,Salary,,
2026-01-06,"Spar, Andrássy út",-8900,HUF,EXPENSE,Groceries,,Dinner for four
2026-01-20,Apple Music,-1990,HUF,EXPENSE,Subscriptions,Apple Music,
```

- `date` — ISO 8601 (`YYYY-MM-DD`)
- `amount` — either sign works; the stored sign always comes from `type` (income and withdrawals positive, expense and savings negative)
- `currency` — `HUF`, `USD`, `EUR` or `GBP` (case-insensitive)
- `type` — `INCOME`, `EXPENSE`, `SAVINGS`, or `WITHDRAWAL` (money taken back out of a savings category)
- `category` — a category **name** within that type (case-insensitive; a `WITHDRAWAL` row matches savings categories), or `category_id` with the exact id. Optional: a blank value, or no category column at all, is fine: the review asks. Its **To sort** tab has one card per name the file leaves unresolved, with a category list and a **Create** button (a palette colour you can change later on the Categories page). One answer covers every row that used that name, so a file that mentions "Fitness" ten times is one decision, not ten. Rows with **no** category are first filed by your **auto-file rules** (merchant patterns such as `lidl` → Groceries, managed under a category's **Auto-file** section and listed on Settings → Data). Bank noise is ignored when matching: `VISA 1234 LIDL MAGYARORSZAG BP` matches `lidl`. Whatever is still uncategorised gets a card per merchant, with a one-tap button when your past filing suggests a category and a **Remember for next time** switch that saves the choice as a rule when you import.
- `recurring_rule_name` — optional; links the row to a rule by name (an unknown name is flagged, not silently dropped). A plain link never moves the rule's next due date.
- `note` — optional free text, up to 500 characters. A quoted note can span several lines.
- `original_amount`, `original_currency` — what a converted payment was paid in (`40`, `RON`). Written by the export; ignored unless both are usable.
- Quoted fields, commas inside quotes, CRLF endings and Excel's UTF-8 BOM are all handled. Extra columns are ignored. Files are capped at 2 MB / 5 000 rows.

Duplicates are matched on day, description (case-insensitive), amount magnitude, currency and type. The note is not part of the match, so re-importing a file does not add notes to transactions you already have.

**Recurring rules (Settings → Data).** Import reviewed rules or download active rule configuration as CSV.

```csv
name,amount,currency,cycle,interval,next_due,anchor_day,kind,category,category_id,installment_paid,installment_total,installment_ends_on
Internet,5990,HUF,MONTHLY,3,2027-04-30,31,EXPENSE,Utilities,,,,
Cleaning,8000,HUF,WEEKLY,2,2026-11-16,,EXPENSE,Household,,,,
```

- `cycle` is `WEEKLY`, `MONTHLY`, or `ANNUAL`. Omitted `interval` defaults to 1. Aliases such as `fortnightly` and `quarterly` imply their interval. Weekly intervals range from 1 to 52, monthly from 1 to 12, and annual from 1 to 5.
- Weekly rules use the weekday in `next_due`. Month and year rules take their billing day from that date unless `anchor_day` is present. An explicit 31 preserves billing intent when `next_due` is in a shorter month. A billing-day edit applies after the saved next due date.
- Amount is per charge. The importer skips names matching active rules and resolves categories by ID or by name and kind. The CSV describes active rule configuration. Use a database backup for a complete restore.
- The review previews catch-up before importing. The default is four months. Monthly interval-1 rules log up to the selected number of monthly charges, yearly interval-1 rules can log their latest due charge, and other cadences log occurrences within the selected calendar window. Installments log the explicit paid count. Catch-up charges lock the current FX rate.

A CSV `recurring_rule_name` is a plain link. Use **Log recurring early** in the transaction form to settle a specific upcoming occurrence.

**Export (Transactions → Export CSV).** On tablet and desktop the button is beside the filters; on phones it is a full-width button under the transaction list. Download this month (the month you are viewing), a date range, or all time. The export uses the import columns, notes included, plus `category_id`, `fx_rate` and `fx_anchor`, so it opens in a spreadsheet and re-imports entirely as duplicates.

**Bootstrap.** A file at `seed/transactions.csv` is imported automatically by the seed on first boot (every new row with a resolved category; the rest are logged). For ad-hoc imports from the shell: `pnpm tsx scripts/csv-import.ts`.

---

## 🛠️ Local development

```bash
pnpm install
cp .env.example .env          # set PB_DATABASE_URL and local AUTH_URL / AUTH_SECRET
pnpm prisma migrate dev
pnpm prisma db seed
pnpm owner setup-code         # enter this code at /setup
pnpm dev                      # http://localhost:3000
```

To recover a local owner, pipe the password into `pnpm owner reset-password` or pass `PB_RESET_PASSWORD` for that invocation. The command reads `PB_DATABASE_URL` from the environment or local dotenv files. Run the integration tests with `PB_OWNER_TEST_DATABASE_URL` pointing at a migrated disposable PostgreSQL 16 database.

Useful scripts: `pnpm test` (Vitest), `pnpm lint`, `pnpm db:generate`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm db:backfill-fx` (local FX-lock diagnostics), `pnpm analyze:bundle` (per-route client JS, run after `pnpm build`), and `pnpm insights:probe` (generate one month's insight note against a live Ollama, persisting nothing, and write a report with timing, form defects and invented-figure counts per run — reasoning arms and prompt variants are flags; the header of `scripts/insight-thinking-probe.ts` has the recipe for running it inside the production container).

Prisma 7 does not load `.env` implicitly, and the Prisma CLI runs outside Next.js — so `prisma.config.ts` reads `.env.local` then `.env` itself to pick up `PB_DATABASE_URL`. Real environment variables always take precedence, and a missing file is not an error, which is why the Docker runner (where `entrypoint.sh` exports the variable) is unaffected. The same loader lives in `prisma/seed.ts` and `prisma/backfill-fx.ts` for the scripts that `tsx` runs directly.

> **Careful with `pnpm db:migrate` when switching branches.** It runs `prisma migrate dev`, which treats a migration that is applied to the database but absent from `prisma/migrations/` as drift and offers to **reset the database, losing all data**. That happens whenever you apply a migration on a feature branch and then check out a branch without it. Answer no, and use `pnpm exec prisma migrate status` to inspect, or `pnpm exec prisma migrate deploy` to apply pending migrations without any reset path.

```text
app/                  Next.js App Router — pages and layouts
components/           UI primitives and finance-specific components
server-actions/       All mutations (Server Actions, no REST)
lib/                  fx.ts, auth helpers, Prisma client
prisma/               Schema, migrations, seed
prisma.config.ts      Prisma 7 CLI config; required by runtime migrations
seed/                 CSV bootstrap data (optional)
scripts/              Ad-hoc import and maintenance scripts
docs/                 Releasing guide, screenshots and branding
```

Deployment specifics live in [`DEPLOY.md`](DEPLOY.md).

### Releases

Work happens on short-lived `feat/`, `fix/`, `docs/`, `test/` and `chore/` branches that PR into
`development`, which is protected: the **Build and test** check must pass. For now every merge into
`feat/ui-rework` that can change the app rebuilds the rolling `beta` image; documentation-only
changes skip both.
Pushing a `vX.Y.Z` tag on `development` publishes the stable image and the GitHub release. See [`docs/releasing.md`](docs/releasing.md).

---

## 📄 License

[MIT](LICENSE) © Pocketbook
</content>
</invoke>
