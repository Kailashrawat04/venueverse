\set ON_ERROR_STOP on
BEGIN;
DELETE FROM gateway.employees WHERE owner_id=:'actor';
DELETE FROM gateway.sessions WHERE actor=:'actor';
INSERT INTO gateway.audit(actor,operation,outcome,trace) VALUES (:'actor','staff-unassigned',200,gen_random_uuid()::text);
COMMIT;
