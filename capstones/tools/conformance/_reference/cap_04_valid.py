#!/usr/bin/env python3
"""Reference valid adapter for cap-04 (PIT ASOF join, embargo split, deterministic ONNX parity)."""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Any


def _sigmoid(z: float) -> float:
    return 1.0 / (1.0 + math.exp(-z))


def handle(payload: dict[str, Any]) -> dict[str, Any]:
    ttl = int(payload["ttl_seconds"])
    cutoff = int(payload["train_cutoff_ts"])
    embargo = int(payload["embargo_seconds"])
    impute = float(payload["impute_value"])
    weight = float(payload["model"]["weight"])
    bias = float(payload["model"]["bias"])

    feats_by_entity: dict[str, list[tuple[int, float]]] = {}
    for f in payload["features"]:
        feats_by_entity.setdefault(str(f["entity_id"]), []).append(
            (int(f["feature_ts"]), float(f["feature_value"]))
        )
    for vals in feats_by_entity.values():
        vals.sort(key=lambda pair: pair[0])

    rows: list[dict[str, Any]] = []
    train_ids: list[str] = []
    embargo_ids: list[str] = []
    test_ids: list[str] = []
    feat_by_row: dict[str, float | None] = {}

    for lbl in payload["labels"]:
        row_id = str(lbl["row_id"])
        entity_id = str(lbl["entity_id"])
        event_ts = int(lbl["event_ts"])
        matched: float | None = None
        for f_ts, f_val in feats_by_entity.get(entity_id, []):
            if f_ts <= event_ts and (event_ts - f_ts) <= ttl:
                matched = f_val
        rows.append(
            {
                "row_id": row_id,
                "entity_id": entity_id,
                "event_ts": event_ts,
                "feature_value": matched,
            }
        )
        feat_by_row[row_id] = matched
        if event_ts <= cutoff:
            train_ids.append(row_id)
        elif event_ts <= cutoff + embargo:
            embargo_ids.append(row_id)
        else:
            test_ids.append(row_id)

    def score_all() -> list[float]:
        out: list[float] = []
        for rid in test_ids:
            fv = feat_by_row[rid]
            x = impute if fv is None else float(fv)
            out.append(_sigmoid(weight * x + bias))
        return out

    run1 = score_all()
    run2 = score_all()
    onnx = [round(v, 7) for v in run1]
    return {
        "rows": rows,
        "split": {"train": train_ids, "embargo_dropped": embargo_ids, "test": test_ids},
        "predictions": {"run1": run1, "run2": run2, "onnx": onnx},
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
