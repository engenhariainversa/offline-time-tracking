# pg_isready passes before the postgres image has created its database

- **Symptom:** `pg_restore: error: connection to server on socket "/run/postgresql/.s.PGSQL.5432" failed:
FATAL:  database "<name>" does not exist`, right after a loop waiting for `pg_isready` on a fresh
  `postgres:16-alpine` container started with `POSTGRES_DB=<name>`.
- **Cause:** the image's entrypoint first runs a temporary server (socket only) to initialize the cluster and
  create `POSTGRES_DB`; `pg_isready` already answers "accepting connections" from it, and the database can be
  missing or the server about to restart.
- **Fix:** wait for `PostgreSQL init process complete` in `docker logs` and only then for `pg_isready`
  (`deploy/backup/restore-test.sh`).
- **How to avoid:** never trust a bare `pg_isready` over the unix socket on a container created seconds ago; wait
  for the init log line (the temporary server does not listen on TCP, so `pg_isready -h 127.0.0.1` is another
  option).
- **Evidence:** fixed · CI/CD and backups PR · restore test run on jarvis.
