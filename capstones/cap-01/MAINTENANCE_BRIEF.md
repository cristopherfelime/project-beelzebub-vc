# Capstone 01 — Post-Submission Maintenance Brief (Lakehouse Lifecycle)

- **Flagship Role:** Data Engineering (`cap-01` -> feeds `cap-07`)
- **Estimated Maintenance Time:** 2–3 hours after v1 verified pass
- **Prerequisites:** Verified `cap-01` baseline (`VERIFY_REPORT.json` + reviewed `GRADE_REPORT.json`), `ch-1-2`, `ch-1-3`, `ch-1-7`

## Release v2 Surprise Change Request

> **Trigger:** A high-volume merchant retroactively changes commission tiers effective 3 days ago, AND Finance restates one historical settlement day after discovering duplicate gateway replays and a late partial refund.

### Required Engineering Changes
1. **Scoped Partition Restatement:** Rebuild ONLY the affected date partitions without double-counting unchanged partitions or creating overlapping `[valid_from, valid_to)` SCD2 windows.
2. **Regression Test (Old Fails -> New Passes):** Add a deterministic test against the v2 seed (`--seed 202602`) proving baseline v1 either duplicates current flags or misstates restated control totals, while v2 produces exact integer minor-unit totals with zero unexplained residual.
3. **Measured Comparison & Business Summary:**
   - Control totals before and after restatement (per currency, never summing unlike currencies)
   - SCD2 row history count & exactly-one-active-row invariant
   - Partitions scanned vs total partitions (pruning ratio)
   - Elapsed runtime across >= 3 local runs (`small` and `stress` presets) with variation and machine specs
   - Plain-language 1-paragraph Finance summary explaining what changed and why output intentionally changed for the restated date.

## Reproducible Local Commands

```bash
python3 capstones/tools/portfolio_packet.py generate-dataset --project cap-01 --preset small --seed 202602 --out /tmp/cap01-v2-data
python3 capstones/tools/portfolio_packet.py benchmark --project cap-01 --preset small --runs 3 --out /tmp/cap01-bench.json
python3 capstones/tools/portfolio_packet.py build-packet --project cap-01 --workspace /tmp/beelzebub-cap-01 --out-dir /tmp/cap01-packet
```
