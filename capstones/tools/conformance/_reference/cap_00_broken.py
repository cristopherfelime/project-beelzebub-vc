#!/usr/bin/env python3
"""Realistic broken adapter for cap-00 (accepts negative amounts, uses random uuid4 IDs)."""

from __future__ import annotations

import argparse
import json
import uuid
from pathlib import Path
from typing import Any


def handle(payload: dict[str, Any]) -> dict[str, Any]:
    out_batches: list[dict[str, Any]] = []
    for batch in payload["batches"]:
        accepted: list[dict[str, Any]] = []
        rejected: list[dict[str, Any]] = []
        totals: dict[str, int] = {}
        for idx, row in enumerate(batch):
            try:
                val = float(row.get("amount", "bad"))
                if val != val:
                    raise ValueError("nan")
            except (TypeError, ValueError):
                rejected.append({"index": idx, "reason": "parse error"})
                continue
            minor = int(val * 100)  # float truncation trap + accepts negatives and empty order_id
            currency = str(row.get("currency", ""))
            accepted.append(
                {
                    "order_id": str(row.get("order_id", "")),
                    "currency": currency,
                    "amount_minor": minor,
                    "record_id": str(uuid.uuid4()),  # unstable across replays
                }
            )
            totals[currency] = totals.get(currency, 0) + minor
        out_batches.append({"accepted": accepted, "rejected": rejected, "totals_minor": totals})
    return {"batches": out_batches}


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
