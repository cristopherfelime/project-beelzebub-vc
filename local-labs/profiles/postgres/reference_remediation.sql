-- Reference remediation for the postgres local lab (PostgreSQL 16 dialect).
-- verify applies this file unless you pass --remediation none or your own file.
-- The offline fixture translates the same statements onto its SQLite replay.

-- 1. End the stranded session that still holds ACCESS SHARE on lab.orders.
SELECT 'terminated_blockers=' || count(pg_terminate_backend(pid))
FROM pg_stat_activity
WHERE application_name = 'lab_blocker' AND pid <> pg_backend_pid();

-- 2. Retry the migration with a bounded lock wait (never queue forever).
SET lock_timeout = '3s';
ALTER TABLE lab.orders ADD COLUMN IF NOT EXISTS discount_cents integer NOT NULL DEFAULT 0;
RESET lock_timeout;

-- 3. Index the report predicate: equality column first, then the range column.
CREATE INDEX IF NOT EXISTS orders_region_created_idx ON lab.orders (region, created_at) INCLUDE (amount_cents);
ANALYZE lab.orders;
