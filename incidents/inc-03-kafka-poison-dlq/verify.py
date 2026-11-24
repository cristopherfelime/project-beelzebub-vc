#!/usr/bin/env python3
"""Verification harness for INC-03: Poison-pill DLQ, Decimal precision, and version ordering."""

from __future__ import annotations

import argparse
from decimal import Decimal
import importlib.util
import json
import sys
from pathlib import Path

INCIDENT_DIR = Path(__file__).resolve().parent


def _load_consumer_module(target_name: str):
    module_path = INCIDENT_DIR / target_name / "consumer.py"
    spec = importlib.util.spec_from_file_location(f"inc03_consumer_{target_name}", module_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {module_path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def run_verification(target_name: str) -> int:
    target_dir = INCIDENT_DIR / target_name
    if not target_dir.is_dir():
        print(f"[FAIL] Target directory does not exist: {target_dir}")
        if target_name == "work":
            print(f"Hint: Run exercises/python/.venv/bin/python incidents/arena.py init {INCIDENT_DIR.name}")
        return 1

    failures: list[str] = []

    dirty_batch = [
        {
            "partition": 3,
            "offset": 0,
            "raw_payload": '{"order_id": "ord-100", "account_id": "acct-1", "amount": 0.10, "version": 1, "status": "SETTLED"}',
        },
        {
            "partition": 3,
            "offset": 1,
            "raw_payload": "{CORRUPT_POISON_PILL_NO_CLOSING_BRACE",
        },
        {
            "partition": 3,
            "offset": 2,
            "raw_payload": json.dumps(
                {
                    "order_id": "ord-101",
                    "account_id": "acct-1",
                    "amount": "0.20",
                    "version": 1,
                    "status": "SETTLED",
                }
            ),
        },
        {
            "partition": 3,
            "offset": 3,
            "raw_payload": json.dumps(
                {
                    "order_id": "ord-200",
                    "account_id": "acct-2",
                    "amount": "50.00",
                    "version": 3,
                    "status": "SETTLED",
                }
            ),
        },
        {
            "partition": 3,
            "offset": 4,
            "raw_payload": json.dumps(
                {
                    "order_id": "ord-200",
                    "account_id": "acct-2",
                    "amount": "50.00",
                    "version": 1,
                    "status": "PENDING",
                }
            ),
        },
        {
            "partition": 3,
            "offset": 5,
            "raw_payload": json.dumps({"order_id": "ord-bad", "amount": "not-a-number"}),
        },
    ]

    try:
        mod = _load_consumer_module(target_name)
        consumer = mod.LedgerConsumer()
        summary = consumer.consume_batch(dirty_batch)

        if consumer.last_committed_offset != 5:
            failures.append(
                f"Consumer did not advance past poison pills to offset 5; last_committed_offset={consumer.last_committed_offset}"
            )
        else:
            print("[PASS] Consumer processed dirty batch without rewind livelock (offset=5)")

        dlq_offsets = [item.get("offset") for item in consumer.dlq]
        if dlq_offsets != [1, 5]:
            failures.append(f"Expected DLQ offsets [1, 5], got {dlq_offsets}")
        else:
            first_dlq = consumer.dlq[0]
            if (
                first_dlq.get("raw_payload") != "{CORRUPT_POISON_PILL_NO_CLOSING_BRACE"
                or not first_dlq.get("error")
            ):
                failures.append(f"DLQ entry missing raw payload or error metadata: {first_dlq}")
            else:
                print(f"[PASS] Poison pills isolated into DLQ with metadata: offsets={dlq_offsets}")

        acct1_balance = consumer.get_balance("acct-1")
        if not isinstance(acct1_balance, Decimal) or acct1_balance != Decimal("0.30"):
            failures.append(
                f"Expected acct-1 balance to be exact Decimal('0.30'), got {type(acct1_balance).__name__}({acct1_balance!r})"
            )
        elif consumer.get_balance_cents("acct-1") != 30:
            failures.append(f"Expected acct-1 cents == 30, got {consumer.get_balance_cents('acct-1')}")
        else:
            print("[PASS] Exact Decimal monetary arithmetic verified: Decimal('0.10') + Decimal('0.20') == Decimal('0.30')")

        ord200 = consumer.order_state.get("ord-200")
        acct2_balance = consumer.get_balance("acct-2")
        if not ord200 or ord200.get("version") != 3 or ord200.get("status") != "SETTLED":
            failures.append(f"Out-of-order replay regressed ord-200 state: {ord200}")
        elif not isinstance(acct2_balance, Decimal) or acct2_balance != Decimal("50.00"):
            failures.append(f"Expected acct-2 exact Decimal('50.00') without double-credit, got {acct2_balance!r}")
        else:
            print(
                f"[PASS] Monotonic version guard preserved ord-200 version=3 SETTLED (summary={summary})"
            )
    except Exception as exc:
        failures.append(f"Consumer crashed on dirty batch: {type(exc).__name__}: {exc}")

    if failures:
        for msg in failures:
            print(f"[FAIL] {msg}")
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify INC-03 remediation")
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
