#!/usr/bin/env python3
"""Realistic broken adapter for cap-07 (future leak, crashes on cache outage, wrong capacity math)."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any


def handle(payload: dict[str, Any]) -> dict[str, Any]:
    docs = payload["documents"]
    latest = {str(ev["entity_id"]): float(ev["feature_value"]) for ev in payload["events"]}
    responses: list[dict[str, Any]] = []
    for q in payload["queries"]:
        cache_ok = bool(q.get("cache_available", True))
        # Bug 1: leaks future feature; Bug 2: fails with 500 on cache outage instead of degraded 200
        responses.append(
            {
                "query_id": q["query_id"],
                "feature_value": latest.get(str(q["entity_id"])),
                "degraded": False,
                "status": 200 if cache_ok else 500,
                "retrieved": [docs[0]["doc_id"]],
            }
        )
    # Bug 3: ignores headroom and under-provisions replicas
    return {
        "responses": responses,
        "capacity": {"required_concurrency": 10.0, "replicas": 1, "monthly_cost_usd": 10.0},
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
