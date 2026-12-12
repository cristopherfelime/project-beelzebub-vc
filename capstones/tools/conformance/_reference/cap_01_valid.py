#!/usr/bin/env python3
"""Reference valid adapter for cap-01 (idempotent medallion replay, SCD-2, quarantine)."""

from __future__ import annotations

import argparse
import json
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any


def _parse_minor(raw: Any) -> int | None:
    if not isinstance(raw, str) or not raw.strip():
        return None
    try:
        dec = Decimal(raw.strip())
    except InvalidOperation:
        return None
    if not dec.is_finite() or dec < 0:
        return None
    scaled = dec * Decimal("100")
    if scaled != scaled.to_integral_value():
        return None
    return int(scaled)


def handle(payload: dict[str, Any]) -> dict[str, Any]:
    merchant_events: dict[str, dict[str, tuple[str, str]]] = {}
    orders_by_id: dict[str, dict[str, Any]] = {}
    quarantined: set[str] = set()

    for batch in payload["batches"]:
        for m in batch.get("merchants", []):
            mid = str(m["merchant_id"])
            eff = str(m["effective_at"])
            merchant_events.setdefault(mid, {})[eff] = (str(m["name"]), str(m["tier"]))

        for o in batch.get("orders", []):
            oid = str(o.get("order_id") or "").strip()
            minor = _parse_minor(o.get("amount"))
            currency = str(o.get("currency") or "").strip().upper()
            event_date = str(o.get("event_date") or "").strip()
            if not oid or minor is None or not currency or not event_date:
                quarantined.add(oid or "<missing>")
                continue
            orders_by_id[oid] = {
                "order_id": oid,
                "currency": currency,
                "amount_minor": minor,
                "event_date": event_date,
            }

    dimension: list[dict[str, Any]] = []
    for mid in sorted(merchant_events):
        ordered = sorted(merchant_events[mid].items(), key=lambda kv: kv[0])
        deduped: list[tuple[str, str, str]] = []
        for eff, (name, tier) in ordered:
            if deduped and deduped[-1][1] == name and deduped[-1][2] == tier:
                continue
            deduped.append((eff, name, tier))
        for idx, (eff, name, tier) in enumerate(deduped):
            is_last = idx == len(deduped) - 1
            valid_to = None if is_last else deduped[idx + 1][0]
            dimension.append(
                {
                    "merchant_id": mid,
                    "name": name,
                    "tier": tier,
                    "valid_from": eff,
                    "valid_to": valid_to,
                    "is_current": is_last,
                }
            )

    gold_totals: dict[str, dict[str, int]] = {}
    for rec in orders_by_id.values():
        day_map = gold_totals.setdefault(rec["event_date"], {})
        day_map[rec["currency"]] = day_map.get(rec["currency"], 0) + rec["amount_minor"]

    return {
        "dimension": dimension,
        "gold_totals_minor": gold_totals,
        "quarantined_order_ids": sorted(quarantined),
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
