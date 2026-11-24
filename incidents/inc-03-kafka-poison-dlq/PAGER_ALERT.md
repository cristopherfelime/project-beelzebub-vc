# PagerDuty Alert: INC-03 (`Sev-1`)

```text
Incident ID   : PD-40942 / INC-03
Severity      : Sev-1 (Critical Payments Pipeline Halt)
Triggered At  : 2026-11-23T23:36:00Z
Service       : payments-ledger-consumer
Monitor       : Kafka Partition 3 Lag Surge & Financial Ledger Audit
```

## SLO Breach & Customer Impact

- **Consumer Freshness SLO Breach:** Partition `3` on topic `payments.ledger` stopped advancing past offset `1041`, driving consumer lag past `4,100` messages while crash restarts reached `12` in 3 minutes.
- **Financial Accuracy Breach:** Ledger reconciliation reported sub-cent rounding discrepancies on multi-item accounts, and customer support reported already-settled orders reverting to `PENDING`.

## Observed Symptoms

1. A single bad message in a batch crashes consumer processing before any offset progression occurs, putting the consumer into a continuous crash-restart loop.
2. Account balance totals for fractional USD amounts (`0.10 + 0.20`) fail exact cent-level equality assertions.
3. Replayed historical Kafka events overwrite newer terminal order states with older states and inflate account balances.

## Environment & Architecture

- **Service:** `payments-ledger-consumer` (`consumer.py`), a Python batch consumer reading payment settlement records, maintaining per-order state and per-account balances, and tracking `last_committed_offset` and `dlq`.
- **Workspace Files (`work/`):**
  - `work/consumer.py` — `LedgerConsumer` implementation (`consume_batch`, `get_balance`, `get_balance_cents`).
- **Available Telemetry (`artifacts/`):**
  - `artifacts/app.log` — Structured consumer logs interleaved with crash traces, reconciliation warnings, and order-state logs.
  - `artifacts/consumer_lag.csv` — Time-series committed offset, high watermark, consumer lag, dead-letter counts, and crash counters.

## Getting Started & Verification

```bash
# 1. Initialize your isolated work/ copy (run once)
exercises/python/.venv/bin/python incidents/arena.py init inc-03-kafka-poison-dlq

# 2. Inspect artifacts/ and patch incidents/inc-03-kafka-poison-dlq/work/

# 3. Verify your fix against production invariants
exercises/python/.venv/bin/python incidents/arena.py verify inc-03-kafka-poison-dlq --target work
```
