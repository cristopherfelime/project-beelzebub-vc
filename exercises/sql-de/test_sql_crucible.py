from __future__ import annotations

import ast
import importlib.util
import os
from pathlib import Path
import sqlite3
import sys
from types import ModuleType

import pytest


def _load_module(unique_name: str, file_path: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location(unique_name, file_path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[unique_name] = module
    spec.loader.exec_module(module)
    return module


_BASE_DIR = Path(__file__).resolve().parent
_TARGET = os.environ.get("BEELZEBUB_TARGET", "solutions").strip().lower()
if _TARGET not in {"solutions", "practice"}:
    raise ValueError(f"Unsupported BEELZEBUB_TARGET={_TARGET!r}; expected 'solutions' or 'practice'.")

seed_db = _load_module("_beelzebub_sql_seed", _BASE_DIR / "seed_db.py")
starter_queries = _load_module("_beelzebub_sql_starter", _BASE_DIR / "starter" / "queries.py")
if _TARGET == "practice":
    _target_path = _BASE_DIR / ".practice" / "queries.py"
    if not _target_path.is_file():
        raise FileNotFoundError(
            f"Practice file missing at {_target_path}. Run: exercises/python/.venv/bin/python exercises/kata.py reset sql-de"
        )
    solution_queries = _load_module("_beelzebub_sql_practice", _target_path)
else:
    solution_queries = _load_module("_beelzebub_sql_solutions", _BASE_DIR / "solutions" / "queries.py")


@pytest.fixture()
def db() -> sqlite3.Connection:
    conn = seed_db.create_seeded_connection(":memory:")
    try:
        yield conn
    finally:
        conn.close()


def test_q01_top2_orders_per_merchant(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q01_TOP2_ORDERS_PER_MERCHANT).fetchall()
    by_merchant: dict[str, list[tuple[str, int, int]]] = {}
    for merchant_id, order_id, amount_cents, value_rank in rows:
        by_merchant.setdefault(merchant_id, []).append((order_id, amount_cents, value_rank))
        assert value_rank <= 2

    assert by_merchant["m1"] == [("o7", 50000, 1), ("o4", 1400, 2), ("o5", 1400, 2)]
    assert by_merchant["m2"] == [("o12", 4000, 1), ("o13", 4000, 1), ("o10", 3000, 2), ("o15", 3000, 2)]


def test_q02_dedup_cdc_orders(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q02_DEDUP_CDC_ORDERS).fetchall()
    by_order = {row[0]: row for row in rows}
    assert len(rows) == 21
    assert by_order["o1"][1] == 2 and by_order["o1"][4] == "paid" and by_order["o1"][5] == 1200
    assert by_order["o2"][1] == 2 and by_order["o2"][4] == "paid" and by_order["o2"][5] == 1200


def test_q03_rolling_7d_revenue(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q03_ROLLING_7D_REVENUE).fetchall()
    m1_rows = [(day, daily, roll) for m, day, daily, roll in rows if m == "m1"]
    assert m1_rows[:5] == [
        ("2025-01-01", 1200, 1200),
        ("2025-01-02", 1200, 2400),
        ("2025-01-03", 1000, 3400),
        ("2025-01-05", 1400, 4800),
        ("2025-01-06", 1400, 6200),
    ]
    # 2025-02-10 is >7 days later so rolling window resets to just that day
    assert m1_rows[5] == ("2025-02-10", 1000, 1000)


def test_q04_mom_revenue_growth(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q04_MOM_REVENUE_GROWTH).fetchall()
    m1_rows = [(month, rev, prev, growth) for m, month, rev, prev, growth in rows if m == "m1"]
    assert m1_rows[0] == ("2025-01", 6200, None, None)
    assert m1_rows[1] == ("2025-02", 1000, 6200, -83.87)
    assert m1_rows[2] == ("2025-03", 50000, 1000, 4900.0)


def test_q05_gaps_and_islands_streaks(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q05_GAPS_AND_ISLANDS_STREAKS).fetchall()
    assert ("m1", "2025-01-01", "2025-01-03", 3) in rows
    assert ("m1", "2025-01-05", "2025-01-06", 2) in rows
    assert ("m2", "2025-01-01", "2025-01-04", 4) in rows


def test_q06_retention_cohorts(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q06_RETENTION_COHORTS).fetchall()
    assert rows == [
        ("2025-01", 3, 3, 2, 1, 100.0, 66.67, 33.33),
        ("2025-02", 2, 2, 1, 0, 100.0, 50.0, 0.0),
        ("2025-03", 2, 2, 0, 0, 100.0, 0.0, 0.0),
    ]


def test_q07_user_sessionization_30m(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q07_USER_SESSIONIZATION_30M).fetchall()
    u1_sessions = [(ev_id, sess) for ev_id, uid, _ts, sess in rows if uid == "u1"]
    assert u1_sessions == [
        ("ev1", "u1-s1"),
        ("ev2", "u1-s1"),
        ("ev3", "u1-s1"),
        ("ev4", "u1-s2"),
    ]


def test_q08_conversion_funnel(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q08_CONVERSION_FUNNEL).fetchall()
    assert rows == [
        ("view", 6, 100.0),
        ("add_to_cart", 3, 50.0),
        ("checkout", 2, 33.33),
        ("purchase", 1, 16.67),
    ]

    # Verify strict chronological ordering (view_ts <= cart_ts <= checkout_ts <= purchase_ts):
    # - u5 has add_to_cart BEFORE view (must NOT count in add_to_cart)
    # - u6 has purchase without prior steps (must NOT count in purchase)
    # - u7 has view -> add_to_cart -> purchase skipping checkout (must NOT count in purchase)
    db.executemany(
        "INSERT INTO user_events (event_id, user_id, event_type, channel, event_ts) VALUES (?, ?, ?, ?, ?)",
        [
            ("ev_ooo_1", "u5", "add_to_cart", "direct", "2025-03-11 09:00:00"),
            ("ev_ooo_2", "u5", "view", "direct", "2025-03-11 10:00:00"),
            ("ev_skip_1", "u6", "purchase", "direct", "2025-03-11 11:00:00"),
            ("ev_skip_2", "u7", "view", "organic", "2025-03-11 10:00:00"),
            ("ev_skip_3", "u7", "add_to_cart", "organic", "2025-03-11 10:05:00"),
            ("ev_skip_4", "u7", "purchase", "organic", "2025-03-11 10:10:00"),
        ],
    )
    rows_after = db.execute(solution_queries.Q08_CONVERSION_FUNNEL).fetchall()
    assert rows_after == [
        ("view", 8, 100.0),
        ("add_to_cart", 4, 50.0),
        ("checkout", 2, 25.0),
        ("purchase", 1, 12.5),
    ]


def test_q09_pareto_revenue_share(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q09_PARETO_REVENUE_SHARE).fetchall()
    assert [r[0] for r in rows] == ["m1", "m2", "m3", "m5"]
    assert rows[0][1] == 57200
    assert rows[-1][3] == 100.0


def test_q10_first_last_touch_attribution(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q10_FIRST_LAST_TOUCH_ATTRIBUTION).fetchall()
    by_user = {uid: (first_ch, last_ch) for uid, first_ch, last_ch in rows}
    assert by_user["u1"] == ("organic", "email")
    assert by_user["u2"] == ("paid_social", "direct")
    assert by_user["u3"] == ("referral", "referral")


def test_q11_scd2_current_state_audit(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q11_SCD2_CURRENT_STATE_AUDIT).fetchall()
    assert rows == [("m3", 2), ("m4", 0)]


def test_q12_scd2_overlap_detector(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q12_SCD2_OVERLAP_DETECTOR).fetchall()
    assert rows == [("m3", 4, 5)]


def test_q13_pit_asof_feature_join(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q13_PIT_ASOF_FEATURE_JOIN).fetchall()
    assert len(rows) == 12
    by_ev = {ev_id: (score, fts) for ev_id, _uid, _ets, score, fts in rows}
    assert by_ev["ev1"] == (0.15, "2025-03-09 20:00:00")
    assert by_ev["ev2"] == (0.15, "2025-03-09 20:00:00")
    assert by_ev["ev3"] == (0.42, "2025-03-10 10:20:00")
    assert by_ev["ev4"] == (0.42, "2025-03-10 10:20:00")  # future leak 0.99 excluded
    assert by_ev["ev5"] == (0.25, "2025-03-10 08:00:00")
    assert by_ev["ev11"] == (None, None)  # cold-start user preserved
    assert by_ev["ev12"] == (None, None)  # stale >24h feature nulled


def test_q14_recursive_org_gmv_rollup(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q14_RECURSIVE_ORG_GMV_ROLLUP).fetchall()
    by_org = {org_id: gmv for org_id, _name, gmv in rows}
    assert by_org["org-m1"] == 57200
    assert by_org["org-m2"] == 22000
    assert by_org["org-m3"] == 16000
    assert by_org["org-sea"] == 79200
    assert by_org["org-emea"] == 16000
    assert by_org["org-root"] == 95200


def test_q15_net_settlement_reconciliation(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q15_NET_SETTLEMENT_RECONCILIATION).fetchall()
    by_m = {r[0]: r[1:] for r in rows}
    assert by_m["m1"] == (57200, 57200, 0, 1716, 55484, 0)
    assert by_m["m2"] == (22000, 22000, 500, 660, 20840, 500)
    assert by_m["m3"] == (16000, 16000, 1000, 480, 14520, 1000)
    assert by_m["m5"] == (3700, 1800, 0, 54, 1746, 1843)


def test_q16_orphan_payments(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q16_ORPHAN_PAYMENTS).fetchall()
    assert rows == [
        ("pay-orphan-1", "ord-missing-901", 2500),
        ("pay-orphan-2", "ord-missing-902", 900),
    ]


def test_q17_anomaly_orders_2sigma(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q17_ANOMALY_ORDERS_2SIGMA).fetchall()
    assert len(rows) == 1
    assert rows[0][0] == "o7"
    assert rows[0][1] == "m1"
    assert rows[0][2] == 50000


def test_q18_peak_concurrent_sessions(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q18_PEAK_CONCURRENT_SESSIONS).fetchall()
    assert rows == [(3, "2025-03-10 10:12:00")]


def test_q19_pivot_payment_method_revenue(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q19_PIVOT_PAYMENT_METHOD_REVENUE).fetchall()
    assert rows == [
        ("m1", 54000, 2200, 1000, 57200),
        ("m2", 15000, 2500, 4500, 22000),
        ("m3", 5000, 5000, 6000, 16000),
        ("m5", 1800, 1900, 0, 3700),
    ]


def test_q20_calendar_spine_gap_fill(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q20_CALENDAR_SPINE_GAP_FILL).fetchall()
    assert rows == [
        ("2025-01-01", 1200),
        ("2025-01-02", 1200),
        ("2025-01-03", 1000),
        ("2025-01-04", 0),
        ("2025-01-05", 1400),
        ("2025-01-06", 1400),
    ]


def test_q21_sargable_composite_index_lookup_uses_index(db: sqlite3.Connection) -> None:
    params = ("m1", "2025-01-02 00:00:00", "2025-01-06 00:00:00")
    plan_rows = db.execute(
        f"EXPLAIN QUERY PLAN {solution_queries.Q21_SARGABLE_COMPOSITE_INDEX_LOOKUP}",
        params,
    ).fetchall()
    plan_text = " | ".join(str(r[3]) for r in plan_rows)
    assert "USING INDEX idx_orders_merchant_created" in plan_text
    assert "SCAN " not in plan_text

    rows = db.execute(solution_queries.Q21_SARGABLE_COMPOSITE_INDEX_LOOKUP, params).fetchall()
    assert [(r[0], r[1]) for r in rows] == [
        ("o2", 1),
        ("o2", 2),
        ("o3", 1),
        ("o4", 1),
    ]


def test_q22_multichange_scd2_batch_dedup(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q22_MULTICHANGE_SCD2_BATCH_DEDUP).fetchall()
    assert rows == [
        ("m1", "enterprise", "2025-03-01 10:05:00", 2),
        ("m2", "pro", "2025-03-01 11:00:00", 1),
        ("m4", "starter", "2025-03-01 08:00:00", 1),
    ]


def test_q23_cohort_ltv_90d(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q23_COHORT_LTV_90D).fetchall()
    # u1 order o15 (2025-04-15, day 104) is strictly excluded from 90d window
    assert rows == [
        ("2025-01", 3, 82700, 27566.67),
        ("2025-02", 2, 9500, 4750.0),
        ("2025-03", 2, 3700, 1850.0),
    ]


def test_q24_median_p95_latency(db: sqlite3.Connection) -> None:
    rows = db.execute(solution_queries.Q24_MEDIAN_P95_LATENCY).fetchall()
    assert rows == [(21, 210.0, 300)]


def test_q25_idempotent_version_upsert(db: sqlite3.Connection) -> None:
    sql = solution_queries.Q25_IDEMPOTENT_VERSION_UPSERT
    # Stale v1 and duplicate v2 must NOT overwrite v2
    db.execute(sql, ("ord-sink-1", 1, "pending", 1000))
    db.execute(sql, ("ord-sink-1", 2, "dup", 9999))
    assert db.execute(
        "SELECT version, status, amount_cents FROM order_sink WHERE order_id = 'ord-sink-1'"
    ).fetchone() == (2, "paid", 2000)

    # Strictly newer v3 updates existing row, and new order_id inserts
    db.execute(sql, ("ord-sink-1", 3, "settled", 2000))
    db.execute(sql, ("ord-sink-2", 1, "paid", 3500))
    rows = db.execute(
        "SELECT order_id, version, status, amount_cents FROM order_sink ORDER BY order_id"
    ).fetchall()
    assert rows == [
        ("ord-sink-1", 3, "settled", 2000),
        ("ord-sink-2", 1, "paid", 3500),
    ]


@pytest.mark.skipif(_TARGET == "practice", reason="Starter stub check runs only against default solutions target")
def test_all_starter_queries_present_and_unimplemented(db: sqlite3.Connection) -> None:
    assert set(starter_queries.QUERIES.keys()) == set(solution_queries.QUERIES.keys())
    assert len(starter_queries.QUERIES) == 25

    for key, stub_sql in starter_queries.QUERIES.items():
        rows = db.execute(stub_sql).fetchall()
        assert rows == [("TODO",)], f"{key} should still return stub TODO row"


def test_dbt_mini_project_and_pyspark_katas_valid() -> None:
    dbt_dir = _BASE_DIR / "dbt_mini_project"
    expected_files = [
        dbt_dir / "dbt_project.yml",
        dbt_dir / "models" / "sources.yml",
        dbt_dir / "models" / "staging" / "stg_orders.sql",
        dbt_dir / "models" / "marts" / "fct_orders.sql",
        dbt_dir / "snapshots" / "dim_merchant_snapshot.sql",
        dbt_dir / "models" / "schema.yml",
        dbt_dir / "tests" / "assert_single_current_scd2.sql",
    ]
    for fpath in expected_files:
        assert fpath.is_file(), f"Missing dbt file: {fpath}"

    fct_sql = (dbt_dir / "models" / "marts" / "fct_orders.sql").read_text(encoding="utf-8")
    assert "is_incremental()" in fct_sql
    assert "unique_key" in fct_sql

    snap_sql = (dbt_dir / "snapshots" / "dim_merchant_snapshot.sql").read_text(encoding="utf-8")
    assert "{% snapshot" in snap_sql

    audit_sql = (dbt_dir / "tests" / "assert_single_current_scd2.sql").read_text(encoding="utf-8").lower()
    assert "dbt_valid_to is null" in audit_sql
    assert "where dbt_valid_to is null" not in audit_sql
    assert "sum(case when dbt_valid_to is null then 1 else 0 end)" in audit_sql

    pyspark_src = (_BASE_DIR / "pyspark_katas.py").read_text(encoding="utf-8")
    ast.parse(pyspark_src)
    assert "broadcast(" in pyspark_src
    assert "spark.sql.adaptive.enabled" in pyspark_src
    assert "Window.partitionBy" in pyspark_src
    assert 'explain("formatted")' in pyspark_src
