#!/usr/bin/env python3
"""Reference valid adapter for cap-02 (monotonic version guard, watermark lateness, DLQ)."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

REQUIRED_KEYS = ("event_id", "entity_id", "version", "amount_minor", "event_ts")


def handle(payload: dict[str, Any]) -> dict[str, Any]:
    allowed_lateness = int(payload["allowed_lateness_s"])
    state: dict[str, dict[str, int]] = {}
    seen_events: set[tuple[str, int]] = set()
    duplicates: list[int] = []
    stale: list[int] = []
    late: list[int] = []
    dlq: list[dict[str, Any]] = []
    watermark: int | None = None

    for rec in payload["records"]:
        offset = int(rec["offset"])
        raw = rec.get("raw", "")
        try:
            obj = json.loads(raw)
        except (TypeError, json.JSONDecodeError) as exc:
            dlq.append({"offset": offset, "raw": raw, "error": f"invalid json: {exc}"})
            continue
        if not isinstance(obj, dict) or any(k not in obj for k in REQUIRED_KEYS):
            dlq.append({"offset": offset, "raw": raw, "error": "missing required CDC fields"})
            continue
        try:
            event_id = str(obj["event_id"])
            entity_id = str(obj["entity_id"])
            version = int(obj["version"])
            amount_minor = int(obj["amount_minor"])
            event_ts = int(obj["event_ts"])
        except (TypeError, ValueError) as exc:
            dlq.append({"offset": offset, "raw": raw, "error": f"invalid field types: {exc}"})
            continue

        dedup_key = (event_id, version)
        if dedup_key in seen_events:
            duplicates.append(offset)
            continue
        seen_events.add(dedup_key)

        if watermark is not None and (watermark - event_ts) > allowed_lateness:
            late.append(offset)
            continue

        current = state.get(entity_id)
        if current is not None and current["version"] >= version:
            stale.append(offset)
            continue

        state[entity_id] = {
            "version": version,
            "amount_minor": amount_minor,
            "event_ts": event_ts,
        }
        watermark = event_ts if watermark is None else max(watermark, event_ts)

    return {
        "state": state,
        "duplicates": duplicates,
        "stale": stale,
        "late": late,
        "dlq": dlq,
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
