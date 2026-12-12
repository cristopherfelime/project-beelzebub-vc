#!/usr/bin/env python3
"""Reference valid adapter for cap-00 (exact Decimal money, quarantine, stable uuid5 IDs)."""

from __future__ import annotations

import argparse
import json
import uuid
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

NAMESPACE = uuid.UUID("6f9619ff-8b86-d011-b42d-00cf4fc964ff")
VALID_CURRENCIES = {"USD", "MYR", "EUR", "SGD", "GBP"}


def _parse_minor(raw_amount: Any) -> int:
    if not isinstance(raw_amount, str) or not raw_amount.strip():
        raise ValueError("amount must be a non-empty string")
    try:
        dec = Decimal(raw_amount.strip())
    except InvalidOperation as exc:
        raise ValueError(f"invalid decimal amount: {raw_amount!r}") from exc
    if not dec.is_finite():
        raise ValueError("non-finite amount")
    if dec < 0:
        raise ValueError("negative amount")
    scaled = dec * Decimal("100")
    if scaled != scaled.to_integral_value():
        raise ValueError("more than 2 decimal places")
    return int(scaled)


def handle(payload: dict[str, Any]) -> dict[str, Any]:
    out_batches: list[dict[str, Any]] = []
    for batch in payload["batches"]:
        accepted: list[dict[str, Any]] = []
        rejected: list[dict[str, Any]] = []
        totals: dict[str, int] = {}
        for idx, row in enumerate(batch):
            order_id = str(row.get("order_id") or "").strip()
            currency = str(row.get("currency") or "").strip().upper()
            if not order_id:
                rejected.append({"index": idx, "reason": "missing order_id"})
                continue
            if currency not in VALID_CURRENCIES:
                rejected.append({"index": idx, "reason": f"unsupported currency {currency!r}"})
                continue
            try:
                minor = _parse_minor(row.get("amount"))
            except ValueError as exc:
                rejected.append({"index": idx, "reason": str(exc)})
                continue
            record_id = str(uuid.uuid5(NAMESPACE, f"{order_id}:{currency}:{minor}"))
            accepted.append(
                {
                    "order_id": order_id,
                    "currency": currency,
                    "amount_minor": minor,
                    "record_id": record_id,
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
