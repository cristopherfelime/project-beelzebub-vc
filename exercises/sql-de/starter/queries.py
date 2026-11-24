from __future__ import annotations

"""Starter stubs for the 25 SQLite 3.53.1 SQL & Data Engineering katas.

Replace each TODO stub with a production-grade SQL query matching the docstring contract.
"""

Q01_TOP2_ORDERS_PER_MERCHANT = "SELECT 'TODO'"
"""Return top-2 highest-value paid deduplicated orders per merchant using DENSE_RANK().
Columns: merchant_id, order_id, amount_cents, value_rank
Order: merchant_id ASC, value_rank ASC, order_id ASC
"""

Q02_DEDUP_CDC_ORDERS = "SELECT 'TODO'"
"""Deduplicate out-of-order CDC orders keeping strictly the highest version per order_id.
Columns: order_id, version, merchant_id, user_id, status, amount_cents, created_at
Order: order_id ASC
"""

Q03_ROLLING_7D_REVENUE = "SELECT 'TODO'"
"""Compute daily paid revenue and 7-calendar-day rolling sum per merchant.
Columns: merchant_id, order_day, daily_cents, rolling_7d_cents
Order: merchant_id ASC, order_day ASC
"""

Q04_MOM_REVENUE_GROWTH = "SELECT 'TODO'"
"""Compute monthly paid revenue, prior month revenue (LAG), and MoM growth % with safe zero-division.
Columns: merchant_id, order_month, monthly_cents, prev_month_cents, mom_growth_pct
Order: merchant_id ASC, order_month ASC
"""

Q05_GAPS_AND_ISLANDS_STREAKS = "SELECT 'TODO'"
"""Detect consecutive active paid-order day streaks per merchant via gaps-and-islands.
Columns: merchant_id, streak_start, streak_end, streak_days
Order: merchant_id ASC, streak_start ASC
"""

Q06_RETENTION_COHORTS = "SELECT 'TODO'"
"""Compute monthly user signup cohorts and Month-0, Month-1, Month-2 retention counts and %.
Columns: cohort_month, cohort_size, m0_users, m1_users, m2_users, m0_pct, m1_pct, m2_pct
Order: cohort_month ASC
"""

Q07_USER_SESSIONIZATION_30M = "SELECT 'TODO'"
"""Sessionize user_events with a 30-minute (> 1800s) inactivity timeout using LAG() + SUM().
Columns: event_id, user_id, event_ts, session_id
Order: user_id ASC, event_ts ASC, event_id ASC
"""

Q08_CONVERSION_FUNNEL = "SELECT 'TODO'"
"""Compute strict chronological user conversion funnel (view_ts <= cart_ts <= checkout_ts <= purchase_ts).
Out-of-order steps or skipped prior stages MUST NOT count toward later stages.
Columns: stage, stage_users, pct_of_top_funnel
Order: stage_order ASC (view=1, add_to_cart=2, checkout=3, purchase=4)
"""

Q09_PARETO_REVENUE_SHARE = "SELECT 'TODO'"
"""Compute paid revenue per merchant, % of total, and cumulative Pareto share % descending by revenue.
Columns: merchant_id, merchant_cents, pct_of_total, cumulative_pct
Order: merchant_cents DESC, merchant_id ASC
"""

Q10_FIRST_LAST_TOUCH_ATTRIBUTION = "SELECT 'TODO'"
"""Compute first-touch and last-touch channel per user via FIRST_VALUE/LAST_VALUE with full frame.
Columns: user_id, first_touch_channel, last_touch_channel
Order: user_id ASC
"""

Q11_SCD2_CURRENT_STATE_AUDIT = "SELECT 'TODO'"
"""Audit merchant_history and return merchants whose count of is_current=1 rows != 1.
Columns: merchant_id, current_row_count
Order: merchant_id ASC
"""

Q12_SCD2_OVERLAP_DETECTOR = "SELECT 'TODO'"
"""Detect overlapping [valid_from, valid_to) intervals per merchant (adjacent boundaries allowed).
Columns: merchant_id, left_history_id, right_history_id
Order: merchant_id ASC, left_history_id ASC, right_history_id ASC
"""

Q13_PIT_ASOF_FEATURE_JOIN = "SELECT 'TODO'"
"""Point-in-time AS-OF join (feature_ts <= event_ts), 24h TTL via CASE WHEN, cold-start safe.
Columns: event_id, user_id, event_ts, risk_score, matched_feature_ts
Order: event_ts ASC, event_id ASC
"""

Q14_RECURSIVE_ORG_GMV_ROLLUP = "SELECT 'TODO'"
"""Roll up paid deduplicated GMV from leaf merchants up the recursive org_hierarchy tree.
Columns: org_id, org_name, total_gmv_cents
Order: org_id ASC
"""

Q15_NET_SETTLEMENT_RECONCILIATION = "SELECT 'TODO'"
"""Reconcile paid order gross cents & fees against settled/refunded payments in integer cents.
Compute net_settled_cents = settled_cents - refunded_cents - fee_cents and
variance_cents = expected_net_cents - net_settled_cents.
Columns: merchant_id, gross_paid_cents, settled_cents, refunded_cents, fee_cents, net_settled_cents, variance_cents
Order: merchant_id ASC
"""

Q16_ORPHAN_PAYMENTS = "SELECT 'TODO'"
"""Find orphan payments without any matching order_id in orders.
Columns: payment_id, order_id, settled_cents
Order: payment_id ASC
"""

Q17_ANOMALY_ORDERS_2SIGMA = "SELECT 'TODO'"
"""Detect paid deduplicated orders exceeding merchant mean + 2 * population stddev.
Columns: order_id, merchant_id, amount_cents, merchant_mean, merchant_stddev
Order: merchant_id ASC, order_id ASC
"""

Q18_PEAK_CONCURRENT_SESSIONS = "SELECT 'TODO'"
"""Compute peak concurrent overlapping 30m user sessions and the timestamp when peak occurs.
Columns: peak_concurrent, peak_ts
"""

Q19_PIVOT_PAYMENT_METHOD_REVENUE = "SELECT 'TODO'"
"""Pivot paid deduplicated revenue by payment_method (card, fpx, ewallet) per merchant via FILTER.
Columns: merchant_id, card_cents, fpx_cents, ewallet_cents, total_cents
Order: merchant_id ASC
"""

Q20_CALENDAR_SPINE_GAP_FILL = "SELECT 'TODO'"
"""Generate a recursive date spine (2025-01-01..2025-01-06) for merchant m1 filling gap days with 0.
Columns: order_day, daily_cents
Order: order_day ASC
"""

Q21_SARGABLE_COMPOSITE_INDEX_LOOKUP = "SELECT 'TODO'"
"""Sargable range query on (merchant_id, created_at) using idx_orders_merchant_created without SCAN.
Parameters: (merchant_id, start_ts_inclusive, end_ts_exclusive)
Columns: order_id, version, amount_cents, created_at
Order: created_at ASC, order_id ASC, version ASC
"""

Q22_MULTICHANGE_SCD2_BATCH_DEDUP = "SELECT 'TODO'"
"""Deduplicate multi-change merchant_cdc_batch rows keeping latest updated_at and seq_num per merchant.
Columns: merchant_id, tier, updated_at, seq_num
Order: merchant_id ASC
"""

Q23_COHORT_LTV_90D = "SELECT 'TODO'"
"""Compute monthly signup cohort 90-day cumulative paid LTV and average LTV per cohort user.
Columns: cohort_month, cohort_users, ltv_90d_cents, avg_ltv_90d_cents
Order: cohort_month ASC
"""

Q24_MEDIAN_P95_LATENCY = "SELECT 'TODO'"
"""Compute exact median and nearest-rank p95 latency_ms across deduplicated orders.
Columns: order_count, median_latency_ms, p95_latency_ms
"""

Q25_IDEMPOTENT_VERSION_UPSERT = "SELECT 'TODO'"
"""Idempotent UPSERT into order_sink updating ONLY when excluded.version > order_sink.version.
Parameters: (order_id, version, status, amount_cents)
"""

QUERIES: dict[str, str] = {
    "q01_top2_orders_per_merchant": Q01_TOP2_ORDERS_PER_MERCHANT,
    "q02_dedup_cdc_orders": Q02_DEDUP_CDC_ORDERS,
    "q03_rolling_7d_revenue": Q03_ROLLING_7D_REVENUE,
    "q04_mom_revenue_growth": Q04_MOM_REVENUE_GROWTH,
    "q05_gaps_and_islands_streaks": Q05_GAPS_AND_ISLANDS_STREAKS,
    "q06_retention_cohorts": Q06_RETENTION_COHORTS,
    "q07_user_sessionization_30m": Q07_USER_SESSIONIZATION_30M,
    "q08_conversion_funnel": Q08_CONVERSION_FUNNEL,
    "q09_pareto_revenue_share": Q09_PARETO_REVENUE_SHARE,
    "q10_first_last_touch_attribution": Q10_FIRST_LAST_TOUCH_ATTRIBUTION,
    "q11_scd2_current_state_audit": Q11_SCD2_CURRENT_STATE_AUDIT,
    "q12_scd2_overlap_detector": Q12_SCD2_OVERLAP_DETECTOR,
    "q13_pit_asof_feature_join": Q13_PIT_ASOF_FEATURE_JOIN,
    "q14_recursive_org_gmv_rollup": Q14_RECURSIVE_ORG_GMV_ROLLUP,
    "q15_net_settlement_reconciliation": Q15_NET_SETTLEMENT_RECONCILIATION,
    "q16_orphan_payments": Q16_ORPHAN_PAYMENTS,
    "q17_anomaly_orders_2sigma": Q17_ANOMALY_ORDERS_2SIGMA,
    "q18_peak_concurrent_sessions": Q18_PEAK_CONCURRENT_SESSIONS,
    "q19_pivot_payment_method_revenue": Q19_PIVOT_PAYMENT_METHOD_REVENUE,
    "q20_calendar_spine_gap_fill": Q20_CALENDAR_SPINE_GAP_FILL,
    "q21_sargable_composite_index_lookup": Q21_SARGABLE_COMPOSITE_INDEX_LOOKUP,
    "q22_multichange_scd2_batch_dedup": Q22_MULTICHANGE_SCD2_BATCH_DEDUP,
    "q23_cohort_ltv_90d": Q23_COHORT_LTV_90D,
    "q24_median_p95_latency": Q24_MEDIAN_P95_LATENCY,
    "q25_idempotent_version_upsert": Q25_IDEMPOTENT_VERSION_UPSERT,
}
