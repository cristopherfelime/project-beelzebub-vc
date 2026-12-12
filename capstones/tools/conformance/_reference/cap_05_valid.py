#!/usr/bin/env python3
"""Reference valid adapter for cap-05 (readiness state machine, queue saturation, PSI drift)."""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Any


def _compute_psi(edges: list[float], baseline: list[float], current: list[float], eps: float) -> float:
    def props(values: list[float]) -> list[float]:
        counts = [0] * (len(edges) - 1)
        for v in values:
            idx = len(counts) - 1
            for b in range(len(counts)):
                if v < edges[b + 1]:
                    idx = b
                    break
            counts[idx] += 1
        total = max(len(values), 1)
        return [max(c / total, eps) for c in counts]

    base = props(baseline)
    cur = props(current)
    return sum((c - b) * math.log(c / b) for b, c in zip(base, cur))


def handle(payload: dict[str, Any]) -> dict[str, Any]:
    default_cap = int(payload.get("max_queue_depth", 2))
    warmed_up = False
    responses: list[dict[str, Any]] = []

    for op in payload["script"]:
        kind = op["op"]
        if kind == "live":
            responses.append({"status": 200})
        elif kind == "ready":
            responses.append({"status": 200 if warmed_up else 503})
        elif kind == "warmup":
            warmed_up = True
            responses.append({"status": 200, "completed": True})
        elif kind == "predict_burst":
            n = int(op["requests"])
            cap = int(op.get("max_queue_depth", default_cap))
            statuses = [200 if i < cap else 429 for i in range(n)]
            responses.append({"statuses": statuses})
        elif kind == "drift_check":
            psi = _compute_psi(op["bin_edges"], op["baseline"], op["current"], float(op["epsilon"]))
            action = "alert" if psi > float(op["psi_threshold"]) else "none"
            responses.append({"psi": psi, "action": action})
        else:
            responses.append({"status": 400})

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
