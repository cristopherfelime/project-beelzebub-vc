# INC-12 Progressive Triage Hints

Use these only if you get stuck while investigating `artifacts/` and patching `work/`.

<details>
<summary>Hint 1: Symptom Triage (What to inspect in artifacts/)</summary>

1. Read `artifacts/finance_vs_product_ticket.txt` and `artifacts/reconciliation_diff.csv` to identify the exact disputed date (`2026-11-20`) and the currencies involved (`MYR` and `SGD`).
2. Inspect `artifacts/merchant_settlement_sample.jsonl` for:
   - Two `settled` events sharing the same `order_id` (`O-1002` / `O-2001`) with different `event_id` values.
   - Events arriving between `16:00:00Z` and `23:59:59Z` (which cross midnight in `Asia/Kuala_Lumpur`, `UTC+08:00`).
   - `late_adjustment` rows and `cancelled`-only slices.
3. Search `artifacts/app.log` for `retry_delivery`, `ZeroDivisionError`, `combined_net_minor`, and `utc_slice_fallback`.

</details>

<details>
<summary>Hint 2: Root Cause Isolation across the 3 Modules</summary>

1. **`work/ingest.py`:** `normalize_events` deduplicates only by `event_id` and coerces `amount_minor` carelessly instead of validating strict integer minor units and preserving upstream retry records for transparent duplicate accounting.
2. **`work/transform.py`:**
   - `assign_business_date` slices the raw UTC date string (`event_ts[:10]`) instead of converting timezone-aware timestamps into the requested `reporting_tz` (`Asia/Kuala_Lumpur` = `UTC+08:00`, `UTC` = `UTC+00:00`).
   - `aggregate_by_currency` fails to deduplicate repeated `"settled"` events by `(merchant_id, order_id, currency)`, ignores `"late_adjustment"` records when computing `net_settled_minor`, and divides `refund_minor / settled_minor` without checking for `settled_minor == 0`.
3. **`work/report.py`:**
   - `build_finance_reconciliation_report` sums `MYR` and `SGD` into a single `"combined_net_minor"` key and omits raw-to-report control-total residuals (`unexplained_residual_minor` / `unexplained_residual_zero`).
   - `explain_finance_vs_product_diff` does not compare `Asia/Kuala_Lumpur` vs `UTC` slices or list the exact boundary `order_id`s explaining the delta.

</details>

<details>
<summary>Hint 3: Patch, Regression Test & Deliverables Checklist</summary>

1. **Preserve Baseline:** Leave `build_baseline_product_report` and `build_product_activity_summary` returning exact baseline counts so existing Product reports stay green.
2. **Integer Minor Units & Waterfall:** In `transform.py` and `report.py`, enforce strict `int` (reject `bool`/`float`), isolate every monetary metric strictly under `by_currency[currency]` (remove `"combined_net_minor"` completely), track `gross_order_minor`, `duplicate_minor`, `cancelled_minor`, `settled_minor`, `refund_minor`, `late_adjustment_minor`, `net_settled_minor`, and prove `unexplained_residual_minor == 0`.
3. **Safe Rates & Cutoff Attribution:** Return `None` for `refund_rate` and `cancellation_rate` when the denominator is `0`. Convert timestamps cleanly into `Asia/Kuala_Lumpur (+08:00)` vs `UTC` inside `assign_business_date` and attribute every boundary `order_id` inside `explain_finance_vs_product_diff`.
4. **Regression Test & Deliverables:** Add regression tests in `work/test_service.py` (which fail on `broken_service/` and pass on `work/`) and complete all four sections in `work/DELIVERABLES.md` (removing all `TODO` markers).
5. Run:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-12-revenue-reconciliation/verify.py --target work
   ```

</details>
