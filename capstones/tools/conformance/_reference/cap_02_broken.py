#!/usr/bin/env python3
"""Realistic broken adapter for cap-02 (stale version downgrade, missing lateness/DLQ error)."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any


def handle(payload: dict[str, Any]) -> dict[str, Any]:
    state: dict[str, dict[str, int]] = {}
    dlq: list[dict[str, Any]] = []
    for rec in payload["records"]:
        offset = int(rec["offset"])
        raw = rec.get("raw", "")
        try:
            obj = json.loads(raw)
        except (TypeError, json.JSONDecodeError):
            # Bug: routes poison pill twice and omits error string
            dlq.append({"offset": offset, "error": ""})
            dlq.append({"offset": offset, "error": ""})
            continue
        if not isinstance(obj, dict) or "entity_id" not in obj:
            continue  # Bug: silently drops malformed schema record
        # Bug: blindly overwrites state with stale/late versions
        state[str(obj["entity_id"])] = {
            "version": int(obj["version"]),
            "amount_minor": int(obj["amount_minor"]),
            "event_ts": int(obj["event_ts"]),
        }
    return {"state": state, "duplicates": [], "stale": [], "late": [], "dlq": dlq}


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
