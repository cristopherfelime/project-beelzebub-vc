#!/usr/bin/env python3
"""Realistic broken adapter for cap-05 (cold ready returns 200, no queue cap, silent drift)."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any


def handle(payload: dict[str, Any]) -> dict[str, Any]:
    responses: list[dict[str, Any]] = []
    for op in payload["script"]:
        kind = op["op"]
        if kind in {"live", "ready"}:
            responses.append({"status": 200})  # Bug: /ready returns 200 before warmup
        elif kind == "warmup":
            responses.append({"status": 200, "completed": True})
        elif kind == "predict_burst":
            responses.append({"statuses": [200] * int(op["requests"])})  # Bug: unbounded queue
        elif kind == "drift_check":
            responses.append({"psi": 0.0, "action": "none"})  # Bug: suppresses drift alerts
    return {"responses": responses}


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
