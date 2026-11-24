#!/usr/bin/env python3
"""Verification harness for INC-08: Logical-date backfill, atomic overwrite & sensor pool."""

from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone
import importlib.util
import sqlite3
import sys
from pathlib import Path

INCIDENT_DIR = Path(__file__).resolve().parent


def _load_dag_module(target_name: str):
    module_path = INCIDENT_DIR / target_name / "dag_runner.py"
    spec = importlib.util.spec_from_file_location(f"inc08_dag_{target_name}", module_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {module_path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _seed_events(conn: sqlite3.Connection, today_str: str) -> None:
    rows = [
        ("ev-01", "2025-03-10", "m-101", 1200),
        ("ev-02", "2025-03-10", "m-101", 800),
        ("ev-03", "2025-03-10", "m-102", 5000),
        ("ev-04", "2025-03-11", "m-101", 3100),
        ("ev-05", "2025-03-12", "m-103", 4500),
        ("ev-99", today_str, "m-101", 99999),
    ]
    conn.executemany(
        "INSERT INTO raw_events (event_id, event_date, merchant_id, amount_cents) VALUES (?, ?, ?, ?)",
        rows,
    )
    conn.commit()


def _simulate_4slot_pool(tasks: list[dict[str, object]], max_ticks: int = 25) -> tuple[bool, str]:
    """Simulate a 4-slot Airflow default_pool where sensors block if they never yield slots."""
    by_id = {str(t["task_id"]): dict(t) for t in tasks}
    required_sensors = [f"wait_orders_p{idx}" for idx in range(4)]
    for name in [*required_sensors, "stage_upstream_partitions", "build_revenue_mart"]:
        if name not in by_id:
            return False, f"DAG missing required task {name!r}"

    pool_slots = 4
    upstream_ready = False
    completed: set[str] = set()
    # Queue puts sensors first so 4 poke sensors exhaust the pool if non-yielding
    ready_queue: list[str] = [*required_sensors, "stage_upstream_partitions"]
    running: dict[str, int] = {}
    rescheduled_at: dict[str, int] = {}

    for tick in range(max_ticks):
        for tid in list(rescheduled_at):
            if rescheduled_at[tid] <= tick and tid not in completed and tid not in running:
                del rescheduled_at[tid]
                if tid not in ready_queue:
                    ready_queue.append(tid)

        build_deps = [str(d) for d in by_id["build_revenue_mart"].get("depends_on", [])]
        if (
            "build_revenue_mart" not in completed
            and "build_revenue_mart" not in running
            and "build_revenue_mart" not in ready_queue
            and all(dep in completed for dep in build_deps)
        ):
            ready_queue.append("build_revenue_mart")

        while len(running) < pool_slots and ready_queue:
            tid = ready_queue.pop(0)
            task = by_id[tid]
            if task.get("type") == "sensor":
                mode = str(task.get("mode", "poke")).lower()
                if mode == "poke":
                    running[tid] = -1  # holds slot until upstream_ready
                elif mode in ("reschedule", "deferrable"):
                    if upstream_ready:
                        completed.add(tid)
                    else:
                        interval = max(1, int(task.get("poke_interval", 2)))
                        rescheduled_at[tid] = tick + interval
                else:
                    return False, f"Unsupported sensor mode {mode!r} on {tid}"
            else:
                running[tid] = int(task.get("duration_ticks", 1))

        finished_now: list[str] = []
        for tid in list(running):
            task = by_id[tid]
            if task.get("type") == "sensor":
                if upstream_ready:
                    finished_now.append(tid)
            else:
                running[tid] -= 1
                if running[tid] <= 0:
                    finished_now.append(tid)

        for tid in finished_now:
            del running[tid]
            completed.add(tid)
            if by_id[tid].get("sets_ready"):
                upstream_ready = True

        if "build_revenue_mart" in completed:
            return True, f"DAG completed all tasks cleanly in {tick + 1} ticks"

    return False, (
        f"4-slot default_pool deadlocked after {max_ticks} ticks "
        f"(running={sorted(running)}, completed={sorted(completed)})"
    )


def run_verification(target_name: str) -> int:
    target_dir = INCIDENT_DIR / target_name
    if not target_dir.is_dir():
        print(f"[FAIL] Target directory does not exist: {target_dir}")
        if target_name == "work":
            print(f"Hint: Run exercises/python/.venv/bin/python incidents/arena.py init {INCIDENT_DIR.name}")
        return 1

    failures: list[str] = []
    today_str = datetime.now(timezone.utc).date().isoformat()
    if today_str.startswith("2025-03-"):
        today_str = (datetime.now(timezone.utc).date() + timedelta(days=400)).isoformat()

    conn = sqlite3.connect(":memory:")
    try:
        mod = _load_dag_module(target_name)
        mod.init_warehouse(conn)
        _seed_events(conn, today_str)

        # 1. Backfill must route strictly by logical_date, never datetime.now()
        mod.run_backfill_range(conn, ["2025-03-10", "2025-03-11"])
        today_rows = conn.execute(
            "SELECT * FROM daily_merchant_revenue WHERE partition_date = ?",
            (today_str,),
        ).fetchall()
        mar10_rows = conn.execute(
            "SELECT merchant_id, total_cents, event_count FROM daily_merchant_revenue "
            "WHERE partition_date = '2025-03-10' ORDER BY merchant_id",
        ).fetchall()
        mar11_rows = conn.execute(
            "SELECT merchant_id, total_cents, event_count FROM daily_merchant_revenue "
            "WHERE partition_date = '2025-03-11' ORDER BY merchant_id",
        ).fetchall()

        if today_rows:
            failures.append(
                f"Backfill wrote {len(today_rows)} rows to wall-clock date {today_str} instead of logical_date"
            )
        elif mar10_rows != [("m-101", 2000, 2), ("m-102", 5000, 1)] or mar11_rows != [("m-101", 3100, 1)]:
            failures.append(f"Historical backfill rows incorrect: mar10={mar10_rows}, mar11={mar11_rows}")
        else:
            print("[PASS] Backfill partitioned strictly by logical_date without wall-clock drift")

        # 2. Atomic rollback on simulated post-write crash
        try:
            mod.extract_and_load_partition(conn, "2025-03-12", fail_after_write=True)
            failures.append("Expected RuntimeError when fail_after_write=True")
        except RuntimeError:
            partial = conn.execute(
                "SELECT * FROM daily_merchant_revenue WHERE partition_date = '2025-03-12'"
            ).fetchall()
            if partial:
                failures.append(f"Non-atomic failure left partial rows in 2025-03-12: {partial}")
            else:
                print("[PASS] Failed partition load rolled back atomically with zero partial rows")

        # 3. Idempotent retry / replay without duplicate partition rows
        mod.extract_and_load_partition(conn, "2025-03-12")
        mod.extract_and_load_partition(conn, "2025-03-12")
        mod.extract_and_load_partition(conn, "2025-03-10")

        dups = conn.execute(
            "SELECT partition_date, merchant_id, COUNT(*) "
            "FROM daily_merchant_revenue GROUP BY partition_date, merchant_id HAVING COUNT(*) > 1"
        ).fetchall()
        mar12_rows = conn.execute(
            "SELECT merchant_id, total_cents, event_count FROM daily_merchant_revenue "
            "WHERE partition_date = '2025-03-12'"
        ).fetchall()
        if dups or mar12_rows != [("m-103", 4500, 1)]:
            failures.append(f"Retry/replay broke idempotency: dups={dups}, mar12={mar12_rows}")
        else:
            print("[PASS] Partition retry/replay is 100% idempotent with zero duplicate rows")

        # 4. 4-slot pool sensor deadlock simulation
        dag_ok, dag_msg = _simulate_4slot_pool(mod.get_dag_definition())
        if not dag_ok:
            failures.append(dag_msg)
        else:
            print(f"[PASS] {dag_msg}")
    except Exception as exc:
        failures.append(f"Verification crashed: {type(exc).__name__}: {exc}")
    finally:
        conn.close()

    if failures:
        for msg in failures:
            print(f"[FAIL] {msg}")
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify INC-08 remediation")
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
