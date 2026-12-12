#!/usr/bin/env python3
"""Reference valid adapter for cap-07 (E2E ingestion->PIT->retrieval, degraded fallback, capacity)."""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Any


def _score_doc(query_text: str, doc_text: str) -> int:
    return len(set(query_text.lower().split()) & set(doc_text.lower().split()))


def handle(payload: dict[str, Any]) -> dict[str, Any]:
    top_k = int(payload["top_k"])
    docs = payload["documents"]

    # Idempotent ingestion deduplicated by (entity_id, event_ts)
    events_by_entity: dict[str, dict[int, float]] = {}
    for ev in payload["events"]:
        eid = str(ev["entity_id"])
        ets = int(ev["event_ts"])
        events_by_entity.setdefault(eid, {})[ets] = float(ev["feature_value"])

    responses: list[dict[str, Any]] = []
    for q in payload["queries"]:
        eid = str(q["entity_id"])
        q_ts = int(q["event_ts"])
        candidates = [(ts, val) for ts, val in events_by_entity.get(eid, {}).items() if ts <= q_ts]
        candidates.sort(key=lambda pair: pair[0])
        feat_val = candidates[-1][1] if candidates else None
        ranked = sorted(docs, key=lambda d: (-_score_doc(q["text"], d["text"]), d["doc_id"]))
        retrieved = [d["doc_id"] for d in ranked[:top_k]]
        cache_ok = bool(q.get("cache_available", True))
        responses.append(
            {
                "query_id": q["query_id"],
                "feature_value": feat_val,
                "degraded": not cache_ok,
                "status": 200,
                "retrieved": retrieved,
            }
        )

    out: dict[str, Any] = {"responses": responses}
    if "capacity" in payload:
        spec = payload["capacity"]
        concurrency = float(spec["peak_qps"]) * float(spec["p95_latency_ms"]) / 1000.0
        replicas = max(
            int(spec["min_replicas"]),
            math.ceil(concurrency * (1.0 + float(spec["headroom"])) / float(spec["per_replica_concurrency"])),
        )
        monthly = round(replicas * float(spec["cost_per_replica_hour"]) * 730.0, 2)
        out["capacity"] = {
            "required_concurrency": concurrency,
            "replicas": replicas,
            "monthly_cost_usd": monthly,
        }
    return out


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
