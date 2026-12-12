#!/usr/bin/env python3
"""Reference valid adapter for cap-06 (L2-normalized MRL, citations subset, retries, eval gate)."""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Any


def _l2_normalize(vec: list[float]) -> list[float]:
    norm = math.sqrt(sum(v * v for v in vec))
    if norm == 0.0:
        return [1.0 if i == 0 else 0.0 for i in range(len(vec))]
    return [v / norm for v in vec]


def _score_doc(query_text: str, doc_text: str) -> int:
    q_toks = set(query_text.lower().split())
    d_toks = set(doc_text.lower().split())
    return len(q_toks & d_toks)


def handle(payload: dict[str, Any]) -> dict[str, Any]:
    dim = int(payload["dim"])
    top_k = int(payload["top_k"])
    max_retries = int(payload["max_retries"])
    docs = payload["documents"]

    embeddings: dict[str, list[float]] = {}
    for d in docs:
        prefix = [float(v) for v in d["raw_vector"][:dim]]
        embeddings[d["doc_id"]] = _l2_normalize(prefix)

    answers: list[dict[str, Any]] = []
    for q in payload["queries"]:
        ranked = sorted(
            docs,
            key=lambda d: (-_score_doc(q["text"], d["text"]), d["doc_id"]),
        )
        retrieved = [d["doc_id"] for d in ranked[:top_k]]
        failures = int(q.get("transient_failures", 0))
        attempts = min(failures, max_retries) + 1
        status = "ok" if failures <= max_retries else "failed"
        citations = [retrieved[0]] if status == "ok" and retrieved else []
        answers.append(
            {
                "query_id": q["query_id"],
                "attempts": attempts,
                "status": status,
                "retrieved": retrieved,
                "citations": citations,
            }
        )

    ev = payload["eval"]
    delta = float(ev["candidate"]) - float(ev["baseline"])
    regressed = (float(ev["baseline"]) - float(ev["candidate"])) > float(ev["max_drop"])
    return {
        "embeddings": embeddings,
        "answers": answers,
        "gate": {"exit_code": 1 if regressed else 0, "delta": delta},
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
