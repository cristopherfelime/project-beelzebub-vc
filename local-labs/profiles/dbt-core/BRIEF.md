# Profile 02: dbt Core -- Models, Snapshots, and Late Incremental Updates

- **Profile ID:** `dbt-core` (Rollout Order: 2)
- **Lesson Links:** Chapters `1.3` (`ch-1-3`), `1.7` (`ch-1-7`)
- **Compose Project:** `beelzebub-lab-dbt-core`
- **Pinned Images:** `postgres:16.4-alpine`, `ghcr.io/dbt-labs/dbt-postgres:1.8.2` (`pull_policy: never`)
- **Loopback Port:** `127.0.0.1:15433` (warehouse `5432`)
- **Minimum Resources (Unmeasured Baseline):** `2 CPU`, `1536 MB RAM`, `2048 MB disk`
- **Offline Alternative:** `--mode offline-fixture` (pure-Python deterministic replay of staging dedupe, incremental `delete+insert`, timestamp SCD2 snapshots, and schema tests; see `exercises/sql-de` and `incidents/inc-02-sql-seqscan-scd2`)

## Architecture Sketch

```text
  labctl.py (local host)
       |
       +--> docker compose -p beelzebub-lab-dbt-core (isolated network: lab)
              |-- warehouse (postgres:16.4-alpine, 127.0.0.1:15433 -> 5432)
              |     |-- raw.orders_raw, raw.customers_raw
              |     |-- analytics.stg_orders, analytics.fct_orders
              |     +-- snapshots.snap_customers (SCD Type 2)
              +-- dbt (ghcr.io/dbt-labs/dbt-postgres:1.8.2, ./dbt:ro)
                    +-- runs `dbt build` (models + snapshots + schema tests)
```

## Deterministic Seed and Baseline

`seed` loads 500 synthetic orders (plus 15 duplicate raw rows) across 50 synthetic customers into `raw.orders_raw` and `raw.customers_raw`, then executes an initial `dbt build` establishing:
- `analytics.fct_orders`: 500 unique rows matching deduplicated source truth.
- `snapshots.snap_customers`: 50 current SCD Type 2 rows (1 version per customer).

## Controlled Failure (`fault`)

Injects three realistic upstream mutations without rebuilding downstream marts yet:
1. A late-arriving correction to `order_id = 42` (`amount_cents` increased by `+2500`, newer `updated_at`, older `order_date`).
2. A duplicate older emission for `order_id = 100` that must NOT overwrite the fresher row.
3. A tier upgrade for `customer_id = 7` (`standard` -> `enterprise`) with a newer `updated_at`.

Before recovery, `fct_orders` revenue drifts from source truth (`revenue_delta_cents != 0`) and `snap_customers` only tracks 1 version for `customer_id = 7`.

## Learner Task

Inspect `dbt/models/staging/stg_orders.sql`, `dbt/models/marts/fct_orders.sql`, and `dbt/snapshots/snap_customers.sql`, then run `dbt build` twice to verify:
1. Incremental `delete+insert` with a 3-day lookback captures the late-arriving order correction without duplicating rows.
2. Schema tests (`unique`, `not_null`) pass with zero errors.
3. `snap_customers` records exactly 2 SCD Type 2 versions for `customer_id = 7`.
4. A second consecutive `dbt build` is a stable no-op (identical row count, revenue total, and content checksum).

## Exact Commands

```bash
# 1. Check prerequisites, cached dbt adapter image, and loopback port
python3 local-labs/labctl.py check --profile dbt-core --offline

# 2. Full lifecycle (add --mode offline-fixture to run without Docker)
python3 local-labs/labctl.py up --profile dbt-core --offline
python3 local-labs/labctl.py seed --profile dbt-core
python3 local-labs/labctl.py fault --profile dbt-core
python3 local-labs/labctl.py verify --profile dbt-core --report /tmp/lab-dbt.json
python3 local-labs/labctl.py down --profile dbt-core --report /tmp/lab-dbt.json
```

## Expected Before / After Comparison

| Metric | Before (`fault`) | After (`verify` run 1 -> run 2) |
| --- | --- | --- |
| Revenue delta vs source truth (`cents`) | `-2500` (stale) | `0` -> `0` |
| `fct_orders` row count | `500` | `500` -> `500` |
| `snap_customers` versions for customer `7` | `1` | `2` -> `2` |
| Second-run checksum stable | n/a | `true` |

## Explanation and Scoped Teardown

Incremental models keyed strictly on `order_date > max(order_date)` silently miss late-arriving updates to historical orders. Filtering on `updated_at` with a bounded lookback plus `incremental_strategy='delete+insert'` and `unique_key='order_id'` keeps rebuilds bounded, reconciles late corrections, and guarantees idempotent re-runs.

`down` runs `docker compose -p beelzebub-lab-dbt-core down -v --remove-orphans` and removes only this profile's disposable run directory.
