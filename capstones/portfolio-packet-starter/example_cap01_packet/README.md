# Synthetic Example: cap-01 Lakehouse Reviewer Packet

> **Label:** Synthetic local fixture example (`execution_mode: offline-fixture`). Replace with your own verified capstone workspace outputs and measurements.

## Quick Local Reproduction (< 2 min)
```bash
python3 capstones/tools/portfolio_packet.py generate-dataset --project cap-01 --preset small --seed 202602 --out /tmp/cap01-repro
python3 capstones/tools/verify_capstone.py --capstone cap-01 --repo . --json > VERIFY_REPORT.json
```

## Architecture & Control Totals
- Bronze raw append -> Silver deduplicated integer-minor-unit ledger -> Gold SCD2 + daily partitioned merchant summary.
- Restated `2026-05-01` MYR partition: gross `23,500` - duplicates `5,000` - cancelled `3,500` = settled `15,000`; minus partial refund `2,000` = net `13,000` minor units (`MYR 130.00`). Unexplained residual = `0`.
- Limitations: Measured locally on synthetic DuckDB/SQLite fixture data (`small` preset, 1,200 rows); not a cloud warehouse throughput claim.
