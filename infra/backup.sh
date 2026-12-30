#!/bin/sh
set -eu
umask 077
dir=${BACKUP_DIR:-/var/lib/postgresql/data}
interval=${BACKUP_INTERVAL:-86400}
retention=${KEEP_DAYS:-7}
case "$interval:$retention" in *[!0-9:]*) exit 2;; esac
[ "$retention" -ge 1 ] && [ "$interval" -ge 60 ] || exit 2
mkdir -p "$dir"
snapshot() (
  set -e
  name="vv-$(date -u +%Y%m%dT%H%M%SZ)-$$.dump"
  tmp="$dir/.$name.partial"
  trap 'rm -f "$tmp"' EXIT
  pg_dump -Fc --exclude-table-data=gateway.sessions --file="$tmp" "$PGDATABASE"
  pg_restore --list "$tmp" >/dev/null
  mv "$tmp" "$dir/$name"
  touch "$dir/.last-success"
  printf '{"event":"backup.complete","file":"%s"}\n' "$name"
  find "$dir" -type f -name 'vv-*.dump' -mtime "+$retention" -exec rm -f '{}' \;
)
if [ "${1:-}" = "once" ]; then snapshot; exit; fi
while :; do
  if sh "$0" once; then sleep "$interval"; else
    echo '{"event":"backup.failed"}' >&2
    sleep 300
  fi
done
