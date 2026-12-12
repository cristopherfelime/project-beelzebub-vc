#!/usr/bin/env python3
"""Realistic broken adapter for cap-03 (ignores cancellation, leaks handles, unbounded queue)."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any


def handle(payload: dict[str, Any]) -> dict[str, Any]:
    items = payload["items"]
    # Bug: ignores cancel_at_index and fail_at_index, leaks 2 handles, exceeds bound
    out = [{"id": it["id"], "digest": (int(it["value"]) * 2654435761) % 4294967296} for it in items]
    return {
        "results": out,
        "cancelled": False,
        "error": None,
        "open_handles": 2,
        "max_in_flight": int(payload["queue_capacity"]) + int(payload["workers"]) + 10,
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
