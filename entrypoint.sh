#!/bin/sh
set -e
umask 077

unset SEED_USER_EMAIL SEED_USER_PASSWORD PB_SEED_USER_EMAIL PB_SEED_USER_PASSWORD

# Bind mounts arrive with host ownership. Prepare the persistent runtime
# directories once, then restart this script as the unprivileged application
# user. Migrations, Next.js, the worker, and pg_dump all run as UID 1001.
if [ "$(id -u)" -eq 0 ]; then
  mkdir -p /data /backups
  chown nextjs:nodejs /data /backups
  chmod 700 /data /backups
  exec su-exec nextjs:nodejs "$0" "$@"
fi

# Keep reset input out of migration, seed, diagnostics and supervised processes.
# Only the startup owner command receives it, after the schema is ready.
unset pb_boot_reset_password
if [ "${1:-}" != owner ]; then
  pb_boot_reset_password="${PB_RESET_PASSWORD:-}"
  unset PB_RESET_PASSWORD
elif [ "${2:-}" != reset-password ]; then
  unset PB_RESET_PASSWORD
fi

# ---------------------------------------------------------------------------
# Startup failure capture
#
# On a crash-restart loop the console scrolls and `docker logs` is wiped on a
# Watchtower/Portainer recreate, so the cause is easy to miss. Before exiting on
# failure we append a timestamped report to a file on the persistent /data
# volume, readable on the host at:
#   ${PB_DOCKER_DIR}/pocketbook/data/startup-failures.log
# If Settings has Discord system alerts enabled, the same protected file-backed
# delivery path is used. The success path execs into the supervisor, so this trap
# only fires before the supervised processes start.
# ---------------------------------------------------------------------------
FAIL_LOG="${PB_FAIL_LOG:-/data/startup-failures.log}"
# /data is a bind mount; if the host dir isn't writable by this uid (1001) the
# persistent log can't be created. Fall back to /tmp so a diagnostic is never
# lost. (To keep it across container recreation, chown the host dir to 1001.)
RUN_LOG=/dev/null
STEP=/dev/null
STAGE="init"
if [ "${1:-}" != owner ]; then
  if ! : >> "$FAIL_LOG" 2>/dev/null; then FAIL_LOG=/tmp/startup-failures.log; fi
  RUN_LOG="/tmp/pb-startup.$$"
  STEP="/tmp/pb-step.$$"
  if ! : > "$RUN_LOG" 2>/dev/null; then RUN_LOG=/dev/null; STEP=/dev/null; fi
fi

# echo to console AND this run's capture buffer
say() { echo "$@"; echo "$@" >> "$RUN_LOG" 2>/dev/null || true; }

section() {
  say ""
  say "==========[$1]=========="
}

# run a command; mirror its output to console + buffer; preserve its exit code
run() {
  if "$@" > "$STEP" 2>&1; then rc=0; else rc=$?; fi
  cat "$STEP" 2>/dev/null || true
  cat "$STEP" >> "$RUN_LOG" 2>/dev/null || true
  return "$rc"
}

on_exit() {
  code=$?
  [ "$code" -eq 0 ] && return 0
  ts="$(date -u '+%Y-%m-%dT%H:%M:%SZ' 2>/dev/null || echo unknown)"
  {
    echo "==================================================================="
    echo "[$ts] pocketbook-web STARTUP FAILED — stage=$STAGE exit=$code"
    echo "Required variables (resolved; pass the bare name via compose OR the PB_ name via the Portainer panel):"
    for v in AUTH_URL AUTH_SECRET PB_POSTGRES_PASSWORD; do
      eval "val=\${$v}"
      [ -n "$val" ] && echo "  $v = set" || echo "  $v = MISSING"
    done
    echo "Output:"
    sed 's/^/  /' "$RUN_LOG" 2>/dev/null || echo "  (no captured output)"
    echo ""
  } >> "$FAIL_LOG" 2>/dev/null \
    && echo "Startup failed (stage=$STAGE, exit=$code). Report appended to $FAIL_LOG" >&2 \
    || echo "Startup failed (stage=$STAGE, exit=$code). Could not write $FAIL_LOG — is /data writable by uid 1001?" >&2

  node /app/runtime/notify-cli.js system-alert \
    "Pocketbook startup failed" "stage=$STAGE · exit=$code" 2>/dev/null || true
}
if [ "${1:-}" != owner ]; then trap on_exit EXIT; fi

# ---------------------------------------------------------------------------
# Optional host-side fallback: bind-mount a KEY=value file (no quotes, no
# `export`) at /run/pb-stack.env, e.g.
#   - ${PB_DOCKER_DIR:-/opt/docker}/pocketbook/stack.env:/run/pb-stack.env:ro
# Each key is applied ONLY if the container environment did not already provide
# a non-empty value, so panel/compose env always wins. This keeps the app
# booting through stack redeploys that fail to re-apply panel variables.
# ---------------------------------------------------------------------------
STAGE="load-fallback-env"
if [ -f /run/pb-stack.env ]; then
  loaded=""
  while IFS='=' read -r key value; do
    case "$key" in
      ''|[0-9]*|*[!A-Za-z0-9_]*|SEED_USER_*|PB_SEED_USER_*|PB_RESET_PASSWORD) continue ;;
    esac
    eval "current=\${$key:-}"
    if [ -z "$current" ] && [ -n "$value" ]; then
      export "$key=$value"
      loaded="$loaded $key"
    fi
  done < /run/pb-stack.env
  [ -n "$loaded" ] && say "Loaded fallback values from /run/pb-stack.env for:$loaded"
fi

# ---------------------------------------------------------------------------
# Resolve config to the bare names the app + Auth.js read (AUTH_URL, AUTH_SECRET,
# OLLAMA_BASE_URL). Accept either form:
#   - a bare name passed straight through by compose (e.g. AUTH_URL=...), or
#   - the PB_-prefixed name from the Portainer panel (e.g. PB_AUTH_URL=...).
# A bare name that's already set wins; otherwise fall back to its PB_ counterpart.
# ---------------------------------------------------------------------------
STAGE="map-env"
export AUTH_URL="${AUTH_URL:-$PB_AUTH_URL}"
export AUTH_SECRET="${AUTH_SECRET:-$PB_AUTH_SECRET}"
export OLLAMA_BASE_URL="${OLLAMA_BASE_URL:-$PB_OLLAMA_BASE_URL}"
export PB_POSTGRES_PASSWORD="${PB_POSTGRES_PASSWORD:-$POSTGRES_PASSWORD}"

# ---------------------------------------------------------------------------
# Last-known-good env cache (app-managed, no operator setup).
#
# Portainer redeploys sometimes arrive without the stack's environment panel
# values (e.g. on GitOps auto-updates), which used to boot-loop the app at
# validate-env. Postgres survives that because it only needs its password at
# first init and persists it in its data volume — this gives the app the same
# property: after every successful validation the resolved config is written
# to $ENV_CACHE on the persistent /data volume (chmod 600), and a boot whose
# environment is missing values restores them from there. A value delivered
# by the environment always wins; the cache only fills gaps.
# Delete the file on the host to invalidate it (rewritten on next good boot).
#
# Only list values the app still needs from the environment on every boot. A
# restored value is written back below, so a retired key would be restored, and
# reported as missing, forever. Keys dropped from this list are ignored here and
# disappear from the file on the next boot.
# ---------------------------------------------------------------------------
ENV_CACHE="${PB_ENV_CACHE:-/data/.env-cache}"
CACHE_KEYS="AUTH_URL AUTH_SECRET OLLAMA_BASE_URL PB_POSTGRES_PASSWORD"

STAGE="restore-env-cache"
restored=""
if [ -f "$ENV_CACHE" ]; then
  while IFS='=' read -r key value; do
    case "$key" in ''|[0-9]*|*[!A-Za-z0-9_]*) continue ;; esac
    case " $CACHE_KEYS " in
      *" $key "*) ;;
      *) continue ;;
    esac
    eval "current=\${$key:-}"
    if [ -z "$current" ] && [ -n "$value" ]; then
      export "$key=$value"
      restored="$restored $key"
    fi
  done < "$ENV_CACHE"
  [ -n "$restored" ] && say "WARNING: environment did not deliver:$restored — restored from last known good config ($ENV_CACHE). Check the Portainer stack environment panel."
fi

if [ "${1:-}" = owner ]; then
  if [ -z "$PB_POSTGRES_PASSWORD" ]; then
    echo "Owner command requires PB_POSTGRES_PASSWORD or the saved database configuration." >&2
    exit 1
  fi
  export PB_DATABASE_URL="postgresql://${PB_POSTGRES_USER}:${PB_POSTGRES_PASSWORD}@pocketbook-db:5432/${PB_POSTGRES_DB}"
  shift
  exec node /app/scripts/owner.js "$@"
fi

# Fail fast with one clear message listing every missing required var.
STAGE="validate-env"
missing=""
[ -z "$AUTH_URL" ] && missing="$missing AUTH_URL/PB_AUTH_URL"
[ -z "$AUTH_SECRET" ] && missing="$missing AUTH_SECRET/PB_AUTH_SECRET"
[ -z "$PB_POSTGRES_PASSWORD" ] && missing="$missing PB_POSTGRES_PASSWORD"
if [ -n "$missing" ]; then
  section "Missing Env Values"
  say "ERROR: missing required variables (set them in the Portainer stack environment panel):"
  say "  $missing"
  say "Either name form works: pass the bare name via compose, or the PB_ name via the panel. See docs/guides/configuration.md."
  [ -f "$ENV_CACHE" ] || say "No env cache existed at $ENV_CACHE to fall back on — it is written after each successful boot."
  exit 1
fi

# Config is valid — persist it for the next boot. Best-effort: if /data is not
# writable by uid 1001 the cache is skipped and startup continues unaffected.
STAGE="write-env-cache"
write_env_cache() {
  ( umask 077 && : > "$ENV_CACHE.tmp" && chmod 600 "$ENV_CACHE.tmp" ) 2>/dev/null || return 1
  for k in $CACHE_KEYS; do
    eval "val=\${$k:-}"
    [ -n "$val" ] && printf '%s=%s\n' "$k" "$val" >> "$ENV_CACHE.tmp"
  done
  mv -f "$ENV_CACHE.tmp" "$ENV_CACHE" 2>/dev/null
}
if ! write_env_cache; then
  rm -f "$ENV_CACHE.tmp" 2>/dev/null || true
  say "NOTE: could not write $ENV_CACHE — env cache disabled (is /data writable by uid 1001?)"
fi

# If the cache had to plug holes, the app is up but the deploy pipeline is
# broken — report it through the configured system-alert preset.
if [ -n "$restored" ]; then
  node /app/runtime/notify-cli.js system-alert \
    "Pocketbook restored cached configuration" \
    "The stack environment omitted:$restored. Check the Portainer environment panel." 2>/dev/null || true
fi

export PB_DATABASE_URL="postgresql://${PB_POSTGRES_USER}:${PB_POSTGRES_PASSWORD}@pocketbook-db:5432/${PB_POSTGRES_DB}"

# Wait for Postgres to accept TCP connections. depends_on: service_healthy only
# gates `compose up`, not restart-policy restarts after a reboot/Watchtower recreate.
STAGE="wait-for-db"
section "DB"
say "Waiting for database..."
i=0
until node -e "const s=require('net').createConnection(5432,'pocketbook-db');s.setTimeout(2000);s.on('connect',()=>{s.end();process.exit(0)});s.on('timeout',()=>process.exit(1));s.on('error',()=>process.exit(1))" 2>/dev/null; do
  i=$((i+1))
  if [ "$i" -ge 30 ]; then
    say "ERROR: database not reachable after 60s (check: docker logs pocketbook-db)."
    exit 1
  fi
  sleep 2
done
say "Database is up."

# Each bootstrap step runs only when it has work: bootstrap-check exits 10 when
# the step is needed, 0 when it would be a no-op, and anything else when the
# check itself failed (which aborts startup instead of guessing).
# PB_FORCE_BOOTSTRAP=1 runs every step regardless.
needs() {
  if [ "${PB_FORCE_BOOTSTRAP:-0}" = "1" ]; then
    say "  $1: forced by PB_FORCE_BOOTSTRAP"
    return 0
  fi
  if run node /app/prisma/bootstrap-check.js "$1"; then rc=0; else rc=$?; fi
  [ "$rc" -eq 10 ] && return 0
  [ "$rc" -eq 0 ] && return 1
  say "ERROR: bootstrap check for $1 failed (exit $rc)."
  exit "$rc"
}

STAGE="prisma-migrate"
section "Migrations"
say "Checking Prisma migrations..."
if needs migrations; then
  say "Running Prisma migrations..."
  run prisma migrate deploy
else
  say "Migrations up to date — skipping."
fi

STAGE="seed"
section "Seeding"
say "Checking seed state..."
if needs seed; then
  say "Seeding database..."
  run node /app/prisma/seed.js
else
  say "Seed up to date — skipping."
fi

STAGE="fx-backfill"
section "FX Backfill"
say "Checking transaction FX locks..."
if needs fx-backfill; then
  say "Backfilling transaction FX locks..."
  run node /app/prisma/backfill-fx.js
else
  say "FX locks up to date — skipping."
fi

STAGE="owner-setup"
# Keep the one-time code out of the failure buffer used for startup alerts.
PB_RESET_PASSWORD="$pb_boot_reset_password" node /app/scripts/owner.js startup-setup-code
unset pb_boot_reset_password

STAGE="start"
section "Startup"
say "Starting supervised Next.js and scheduler processes..."
exec node /app/runtime/supervisor.js
