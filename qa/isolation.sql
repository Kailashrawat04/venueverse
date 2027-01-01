\set ON_ERROR_STOP on
DO $test$
DECLARE
  service text;
  target text;
  resource record;
  roles constant text[] := ARRAY['gateway','booking','catalog','payment','worker'];
BEGIN
  FOREACH service IN ARRAY roles LOOP
    IF NOT has_schema_privilege(service,service,'USAGE') OR
       has_schema_privilege(service,service,'CREATE') OR
       has_schema_privilege(service,'public','CREATE') OR
       has_database_privilege(service,current_database(),'TEMP,CREATE') OR
       EXISTS (SELECT FROM pg_roles WHERE rolname=service AND (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)) OR
       EXISTS (SELECT FROM pg_auth_members WHERE member=service::regrole)
    THEN RAISE EXCEPTION 'Unsafe database privileges for %',service; END IF;
    FOREACH target IN ARRAY roles LOOP
      IF service<>target AND has_schema_privilege(service,target,'USAGE,CREATE')
      THEN RAISE EXCEPTION 'Unexpected access for % to %',service,target; END IF;
      FOR resource IN SELECT tablename,tableowner FROM pg_tables WHERE schemaname=target LOOP
        IF resource.tableowner<>'vv_'||target||'_owner' OR
           has_table_privilege(service,format('%I.%I',target,resource.tablename),'TRUNCATE,TRIGGER,REFERENCES') OR
           (service<>target AND has_any_column_privilege(service,format('%I.%I',target,resource.tablename),'SELECT,INSERT,UPDATE')) OR
           (resource.tablename<>'sessions' AND has_table_privilege(service,format('%I.%I',target,resource.tablename),'DELETE')) OR
           (resource.tablename='audit' AND has_any_column_privilege(service,format('%I.%I',target,resource.tablename),'SELECT,UPDATE'))
        THEN RAISE EXCEPTION 'Unexpected access to %.% for %',target,resource.tablename,service; END IF;
      END LOOP;
    END LOOP;
  END LOOP;
  IF has_table_privilege('vv_backup','gateway.sessions','SELECT')
     OR has_column_privilege('gateway','gateway.accounts','email','UPDATE')
     OR has_column_privilege('gateway','gateway.accounts','address_box','UPDATE')
     OR has_any_column_privilege('gateway','gateway.employees','INSERT,UPDATE')
     OR has_table_privilege('gateway','gateway.employees','DELETE')
     OR has_column_privilege('booking','booking.orders','actor','UPDATE')
     OR has_column_privilege('booking','booking.orders','amount','UPDATE')
     OR EXISTS (SELECT FROM gateway.accounts WHERE password_hash NOT LIKE '$argon2id$v=19$m=19456,t=2,p=1$%')
     OR EXISTS (SELECT FROM gateway.sessions WHERE sid !~ '^[a-f0-9]{64}$')
     OR EXISTS (SELECT FROM gateway.sessions s LEFT JOIN gateway.accounts a ON a.id=s.actor WHERE privilege='buyer' AND a.id IS NULL)
  THEN RAISE EXCEPTION 'Account, backup or order assertion failed'; END IF;
  RAISE NOTICE 'PASS 5 runtime roles, 20 cross-schema boundaries, account, order, backup and audit restrictions';
END $test$;
