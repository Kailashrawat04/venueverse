#!/usr/bin/env bash
# Disposable local databases only. This generates an ephemeral backup certificate for the round trip.
set -euo pipefail
[[ "${PGHOST:-}" == "127.0.0.1" && "${PGDATABASE:-}" == "postgres" ]] || exit 2
umask 077
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export VV_BACKUP_CERT="$tmp/recipient.crt"
openssl req -new -x509 -newkey rsa:3072 -noenc -keyout "$tmp/test.key" -subj /CN=Disposable-Test -days 2 -out "$VV_BACKUP_CERT" 2>/dev/null
export VV_BACKUP_DIR="$tmp/vault" VV_SNAPSHOT_FILE="$tmp/snapshot.dump"
PGUSER=vv_backup PGPASSWORD="$BACKUP_PASSWORD" pg_dump -Fc --exclude-table=gateway.sessions --file="$VV_SNAPSHOT_FILE" postgres
file=$(bash infra/offsite.sh)
openssl cms -decrypt -binary -inform DER -in "$file" -recip "$VV_BACKUP_CERT" -inkey "$tmp/test.key" -out "$tmp/restored.dump"
cmp "$tmp/restored.dump" "$VV_SNAPSHOT_FILE"
pg_restore --list "$tmp/restored.dump" >/dev/null
echo 'PASS encrypted backup decrypted to an identical archive'
