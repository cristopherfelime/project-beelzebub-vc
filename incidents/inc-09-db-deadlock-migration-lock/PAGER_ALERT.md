# PagerDuty Alert: INC-09 (`Sev-1`)

```text
Incident ID   : PD-41180 / INC-09
Severity      : Sev-1 (Ledger Transfer Failures & Database Pool Exhaustion)
Triggered At  : 2026-11-24T00:45:00Z
Service       : ledger-service (Account Transfers & Schema Migration Runner)
Monitor       : Payment Transfer Error Rate & PostgreSQL Active Lock Waiters
```

## SLO Breach & Customer Impact

- **Transfer Availability Breach:** Concurrent bidirectional wallet-to-wallet transfers between active merchant accounts fail intermittently with database deadlock errors (`SQLSTATE 40P01`) during peak settlement windows.
- **Total Service Stall:** A schema rollout against `ledger_entries` stalled live application reads and writes across all API workers for several minutes, exhausting connection pools and returning `504 Gateway Timeout` to checkout clients.

## Observed Symptoms

1. Simultaneous transfers in opposite directions (`A -> B` and `B -> A`) fail under concurrency even when both accounts have sufficient balances.
2. During schema migration execution, a single long-running reporting query blocks DDL acquisition while the pending DDL queues all subsequent application queries behind it, causing cluster-wide request timeouts.

## Environment & Architecture

- **Service:** `ledger-service` (`ledger_migrator.py`), an offline Python + SQLite concurrent ledger simulation (`AccountLedger`) bundled with the service's PostgreSQL migration SQL generator (`get_migration_sql`).
- **Workspace Files (`work/`):**
  - `work/ledger_migrator.py` — `DeadlockError`, `AccountLedger`, and `get_migration_sql()`.
- **Available Telemetry (`artifacts/`):**
  - `artifacts/app.log` — Transfer service concurrency logs, lock-wait alerts, and migration rollout logs.
  - `artifacts/pg_locks_dump.txt` — Snapshot of `pg_stat_activity` and `pg_locks` captured during both incidents.

## Getting Started & Verification

```bash
# 1. Initialize your isolated work/ copy (run once)
exercises/python/.venv/bin/python incidents/arena.py init inc-09-db-deadlock-migration-lock

# 2. Inspect artifacts/ and patch incidents/inc-09-db-deadlock-migration-lock/work/

# 3. Verify your fix against production invariants
exercises/python/.venv/bin/python incidents/arena.py verify inc-09-db-deadlock-migration-lock --target work
```
