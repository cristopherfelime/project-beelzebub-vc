# INC-09 Progressive Triage Hints

Use these only if you get stuck while investigating `artifacts/` and patching `work/`.

<details>
<summary>Hint 1: Symptom Triage (What to inspect in artifacts/)</summary>

1. Read `artifacts/pg_locks_dump.txt`: examine the two lock graphs shown in `pg_stat_activity` and `pg_locks` (the `40P01` pair between PIDs `4821`/`4829`, and the blocked DDL PID `5102` queuing application workers).
2. Scan `artifacts/app.log` for error/warn entries showing transfer direction pairs and DDL lock durations.
3. Inspect `AccountLedger.transfer` and `get_migration_sql` in `work/ledger_migrator.py`.

</details>

<details>
<summary>Hint 2: Root Cause Isolation</summary>

1. **AB/BA Lock-Order Inversion:** `AccountLedger.transfer` acquires the lock for `from_account` first and `to_account` second. When Thread 1 transfers `A -> B` and Thread 2 transfers `B -> A` concurrently, Thread 1 holds `A` waiting for `B` while Thread 2 holds `B` waiting for `A`, creating a deterministic circular deadlock.
2. **Blocking DDL & Unbounded Lock Wait:** `get_migration_sql()` runs `CREATE INDEX` without `CONCURRENTLY` (taking a `SHARE` lock that blocks all concurrent writes on `ledger_entries`) and issues DDL with no bounded `SET lock_timeout`, so waiting for one slow analytics query queues every subsequent `INSERT`/`SELECT` behind the pending `ACCESS EXCLUSIVE` lock.

</details>

<details>
<summary>Hint 3: Fix & Verification Checklist</summary>

1. **`AccountLedger.transfer` (`work/ledger_migrator.py`):**
   - Acquire per-account locks in a strict canonical order (e.g. `first_id, second_id = sorted((from_account, to_account))`), handling `from_account == to_account` cleanly with a single lock.
   - Always release acquired locks in `finally` (in reverse order), and keep SQLite debit/credit updates atomic inside a transaction.
2. **`get_migration_sql()` (`work/ledger_migrator.py`):**
   - Set a bounded lock timeout (`SET lock_timeout = '2s';`, <= 5000ms) before DDL statements so migrations fail fast instead of forming a lock queue.
   - Use `CREATE INDEX CONCURRENTLY IF NOT EXISTS ...` outside any `BEGIN ... COMMIT` transaction block so index builds never block production writes.
3. Run:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-09-db-deadlock-migration-lock/verify.py --target work
   ```

</details>
