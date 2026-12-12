# INC-12 Incident Handoff Deliverables

## 1. Reproduction

- Ran `build_finance_reconciliation_report` against `artifacts/merchant_settlement_sample.jsonl` for `report_date="2026-11-20"` and `reporting_tz="Asia/Kuala_Lumpur"`:
  - Legacy code produced `MYR=30500` (double-counting `O-2001` retry `evt-903`, slicing `event_ts[:10]` in UTC instead of `+08:00`, and dropping `+750` `late_adjustment`), `SGD=9000` (dropping `-500` `late_adjustment`), and an invalid cross-currency `combined_net_minor=39500`.
  - Filtering to `merchant_ids=["M-007"]` raised `ZeroDivisionError` inside `transform.aggregate_by_currency` because `settled_minor == 0`.
- Captured all four failures in `test_service.py::test_regression_dedup_currency_isolation_cutoff_and_zero_denominator`, verified it fails on `broken_service/` and passes on the patched code.

## 2. Backfill Plan

- **Scope:** Recompute idempotent daily Finance settlement partitions for `2026-11-19`, `2026-11-20`, and `2026-11-21` using `reporting_tz="Asia/Kuala_Lumpur"` from immutable raw ledger logs.
- **Dry-Run Gate:** Write candidate backfill outputs to a staging partition first and verify `unexplained_residual_zero is True` (`unexplained_residual_minor == 0`) per currency (`MYR`, `SGD`), plus exact match against Finance's `2026-11-20` control totals (`MYR=14950`, `SGD=8500`) and `explain_finance_vs_product_diff` (`all_explained is True`).
- **Cutover & Rollback:** Atomically swap the 3 daily partitions after Finance Operations sign-off. Keep prior snapshots for 14 days so rollback is a single partition pointer restore with zero raw data mutation.

## 3. PR Summary

- **Root Cause:** (1) `ingest.py` allowed non-integer numeric coercions without rejecting floats; (2) `transform.py` sliced UTC dates ignoring `reporting_tz`, failed to deduplicate retried `settled` events by `(merchant_id, order_id, currency)`, dropped `late_adjustment` records, and divided by `settled_minor` without a zero guard; (3) `report.py` emitted a cross-currency `combined_net_minor` sum and skipped control-total residuals and boundary order attribution.
- **Minimal Patch:** Enforced strict integer minor units in `ingest.py`; implemented timezone-aware `Asia/Kuala_Lumpur (+08:00)` bucketing, order-level settled deduplication, signed late-adjustment inclusion, safe `None` rates, and control-total residuals in `transform.py`; removed `combined_net_minor` and implemented exact cutoff attribution in `report.py`.
- **Backward Compatibility:** Left `build_baseline_product_report` and `build_product_activity_summary` untouched so existing hourly Product adoption trackers remain green.

## 4. Response to Reviewer Change Request

- **(a) Zero-settled & empty filtered slices:** When a filtered merchant/date slice has zero settled orders (e.g., `M-007` with only cancelled orders), `safe_rate` returns `None` for `refund_rate` instead of raising `ZeroDivisionError`, while still reporting exact `gross_order_minor`, `cancelled_minor`, `settled_minor=0`, `net_settled_minor=0`, and `unexplained_residual_minor=0`. When a filter matches zero events, `by_currency` is `{}` and `unexplained_residual_zero` is `True`.
- **(b) Preventing MYR + SGD cross-currency summation:** Removed `combined_net_minor` from the report schema so all monetary integers exist exclusively inside `by_currency[iso_currency]`. Added automated assertions in `test_service.py` (and `verify.py`) verifying that no top-level cross-currency monetary sum key exists and that `MYR` and `SGD` totals are reconciled and asserted independently.
