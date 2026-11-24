#!/usr/bin/env python3
"""Verification harness for INC-04: Point-in-Time feature leakage & LEFT JOIN TTL defaults."""

from __future__ import annotations

import argparse
import importlib.util
import sqlite3
import sys
from pathlib import Path

INCIDENT_DIR = Path(__file__).resolve().parent
BASE_TS = 1_760_000_000


def _load_pit_module(target_name: str):
    module_path = INCIDENT_DIR / target_name / "pit_join.py"
    spec = importlib.util.spec_from_file_location(f"inc04_pit_{target_name}", module_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {module_path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _seed_data(conn: sqlite3.Connection) -> None:
    labels = [
        # u-1: multiple past snapshots (choose latest <= event_ts)
        ("evt-1", "u-1", BASE_TS + 10_000, 0),
        # u-2: clean past snapshot + post-chargeback FUTURE snapshot (+7200s) that must NOT leak
        ("evt-2", "u-2", BASE_TS + 10_000, 1),
        # u-3: ONLY a future snapshot (+3600s) -> must preserve label with 0 defaults
        ("evt-3", "u-3", BASE_TS + 10_000, 1),
        # u-4: stale feature (>86400s old) -> must preserve label with 0 defaults
        ("evt-4", "u-4", BASE_TS + 200_000, 0),
        # u-5: cold-start user with zero feature snapshots -> must preserve label with 0 defaults
        ("evt-5", "u-5", BASE_TS + 10_000, 0),
    ]
    features = [
        ("u-1", BASE_TS + 2_000, 0, 1),
        ("u-1", BASE_TS + 9_500, 1, 3),
        ("u-2", BASE_TS + 8_000, 0, 2),
        ("u-2", BASE_TS + 17_200, 9, 14),
        ("u-3", BASE_TS + 13_600, 5, 8),
        ("u-4", BASE_TS + 50_000, 4, 7),
    ]
    conn.executemany(
        "INSERT INTO fraud_labels (event_id, user_id, event_ts, is_fraud) VALUES (?, ?, ?, ?)",
        labels,
    )
    conn.executemany(
        "INSERT INTO user_features (user_id, feature_ts, chargeback_count_24h, failed_txn_24h) "
        "VALUES (?, ?, ?, ?)",
        features,
    )
    conn.commit()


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
        mod = _load_pit_module(target_name)
        mod.init_schema(conn)
        _seed_data(conn)

        dataset = mod.build_training_dataset(conn, ttl_seconds=86400)
        by_event = {str(row["event_id"]): row for row in dataset}

        # 1. Zero label row drops (5/5 preserved)
        expected_events = {"evt-1", "evt-2", "evt-3", "evt-4", "evt-5"}
        if set(by_event.keys()) != expected_events or len(dataset) != 5:
            failures.append(
                f"Label preservation failed: expected {sorted(expected_events)}, got {sorted(by_event.keys())} (len={len(dataset)})"
            )
        else:
            print("[PASS] 100% of fraud_labels preserved (5/5 rows, cold-start & stale not dropped)")

        # 2. Strict causal timestamp check (no feature_ts > event_ts)
        for event_id, row in by_event.items():
            fts = row.get("feature_ts")
            ets = int(row["event_ts"])  # type: ignore[arg-type]
            if fts is not None and int(fts) > ets:  # type: ignore[arg-type]
                failures.append(f"Future leakage on {event_id}: feature_ts={fts} > event_ts={ets}")

        # 3. Validate each exact scenario
        if "evt-1" in by_event:
            r1 = by_event["evt-1"]
            if (r1.get("chargeback_count_24h"), r1.get("failed_txn_24h")) != (1, 3):
                failures.append(f"evt-1 should use latest valid PIT snapshot (1, 3), got {r1}")
            else:
                print("[PASS] evt-1 selected latest valid historical snapshot")

        if "evt-2" in by_event:
            r2 = by_event["evt-2"]
            if (r2.get("chargeback_count_24h"), r2.get("failed_txn_24h")) != (0, 2):
                failures.append(
                    f"evt-2 leaked future post-chargeback feature (expected (0, 2)), got {r2}"
                )
            else:
                print("[PASS] evt-2 excluded future post-chargeback row (+7200s)")

        if "evt-3" in by_event:
            r3 = by_event["evt-3"]
            if (
                r3.get("feature_ts") is not None
                or (r3.get("chargeback_count_24h"), r3.get("failed_txn_24h")) != (0, 0)
            ):
                failures.append(f"evt-3 (only future row exists) must default to (0, 0), got {r3}")
            else:
                print("[PASS] evt-3 ignored future-only row and defaulted features to 0")

        if "evt-4" in by_event:
            r4 = by_event["evt-4"]
            if (
                r4.get("feature_ts") is not None
                or (r4.get("chargeback_count_24h"), r4.get("failed_txn_24h")) != (0, 0)
            ):
                failures.append(f"evt-4 (stale >24h) must default features to 0, got {r4}")
            else:
                print("[PASS] evt-4 expired >24h TTL feature cleanly defaulted to 0")

        if "evt-5" in by_event:
            r5 = by_event["evt-5"]
            if (
                r5.get("feature_ts") is not None
                or (r5.get("chargeback_count_24h"), r5.get("failed_txn_24h")) != (0, 0)
            ):
                failures.append(f"evt-5 (cold-start) must default features to 0, got {r5}")
            else:
                print("[PASS] evt-5 cold-start entity cleanly preserved with 0 defaults")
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
    parser = argparse.ArgumentParser(description="Verify INC-04 remediation")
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
