#!/bin/sh
set -eu
# Run with a local disposable test cluster as the PostgreSQL bootstrap user.
case "${PGHOST:-}" in localhost|127.0.0.1) ;; *) echo 'Requires loopback PostgreSQL'; exit 1;; esac
db=vv_restore_$$
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
start=$(date +%s)
psql -X -f qa/invariants.sql >"$tmp/source"
PGUSER=vv_backup PGPASSWORD="${BACKUP_PASSWORD:?Set the backup password for the disposable cluster}" BACKUP_DIR="$tmp" sh infra/backup.sh once
createdb "$db"
trap 'dropdb "$db"; rm -rf "$tmp"' EXIT
pg_restore --exit-on-error -d "$db" "$tmp"/vv-*.dump
psql -X -q -d "$db" -f infra/migrate.sql
psql -X -q -d "$db" -f qa/isolation.sql
test "$(psql -XAt -d "$db" -c 'select count(*) from gateway.accounts')" = "$(psql -XAt -c 'select count(*) from gateway.accounts')"
test "$(psql -XAt -d "$db" -c 'select count(*) from gateway.sessions')" = 0
psql -X -d "$db" -f qa/invariants.sql >"$tmp/target"
diff -u "$tmp/source" "$tmp/target"
cat "$tmp/target"
echo "Restored into an isolated database in $(($(date +%s)-start)) seconds. Snapshot totals matched."
