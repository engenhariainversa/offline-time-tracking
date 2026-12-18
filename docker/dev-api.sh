#!/bin/sh
# Dev entrypoint of the API container: build the shared contract, migrate, seed, then watch.
set -e
pnpm --filter @repo/api-contract build
pnpm --filter api db:migrate
pnpm --filter api db:seed
exec pnpm --filter api dev
