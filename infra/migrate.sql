\set ON_ERROR_STOP on
\getenv backup_password BACKUP_PASSWORD
-- Run as the database administrator, only in VenueVerse's dedicated database.
BEGIN;
SET LOCAL lock_timeout = '15s';
SELECT pg_advisory_xact_lock(744248087);
SET LOCAL search_path = pg_catalog;
SET LOCAL password_encryption = 'scram-sha-256';
REVOKE ALL ON DATABASE :"DBNAME" FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM PUBLIC;

DO $guard$
DECLARE
  svc text;
  owner_name text;
  item record;
  clients constant text[] := ARRAY['gateway','catalog','booking','payment','worker'];
BEGIN
  IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='vv_backup') THEN
    CREATE ROLE vv_backup LOGIN;
  END IF;
  FOREACH svc IN ARRAY clients || ARRAY['vv_backup'] LOOP
    EXECUTE format('ALTER ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS', svc);
    IF EXISTS (SELECT FROM pg_auth_members WHERE member=svc::regrole) THEN
      RAISE EXCEPTION 'Unexpected role membership for %', svc;
    END IF;
    EXECUTE format('REVOKE ALL ON DATABASE %I FROM %I', current_database(),svc);
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO %I', current_database(),svc);
    EXECUTE format('ALTER ROLE %I SET search_path TO %I',svc,svc);
    EXECUTE format('REVOKE ALL ON SCHEMA public FROM %I',svc);
  END LOOP;
  FOREACH svc IN ARRAY clients LOOP
    owner_name := 'vv_' || svc || '_owner';
    IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname=owner_name) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN',owner_name);
    END IF;
    EXECUTE format('ALTER SCHEMA %I OWNER TO %I', svc, owner_name);
    -- Transfer existing 2.3 tables without copying, dropping or truncating rows.
    FOR item IN SELECT tablename FROM pg_tables WHERE schemaname=svc AND tableowner<>owner_name LOOP
      EXECUTE format('ALTER TABLE %I.%I OWNER TO %I',svc,item.tablename,owner_name);
    END LOOP;
    EXECUTE format('REVOKE ALL ON SCHEMA %I FROM PUBLIC,gateway,catalog,booking,payment,worker,vv_backup',svc);
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM PUBLIC,gateway,catalog,booking,payment,worker,vv_backup',svc);
    EXECUTE format('GRANT USAGE ON SCHEMA %I TO %I,vv_backup', svc,svc);
  END LOOP;
END $guard$;
ALTER ROLE vv_backup PASSWORD :'backup_password';

SET LOCAL ROLE vv_gateway_owner;
SET LOCAL search_path = gateway;
\ir ../backend/src/main/resources/migrations/gateway.sql
-- 2.3 anonymous buyers had no credentials. Never link those sessions to new users.
DELETE FROM sessions WHERE length(sid)<>64 OR (privilege='buyer' AND NOT EXISTS(SELECT FROM accounts WHERE id=actor));
GRANT SELECT,INSERT,UPDATE(password_hash,verified,avatar) ON accounts TO gateway;
GRANT SELECT,INSERT,DELETE ON sessions TO gateway;
GRANT INSERT ON audit TO gateway;
GRANT SELECT,INSERT,UPDATE(counter,disabled) ON passkeys TO gateway;
GRANT SELECT ON employees TO gateway;
GRANT SELECT,UPDATE(lockdown) ON controls TO gateway;
GRANT SELECT ON accounts,passkeys,employees,controls,audit TO vv_backup;
RESET ROLE;

SET LOCAL ROLE vv_catalog_owner;
SET LOCAL search_path = catalog;
\ir ../backend/src/main/resources/migrations/catalog.sql
GRANT SELECT,INSERT,UPDATE(ready) ON shows TO catalog;
GRANT INSERT ON audit TO catalog;
GRANT SELECT ON ALL TABLES IN SCHEMA catalog TO vv_backup;
RESET ROLE;

SET LOCAL ROLE vv_booking_owner;
SET LOCAL search_path = booking;
\ir ../backend/src/main/resources/migrations/booking.sql
GRANT SELECT,INSERT ON shows,orders,inventory,tickets,outbox,inbox TO booking;
GRANT UPDATE(version,cancelled) ON shows TO booking;
GRANT UPDATE(retry_key,mode,status,review) ON orders TO booking;
GRANT UPDATE(owner_id,blocked) ON inventory TO booking;
GRANT UPDATE(code,revoked,used_at) ON tickets TO booking;
GRANT UPDATE(sent,tries,due) ON outbox TO booking;
GRANT INSERT ON audit TO booking;
GRANT SELECT ON ALL TABLES IN SCHEMA booking TO vv_backup;
RESET ROLE;

SET LOCAL ROLE vv_payment_owner;
SET LOCAL search_path = payment;
\ir ../backend/src/main/resources/migrations/payment.sql
GRANT SELECT ON sales_daily TO payment;
GRANT SELECT,INSERT ON attempts,receipts,refunds,outbox TO payment;
GRANT UPDATE(status,due,checkout_id,checkout_url,provider_intent,returning_funds,refund_id) ON attempts TO payment;
GRANT UPDATE(sent,tries,due) ON outbox TO payment;
GRANT SELECT ON ALL TABLES IN SCHEMA payment TO vv_backup;
RESET ROLE;

SET LOCAL ROLE vv_worker_owner;
SET LOCAL search_path = worker;
\ir ../backend/src/main/resources/migrations/worker.sql
GRANT SELECT,INSERT ON notifications,deliveries TO worker;
GRANT UPDATE(sent_at) ON notifications TO worker;
GRANT SELECT ON ALL TABLES IN SCHEMA worker TO vv_backup;
RESET ROLE;
COMMIT;
