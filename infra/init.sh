#!/bin/sh
set -eu
for svc in gateway catalog booking payment worker; do
  case $svc in
    gateway) pwd=$GATEWAY_PASSWORD ;;
    catalog) pwd=$CATALOG_PASSWORD ;;
    booking) pwd=$BOOKING_PASSWORD ;;
    payment) pwd=$PAYMENT_PASSWORD ;;
    worker) pwd=$WORKER_PASSWORD ;;
  esac
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -v svc="$svc" -v pwd="$pwd" <<'SQL'
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
CREATE ROLE :"svc" LOGIN PASSWORD :'pwd';
CREATE SCHEMA AUTHORIZATION :"svc";
ALTER ROLE :"svc" SET search_path TO :"svc";
SQL
done
