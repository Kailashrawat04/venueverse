#!/bin/sh
set -eu
# Bootstrap runs only on an empty cluster. Read passwords from the process environment.
for svc in gateway catalog booking payment worker; do
  case $svc in
    gateway) export SERVICE_PASSWORD=$GATEWAY_PASSWORD ;;
    catalog) export SERVICE_PASSWORD=$CATALOG_PASSWORD ;;
    booking) export SERVICE_PASSWORD=$BOOKING_PASSWORD ;;
    payment) export SERVICE_PASSWORD=$PAYMENT_PASSWORD ;;
    worker) export SERVICE_PASSWORD=$WORKER_PASSWORD ;;
  esac
  psql -X -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -v svc="$svc" <<'SQL'
\getenv service_password SERVICE_PASSWORD
SET password_encryption='scram-sha-256';
REVOKE ALL ON SCHEMA public FROM PUBLIC;
CREATE ROLE :"svc" LOGIN PASSWORD :'service_password';
CREATE SCHEMA :"svc";
SQL
done
unset SERVICE_PASSWORD
