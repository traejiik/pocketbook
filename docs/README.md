# Guides

| Guide | What is in it |
| --- | --- |
| [Configuration](guides/configuration.md) | Every variable and where it goes, the setup code, Discord |
| [Features](guides/features.md) | What each page does, private insights, iOS Shortcuts and the API |
| [Import and export](guides/import-and-export.md) | The CSV columns, the review, exporting |
| [Deployment](guides/deploy.md) | Upgrades, password recovery, scheduled jobs, backups, logs, troubleshooting, local development |
| [Releasing](guides/releasing.md) | Image channels, versions, the changelog |

The logo and its rules are in [branding](assets/branding/BRAND.md).

## Tech stack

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
