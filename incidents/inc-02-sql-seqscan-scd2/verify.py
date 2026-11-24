#!/usr/bin/env python3
"""Verification harness for INC-02: Sargable SQL index seek & atomic SCD Type 2 backfill."""

from __future__ import annotations

import argparse
import importlib.util
import sqlite3
import sys
from pathlib import Path

INCIDENT_DIR = Path(__file__).resolve().parent


def _load_loader_module(target_name: str):
    module_path = INCIDENT_DIR / target_name / "scd2_loader.py"
    spec = importlib.util.spec_from_file_location(f"inc02_loader_{target_name}", module_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {module_path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _seed_orders(conn: sqlite3.Connection) -> None:
    rows: list[tuple[str, str, int, str]] = []
    for day_idx in range(5):
        day = f"2026-11-{20 + day_idx:02d}"
        for m_idx in range(10):
            merchant_id = f"m-{100 + m_idx}"
            for o_idx in range(10):
                order_id = f"ord-{day_idx}-{m_idx}-{o_idx}"
                ts = f"{day}T{o_idx:02d}:15:00Z"
                rows.append((order_id, merchant_id, 1500 + o_idx * 100, ts))
    conn.executemany(
        "INSERT INTO orders (order_id, merchant_id, amount_cents, created_at) VALUES (?, ?, ?, ?)",
        rows,
    )
    conn.commit()


def _check_scd2_invariants(conn: sqlite3.Connection) -> list[str]:
    errors: list[str] = []
    dups = conn.execute(
        """
        SELECT merchant_id, COUNT(*)
        FROM dim_merchant_scd2
        WHERE is_current = 1
        GROUP BY merchant_id
        HAVING COUNT(*) != 1
        """
    ).fetchall()
    if dups:
        errors.append(f"Expected exactly 1 is_current=1 row per merchant, violations: {dups}")

    rows = conn.execute(
        """
        SELECT merchant_id, tier, effective_from, effective_to, is_current
        FROM dim_merchant_scd2
        ORDER BY merchant_id ASC, effective_from ASC, sk ASC
        """
    ).fetchall()

    by_merchant: dict[str, list[tuple[str, str, str | None, int]]] = {}
    for merchant_id, tier, eff_from, eff_to, is_curr in rows:
        by_merchant.setdefault(merchant_id, []).append((tier, eff_from, eff_to, is_curr))

    for merchant_id, history in by_merchant.items():
        current_count = sum(1 for _, _, _, curr in history if curr == 1)
        if current_count != 1:
            errors.append(f"{merchant_id} has {current_count} is_current=1 rows (expected 1)")
        for idx, (_, eff_from, eff_to, is_curr) in enumerate(history):
            is_last = idx == len(history) - 1
            if is_last:
                if is_curr != 1 or eff_to is not None:
                    errors.append(
                        f"{merchant_id} latest version must have is_current=1 and effective_to=NULL; "
                        f"got is_current={is_curr} effective_to={eff_to}"
                    )
            else:
                if is_curr != 0 or eff_to is None:
                    errors.append(
                        f"{merchant_id} historical version #{idx} must be closed; "
                        f"got is_current={is_curr} effective_to={eff_to}"
                    )
                elif eff_from >= eff_to:
                    errors.append(f"{merchant_id} invalid interval [{eff_from}, {eff_to})")
                next_from = history[idx + 1][1]
                if eff_to is not None and eff_to > next_from:
                    errors.append(
                        f"{merchant_id} overlapping intervals: prev effective_to={eff_to} > next effective_from={next_from}"
                    )
    return errors


def run_verification(target_name: str) -> int:
    target_dir = INCIDENT_DIR / target_name
    if not target_dir.is_dir():
        print(f"[FAIL] Target directory does not exist: {target_dir}")
        if target_name == "work":
            print(f"Hint: Run exercises/python/.venv/bin/python incidents/arena.py init {INCIDENT_DIR.name}")
        return 1

    failures: list[str] = []
    conn = sqlite3.connect(":memory:")

    try:
        mod = _load_loader_module(target_name)
        mod.init_schema(conn)
        _seed_orders(conn)

        # 1. Verify SQLite EXPLAIN QUERY PLAN uses index seek (no full table SCAN)
        sql, params = mod.get_merchant_day_sql_and_params("m-102", "2026-11-23")
        plan_rows = conn.execute(f"EXPLAIN QUERY PLAN {sql}", params).fetchall()
        plan_text = " | ".join(str(r[3]) for r in plan_rows)
        if "SCAN orders" in plan_text or "SEARCH" not in plan_text or "USING INDEX" not in plan_text:
            failures.append(f"Expected SEARCH ... USING INDEX (no SCAN orders); got plan: {plan_text}")
        else:
            print(f"[PASS] Query plan uses composite index seek: {plan_text}")

        day_orders = mod.query_merchant_orders_for_day(conn, "m-102", "2026-11-23")
        expected_ids = [f"ord-3-2-{i}" for i in range(10)]
        actual_ids = [row[0] for row in day_orders]
        if actual_ids != expected_ids:
            failures.append(f"Daily merchant order query mismatch: expected {expected_ids}, got {actual_ids}")
        else:
            print("[PASS] Sargable daily merchant query returned all 10 expected orders in order")

        # 2. Multi-change out-of-order + duplicate timestamp backfill
        batch_1 = [
            {"merchant_id": "m-101", "tier": "bronze", "effective_from": "2026-11-20T00:00:00Z"},
            {"merchant_id": "m-101", "tier": "gold", "effective_from": "2026-11-21T00:00:00Z"},
            {"merchant_id": "m-102", "tier": "silver", "effective_from": "2026-11-21T00:00:00Z"},
            {"merchant_id": "m-102", "tier": "bronze", "effective_from": "2026-11-20T00:00:00Z"},
            {"merchant_id": "m-102", "tier": "gold", "effective_from": "2026-11-21T00:00:00Z"},
            {"merchant_id": "m-102", "tier": "platinum", "effective_from": "2026-11-22T00:00:00Z"},
            {"merchant_id": "m-103", "tier": "starter", "effective_from": "2026-11-20T00:00:00Z"},
            {"merchant_id": "m-103", "tier": "pro", "effective_from": "2026-11-22T00:00:00Z"},
        ]
        mod.apply_scd2_batch(conn, batch_1)

        inv_errors = _check_scd2_invariants(conn)
        if inv_errors:
            failures.extend(inv_errors)
        else:
            print("[PASS] Multi-change backfill produced single is_current=1 row per merchant with zero overlaps")

        m102_history = conn.execute(
            "SELECT tier, effective_from, effective_to, is_current "
            "FROM dim_merchant_scd2 WHERE merchant_id = 'm-102' ORDER BY effective_from ASC"
        ).fetchall()
        expected_m102 = [
            ("bronze", "2026-11-20T00:00:00Z", "2026-11-21T00:00:00Z", 0),
            ("gold", "2026-11-21T00:00:00Z", "2026-11-22T00:00:00Z", 0),
            ("platinum", "2026-11-22T00:00:00Z", None, 1),
        ]
        if m102_history != expected_m102:
            failures.append(f"m-102 SCD-2 timeline mismatch: expected {expected_m102}, got {m102_history}")
        else:
            print("[PASS] m-102 out-of-order + duplicate timestamp backfill resolved cleanly")

        # 3. Replay idempotency check
        snapshot_before = conn.execute(
            "SELECT merchant_id, tier, effective_from, effective_to, is_current "
            "FROM dim_merchant_scd2 ORDER BY merchant_id, effective_from, sk"
        ).fetchall()
        mod.apply_scd2_batch(conn, batch_1)
        snapshot_after = conn.execute(
            "SELECT merchant_id, tier, effective_from, effective_to, is_current "
            "FROM dim_merchant_scd2 ORDER BY merchant_id, effective_from, sk"
        ).fetchall()
        if snapshot_after != snapshot_before:
            failures.append(
                f"Batch replay is not idempotent: before={len(snapshot_before)} rows, after={len(snapshot_after)} rows"
            )
        else:
            print("[PASS] SCD-2 batch replay is 100% idempotent")

        # 4. Subsequent incremental batch
        batch_2 = [
            {"merchant_id": "m-101", "tier": "silver", "effective_from": "2026-11-23T00:00:00Z"},
            {"merchant_id": "m-104", "tier": "bronze", "effective_from": "2026-11-23T00:00:00Z"},
        ]
        mod.apply_scd2_batch(conn, batch_2)
        inc_errors = _check_scd2_invariants(conn)
        if inc_errors:
            failures.extend(inc_errors)
        else:
            m101_curr = conn.execute(
                "SELECT tier FROM dim_merchant_scd2 WHERE merchant_id='m-101' AND is_current=1"
            ).fetchone()
            if m101_curr != ("silver",):
                failures.append(f"Expected m-101 current tier 'silver', got {m101_curr}")
            else:
                print("[PASS] Incremental follow-up batch closed prior version and updated m-101 -> silver")
    except Exception as exc:
        failures.append(f"Verification crashed: {exc}")
    finally:
        conn.close()

    if failures:
        for msg in failures:
            print(f"[FAIL] {msg}")
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify INC-02 remediation")
    parser.add_argument(
        "--target",
        choices=("broken_service", "work", "reference_fix"),
        default="broken_service",
        help="Subdirectory to verify",
    )
    args = parser.parse_args()
    return run_verification(args.target)


if __name__ == "__main__":
    sys.exit(main())
