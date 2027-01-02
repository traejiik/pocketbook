FROM node:24-alpine3.22 AS base
RUN npm install -g pnpm@12.31.0

# --- deps stage ---
FROM base AS deps
WORKDIR /app
# pnpm-workspace.yaml carries the build-script policy (`allowBuilds`); without it
# pnpm 12 refuses to install over the unreviewed dependency builds.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# --- builder stage ---
FROM base AS builder
WORKDIR /app
RUN apk add --no-cache openssl
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm prisma generate
RUN npm install -g esbuild && esbuild prisma/seed.ts --bundle --platform=node --target=node24 --outfile=prisma/seed.js --external:@prisma/client
RUN esbuild prisma/backfill-fx.ts --bundle --platform=node --target=node24 --outfile=prisma/backfill-fx.js --external:@prisma/client
RUN esbuild prisma/bootstrap-check.ts --bundle --platform=node --target=node24 --outfile=prisma/bootstrap-check.js --external:@prisma/client
RUN esbuild scripts/owner.ts --bundle --platform=node --target=node24 --outfile=scripts/owner.js --external:@prisma/client
RUN esbuild runtime/supervisor.ts --bundle --platform=node --target=node24 --format=cjs --outfile=runtime/supervisor.js --external:@prisma/client && \
    esbuild runtime/scheduler.ts --bundle --platform=node --target=node24 --format=cjs --outfile=runtime/scheduler.js --external:@prisma/client && \
    esbuild runtime/notify-cli.ts --bundle --platform=node --target=node24 --format=cjs --outfile=runtime/notify-cli.js
# The release tag is the only place a version is set; package.json stays at 0.0.0.
# Late in the stage, so a new version does not invalidate the layers above.
ARG PB_VERSION=0.0.0
RUN PB_VERSION="$PB_VERSION" node -e "const fs = require('fs'); const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8')); pkg.version = process.env.PB_VERSION; fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n')"
RUN pnpm build

# --- runner stage (final) ---
FROM node:24-alpine3.22 AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN apk add --no-cache openssl postgresql16-client su-exec && \
    addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs && \
    npm install -g prisma@7.10.1

COPY --from=builder /app/public ./public
COPY --from=builder /app/package.json ./package.json
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder --chown=nextjs:nodejs /app/runtime ./runtime
COPY --from=builder --chown=nextjs:nodejs /app/scripts/owner.js ./scripts/owner.js

COPY entrypoint.sh ./entrypoint.sh
RUN chmod +x ./entrypoint.sh

USER root
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["./entrypoint.sh"]
