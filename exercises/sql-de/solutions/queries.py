from __future__ import annotations

"""Reference solutions for the 25 SQLite 3.53.1 SQL & Data Engineering katas."""

_DEDUP_ORDERS_CTE = """
dedup_orders AS (
    SELECT
        order_id,
        version,
        merchant_id,
        user_id,
        status,
        amount_cents,
        fee_cents,
        payment_method,
        latency_ms,
        created_at
    FROM (
        SELECT
            o.*,
            ROW_NUMBER() OVER (PARTITION BY o.order_id ORDER BY o.version DESC) AS rn
        FROM orders o
    )
    WHERE rn = 1
)
"""

Q01_TOP2_ORDERS_PER_MERCHANT = f"""
WITH {_DEDUP_ORDERS_CTE},
ranked_orders AS (
    SELECT
        merchant_id,
        order_id,
        amount_cents,
        DENSE_RANK() OVER (
            PARTITION BY merchant_id
            ORDER BY amount_cents DESC
        ) AS value_rank
    FROM dedup_orders
    WHERE status = 'paid'
)
SELECT merchant_id, order_id, amount_cents, value_rank
FROM ranked_orders
WHERE value_rank <= 2
ORDER BY merchant_id ASC, value_rank ASC, order_id ASC;
"""

Q02_DEDUP_CDC_ORDERS = f"""
WITH {_DEDUP_ORDERS_CTE}
SELECT order_id, version, merchant_id, user_id, status, amount_cents, created_at
FROM dedup_orders
ORDER BY order_id ASC;
"""

Q03_ROLLING_7D_REVENUE = f"""
WITH {_DEDUP_ORDERS_CTE},
daily_rev AS (
    SELECT
        merchant_id,
        substr(created_at, 1, 10) AS order_day,
        unixepoch(substr(created_at, 1, 10) || ' 00:00:00') / 86400 AS day_num,
        SUM(amount_cents) AS daily_cents
    FROM dedup_orders
    WHERE status = 'paid'
    GROUP BY merchant_id, substr(created_at, 1, 10)
)
SELECT
    merchant_id,
    order_day,
    daily_cents,
    SUM(daily_cents) OVER (
        PARTITION BY merchant_id
        ORDER BY day_num ASC
        RANGE BETWEEN 6 PRECEDING AND CURRENT ROW
    ) AS rolling_7d_cents
FROM daily_rev
ORDER BY merchant_id ASC, order_day ASC;
"""

Q04_MOM_REVENUE_GROWTH = f"""
WITH {_DEDUP_ORDERS_CTE},
monthly_rev AS (
    SELECT
        merchant_id,
        substr(created_at, 1, 7) AS order_month,
        SUM(amount_cents) AS monthly_cents
    FROM dedup_orders
    WHERE status = 'paid'
    GROUP BY merchant_id, substr(created_at, 1, 7)
),
with_lag AS (
    SELECT
        merchant_id,
        order_month,
        monthly_cents,
        LAG(monthly_cents) OVER (
            PARTITION BY merchant_id
            ORDER BY order_month ASC
        ) AS prev_month_cents
    FROM monthly_rev
)
SELECT
    merchant_id,
    order_month,
    monthly_cents,
    prev_month_cents,
    CASE
        WHEN prev_month_cents IS NULL OR prev_month_cents = 0 THEN NULL
        ELSE ROUND((monthly_cents - prev_month_cents) * 100.0 / prev_month_cents, 2)
    END AS mom_growth_pct
FROM with_lag
ORDER BY merchant_id ASC, order_month ASC;
"""

Q05_GAPS_AND_ISLANDS_STREAKS = f"""
WITH {_DEDUP_ORDERS_CTE},
active_days AS (
    SELECT DISTINCT
        merchant_id,
        substr(created_at, 1, 10) AS order_day,
        unixepoch(substr(created_at, 1, 10) || ' 00:00:00') / 86400 AS day_num
    FROM dedup_orders
    WHERE status = 'paid'
),
islands AS (
    SELECT
        merchant_id,
        order_day,
        day_num - ROW_NUMBER() OVER (
            PARTITION BY merchant_id
            ORDER BY day_num ASC
        ) AS island_id
    FROM active_days
)
SELECT
    merchant_id,
    MIN(order_day) AS streak_start,
    MAX(order_day) AS streak_end,
    COUNT(*) AS streak_days
FROM islands
GROUP BY merchant_id, island_id
ORDER BY merchant_id ASC, streak_start ASC;
"""

Q06_RETENTION_COHORTS = f"""
WITH {_DEDUP_ORDERS_CTE},
user_cohorts AS (
    SELECT
        user_id,
        substr(signup_date, 1, 7) AS cohort_month
    FROM users
),
cohort_sizes AS (
    SELECT cohort_month, COUNT(*) AS cohort_size
    FROM user_cohorts
    GROUP BY cohort_month
),
user_activity AS (
    SELECT DISTINCT
        uc.user_id,
        uc.cohort_month,
        (CAST(substr(o.created_at, 1, 4) AS INTEGER) - CAST(substr(uc.cohort_month, 1, 4) AS INTEGER)) * 12
        + (CAST(substr(o.created_at, 6, 2) AS INTEGER) - CAST(substr(uc.cohort_month, 6, 2) AS INTEGER)) AS month_offset
    FROM user_cohorts uc
    JOIN dedup_orders o
      ON o.user_id = uc.user_id
     AND o.status = 'paid'
),
retention_counts AS (
    SELECT
        cs.cohort_month,
        cs.cohort_size,
        COUNT(DISTINCT CASE WHEN ua.month_offset = 0 THEN ua.user_id END) AS m0_users,
        COUNT(DISTINCT CASE WHEN ua.month_offset = 1 THEN ua.user_id END) AS m1_users,
        COUNT(DISTINCT CASE WHEN ua.month_offset = 2 THEN ua.user_id END) AS m2_users
    FROM cohort_sizes cs
    LEFT JOIN user_activity ua
      ON ua.cohort_month = cs.cohort_month
    GROUP BY cs.cohort_month, cs.cohort_size
)
SELECT
    cohort_month,
    cohort_size,
    m0_users,
    m1_users,
    m2_users,
    ROUND(m0_users * 100.0 / cohort_size, 2) AS m0_pct,
    ROUND(m1_users * 100.0 / cohort_size, 2) AS m1_pct,
    ROUND(m2_users * 100.0 / cohort_size, 2) AS m2_pct
FROM retention_counts
ORDER BY cohort_month ASC;
"""

Q07_USER_SESSIONIZATION_30M = """
WITH lagged AS (
    SELECT
        event_id,
        user_id,
        event_ts,
        LAG(event_ts) OVER (
            PARTITION BY user_id
            ORDER BY event_ts ASC, event_id ASC
        ) AS prev_event_ts
    FROM user_events
),
session_flags AS (
    SELECT
        event_id,
        user_id,
        event_ts,
        CASE
            WHEN prev_event_ts IS NULL
              OR (unixepoch(event_ts) - unixepoch(prev_event_ts)) > 1800
            THEN 1
            ELSE 0
        END AS is_new_session
    FROM lagged
),
numbered AS (
    SELECT
        event_id,
        user_id,
        event_ts,
        SUM(is_new_session) OVER (
            PARTITION BY user_id
            ORDER BY event_ts ASC, event_id ASC
            ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS session_num
    FROM session_flags
)
SELECT
    event_id,
    user_id,
    event_ts,
    user_id || '-s' || session_num AS session_id
FROM numbered
ORDER BY user_id ASC, event_ts ASC, event_id ASC;
"""

Q08_CONVERSION_FUNNEL = """
WITH view_step AS (
    SELECT
        user_id,
        MIN(event_ts) AS view_ts
    FROM user_events
    WHERE event_type = 'view'
    GROUP BY user_id
),
cart_step AS (
    SELECT
        v.user_id,
        MIN(e.event_ts) AS cart_ts
    FROM view_step v
    JOIN user_events e
      ON e.user_id = v.user_id
     AND e.event_type = 'add_to_cart'
     AND e.event_ts >= v.view_ts
    GROUP BY v.user_id
),
checkout_step AS (
    SELECT
        c.user_id,
        MIN(e.event_ts) AS checkout_ts
    FROM cart_step c
    JOIN user_events e
      ON e.user_id = c.user_id
     AND e.event_type = 'checkout'
     AND e.event_ts >= c.cart_ts
    GROUP BY c.user_id
),
purchase_step AS (
    SELECT
        ch.user_id,
        MIN(e.event_ts) AS purchase_ts
    FROM checkout_step ch
    JOIN user_events e
      ON e.user_id = ch.user_id
     AND e.event_type = 'purchase'
     AND e.event_ts >= ch.checkout_ts
    GROUP BY ch.user_id
),
stage_counts AS (
    SELECT 'view' AS stage, 1 AS stage_order, COUNT(*) AS stage_users FROM view_step
    UNION ALL
    SELECT 'add_to_cart', 2, COUNT(*) FROM cart_step
    UNION ALL
    SELECT 'checkout', 3, COUNT(*) FROM checkout_step
    UNION ALL
    SELECT 'purchase', 4, COUNT(*) FROM purchase_step
),
top_stage AS (
    SELECT MAX(CASE WHEN stage_order = 1 THEN stage_users END) AS top_users
    FROM stage_counts
)
SELECT
    sc.stage,
    sc.stage_users,
    CASE
        WHEN ts.top_users IS NULL OR ts.top_users = 0 THEN 0.0
        ELSE ROUND(sc.stage_users * 100.0 / ts.top_users, 2)
    END AS pct_of_top_funnel
FROM stage_counts sc
CROSS JOIN top_stage ts
ORDER BY sc.stage_order ASC;
"""

Q09_PARETO_REVENUE_SHARE = f"""
WITH {_DEDUP_ORDERS_CTE},
merchant_rev AS (
    SELECT
        merchant_id,
        SUM(amount_cents) AS merchant_cents
    FROM dedup_orders
    WHERE status = 'paid'
    GROUP BY merchant_id
),
with_totals AS (
    SELECT
        merchant_id,
        merchant_cents,
        SUM(merchant_cents) OVER () AS grand_total_cents,
        SUM(merchant_cents) OVER (
            ORDER BY merchant_cents DESC, merchant_id ASC
            ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS cumulative_cents
    FROM merchant_rev
)
SELECT
    merchant_id,
    merchant_cents,
    ROUND(merchant_cents * 100.0 / grand_total_cents, 2) AS pct_of_total,
    ROUND(cumulative_cents * 100.0 / grand_total_cents, 2) AS cumulative_pct
FROM with_totals
ORDER BY merchant_cents DESC, merchant_id ASC;
"""

Q10_FIRST_LAST_TOUCH_ATTRIBUTION = """
SELECT DISTINCT
    user_id,
    FIRST_VALUE(channel) OVER (
        PARTITION BY user_id
        ORDER BY event_ts ASC, event_id ASC
        ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
    ) AS first_touch_channel,
    LAST_VALUE(channel) OVER (
        PARTITION BY user_id
        ORDER BY event_ts ASC, event_id ASC
        ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
    ) AS last_touch_channel
FROM user_events
ORDER BY user_id ASC;
"""

Q11_SCD2_CURRENT_STATE_AUDIT = """
SELECT
    merchant_id,
    SUM(CASE WHEN is_current = 1 THEN 1 ELSE 0 END) AS current_row_count
FROM merchant_history
GROUP BY merchant_id
HAVING SUM(CASE WHEN is_current = 1 THEN 1 ELSE 0 END) != 1
ORDER BY merchant_id ASC;
"""

Q12_SCD2_OVERLAP_DETECTOR = """
SELECT
    a.merchant_id,
    a.history_id AS left_history_id,
    b.history_id AS right_history_id
FROM merchant_history a
JOIN merchant_history b
  ON a.merchant_id = b.merchant_id
 AND a.history_id < b.history_id
 AND a.valid_from < COALESCE(b.valid_to, '9999-12-31 23:59:59')
 AND b.valid_from < COALESCE(a.valid_to, '9999-12-31 23:59:59')
ORDER BY a.merchant_id ASC, a.history_id ASC, b.history_id ASC;
"""

Q13_PIT_ASOF_FEATURE_JOIN = """
WITH ranked AS (
    SELECT
        e.event_id,
        e.user_id,
        e.event_ts,
        f.feature_id,
        f.risk_score,
        f.feature_ts,
        ROW_NUMBER() OVER (
            PARTITION BY e.event_id
            ORDER BY f.feature_ts DESC, f.feature_id DESC
        ) AS rn
    FROM user_events e
    LEFT JOIN feature_history f
      ON f.user_id = e.user_id
     AND f.feature_ts <= e.event_ts
)
SELECT
    event_id,
    user_id,
    event_ts,
    CASE
        WHEN feature_ts IS NOT NULL
         AND (unixepoch(event_ts) - unixepoch(feature_ts)) <= 86400
        THEN risk_score
        ELSE NULL
    END AS risk_score,
    CASE
        WHEN feature_ts IS NOT NULL
         AND (unixepoch(event_ts) - unixepoch(feature_ts)) <= 86400
        THEN feature_ts
        ELSE NULL
    END AS matched_feature_ts
FROM ranked
WHERE rn = 1
ORDER BY event_ts ASC, event_id ASC;
"""

Q14_RECURSIVE_ORG_GMV_ROLLUP = f"""
WITH RECURSIVE {_DEDUP_ORDERS_CTE},
merchant_gmv AS (
    SELECT
        merchant_id,
        SUM(amount_cents) AS gmv_cents
    FROM dedup_orders
    WHERE status = 'paid'
    GROUP BY merchant_id
),
org_tree AS (
    SELECT
        oh.org_id,
        oh.org_id AS descendant_org_id,
        oh.merchant_id
    FROM org_hierarchy oh
    UNION ALL
    SELECT
        ot.org_id,
        child.org_id AS descendant_org_id,
        child.merchant_id
    FROM org_tree ot
    JOIN org_hierarchy child
      ON child.parent_org_id = ot.descendant_org_id
)
SELECT
    root.org_id,
    root.org_name,
    COALESCE(SUM(mg.gmv_cents), 0) AS total_gmv_cents
FROM org_hierarchy root
LEFT JOIN org_tree ot
  ON ot.org_id = root.org_id
LEFT JOIN merchant_gmv mg
  ON mg.merchant_id = ot.merchant_id
GROUP BY root.org_id, root.org_name
ORDER BY root.org_id ASC;
"""

Q15_NET_SETTLEMENT_RECONCILIATION = f"""
WITH {_DEDUP_ORDERS_CTE},
paid_orders AS (
    SELECT
        order_id,
        merchant_id,
        amount_cents,
        fee_cents
    FROM dedup_orders
    WHERE status = 'paid'
),
payment_summary AS (
    SELECT
        order_id,
        SUM(CASE WHEN status = 'settled' THEN settled_cents ELSE 0 END) AS settled_cents,
        SUM(CASE WHEN status = 'refunded' THEN settled_cents ELSE 0 END) AS refunded_cents,
        SUM(fee_cents) AS payment_fee_cents
    FROM payments
    GROUP BY order_id
),
merchant_recon AS (
    SELECT
        po.merchant_id,
        SUM(po.amount_cents) AS gross_paid_cents,
        SUM(COALESCE(ps.settled_cents, 0)) AS settled_cents,
        SUM(COALESCE(ps.refunded_cents, 0)) AS refunded_cents,
        SUM(COALESCE(ps.payment_fee_cents, 0)) AS fee_cents,
        SUM(po.amount_cents - po.fee_cents) AS expected_net_cents
    FROM paid_orders po
    LEFT JOIN payment_summary ps
      ON ps.order_id = po.order_id
    GROUP BY po.merchant_id
)
SELECT
    merchant_id,
    gross_paid_cents,
    settled_cents,
    refunded_cents,
    fee_cents,
    (settled_cents - refunded_cents - fee_cents) AS net_settled_cents,
    (expected_net_cents - (settled_cents - refunded_cents - fee_cents)) AS variance_cents
FROM merchant_recon
ORDER BY merchant_id ASC;
"""

Q16_ORPHAN_PAYMENTS = """
SELECT
    p.payment_id,
    p.order_id,
    p.settled_cents
FROM payments p
WHERE NOT EXISTS (
    SELECT 1
    FROM orders o
    WHERE o.order_id = p.order_id
)
ORDER BY p.payment_id ASC;
"""

Q17_ANOMALY_ORDERS_2SIGMA = f"""
WITH {_DEDUP_ORDERS_CTE},
paid_orders AS (
    SELECT order_id, merchant_id, amount_cents
    FROM dedup_orders
    WHERE status = 'paid'
),
merchant_stats AS (
    SELECT
        merchant_id,
        AVG(amount_cents * 1.0) AS merchant_mean,
        SQRT(MAX(0.0, AVG(amount_cents * amount_cents * 1.0) - AVG(amount_cents * 1.0) * AVG(amount_cents * 1.0))) AS merchant_stddev
    FROM paid_orders
    GROUP BY merchant_id
)
SELECT
    po.order_id,
    po.merchant_id,
    po.amount_cents,
    ROUND(ms.merchant_mean, 2) AS merchant_mean,
    ROUND(ms.merchant_stddev, 2) AS merchant_stddev
FROM paid_orders po
JOIN merchant_stats ms
  ON ms.merchant_id = po.merchant_id
WHERE ms.merchant_stddev > 0
  AND po.amount_cents > ms.merchant_mean + 2.0 * ms.merchant_stddev
ORDER BY po.merchant_id ASC, po.order_id ASC;
"""

Q18_PEAK_CONCURRENT_SESSIONS = """
WITH lagged AS (
    SELECT
        event_id,
        user_id,
        event_ts,
        LAG(event_ts) OVER (
            PARTITION BY user_id
            ORDER BY event_ts ASC, event_id ASC
        ) AS prev_event_ts
    FROM user_events
),
session_flags AS (
    SELECT
        event_id,
        user_id,
        event_ts,
        CASE
            WHEN prev_event_ts IS NULL
              OR (unixepoch(event_ts) - unixepoch(prev_event_ts)) > 1800
            THEN 1
            ELSE 0
        END AS is_new_session
    FROM lagged
),
sessionized AS (
    SELECT
        user_id,
        event_ts,
        SUM(is_new_session) OVER (
            PARTITION BY user_id
            ORDER BY event_ts ASC, event_id ASC
            ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS session_num
    FROM session_flags
),
session_bounds AS (
    SELECT
        user_id || '-s' || session_num AS session_id,
        MIN(event_ts) AS start_ts,
        MAX(event_ts) AS end_ts
    FROM sessionized
    GROUP BY user_id, session_num
),
sweep_events AS (
    SELECT start_ts AS ts, 1 AS delta FROM session_bounds
    UNION ALL
    SELECT end_ts AS ts, -1 AS delta FROM session_bounds
),
running AS (
    SELECT
        ts,
        SUM(delta) OVER (
            ORDER BY ts ASC, delta DESC
            ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS active_sessions
    FROM sweep_events
)
SELECT
    active_sessions AS peak_concurrent,
    ts AS peak_ts
FROM running
ORDER BY active_sessions DESC, ts ASC
LIMIT 1;
"""

Q19_PIVOT_PAYMENT_METHOD_REVENUE = f"""
WITH {_DEDUP_ORDERS_CTE}
SELECT
    merchant_id,
    COALESCE(SUM(amount_cents) FILTER (WHERE payment_method = 'card'), 0) AS card_cents,
    COALESCE(SUM(amount_cents) FILTER (WHERE payment_method = 'fpx'), 0) AS fpx_cents,
    COALESCE(SUM(amount_cents) FILTER (WHERE payment_method = 'ewallet'), 0) AS ewallet_cents,
    SUM(amount_cents) AS total_cents
FROM dedup_orders
WHERE status = 'paid'
GROUP BY merchant_id
ORDER BY merchant_id ASC;
"""

Q20_CALENDAR_SPINE_GAP_FILL = f"""
WITH RECURSIVE {_DEDUP_ORDERS_CTE},
date_spine(order_day) AS (
    SELECT '2025-01-01'
    UNION ALL
    SELECT date(order_day, '+1 day')
    FROM date_spine
    WHERE order_day < '2025-01-06'
),
m1_daily AS (
    SELECT
        substr(created_at, 1, 10) AS order_day,
        SUM(amount_cents) AS daily_cents
    FROM dedup_orders
    WHERE merchant_id = 'm1'
      AND status = 'paid'
    GROUP BY substr(created_at, 1, 10)
)
SELECT
    ds.order_day,
    COALESCE(m.daily_cents, 0) AS daily_cents
FROM date_spine ds
LEFT JOIN m1_daily m
  ON m.order_day = ds.order_day
ORDER BY ds.order_day ASC;
"""

Q21_SARGABLE_COMPOSITE_INDEX_LOOKUP = """
SELECT
    order_id,
    version,
    amount_cents,
    created_at
FROM orders
WHERE merchant_id = ?
  AND created_at >= ?
  AND created_at < ?
ORDER BY created_at ASC, order_id ASC, version ASC;
"""

Q22_MULTICHANGE_SCD2_BATCH_DEDUP = """
SELECT
    merchant_id,
    tier,
    updated_at,
    seq_num
FROM (
    SELECT
        merchant_id,
        tier,
        updated_at,
        seq_num,
        ROW_NUMBER() OVER (
            PARTITION BY merchant_id
            ORDER BY updated_at DESC, seq_num DESC
        ) AS rn
    FROM merchant_cdc_batch
)
WHERE rn = 1
ORDER BY merchant_id ASC;
"""

Q23_COHORT_LTV_90D = f"""
WITH {_DEDUP_ORDERS_CTE},
cohort_users AS (
    SELECT
        user_id,
        substr(signup_date, 1, 7) AS cohort_month,
        signup_date
    FROM users
),
cohort_sizes AS (
    SELECT cohort_month, COUNT(*) AS cohort_users
    FROM cohort_users
    GROUP BY cohort_month
),
eligible_orders AS (
    SELECT
        cu.cohort_month,
        o.amount_cents
    FROM cohort_users cu
    JOIN dedup_orders o
      ON o.user_id = cu.user_id
     AND o.status = 'paid'
     AND (unixepoch(substr(o.created_at, 1, 10) || ' 00:00:00')
          - unixepoch(cu.signup_date || ' 00:00:00')) / 86400 BETWEEN 0 AND 90
),
cohort_spend AS (
    SELECT
        cohort_month,
        SUM(amount_cents) AS ltv_90d_cents
    FROM eligible_orders
    GROUP BY cohort_month
)
SELECT
    cs.cohort_month,
    cs.cohort_users,
    COALESCE(sp.ltv_90d_cents, 0) AS ltv_90d_cents,
    ROUND(COALESCE(sp.ltv_90d_cents, 0) * 1.0 / cs.cohort_users, 2) AS avg_ltv_90d_cents
FROM cohort_sizes cs
LEFT JOIN cohort_spend sp
  ON sp.cohort_month = cs.cohort_month
ORDER BY cs.cohort_month ASC;
"""

Q24_MEDIAN_P95_LATENCY = f"""
WITH {_DEDUP_ORDERS_CTE},
ordered AS (
    SELECT
        latency_ms,
        ROW_NUMBER() OVER (ORDER BY latency_ms ASC, order_id ASC) AS rn,
        COUNT(*) OVER () AS order_count
    FROM dedup_orders
)
SELECT
    MAX(order_count) AS order_count,
    ROUND(AVG(CASE WHEN rn IN ((order_count + 1) / 2, (order_count + 2) / 2) THEN latency_ms * 1.0 END), 2) AS median_latency_ms,
    MAX(CASE WHEN rn = ((order_count * 95 + 99) / 100) THEN latency_ms END) AS p95_latency_ms
FROM ordered;
"""

Q25_IDEMPOTENT_VERSION_UPSERT = """
INSERT INTO order_sink (order_id, version, status, amount_cents)
VALUES (?, ?, ?, ?)
ON CONFLICT(order_id) DO UPDATE SET
    version = excluded.version,
    status = excluded.status,
    amount_cents = excluded.amount_cents
WHERE excluded.version > order_sink.version;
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
