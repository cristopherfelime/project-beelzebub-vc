# INC-12 Reference Diagnosis (Hidden Inside `reference_fix/` Only)

1. **Duplicate Settled Retries (`transform.py`):** Upstream payment gateway retries emit a second `"settled"` event with a new `event_id` (`evt-903`) for the same `(merchant_id, order_id, currency)` (`O-2001`). Deduplicating only on `event_id` in `ingest.py` double-counted `12,500` sen in `MYR`.
2. **UTC Date Slice Ignoring `Asia/Kuala_Lumpur (+08:00)` (`transform.py`):** `assign_business_date` sliced `event_ts[:10]`, placing `O-2000` (`2026-11-19T17:15:00Z` = `2026-11-20T01:15:00+08:00`) on `2026-11-19` and `O-2002` (`2026-11-20T16:30:00Z` = `2026-11-21T00:30:00+08:00`) on `2026-11-20`, creating an unexplained `-3,800` sen gap against Finance close.
3. **Dropped Late Adjustments (`transform.py`):** `"late_adjustment"` events (`+750` MYR on `O-1999`, `-500` SGD on `O-3001`) fell through the `if/elif` chain and were silently discarded.
4. **Zero-Denominator Crash (`transform.py`):** Computing `refund / settled` crashed with `ZeroDivisionError` on cancelled-only merchant slice `M-007`.
5. **Cross-Currency Summation & Missing Control Totals (`report.py`):** `build_finance_reconciliation_report` summed `MYR + SGD` into `combined_net_minor` and omitted raw-to-report residual checks (`unexplained_residual_minor == 0`) and boundary attribution in `explain_finance_vs_product_diff`.
6. **Non-Strict Numeric Coercion (`ingest.py`):** Calling `int(raw["amount_minor"])` silently truncated floats instead of rejecting non-integer minor units with `TypeError`.
