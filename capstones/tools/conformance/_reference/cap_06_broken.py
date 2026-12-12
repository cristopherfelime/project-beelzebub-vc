#!/usr/bin/env python3
"""Realistic broken adapter for cap-06 (unnormalized MRL, hallucinated citation, exit 0 on drop)."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any


def handle(payload: dict[str, Any]) -> dict[str, Any]:
    dim = int(payload["dim"])
    top_k = int(payload["top_k"])
    docs = payload["documents"]
    # Bug 1: truncates MRL prefix without L2 re-normalization
    embeddings = {d["doc_id"]: [float(v) for v in d["raw_vector"][:dim]] for d in docs}
    answers: list[dict[str, Any]] = []
    for q in payload["queries"]:
        retrieved = [d["doc_id"] for d in docs[:top_k]]
        # Bug 2: unbounded retries + hallucinated citation outside retrieved
        answers.append(
            {
                "query_id": q["query_id"],
                "attempts": int(q.get("transient_failures", 0)) + 1,
                "status": "ok",
                "retrieved": retrieved,
                "citations": ["hallucinated-doc-999"],
            }
        )
    # Bug 3: always returns exit_code 0 even on induced regression
    return {"embeddings": embeddings, "answers": answers, "gate": {"exit_code": 0, "delta": 0.0}}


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
