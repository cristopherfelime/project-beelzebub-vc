#!/usr/bin/env python3
"""Lab 05 Sub-Track C: Cached CPU-only Vertex AI KFP v2 pipeline specification.

Runs cleanly offline with --dry-run (stdlib only) to inspect the pipeline DAG,
caching settings, CPU-only machine limits, and zero-endpoint guarantee.
Optional --submit requires `kfp` and `google-cloud-aiplatform` installed locally.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
import tempfile
from typing import Any


PIPELINE_SPEC: dict[str, Any] = {
    "pipelineName": "beelzebub-cpu-eval-pipeline",
    "labId": "lab-05-ephemeral-burst",
    "region": "us-central1",
    "enableCaching": True,
    "machineType": "e2-standard-4",
    "acceleratorType": None,
    "acceleratorCount": 0,
    "deploysOnlineEndpoint": False,
    "labels": {
        "env": "sandbox",
        "managed_by": "kfp",
        "budget_tier": "gdp-10-monthly",
        "lab": "lab-05-ephemeral-burst",
    },
    "steps": [
        {
            "name": "prepare-parquet-features",
            "cpuLimit": "2",
            "memoryLimit": "4Gi",
            "enableCaching": True,
        },
        {
            "name": "train-lightweight-sklearn-cpu",
            "cpuLimit": "4",
            "memoryLimit": "8Gi",
            "enableCaching": True,
        },
        {
            "name": "evaluate-offline-metrics",
            "cpuLimit": "2",
            "memoryLimit": "4Gi",
            "enableCaching": True,
            "deployToEndpoint": False,
        },
    ],
}


def submit_live_pipeline(project_id: str, region: str, staging_bucket: str) -> None:
    try:
        from kfp import compiler, dsl  # type: ignore[import-not-found]
        from google.cloud import aiplatform  # type: ignore[import-not-found]
    except ImportError as exc:
        raise RuntimeError(
            "Live submission requires optional packages `kfp` and `google-cloud-aiplatform`. "
            "Run with --dry-run offline instead."
        ) from exc

    @dsl.component(base_image="python:3.12-slim")
    def prepare_parquet_features(row_count: int) -> int:
        return row_count

    @dsl.component(base_image="python:3.12-slim")
    def train_lightweight_sklearn_cpu(rows: int) -> float:
        return round(min(0.99, 0.70 + (rows / 100_000.0)), 4)

    @dsl.component(base_image="python:3.12-slim")
    def evaluate_offline_metrics(val_auc: float) -> float:
        return val_auc

    @dsl.pipeline(
        name="beelzebub-cpu-eval-pipeline",
        pipeline_root=f"{staging_bucket.rstrip('/')}/kfp-root",
    )
    def cpu_pipeline(row_count: int = 5000) -> None:
        prep = prepare_parquet_features(row_count=row_count)
        prep.set_cpu_limit("2").set_memory_limit("4G").set_caching_options(True)

        train = train_lightweight_sklearn_cpu(rows=prep.output)
        train.set_cpu_limit("4").set_memory_limit("8G").set_caching_options(True)

        evaluate = evaluate_offline_metrics(val_auc=train.output)
        evaluate.set_cpu_limit("2").set_memory_limit("4G").set_caching_options(True)

    package_path = str(Path(tempfile.gettempdir()) / "beelzebub_cpu_pipeline.json")
    compiler.Compiler().compile(pipeline_func=cpu_pipeline, package_path=package_path)

    aiplatform.init(project=project_id, location=region, staging_bucket=staging_bucket)
    job = aiplatform.PipelineJob(
        display_name="beelzebub-cpu-eval-pipeline",
        template_path=package_path,
        enable_caching=True,
        labels=PIPELINE_SPEC["labels"],
    )
    job.submit()


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Cached CPU-only Vertex KFP v2 pipeline runner (no GPUs, no endpoints)."
    )
    parser.add_argument("--project", default="beelzebub-sandbox-dryrun", help="GCP project ID.")
    parser.add_argument("--region", default="us-central1", help="Vertex Pipelines region.")
    parser.add_argument("--staging-bucket", default="gs://beelzebub-sandbox-dryrun-genai-eval", help="GCS pipeline root.")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", help="Print offline pipeline guardrail spec (default).")
    mode.add_argument("--submit", action="store_true", help="Compile and submit live Vertex PipelineJob.")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = _build_parser().parse_args(argv)
    if args.submit:
        try:
            submit_live_pipeline(args.project, args.region, args.staging_bucket)
        except RuntimeError as exc:
            print(f"[ERROR] {exc}", file=sys.stderr)
            return 2
        return 0

    print(json.dumps({**PIPELINE_SPEC, "projectId": args.project, "region": args.region}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
