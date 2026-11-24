#!/usr/bin/env python3
"""Bounded 20-query Vertex AI evaluation runner for Beelzebub Lab 04 ($0 idle infra).

Uses Python 3.12 standard library only and Application Default / gcloud CLI access tokens
(zero static JSON keys). Enforces hard query, output-token, and USD cost caps before any call.
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass
import json
import math
from pathlib import Path
import subprocess
import sys
from typing import Any
import urllib.error
import urllib.request

HARD_MAX_QUERIES = 20
HARD_MAX_OUTPUT_TOKENS = 512
HARD_MAX_COST_USD = 1.00

# Conservative upper-bound rates for pre-call budget protection (USD per 1M units).
MODEL_PRICING_USD_PER_1M: dict[str, tuple[float, float]] = {
    "gemini-2.5-flash": (0.30, 2.50),
    "gemini-2.5-flash-lite": (0.10, 0.40),
    "gemini-2.0-flash": (0.15, 0.60),
}
ALLOWED_FLASH_MODELS = frozenset(MODEL_PRICING_USD_PER_1M)
ALLOWED_EMBEDDING_MODELS = frozenset({"gemini-embedding-001", "text-embedding-005"})
GEMINI_FLASH_INPUT_USD_PER_1M, GEMINI_FLASH_OUTPUT_USD_PER_1M = MODEL_PRICING_USD_PER_1M["gemini-2.5-flash"]
EMBEDDING_USD_PER_1M_CHARS = 0.025


def _validate_embedding_model(embedding_model: str) -> None:
    if embedding_model not in ALLOWED_EMBEDDING_MODELS:
        allowed = ", ".join(sorted(ALLOWED_EMBEDDING_MODELS))
        raise ValueError(
            f"Unsupported embedding model '{embedding_model}'. Allowed embedding models for Lab 04: {allowed}."
        )


def _build_generation_config(model: str, max_output_tokens: int) -> dict[str, Any]:
    config: dict[str, Any] = {
        "temperature": 0.0,
        "maxOutputTokens": max_output_tokens,
    }
    if model.startswith("gemini-2.5-"):
        config.update({"thinkingConfig": {"thinkingBudget": 0}})
    return config


@dataclass(frozen=True)
class EvalCase:
    case_id: str
    prompt: str
    expected_keywords: tuple[str, ...]


EVAL_BENCHMARK: tuple[EvalCase, ...] = (
    EvalCase("q01", "In 2 sentences, explain why EXCLUDE_ALL_CREDITS is critical on a $10 GCP credit budget.", ("credit", "alert")),
    EvalCase("q02", "In 2 sentences, why does Cloud Run INGRESS_TRAFFIC_ALL + IAM invoker save $18/mo?", ("load balancer", "invoker")),
    EvalCase("q03", "In 2 sentences, what does BigQuery require_partition_filter = true prevent?", ("partition", "scan")),
    EvalCase("q04", "In 2 sentences, why keep Cloud Run min_instance_count = 0 and cpu_idle = true?", ("idle", "zero")),
    EvalCase("q05", "In 2 sentences, explain why Artifact Registry needs a keep-2 and untagged delete policy.", ("storage", "untagged")),
    EvalCase("q06", "In 2 sentences, why prefer us-central1 over asia-southeast1 on Always Free GCP labs?", ("free", "us-central1")),
    EvalCase("q07", "In 2 sentences, what three IAM bindings does Pub/Sub DLQ + OIDC push need?", ("publisher", "subscriber")),
    EvalCase("q08", "In 2 sentences, why deploy Cloud Run images by @sha256 digest instead of :latest or git SHA?", ("immutable", "digest")),
    EvalCase("q09", "In 2 sentences, why must ONNX CPU serving set ORT_INTRA_OP_NUM_THREADS=1 on 1 vCPU?", ("thread", "contention")),
    EvalCase("q10", "In 2 sentences, why keep Secret Manager active versions <= 6 in sandbox projects?", ("free", "version")),
    EvalCase("q11", "In 2 sentences, explain how GitHub OIDC WIF attribute_condition blocks fork attacks.", ("repository", "ref")),
    EvalCase("q12", "In 2 sentences, why does GCS versioning need a num_newer_versions lifecycle rule?", ("version", "storage")),
    EvalCase("q13", "In 2 sentences, compare Cloud NAT fixed hourly billing against direct Cloud Run IAM.", ("hourly", "iam")),
    EvalCase("q14", "In 2 sentences, why avoid 24/7 Vertex AI GPU Endpoints and Vector Search nodes in $10 labs?", ("idle", "hourly")),
    EvalCase("q15", "In 2 sentences, how does Dataproc Serverless differ from a persistent Dataproc cluster?", ("terminat", "idle")),
    EvalCase("q16", "In 2 sentences, how do you test a GKE Autopilot ClusterIP service without a LoadBalancer?", ("port-forward", "load")),
    EvalCase("q17", "In 2 sentences, explain KFP v2 enable_caching=True cost impact on CPU pipelines.", ("cache", "skip")),
    EvalCase("q18", "In 2 sentences, explain BigQuery --dry_run and --maximum_bytes_billed together.", ("bytes", "estimate")),
    EvalCase("q19", "In 2 sentences, why use Polars streaming or DuckDB out-of-core before jumping to Spark?", ("memory", "single")),
    EvalCase("q20", "In 2 sentences, why run cloud_audit.py --strict-exit after every terraform destroy?", ("idle", "audit")),
)


def _resolve_model_rates(model: str) -> tuple[float, float]:
    rates = MODEL_PRICING_USD_PER_1M.get(model)
    if rates is None:
        allowed = ", ".join(sorted(ALLOWED_FLASH_MODELS))
        raise ValueError(
            f"Unsupported model '{model}'. Allowed Flash models for Lab 04: {allowed}."
        )
    return rates


def estimate_worst_case_cost_usd(
    num_queries: int,
    max_output_tokens: int,
    include_embeddings: bool,
    cases: tuple[EvalCase, ...] = EVAL_BENCHMARK,
    *,
    model: str = "gemini-2.5-flash",
) -> float:
    """Compute conservative upper-bound USD spend before issuing live Vertex AI requests."""
    input_usd_per_1m, output_usd_per_1m = _resolve_model_rates(model)
    selected = cases[:num_queries]
    total_chars = sum(len(c.prompt) for c in selected)
    # Conservative 1 token ~ 3 chars approximation + 32-token wrapper overhead per prompt
    est_input_tokens = sum(math.ceil(len(c.prompt) / 3) + 32 for c in selected)
    est_output_tokens = num_queries * max_output_tokens

    gen_cost = (
        (est_input_tokens / 1_000_000.0) * input_usd_per_1m
        + (est_output_tokens / 1_000_000.0) * output_usd_per_1m
    )
    emb_cost = ((total_chars / 1_000_000.0) * EMBEDDING_USD_PER_1M_CHARS) if include_embeddings else 0.0
    return round(gen_cost + emb_cost, 6)


def _get_gcloud_access_token() -> str:
    proc = subprocess.run(
        ["gcloud", "auth", "print-access-token"],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0 or not proc.stdout.strip():
        raise RuntimeError(
            f"Unable to mint gcloud access token: {proc.stderr.strip() or 'empty token'}"
        )
    return proc.stdout.strip()


def _post_vertex_json(
    url: str,
    token: str,
    payload: dict[str, Any],
    *,
    project_id: str,
) -> dict[str, Any]:
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "X-Goog-User-Project": project_id,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Vertex AI HTTP {exc.code}: {err_body[:400]}") from exc


def run_eval(
    *,
    project_id: str,
    region: str,
    model: str,
    embedding_model: str,
    max_queries: int,
    max_output_tokens: int,
    max_cost_usd: float,
    include_embeddings: bool,
    live: bool,
) -> dict[str, Any]:
    input_usd_per_1m, output_usd_per_1m = _resolve_model_rates(model)
    _validate_embedding_model(embedding_model)
    if not (1 <= max_queries <= HARD_MAX_QUERIES):
        raise ValueError(f"--max-queries must be between 1 and {HARD_MAX_QUERIES} (got {max_queries}).")
    if not (1 <= max_output_tokens <= HARD_MAX_OUTPUT_TOKENS):
        raise ValueError(
            f"--max-output-tokens must be between 1 and {HARD_MAX_OUTPUT_TOKENS} (got {max_output_tokens})."
        )
    if not (0.0 < max_cost_usd <= HARD_MAX_COST_USD):
        raise ValueError(
            f"--max-cost-usd must be in (0, {HARD_MAX_COST_USD:.2f}] (got {max_cost_usd})."
        )

    projected_worst_case = estimate_worst_case_cost_usd(
        max_queries, max_output_tokens, include_embeddings, model=model
    )
    if projected_worst_case > max_cost_usd:
        raise RuntimeError(
            f"Cost ceiling guard triggered: worst-case projection ${projected_worst_case:.6f} "
            f"exceeds --max-cost-usd ${max_cost_usd:.4f}."
        )

    selected_cases = EVAL_BENCHMARK[:max_queries]
    token = _get_gcloud_access_token() if live else ""
    results: list[dict[str, Any]] = []
    running_cost = 0.0
    passed = 0

    for case in selected_cases:
        if live:
            gen_url = (
                f"https://{region}-aiplatform.googleapis.com/v1/projects/{project_id}"
                f"/locations/{region}/publishers/google/models/{model}:generateContent"
            )
            response = _post_vertex_json(
                gen_url,
                token,
                {
                    "contents": [{"role": "user", "parts": [{"text": case.prompt}]}],
                    "generationConfig": _build_generation_config(model, max_output_tokens),
                },
                project_id=project_id,
            )
            candidates = response.get("candidates") or []
            parts = candidates[0].get("content", {}).get("parts", []) if candidates else []
            answer = " ".join(str(p.get("text", "")) for p in parts).strip()
            usage = response.get("usageMetadata") or {}
            in_tok = int(usage.get("promptTokenCount", math.ceil(len(case.prompt) / 3)))
            cand_tok = int(usage.get("candidatesTokenCount", max_output_tokens))
            thoughts_tok = int(usage.get("thoughtsTokenCount", 0) or 0)
            out_tok = cand_tok + thoughts_tok
            call_cost = (
                (in_tok / 1_000_000.0) * input_usd_per_1m
                + (out_tok / 1_000_000.0) * output_usd_per_1m
            )

            emb_dim = 0
            if include_embeddings:
                emb_url = (
                    f"https://{region}-aiplatform.googleapis.com/v1/projects/{project_id}"
                    f"/locations/{region}/publishers/google/models/{embedding_model}:predict"
                )
                emb_resp = _post_vertex_json(
                    emb_url,
                    token,
                    {"instances": [{"content": case.prompt, "task_type": "RETRIEVAL_QUERY"}]},
                    project_id=project_id,
                )
                preds = emb_resp.get("predictions") or []
                values = (preds[0].get("embeddings") or {}).get("values") or [] if preds else []
                emb_dim = len(values)
                call_cost += (len(case.prompt) / 1_000_000.0) * EMBEDDING_USD_PER_1M_CHARS
        else:
            answer = f"[DRY-RUN] Verified bounded response covering {' and '.join(case.expected_keywords)}."
            call_cost = 0.0
            emb_dim = 768 if include_embeddings else 0

        running_cost += call_cost
        lower_ans = answer.lower()
        kw_hits = [kw for kw in case.expected_keywords if kw in lower_ans]
        case_passed = len(kw_hits) == len(case.expected_keywords)
        if case_passed:
            passed += 1

        results.append(
            {
                "caseId": case.case_id,
                "passed": case_passed,
                "matchedKeywords": kw_hits,
                "embeddingDimensions": emb_dim,
                "costUsd": round(call_cost, 6),
            }
        )

        if running_cost > max_cost_usd:
            raise RuntimeError(
                f"Mid-run cost ceiling exceeded: ${running_cost:.6f} > ${max_cost_usd:.4f}."
            )

    return {
        "labId": "lab-04-genai-eval",
        "mode": "live" if live else "dry-run",
        "projectId": project_id,
        "region": region,
        "model": model,
        "embeddingModel": embedding_model if include_embeddings else None,
        "queriesExecuted": len(selected_cases),
        "queriesPassed": passed,
        "passRate": round(passed / len(selected_cases), 4),
        "maxQueriesCap": HARD_MAX_QUERIES,
        "maxOutputTokens": max_output_tokens,
        "maxCostUsdCeiling": max_cost_usd,
        "projectedWorstCaseCostUsd": projected_worst_case,
        "actualCostUsd": round(running_cost, 6),
        "zeroIdleInfrastructure": True,
        "results": results,
    }


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Run bounded 20-query Vertex AI GenAI evaluation ($0 idle infrastructure)."
    )
    parser.add_argument("--project", default="beelzebub-sandbox-dryrun", help="GCP project ID.")
    parser.add_argument("--region", default="us-central1", help="Vertex AI region (default us-central1).")
    parser.add_argument("--model", default="gemini-2.5-flash", help="Pay-per-token Vertex generative model.")
    parser.add_argument("--embedding-model", default="gemini-embedding-001", help="Pay-per-token Vertex embedding model.")
    parser.add_argument(
        "--max-queries",
        type=int,
        default=HARD_MAX_QUERIES,
        help=f"Query count cap in [1, {HARD_MAX_QUERIES}] (default {HARD_MAX_QUERIES}).",
    )
    parser.add_argument(
        "--max-output-tokens",
        type=int,
        default=256,
        help=f"Output token cap per query in [1, {HARD_MAX_OUTPUT_TOKENS}] (default 256).",
    )
    parser.add_argument(
        "--max-cost-usd",
        type=float,
        default=0.25,
        help=f"Hard USD ceiling in (0, {HARD_MAX_COST_USD:.2f}] (default 0.25).",
    )
    parser.add_argument(
        "--include-embeddings",
        action="store_true",
        help="Also query gemini-embedding-001 per prompt (bounded by same cost ceiling).",
    )
    mode_group = parser.add_mutually_exclusive_group()
    mode_group.add_argument(
        "--dry-run",
        action="store_true",
        help="Simulate offline with zero cloud API calls and print worst-case cost estimate (default).",
    )
    mode_group.add_argument(
        "--live",
        action="store_true",
        help="Send live bounded requests to Vertex AI in us-central1 via gcloud access token.",
    )
    parser.add_argument("--output", type=Path, default=None, help="Optional JSON report output file.")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = _build_parser().parse_args(argv)
    try:
        report = run_eval(
            project_id=args.project,
            region=args.region,
            model=args.model,
            embedding_model=args.embedding_model,
            max_queries=args.max_queries,
            max_output_tokens=args.max_output_tokens,
            max_cost_usd=args.max_cost_usd,
            include_embeddings=args.include_embeddings,
            live=bool(args.live),
        )
    except (ValueError, RuntimeError) as exc:
        print(f"[GUARD-ABORT] {exc}", file=sys.stderr)
        return 2

    payload = json.dumps(report, indent=2)
    print(payload)
    if args.output is not None:
        args.output.write_text(payload + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
