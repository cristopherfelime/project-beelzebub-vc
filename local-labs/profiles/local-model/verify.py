"""Machine verification step (retrieval comparison) for the local-model lab."""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

LOCAL_LABS_DIR = Path(__file__).resolve().parents[2]
if str(LOCAL_LABS_DIR) not in sys.path:
    sys.path.insert(0, str(LOCAL_LABS_DIR))

import labkit  # noqa: E402

scenario = labkit.load_sibling(__file__, "scenario")


def run(ctx: labkit.LabContext) -> dict[str, Any]:
    seed_state = ctx.load_state("seed") or {}
    spec = scenario.load_spec(ctx.profile_path)
    before = ctx.load_state("fault") or scenario.evaluate_strategy("keyword_overlap", spec)
    bm25 = scenario.evaluate_strategy("bm25", spec)
    model_id = str(seed_state.get("model_id", "offline-extractive-fixture"))

    if ctx.mode == "local-service":
        runner = ctx.need_runner()
        labkit.require_ok(runner.exec("model", ["test", "-f", "/models/local.gguf"], timeout=30), "local-model verify mount")

    try:
        hybrid = scenario.evaluate_strategy(
            "hybrid_bm25_trigram", spec,
            generate=scenario.generate_local_answer if ctx.mode == "local-service" else None,
        )
    except RuntimeError as exc:
        return {"checks": [labkit.check("local_generation", False, str(exc))]}

    improved = float(hybrid["recall_at_3"]) >= float(before["recall_at_3"]) and float(hybrid["mrr"]) > float(before["mrr"])
    checks = [
        labkit.check(
            "model_and_settings_recorded",
            bool(model_id) and int(seed_state.get("top_k", 3)) == 3,
            f"model_id={model_id} temperature={seed_state.get('temperature', 0.0)} seed={seed_state.get('seed', 42)}",
        ),
        labkit.check(
            "hybrid_improves_retrieval",
            improved and float(hybrid["recall_at_3"]) >= 0.85 and float(hybrid["mrr"]) >= 0.75,
            f"recall@3 {before['recall_at_3']} -> {hybrid['recall_at_3']}, mrr {before['mrr']} -> {hybrid['mrr']} (bm25 mrr={bm25['mrr']})",
        ),
        labkit.check(
            "answers_cite_retrieved_docs",
            float(hybrid["citation_grounded_rate"]) == 1.0,
            f"citation_grounded_rate={hybrid['citation_grounded_rate']}",
        ),
        labkit.check(
            "latency_and_failures_captured",
            float(hybrid["avg_latency_ms"]) >= 0.0 and "failure_ids" in before,
            f"avg_latency_ms={hybrid['avg_latency_ms']} baseline_failures={before.get('failure_ids')}",
        ),
    ]
    return {
        "checks": checks,
        "before_after_metrics": {
            "before": {
                "strategy": "keyword_overlap",
                "recall_at_3": float(before["recall_at_3"]),
                "mrr": float(before["mrr"]),
                "failure_count": int(before["failure_count"]),
                "failure_ids": str(before["failure_ids"]),
                "avg_latency_ms": float(before["avg_latency_ms"]),
            },
            "after": {
                "model_id": model_id,
                "answer_mode": hybrid["answer_mode"],
                "avg_generation_ms": hybrid["avg_generation_ms"],
                "citation_failure_ids": hybrid["citation_failure_ids"],
                "strategy": "hybrid_bm25_trigram",
                "bm25_recall_at_3": float(bm25["recall_at_3"]),
                "bm25_mrr": float(bm25["mrr"]),
                "recall_at_3": float(hybrid["recall_at_3"]),
                "mrr": float(hybrid["mrr"]),
                "citation_grounded_rate": float(hybrid["citation_grounded_rate"]),
                "avg_latency_ms": float(hybrid["avg_latency_ms"]),
                "failure_count": int(hybrid["failure_count"]),
            },
        },
    }


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("verify", __file__))
