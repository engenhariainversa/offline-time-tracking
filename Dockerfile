# syntax=docker/dockerfile:1
# One Dockerfile, one target per app: docker build --target api|admin .
# docker-compose.yml picks the target of each service. The mobile app never goes into an image.

# ============================================================
# Base: Node 22 + pnpm (installed with npm -g so it runs as any user, no download at runtime)
# ============================================================
FROM node:22-alpine AS base
RUN npm install -g pnpm@10.33.0 && npm cache clean --force
ENV NEXT_TELEMETRY_DISABLED=1 TURBO_TELEMETRY_DISABLED=1
WORKDIR /app

# ============================================================
# Deps: manifests only, so the install layer is rebuilt only when dependencies change.
# EVERY apps/*/package.json is copied (mobile included) or --frozen-lockfile fails; the install
# skips the mobile app and its React Native toolchain.
# ============================================================
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/ ./packages/
COPY apps/api/package.json ./apps/api/package.json
COPY apps/admin/package.json ./apps/admin/package.json
COPY apps/mobile/package.json ./apps/mobile/package.json
RUN pnpm install --frozen-lockfile --filter "!mobile"

# ============================================================
# Source + shared packages compiled to dist/
# ============================================================
FROM deps AS source
COPY . .
RUN pnpm --filter @repo/api-contract --filter @repo/brand build

# ============================================================
# API (NestJS, port 4050)
# Migrations do NOT run on boot. The deploy runs them in a one-off container before recreating
# the services:  docker compose run --rm --no-deps api node dist/db/migrate.js
# ============================================================
FROM source AS api-build
RUN pnpm --filter api build \
  && pnpm --filter api deploy --prod --legacy /out/api \
  && test -f /out/api/dist/main.js && test -d /out/api/migrations

FROM node:22-alpine AS api
ENV NODE_ENV=production PORT=4050
WORKDIR /app/apps/api
COPY --from=api-build --chown=node:node /out/api ./
USER node
EXPOSE 4050
CMD ["node", "dist/main.js"]

# ============================================================
# Admin (Next.js standalone, port 4051). The admin calls the API server-side only, through
# API_URL at runtime, so no NEXT_PUBLIC_* build args are needed.
# NODE_ENV=production explicitly: inheriting `development` breaks the /404 prerender.
# ============================================================
FROM source AS admin-build
ENV NODE_ENV=production
ARG GIT_SHA=dev
ENV NEXT_PUBLIC_APP_VERSION=$GIT_SHA
RUN pnpm --filter admin build

FROM node:22-alpine AS admin
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=4051
WORKDIR /app
COPY --from=admin-build --chown=node:node /app/apps/admin/.next/standalone ./
COPY --from=admin-build --chown=node:node /app/apps/admin/.next/static ./apps/admin/.next/static
COPY --from=admin-build --chown=node:node /app/apps/admin/public ./apps/admin/public
USER node
EXPOSE 4051
CMD ["node", "apps/admin/server.js"]
