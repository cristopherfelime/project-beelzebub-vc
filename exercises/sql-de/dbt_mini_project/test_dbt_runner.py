"""Offline DuckDB Jinja-template simulator for the dbt mini-project.

Note: This test compiles a deterministic subset of dbt Jinja macros (`config`,
`source`, `ref`, `this`, `is_incremental`, `snapshot`) directly into DuckDB SQL
without invoking the external `dbt-core` CLI. Set `BEELZEBUB_TARGET=practice` to
verify learner edits under `dbt_mini_project/.practice/`; reference models live at
`dbt_mini_project/{models,snapshots,tests}/`.
"""

from __future__ import annotations

import os
from pathlib import Path
import re

import duckdb

_DBT_DIR = Path(__file__).resolve().parent


def _target_root() -> Path:
    mode = os.environ.get("BEELZEBUB_TARGET", "solutions").strip().lower()
    if mode not in {"solutions", "practice"}:
        raise ValueError(
            f"Unsupported BEELZEBUB_TARGET={mode!r}; expected 'solutions' or 'practice'."
        )
    if mode == "practice":
        practice_root = _DBT_DIR / ".practice"
        required = (
            practice_root / "models" / "staging" / "stg_orders.sql",
            practice_root / "models" / "marts" / "fct_orders.sql",
            practice_root / "snapshots" / "dim_merchant_snapshot.sql",
            practice_root / "tests" / "assert_single_current_scd2.sql",
        )
        missing = [str(p.relative_to(_DBT_DIR)) for p in required if not p.is_file()]
        if missing:
            raise FileNotFoundError(
                f"Practice dbt starter files missing ({', '.join(missing)}). "
                "Run: exercises/python/.venv/bin/python exercises/kata.py reset sql-de"
            )
        return practice_root
    return _DBT_DIR


def _compile_jinja_sql(raw_sql: str, *, is_incremental: bool = False) -> str:
    """Compile the mini-project's dbt Jinja subset deterministically for DuckDB execution."""
    sql = re.sub(r"\{\{\s*config\([\s\S]*?\)\s*\}\}", "", raw_sql)
    sql = re.sub(r"\{%-?\s*snapshot\s+\w+\s*-?%\}", "", sql)
    sql = re.sub(r"\{%-?\s*endsnapshot\s*-?%\}", "", sql)

    def _replace_inc(match: re.Match[str]) -> str:
        return match.group(1) if is_incremental else ""

    sql = re.sub(
        r"\{%-?\s*if\s+is_incremental\(\)\s*-?%\}([\s\S]*?)\{%-?\s*endif\s*-?%\}",
        _replace_inc,
        sql,
    )

    sql = sql.replace("{{ source('raw_payments', 'orders_cdc') }}", "raw_orders_cdc")
    sql = sql.replace("{{ source('raw_payments', 'merchants') }}", "raw_merchants")
    sql = sql.replace("{{ ref('stg_orders') }}", "stg_orders")
    sql = sql.replace("{{ ref('dim_merchant_snapshot') }}", "dim_merchant_snapshot")
    sql = sql.replace("{{ this }}", "fct_orders")
    return sql.strip()


def test_dbt_template_simulator_stg_fct_and_scd2_singular_test_in_duckdb() -> None:
    target_root = _target_root()
    orders_csv = (_DBT_DIR / "seeds" / "orders_cdc.csv").as_posix().replace("'", "''")
    merchants_csv = (_DBT_DIR / "seeds" / "merchants_scd2.csv").as_posix().replace("'", "''")

    stg_raw = (target_root / "models" / "staging" / "stg_orders.sql").read_text(encoding="utf-8")
    fct_raw = (target_root / "models" / "marts" / "fct_orders.sql").read_text(encoding="utf-8")
    snap_raw = (target_root / "snapshots" / "dim_merchant_snapshot.sql").read_text(encoding="utf-8")
    audit_raw = (target_root / "tests" / "assert_single_current_scd2.sql").read_text(
        encoding="utf-8"
    )

    stg_sql = _compile_jinja_sql(stg_raw)
    fct_full_sql = _compile_jinja_sql(fct_raw, is_incremental=False)
    fct_inc_sql = _compile_jinja_sql(fct_raw, is_incremental=True)
    snap_sql = _compile_jinja_sql(snap_raw)
    audit_sql = _compile_jinja_sql(audit_raw)

    assert "check_cols=['tier', 'category']" in snap_raw

    con = duckdb.connect(":memory:")
    try:
        con.execute(f"CREATE TABLE raw_orders_cdc AS SELECT * FROM read_csv_auto('{orders_csv}')")
        con.execute(
            f"CREATE TABLE dim_merchant_snapshot AS SELECT * FROM read_csv_auto('{merchants_csv}')"
        )
        con.execute(
            """
            CREATE TABLE raw_merchants AS
            SELECT merchant_id, merchant_name, category, tier, updated_at
            FROM dim_merchant_snapshot
            WHERE dbt_valid_to IS NULL
            """
        )

        # 1. Verify stg_orders deduplication & normalization
        con.execute(f"CREATE OR REPLACE VIEW stg_orders AS {stg_sql}")
        stg_rows = con.execute(
            "SELECT order_id, version, status, payment_method FROM stg_orders ORDER BY order_id"
        ).fetchall()
        assert stg_rows == [
            ("o1", 2, "paid", "card"),
            ("o2", 2, "paid", "fpx"),
            ("o3", 1, "cancelled", "wallet"),
        ]

        # 2. Full refresh fct_orders, then incremental merge guarding against stale version=1
        con.execute(f"CREATE TABLE fct_orders AS {fct_full_sql}")
        con.execute(
            """
            INSERT INTO raw_orders_cdc VALUES
                ('o1', 1, 'm1', 'u1', 'pending', 9999, 0, 'card', '2025-03-01 09:00:00', '2025-03-01 12:05:00'),
                ('o1', 3, 'm1', 'u1', 'refunded', 1200, 36, 'card', '2025-03-01 09:00:00', '2025-03-01 12:10:00'),
                ('o4', 1, 'm2', 'u4', 'paid', 3500, 105, 'fpx', '2025-03-01 12:15:00', '2025-03-01 12:15:00')
            """
        )
        con.execute(
            f"""
            MERGE INTO fct_orders AS target
            USING ({fct_inc_sql}) AS src
            ON target.order_id = src.order_id
            WHEN MATCHED THEN UPDATE SET
                version = src.version,
                merchant_id = src.merchant_id,
                user_id = src.user_id,
                status = src.status,
                amount_cents = src.amount_cents,
                fee_cents = src.fee_cents,
                payment_method = src.payment_method,
                created_at = src.created_at,
                updated_at = src.updated_at
            WHEN NOT MATCHED THEN INSERT (
                order_id, version, merchant_id, user_id, status,
                amount_cents, fee_cents, payment_method, created_at, updated_at
            ) VALUES (
                src.order_id, src.version, src.merchant_id, src.user_id, src.status,
                src.amount_cents, src.fee_cents, src.payment_method, src.created_at, src.updated_at
            )
            """
        )
        fct_rows = con.execute(
            "SELECT order_id, version, status, amount_cents FROM fct_orders ORDER BY order_id"
        ).fetchall()
        assert fct_rows == [
            ("o1", 3, "refunded", 1200),
            ("o2", 2, "paid", 2400),
            ("o3", 1, "cancelled", 900),
            ("o4", 1, "paid", 3500),
        ]

        # 2b. Inject an isolated stale staging override (version=2 < existing 3, newer updated_at)
        con.execute(
            """
            CREATE OR REPLACE TEMP TABLE stg_orders_override AS
            SELECT * FROM (VALUES
                ('o1', 2::BIGINT, 'm1', 'u1', 'stale_override', 99999::BIGINT, 0::BIGINT, 'card',
                 TIMESTAMP '2025-03-01 09:00:00', TIMESTAMP '2025-03-01 12:30:00'),
                ('o5', 1::BIGINT, 'm2', 'u5', 'paid', 4100::BIGINT, 123::BIGINT, 'fpx',
                 TIMESTAMP '2025-02-28 20:00:00', TIMESTAMP '2025-02-28 20:00:00')
            ) AS t(order_id, version, merchant_id, user_id, status, amount_cents, fee_cents, payment_method, created_at, updated_at)
            """
        )
        fct_inc_override_sql = re.sub(
            r"\bfrom\s+stg_orders\b", "from stg_orders_override", fct_inc_sql, flags=re.IGNORECASE
        )
        con.execute(
            f"""
            MERGE INTO fct_orders AS target
            USING ({fct_inc_override_sql}) AS src
            ON target.order_id = src.order_id
            WHEN MATCHED THEN UPDATE SET
                version = src.version,
                merchant_id = src.merchant_id,
                user_id = src.user_id,
                status = src.status,
                amount_cents = src.amount_cents,
                fee_cents = src.fee_cents,
                payment_method = src.payment_method,
                created_at = src.created_at,
                updated_at = src.updated_at
            WHEN NOT MATCHED THEN INSERT (
                order_id, version, merchant_id, user_id, status,
                amount_cents, fee_cents, payment_method, created_at, updated_at
            ) VALUES (
                src.order_id, src.version, src.merchant_id, src.user_id, src.status,
                src.amount_cents, src.fee_cents, src.payment_method, src.created_at, src.updated_at
            )
            """
        )
        fct_rows_after_override = con.execute(
            "SELECT order_id, version, status, amount_cents FROM fct_orders ORDER BY order_id"
        ).fetchall()
        assert fct_rows_after_override == [
            ("o1", 3, "refunded", 1200),
            ("o2", 2, "paid", 2400),
            ("o3", 1, "cancelled", 900),
            ("o4", 1, "paid", 3500),
            ("o5", 1, "paid", 4100),
        ]

        # 3. Verify snapshot source select compiles & runs cleanly
        snap_src_rows = con.execute(snap_sql).fetchall()
        assert len(snap_src_rows) == 2

        # 4. Run singular SCD-2 test against clean seed -> MUST return 0 rows
        assert con.execute(audit_sql).fetchall() == []

        # 5. Simulate valid SCD-2 update on m2 -> still 0 violations
        con.execute(
            """
            UPDATE dim_merchant_snapshot
            SET dbt_valid_to = TIMESTAMP '2025-03-02 00:00:00'
            WHERE merchant_id = 'm2' AND dbt_valid_to IS NULL;
            INSERT INTO dim_merchant_snapshot VALUES (
                'm2', 'Laksa Express', 'food', 'pro',
                TIMESTAMP '2025-03-02 00:00:00', 'scd-m2-v2',
                TIMESTAMP '2025-03-02 00:00:00', TIMESTAMP '2025-03-02 00:00:00', NULL
            );
            """
        )
        assert con.execute(audit_sql).fetchall() == []

        # 6. Inject 0-active-row merchant (m3) AND 2-active-row merchant (m2 duplicate) -> MUST catch BOTH!
        con.execute(
            """
            INSERT INTO dim_merchant_snapshot VALUES
                ('m3', 'Closed Shop', 'retail', 'starter',
                 TIMESTAMP '2025-01-01 00:00:00', 'scd-m3-v1',
                 TIMESTAMP '2025-01-01 00:00:00', TIMESTAMP '2025-01-01 00:00:00', TIMESTAMP '2025-01-10 00:00:00'),
                ('m2', 'Laksa Express', 'food', 'enterprise',
                 TIMESTAMP '2025-03-03 00:00:00', 'scd-m2-dup',
                 TIMESTAMP '2025-03-03 00:00:00', TIMESTAMP '2025-03-03 00:00:00', NULL);
            """
        )
        violations = sorted(con.execute(audit_sql).fetchall())
        assert violations == [
            ("m2", 2),
            ("m3", 0),
        ]
    finally:
        con.close()
