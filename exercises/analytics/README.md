# Business Analytics & Revenue Reconciliation Katas (`exercises/analytics/`)

Standalone **100% offline**, pure Python 3.12 stdlib kata pack aligned with the synthetic merchant payments domain from `cap-01` (`M-001`..`M-008`, `MYR` and `SGD`).

## Included Katas & Public Contracts

All public `TypedDict` contracts (`LedgerEvent`, `CurrencyReconciliation`, `ReconciliationReport`, `CutoffCurrencyDelta`, `CutoffDivergenceReport`, `DashboardView`, `WaterfallStep`, `StakeholderBrief`), valid constants (`VALID_EVENT_TYPES`, `SUPPORTED_TIMEZONES`), and `sample_acceptance_ledger()` are declared directly in `starter/reconcile.py` so you can solve `.practice/reconcile.py` without peeking at `solutions/reconcile.py`.

1. **`safe_rate(numerator: int, denominator: int) -> float | None`** -- Zero-denominator safe rate/ratio computation (returns `None` when `denominator == 0`; rejects `bool`, `float`, or negative denominators).
2. **`reconcile_ledger(events, *, reporting_tz="Asia/Kuala_Lumpur", start_date=None, end_date=None, merchant_ids=None, currencies=None) -> ReconciliationReport`** -- Exact integer minor-unit merchant ledger reconciliation:
   - Never sums unlike currencies (`MYR`, `SGD`) into a single monetary total.
   - Deduplicates retried `"settled"` orders by `(merchant_id, order_id, currency)` (keeping the first occurrence in chronological/input order) and deduplicates identical `event_id` replays for refunds/adjustments.
   - Separates excluded `"cancelled"` orders, partial/full `"refund"` events, and signed `"late_adjustment"` corrections.
   - Produces a raw-to-report control-total waterfall per currency where `gross_order_minor - duplicate_minor - cancelled_minor == settled_minor`, `settled_minor - refund_minor + late_adjustment_minor == net_settled_minor`, and `unexplained_residual_minor == 0`.
   - Acceptance fixture (`sample_acceptance_ledger()`): MYR merchant with two settled orders (`10_000`, `5_000`), one duplicate (`5_000`), one partial refund (`2_000`), and one excluded cancellation (`3_500`) yields **`net_settled_minor == 13_000`**.
3. **`explain_cutoff_divergence(events, report_date, *, finance_tz="Asia/Kuala_Lumpur", product_tz="UTC") -> CutoffDivergenceReport`** -- Explains Finance (`+08:00`) vs Product (`UTC`) daily reporting divergence by attributing every minor unit of difference to local-midnight boundary events, proving `unexplained_diff_minor == 0` per currency.
4. **`build_dashboard_view(events, *, start_date=None, end_date=None, merchant_ids=None, currencies=None, reporting_tz="Asia/Kuala_Lumpur") -> DashboardView`** -- Offline dashboard projection with date/merchant/currency filters, per-currency KPI totals reconciling 1:1 with `reconcile_ledger`, daily trend, merchant breakdown, freshness timestamp, and clean empty-filter handling.
5. **`render_reconciliation_waterfall(recon: CurrencyReconciliation) -> list[WaterfallStep]`** -- Structured gross -> settled -> net waterfall breakdown for offline tables and visual inspection.
6. **`build_stakeholder_brief(divergence, *, incident_window, owner, affected_decisions, proposed_fix) -> StakeholderBrief`** -- Plain-language stakeholder handoff report capturing per-currency impact, reproducible boundary event IDs, affected decisions, and next owner.

## Offline Commands

Run reference solutions via pytest directly:

```bash
BEELZEBUB_TARGET=solutions exercises/python/.venv/bin/pytest -q exercises/analytics
```

Or drill in an isolated `.practice/` sandbox once wired into `exercises/kata.py`:

```bash
BEELZEBUB_TARGET=practice exercises/python/.venv/bin/pytest -q exercises/analytics
```
