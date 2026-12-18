#!/bin/sh
# Dev entrypoint of the API container: build the shared contract, migrate, seed (production seed, then the
# demo data), then watch. No seed creates an admin: open http://localhost:4051/setup with the SETUP_TOKEN the
# API prints in its log (docker compose -f docker-compose.dev.yml logs api | grep SETUP_TOKEN).
set -e
pnpm --filter @repo/api-contract build
pnpm --filter api db:migrate
pnpm --filter api db:seed
pnpm --filter api db:seed:dev
exec pnpm --filter api dev
