#!/usr/bin/env python3
"""Realistic broken adapter for cap-04 (leaks future features, drops cold starts, skips embargo)."""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Any


def handle(payload: dict[str, Any]) -> dict[str, Any]:
    cutoff = int(payload["train_cutoff_ts"])
    weight = float(payload["model"]["weight"])
    bias = float(payload["model"]["bias"])

    # Bug 1: grabs latest feature ignoring event_ts (future leak) and TTL
    latest: dict[str, float] = {}
    for f in payload["features"]:
        latest[str(f["entity_id"])] = float(f["feature_value"])

    rows: list[dict[str, Any]] = []
    train_ids: list[str] = []
    test_ids: list[str] = []
    for lbl in payload["labels"]:
        eid = str(lbl["entity_id"])
        if eid not in latest:
            continue  # Bug 2: INNER JOIN drops cold-start rows
        rid = str(lbl["row_id"])
        ets = int(lbl["event_ts"])
        rows.append({"row_id": rid, "entity_id": eid, "event_ts": ets, "feature_value": latest[eid]})
        # Bug 3: no embargo gap
        if ets <= cutoff:
            train_ids.append(rid)
        else:
            test_ids.append(rid)

    run1 = [1.0 / (1.0 + math.exp(-(weight * 0.5 + bias))) for _ in test_ids]
    return {
        "rows": rows,
        "split": {"train": train_ids, "embargo_dropped": [], "test": test_ids},
        "predictions": {"run1": run1, "run2": [v + 0.01 for v in run1], "onnx": [v + 0.1 for v in run1]},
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
