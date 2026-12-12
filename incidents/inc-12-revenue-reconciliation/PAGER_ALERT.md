# PagerDuty & Finance Escalation: INC-12 (`Sev-2`)

```text
Incident ID   : FIN-2026-1121 / INC-12
Severity      : Sev-2 (Daily Finance Close Blocked)
Triggered At  : 2026-11-21T01:40:00Z (09:40 MYT)
Service       : merchant-revenue-recon (inherited batch reporting service)
Reporter      : Finance Operations & Merchant Payouts Lead
```

## Ambiguous Discrepancy Summary

Finance Operations blocked the `2026-11-20` MYR and SGD merchant payout close after discovering three mismatches between the executive revenue summary, the Product Analytics dashboard, and the bank settlement ledger:

1. **Numbers Do Not Match Across Teams:** Product's daily summary for `2026-11-20` shows materially different MYR totals than Finance's manual settlement sheet for the same calendar date, even though both teams point at the same raw payment event feed.
2. **Suspicious Combined Total & Missing Adjustments:** The automated Finance report prints a single combined monetary headline number across Malaysia (`MYR`) and Singapore (`SGD`) merchants, overstates settled volume compared to unique orders, and appears to ignore post-settlement adjustment entries.
3. **Edge-Case Crash on Quiet Merchants:** When Finance filtered the reconciliation job down to a newly onboarded merchant slice with zero settled orders (only cancellations), the job crashed mid-run instead of returning a clean reconciliation row.

Meanwhile, the inherited service's existing unit test suite (`test_service.py`) is completely green, and Product insists their baseline activity summary must not change.

## Environment & Architecture

- **Service:** `merchant-revenue-recon`, a 3-module Python 3.12 stdlib batch pipeline:
  - `work/ingest.py` — Loads and normalizes raw merchant payment events.
  - `work/transform.py` — Assigns business dates, classifies events, and aggregates per-currency ledgers.
  - `work/report.py` — Emits the Finance reconciliation report, the baseline Product activity report, and cutoff comparison diagnostics.
  - `work/test_service.py` — Existing unit test suite (passing baseline; add your regression tests here).
  - `work/DELIVERABLES.md` — Required incident handoff template (reproduction, backfill plan, PR summary, reviewer response).
- **Available Evidence (`artifacts/`):**
  - `artifacts/finance_vs_product_ticket.txt` — Original escalation thread and PR reviewer follow-up question.
  - `artifacts/reconciliation_diff.csv` — Side-by-side Finance vs Product daily figures for `2026-11-19`..`2026-11-21`.
  - `artifacts/merchant_settlement_sample.jsonl` — Raw merchant payment event export for the incident window.
  - `artifacts/app.log` — Batch worker execution log across three overnight runs.

## Getting Started & Verification

```bash
exercises/python/.venv/bin/python incidents/arena.py init inc-12-revenue-reconciliation
exercises/python/.venv/bin/pytest -q incidents/inc-12-revenue-reconciliation/work/test_service.py
exercises/python/.venv/bin/python incidents/inc-12-revenue-reconciliation/verify.py --target work
```
