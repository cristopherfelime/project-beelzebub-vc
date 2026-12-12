#!/usr/bin/env python3
"""Realistic broken adapter for cap-01 (append-only replay duplicates, DO NOTHING starvation)."""

from __future__ import annotations

import argparse
import json
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any


def handle(payload: dict[str, Any]) -> dict[str, Any]:
    dimension: list[dict[str, Any]] = []
    seen_orders: dict[str, dict[str, Any]] = {}
    quarantined: list[str] = []

    for batch in payload["batches"]:
        # Bug 1: blindly appends every merchant event with is_current=True (overlaps + duplicates)
        for m in batch.get("merchants", []):
            dimension.append(
                {
                    "merchant_id": m["merchant_id"],
                    "name": m["name"],
                    "tier": m["tier"],
                    "valid_from": m["effective_at"],
                    "valid_to": None,
                    "is_current": True,
                }
            )
        # Bug 2: ON CONFLICT DO NOTHING starves historical corrections
        for o in batch.get("orders", []):
            oid = str(o.get("order_id") or "")
            try:
                dec = Decimal(str(o.get("amount")))
                if dec < 0:
                    quarantined.append(oid)
                    continue
            except InvalidOperation:
                quarantined.append(oid)
                continue
            if oid not in seen_orders:
                seen_orders[oid] = {
                    "event_date": o["event_date"],
                    "currency": o["currency"],
                    "amount_minor": int(dec * 100),
                }

    totals: dict[str, dict[str, int]] = {}
    for rec in seen_orders.values():
        d = totals.setdefault(rec["event_date"], {})
        d[rec["currency"]] = d.get(rec["currency"], 0) + rec["amount_minor"]

    return {
        "dimension": dimension,
        "gold_totals_minor": totals,
        "quarantined_order_ids": sorted(set(quarantined)),
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    req = json.loads(Path(args.input).read_text(encoding="utf-8"))
    resp = {
        "contract_version": req["contract_version"],
        "case_id": req["case_id"],
        "result": handle(req["payload"]),
    }
    Path(args.output).write_text(json.dumps(resp, sort_keys=True), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
