\set ON_ERROR_STOP on
-- Run only as the database administrator. Selection is by the full passkey device UUID.
BEGIN;
SET LOCAL search_path=gateway,pg_catalog;
SELECT k.owner_id AS person,k.credential AS approved FROM passkeys k JOIN accounts a ON a.id=k.owner_id
 WHERE k.device=:'device'::uuid AND NOT k.disabled AND a.verified FOR SHARE \gset
INSERT INTO employees(owner_id,credential,privilege,assignment)
VALUES (:'person',:'approved',:'privilege',NULLIF(:'assignment',''))
ON CONFLICT (owner_id) DO UPDATE SET credential=excluded.credential,privilege=excluded.privilege,assignment=excluded.assignment;
DELETE FROM sessions WHERE actor=:'person';
INSERT INTO audit(actor,operation,outcome,trace) VALUES (:'person','staff-provision-'||:'privilege',200,gen_random_uuid()::text);
COMMIT;
