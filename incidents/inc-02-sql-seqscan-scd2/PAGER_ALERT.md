# PagerDuty Alert: INC-02 (`Sev-1` / `Sev-2`)

```text
Incident ID   : PD-40914 / INC-02
Severity      : Sev-1 (Data Integrity) / Sev-2 (Query Latency SLO)
Triggered At  : 2026-11-23T23:40:00Z
Service       : warehouse-sync (Analytical Mart & Merchant Dimension)
Monitor       : Merchant Dashboard Latency p99 > 500ms & SCD Integrity Audit
```

## SLO Breach & Customer Impact

- **Query Latency SLO Breach:** Merchant daily order lookup p99 latency jumped from `~45ms` to `2,841ms` (SLO target `< 250ms`), saturating database read I/O.
- **Data Integrity Breach:** Downstream billing and merchant tier reporting jobs alerted on multiple active rows per merchant and overlapping validity windows in the merchant dimension table.

## Observed Symptoms

1. Daily per-merchant order queries take nearly 3 seconds even when returning only ~128 matching rows for a single merchant and day.
2. Backfill batches with multiple tier changes for the same merchant — or replayed historical batches — leave corrupted current-state flags and broken effective-date chains in `dim_merchant_scd2`.

## Environment & Architecture

- **Service:** `warehouse-sync` (`scd2_loader.py`), an offline SQLite/SQL analytical mart loader managing `orders` queries and `dim_merchant_scd2` slowly changing dimension updates.
- **Workspace Files (`work/`):**
  - `work/scd2_loader.py` — Schema initializer, daily merchant order query builder, and SCD Type 2 batch loader.
- **Available Telemetry (`artifacts/`):**
  - `artifacts/app.log` — Structured ETL and query telemetry capturing latency, rows scanned, and data-quality events.
  - `artifacts/explain_analyze.txt` — Captured query execution plans and dimension integrity audit output.
  - `artifacts/metrics.csv` — Time-series p99 latency, rows scanned, index hit ratio, and dimension anomaly counts.

## Getting Started & Verification

```bash
# 1. Initialize your isolated work/ copy (run once)
exercises/python/.venv/bin/python incidents/arena.py init inc-02-sql-seqscan-scd2

# 2. Inspect artifacts/ and patch incidents/inc-02-sql-seqscan-scd2/work/

# 3. Verify your fix against production invariants
exercises/python/.venv/bin/python incidents/arena.py verify inc-02-sql-seqscan-scd2 --target work
```
