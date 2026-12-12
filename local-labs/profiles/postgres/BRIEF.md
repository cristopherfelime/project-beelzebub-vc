# Profile 01: PostgreSQL -- Slow Report and Blocked Migration

- **Profile ID:** `postgres` (Rollout Order: 1)
- **Lesson Links:** Chapters `0.3` (`ch-0-3`), `2.6` (`ch-2-6`)
- **Compose Project:** `beelzebub-lab-postgres`
- **Pinned Image:** `postgres:16.4-alpine` (`pull_policy: never`)
- **Loopback Port:** `127.0.0.1:15432` (container `5432`)
- **Minimum Resources (Unmeasured Baseline):** `1 CPU`, `512 MB RAM`, `1024 MB disk`
- **Offline Alternative:** `--mode offline-fixture` (stdlib `sqlite3` with `EXPLAIN QUERY PLAN` + lock-contention replay; see `incidents/inc-02-sql-seqscan-scd2` and `incidents/inc-09-db-deadlock-migration-lock`)

## Architecture Sketch

```text
  labctl.py (local host)
       |
       +--> docker compose -p beelzebub-lab-postgres (isolated network: lab)
              |
              +--> postgres:16.4-alpine (127.0.0.1:15432 -> 5432)
                    |-- schema: lab.orders (200,000 deterministic rows)
                    |-- volume: pg-data (project-scoped, disposable)
                    +-- sessions: report query + lab_blocker (ACCESS SHARE)
```

## Deterministic Seed and Baseline

`seed` populates `lab.orders` with 200,000 deterministic rows using a pure arithmetic function of row index `i` across 5 regions (`amer`, `emea`, `apac`, `latam`, `anz`). The monthly APAC report (`region = 'apac'` and `created_at` in October 2026) always yields the exact same order count and `amount_cents` sum across PostgreSQL, SQLite, and Python.

## Controlled Failure (`fault`)

1. Drops the composite index and `discount_cents` column so the report falls back to a full sequential scan over all 200,000 rows (`rows_examined = 200000`).
2. Opens a detached session (`application_name = lab_blocker`) holding an `ACCESS SHARE` lock inside an open transaction.
3. Attempts `ALTER TABLE lab.orders ADD COLUMN discount_cents ...` with `lock_timeout = '1500ms'`, proving the `ACCESS EXCLUSIVE` DDL lock times out (`migration_blocked = 1`, `stranded_sessions = 1`).

## Learner Task

Inspect `pg_stat_activity`, `pg_locks`, and `EXPLAIN (ANALYZE, BUFFERS)`, then supply a SQL remediation file (or validate against `reference_remediation.sql`) that:
1. Terminates the stranded `lab_blocker` session cleanly.
2. Retries the `ALTER TABLE` migration under a bounded `lock_timeout`.
3. Adds composite covering index `orders_region_created_idx (region, created_at) INCLUDE (amount_cents)` and runs `ANALYZE lab.orders`.

## Exact Commands

```bash
# 1. Check prerequisites, spec safety, and port collisions (never pulls)
python3 local-labs/labctl.py check --profile postgres --offline

# 2. Full lifecycle (add --mode offline-fixture to run without Docker)
python3 local-labs/labctl.py up --profile postgres --offline
python3 local-labs/labctl.py seed --profile postgres
python3 local-labs/labctl.py fault --profile postgres
python3 local-labs/labctl.py verify --profile postgres --remediation reference --report /tmp/lab-postgres.json
python3 local-labs/labctl.py down --profile postgres --report /tmp/lab-postgres.json
```

## Expected Before / After Comparison

| Metric | Before (`fault`) | After (`verify`) |
| --- | --- | --- |
| Plan node | `Seq Scan` | `Index Only Scan` / `Index Scan` / `Index Search` |
| Rows examined | `200000` | `< 5000` (APAC October slice only) |
| Migration `discount_cents` | Blocked (`0`) | Applied (`1`) |
| Stranded `lab_*` sessions | `1` | `0` |

## Explanation and Scoped Teardown

Adding a composite index with the equality predicate (`region`) first and range predicate (`created_at`) second lets the planner skip non-matching regions and dates. Always pair DDL migrations with a bounded `lock_timeout` and terminate or drain idle-in-transaction blockers before retrying so waiting `ACCESS EXCLUSIVE` requests never queue behind readers and stall production traffic.

`down` runs `docker compose -p beelzebub-lab-postgres down -v --remove-orphans` and deletes only the disposable state directory for `postgres`.
