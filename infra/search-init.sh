#!/bin/sh
set -eu
# Only the initializer needs the admin credential. Limit the catalogue to a single index.
endpoint="${SEARCH_URL:-http://search:9200}/_security"
request(){
  curl -fsS --connect-timeout 4 --max-time 30 --user "elastic:$ELASTIC_PASSWORD" -H 'Content-Type: application/json' -X PUT "$endpoint/$1" --data-binary @- >/dev/null
}
case "$SEARCH_PASSWORD" in *[!a-f0-9]*|'') echo 'Generate a hex password with setup'; exit 2;; esac
printf '%s' '{"cluster":[],"indices":[{"names":["vv_events_v1"],"privileges":["read","index","auto_configure"]}]}' | request role/vv_events_writer
printf '{"password":"%s","roles":["vv_events_writer"]}' "$SEARCH_PASSWORD" | request user/vv_catalog
echo 'Search identity ready.'
