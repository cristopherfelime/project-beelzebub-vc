#!/usr/bin/env python3
"""D1 Flagship Portfolio Lifecycle & Redacted Reviewer Packet CLI (100% Offline, Stdlib).

Supports deterministic synthetic dataset generation (small & stress presets),
multi-run reproducible local benchmarking, and sanitized reviewer packet export
(`REVIEWER_PACKET.md` + `PORTFOLIO_PACKET.json` matching `beelzebub.portfolio_packet.v1`).

Never publishes repos, never runs Git write operations, never provisions cloud resources,
and blocks export if private data, absolute filesystem paths, missing artifacts,
stale baselines, or unreproduced benchmarks are detected.
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import platform
import random
import re
import statistics
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

SCHEMA_VERSION = "beelzebub.portfolio_packet.v1"
POLICY_VERSION = "2026.12.v1"
FIXTURE_VERSION = "2026.12.v1"

SUPPORTED_PROJECTS = ("cap-01", "cap-05", "cap-06")
SUPPORTED_PRESETS = ("small", "stress")
VALID_REVIEWER_TYPES = ("human-offline", "ai-assisted", "self-review", "automated")

REQUIRED_PACKET_FILES = (
    "README.md",
    "docs/ARCHITECTURE.md",
    "docs/DATA_DICTIONARY.md",
    "docs/ADR_001_DECISION.md",
    "docs/BENCHMARK_METHOD.md",
    "docs/INCIDENT_TIMELINE.md",
    "docs/PR_AND_REVIEW.md",
    "PACKET_INPUTS.json",
)

PRESET_SIZES: dict[str, dict[str, int]] = {
    "cap-01": {"small": 1200, "stress": 20000},
    "cap-05": {"small": 600, "stress": 8000},
    "cap-06": {"small": 240, "stress": 2400},
}

# Patterns that must never leak into a sanitized reviewer packet.
PRIVATE_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("absolute_posix_path", re.compile(r"(?:/home/|/Users/|/root/|/var/tmp/|/private/var/)")),
    ("absolute_windows_path", re.compile(r"\b[A-Za-z]:\\(?:Users|Windows|Program Files)\\")),
    ("email_address", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")),
    ("secret_token", re.compile(r"\b(?:sk-[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{16})\b")),
    ("private_key_block", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
    ("answer_key_leak", re.compile(r"(?:BEELZEBUB_HIDDEN_ANSWER_KEY|EXAM_RESULT:[0-9a-f]{16}|_reference/heldout\.py)")),
)


def _atomic_write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=".tmp-", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(text)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp_name, path)
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


def _sha256_json(payload: Any) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return "sha256:" + hashlib.sha256(canonical).hexdigest()


def generate_synthetic_dataset(
    project: str,
    preset: str,
    seed: int,
    out_dir: Path,
) -> dict[str, Any]:
    if project not in SUPPORTED_PROJECTS:
        raise ValueError(f"Unsupported project '{project}'. Expected one of: {SUPPORTED_PROJECTS}.")
    if preset not in SUPPORTED_PRESETS:
        raise ValueError(f"Unsupported preset '{preset}'. Expected one of: {SUPPORTED_PRESETS}.")

    rng = random.Random(seed)
    row_count = PRESET_SIZES[project][preset]
    out_dir.mkdir(parents=True, exist_ok=True)

    records: list[dict[str, Any]] = []
    if project == "cap-01":
        currencies = ("MYR", "SGD")
        merchants = ("m-kuala", "m-penang", "m-marina", "m-orchard")
        for i in range(row_count):
            merchant = merchants[i % len(merchants)]
            currency = currencies[0] if merchant in ("m-kuala", "m-penang") else currencies[1]
            day = f"2026-05-{(i % 7) + 1:02d}"
            event_type = "REFUND" if i % 11 == 0 else "ORDER"
            status = "CANCELLED" if i % 17 == 0 else "SETTLED"
            amount_minor = rng.randint(500, 25000)
            records.append(
                {
                    "event_id": f"evt-{seed}-{i:06d}",
                    "merchant_id": merchant,
                    "currency": currency,
                    "event_type": event_type,
                    "status": status,
                    "amount_minor": amount_minor,
                    "business_date": day,
                }
            )
        # Inject deterministic duplicate replay and retroactive tier change marker
        if records:
            records.append(dict(records[0]))
    elif project == "cap-05":
        for i in range(row_count):
            records.append(
                {
                    "request_id": f"req-{seed}-{i:06d}",
                    "contract_version": "v2" if i % 2 == 0 else "v1",
                    "velocity_1h": round(rng.uniform(0.0, 25.0), 3),
                    "amount_minor": rng.randint(100, 150000),
                    "is_cold_start": (i % 13 == 0),
                }
            )
    else:  # cap-06
        topics = ("refund-policy", "sla-escalation", "data-retention", "access-control")
        for i in range(row_count):
            topic = topics[i % len(topics)]
            records.append(
                {
                    "doc_id": f"doc-{seed}-{i:05d}",
                    "slice": "superseded" if i % 5 == 0 else ("unanswerable" if i % 9 == 0 else "grounded"),
                    "topic": topic,
                    "revision": 2 if i % 5 == 0 else 1,
                    "token_count": rng.randint(80, 360),
                }
            )

    data_file = out_dir / f"{project}_{preset}_seed{seed}.jsonl"
    content = "\n".join(json.dumps(r, sort_keys=True) for r in records) + "\n"
    _atomic_write_text(data_file, content)
    digest = "sha256:" + hashlib.sha256(content.encode("utf-8")).hexdigest()

    meta = {
        "project": project,
        "preset": preset,
        "seed": seed,
        "fixture_version": FIXTURE_VERSION,
        "record_count": len(records),
        "dataset_file": data_file.name,
        "dataset_digest": digest,
        "synthetic": True,
    }
    _atomic_write_text(out_dir / "DATASET_META.json", json.dumps(meta, indent=2) + "\n")
    return meta


def run_local_benchmark(
    project: str,
    preset: str,
    runs: int,
    seed: int = 202601,
    execution_mode: str = "offline-fixture",
) -> dict[str, Any]:
    if project not in SUPPORTED_PROJECTS:
        raise ValueError(f"Unsupported project '{project}'.")
    if preset not in SUPPORTED_PRESETS:
        raise ValueError(f"Unsupported preset '{preset}'.")
    if runs < 2 or runs > 20:
        raise ValueError("Benchmark --runs must be between 2 and 20 to measure variation.")

    n_rows = PRESET_SIZES[project][preset]
    elapsed_ms_samples: list[float] = []
    checksums: set[str] = set()

    for _ in range(runs):
        rng = random.Random(seed)
        t0 = time.perf_counter()
        if project == "cap-01":
            totals: dict[str, int] = {"MYR": 0, "SGD": 0}
            seen: set[int] = set()
            for i in range(n_rows):
                cur = "MYR" if i % 2 == 0 else "SGD"
                amt = rng.randint(500, 15000)
                if i not in seen:
                    seen.add(i)
                    totals[cur] += -amt if i % 11 == 0 else amt
            checksums.add(_sha256_json(totals))
        elif project == "cap-05":
            lat_acc = 0.0
            for i in range(n_rows):
                score = (rng.random() * 0.6) + (0.2 if i % 13 == 0 else 0.1)
                lat_acc += score
            checksums.add(_sha256_json({"n": n_rows, "sum": round(lat_acc, 4)}))
        else:  # cap-06
            hits = 0
            for i in range(n_rows):
                sim = rng.random()
                if sim >= 0.45:
                    hits += 1
            checksums.add(_sha256_json({"n": n_rows, "hits": hits}))
        elapsed_ms_samples.append(round((time.perf_counter() - t0) * 1000.0, 3))

    median_ms = round(statistics.median(elapsed_ms_samples), 3)
    min_ms = min(elapsed_ms_samples)
    max_ms = max(elapsed_ms_samples)
    stdev_ms = round(statistics.stdev(elapsed_ms_samples), 3) if len(elapsed_ms_samples) > 1 else 0.0

    return {
        "schema_version": "beelzebub.portfolio_benchmark.v1",
        "project": project,
        "preset": preset,
        "seed": seed,
        "fixture_rows": n_rows,
        "runs": runs,
        "execution_mode": execution_mode,
        "deterministic_output_verified": len(checksums) == 1,
        "output_digest": next(iter(checksums)),
        "elapsed_ms": {
            "samples": elapsed_ms_samples,
            "min": min_ms,
            "median": median_ms,
            "max": max_ms,
            "stdev": stdev_ms,
        },
        "device_constraints": {
            "python_version": platform.python_version(),
            "platform": platform.system(),
            "machine": platform.machine(),
            "cpu_count": os.cpu_count() or 1,
        },
        "measured_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }


def scan_for_private_content(text: str, rel_label: str) -> list[str]:
    violations: list[str] = []
    for kind, pattern in PRIVATE_PATTERNS:
        if pattern.search(text):
            violations.append(f"{rel_label}: disallowed private/restricted pattern ({kind})")
    return violations


def build_reviewer_packet(
    project: str,
    workspace: Path,
    out_dir: Path,
    reviewer_type: str = "self-review",
) -> tuple[Path, Path, dict[str, Any]]:
    if project not in SUPPORTED_PROJECTS:
        raise ValueError(f"Unsupported project '{project}'.")
    if reviewer_type not in VALID_REVIEWER_TYPES:
        raise ValueError(f"Invalid reviewer_type '{reviewer_type}'.")
    if not workspace.is_dir():
        raise ValueError("Selected learner workspace directory does not exist.")

    errors: list[str] = []
    missing_files: list[str] = []
    artifact_digests: dict[str, str] = {}

    for rel in REQUIRED_PACKET_FILES:
        full = workspace / rel
        if not full.is_file():
            missing_files.append(rel)
            continue
        raw = full.read_text(encoding="utf-8")
        if not raw.strip():
            errors.append(f"{rel}: required artifact file is empty")
            continue
        errors.extend(scan_for_private_content(raw, rel))
        artifact_digests[rel] = "sha256:" + hashlib.sha256(raw.encode("utf-8")).hexdigest()

    if missing_files:
        errors.append(f"Missing required packet artifacts: {', '.join(missing_files)}")

    inputs_path = workspace / "PACKET_INPUTS.json"
    inputs: dict[str, Any] = {}
    if inputs_path.is_file():
        try:
            inputs = json.loads(inputs_path.read_text(encoding="utf-8"))
        except ValueError as exc:
            errors.append(f"PACKET_INPUTS.json is malformed JSON: {exc}")

    if isinstance(inputs, dict) and inputs:
        if inputs.get("project") != project:
            errors.append(
                f"PACKET_INPUTS.json project '{inputs.get('project')}' does not match '{project}'."
            )
        baseline_digest = str(inputs.get("baseline_submission_digest", "")).strip()
        v2_digest = str(inputs.get("release_v2_submission_digest", "")).strip()
        if not re.fullmatch(r"sha256:[0-9a-f]{64}", baseline_digest):
            errors.append("PACKET_INPUTS.json missing valid baseline_submission_digest.")
        if not re.fullmatch(r"sha256:[0-9a-f]{64}", v2_digest):
            errors.append("PACKET_INPUTS.json missing valid release_v2_submission_digest.")
        if baseline_digest and v2_digest and baseline_digest == v2_digest:
            errors.append(
                "Stale baseline detected: release_v2_submission_digest equals baseline_submission_digest."
            )

        reg = inputs.get("regression_test")
        if not isinstance(reg, dict):
            errors.append("PACKET_INPUTS.json missing regression_test verification block.")
        else:
            if reg.get("failed_on_baseline") is not True:
                errors.append(
                    "Regression test did not verify failure against baseline v1 (failed_on_baseline must be true)."
                )
            if reg.get("passed_on_release_v2") is not True:
                errors.append(
                    "Regression test did not pass on release v2 (passed_on_release_v2 must be true)."
                )
            if not str(reg.get("test_file", "")).strip():
                errors.append("regression_test.test_file must name a workspace-relative test path.")
            else:
                errors.extend(scan_for_private_content(str(reg["test_file"]), "regression_test.test_file"))

        bench = inputs.get("benchmark")
        if not isinstance(bench, dict):
            errors.append("PACKET_INPUTS.json missing reproduced benchmark block.")
        else:
            samples = bench.get("elapsed_ms", {}).get("samples") if isinstance(bench.get("elapsed_ms"), dict) else None
            if (
                bench.get("deterministic_output_verified") is not True
                or not isinstance(samples, list)
                or len(samples) < 2
                or not all(isinstance(x, (int, float)) and x >= 0 for x in samples)
            ):
                errors.append(
                    "Benchmark is missing or unreproduced (requires deterministic_output_verified=true and >= 2 measured runs)."
                )
            if bench.get("execution_mode") not in ("offline-fixture", "local-service", "local-cli"):
                errors.append(
                    "Benchmark must explicitly declare execution_mode ('offline-fixture', 'local-service', or 'local-cli')."
                )

        if inputs.get("fixture_version") != FIXTURE_VERSION:
            errors.append(
                f"Stale fixture_version '{inputs.get('fixture_version')}' (expected '{FIXTURE_VERSION}')."
            )
    elif not missing_files:
        errors.append("PACKET_INPUTS.json must be a non-empty JSON object.")

    if errors:
        raise ValueError("Portfolio packet validation failed:\n- " + "\n- ".join(errors))

    bench = inputs["benchmark"]
    reg = inputs["regression_test"]
    limitations = inputs.get("limitations", [])
    if not isinstance(limitations, list) or not all(isinstance(x, str) for x in limitations):
        limitations = ["Measured on local synthetic fixtures; hardware-dependent timings."]
    for lim in limitations:
        lim_violations = scan_for_private_content(lim, "limitations")
        if lim_violations:
            raise ValueError("Portfolio packet validation failed:\n- " + "\n- ".join(lim_violations))

    packet_digest = _sha256_json(
        {
            "project": project,
            "artifacts": artifact_digests,
            "baseline": inputs["baseline_submission_digest"],
            "v2": inputs["release_v2_submission_digest"],
            "bench_digest": bench.get("output_digest", ""),
        }
    )

    generated_at = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    project_packet_id = f"{project}-lifecycle"

    manifest: dict[str, Any] = {
        "schema_version": SCHEMA_VERSION,
        "policy_version": POLICY_VERSION,
        "fixture_version": FIXTURE_VERSION,
        "project_id": project_packet_id,
        "capstone_id": project,
        "status": "passed",
        "packet_digest": packet_digest,
        "baseline_submission_digest": inputs["baseline_submission_digest"],
        "release_v2_submission_digest": inputs["release_v2_submission_digest"],
        "follow_up_change_verified": True,
        "regression_test": {
            "test_file": reg["test_file"],
            "failed_on_baseline": True,
            "passed_on_release_v2": True,
            "intentional_output_change": bool(reg.get("intentional_output_change", True)),
        },
        "benchmark_reproduced": True,
        "benchmark_summary": {
            "preset": bench.get("preset", "small"),
            "fixture_rows": bench.get("fixture_rows", 0),
            "runs": len(bench["elapsed_ms"]["samples"]),
            "execution_mode": bench["execution_mode"],
            "median_ms": bench["elapsed_ms"].get("median"),
            "min_ms": bench["elapsed_ms"].get("min"),
            "max_ms": bench["elapsed_ms"].get("max"),
            "device_constraints": bench.get("device_constraints", {}),
        },
        "reviewed_by_type": reviewer_type,
        "artifact_references": list(REQUIRED_PACKET_FILES),
        "limitations": limitations,
        "generated_at": generated_at,
    }

    md_lines = [
        f"# Reviewer Packet — {project.upper()} Post-Submission Maintenance",
        "",
        f"- **Packet ID:** `{project_packet_id}`",
        f"- **Schema / Fixture Version:** `{SCHEMA_VERSION}` / `{FIXTURE_VERSION}`",
        f"- **Packet Digest:** `{packet_digest}`",
        f"- **Reviewer Provenance:** `{reviewer_type}`",
        f"- **Execution Mode:** `{bench['execution_mode']}` (local mock/fixture measurements explicitly labelled)",
        f"- **Generated (UTC):** `{generated_at}`",
        "",
        "## Release Progression & Regression Proof",
        f"- **Baseline (v1) Digest:** `{inputs['baseline_submission_digest']}`",
        f"- **Release (v2) Digest:** `{inputs['release_v2_submission_digest']}`",
        f"- **Regression Test:** `{reg['test_file']}` (`failed_on_baseline=True`, `passed_on_release_v2=True`)",
        f"- **Intentional Output Change Documented:** `{bool(reg.get('intentional_output_change', True))}`",
        "",
        "## Reproducible Local Measurements",
        f"- **Preset / Rows:** `{bench.get('preset', 'small')}` ({bench.get('fixture_rows', 0)} rows)",
        f"- **Runs:** {len(bench['elapsed_ms']['samples'])} | **Median:** {bench['elapsed_ms'].get('median')} ms | **Range:** {bench['elapsed_ms'].get('min')}–{bench['elapsed_ms'].get('max')} ms",
        f"- **Device Constraints:** `{json.dumps(bench.get('device_constraints', {}), sort_keys=True)}`",
        "",
        "## Workspace-Relative Artifacts Included",
        *[f"- `{rel}` (`{artifact_digests[rel][:19]}...`)" for rel in REQUIRED_PACKET_FILES],
        "",
        "## Declared Limitations",
        *[f"- {item}" for item in limitations],
        "",
    ]
    md_text = "\n".join(md_lines)
    manifest_text = json.dumps(manifest, indent=2) + "\n"

    # Final defensive privacy sweep over rendered outputs before writing
    final_violations = scan_for_private_content(md_text, "REVIEWER_PACKET.md") + scan_for_private_content(
        manifest_text, "PORTFOLIO_PACKET.json"
    )
    if final_violations:
        raise ValueError("Sanitization check blocked export:\n- " + "\n- ".join(final_violations))

    md_path = out_dir / "REVIEWER_PACKET.md"
    json_path = out_dir / "PORTFOLIO_PACKET.json"
    _atomic_write_text(md_path, md_text)
    _atomic_write_text(json_path, manifest_text)
    return md_path, json_path, manifest


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Beelzebub D1 portfolio lifecycle & reviewer packet CLI")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_gen = sub.add_parser("generate-dataset", help="Generate deterministic small or stress synthetic dataset")
    p_gen.add_argument("--project", required=True, choices=SUPPORTED_PROJECTS)
    p_gen.add_argument("--preset", default="small", choices=SUPPORTED_PRESETS)
    p_gen.add_argument("--seed", type=int, default=202602)
    p_gen.add_argument("--out", required=True, type=Path)

    p_bench = sub.add_parser("benchmark", help="Run multi-run local synthetic benchmark with variation")
    p_bench.add_argument("--project", required=True, choices=SUPPORTED_PROJECTS)
    p_bench.add_argument("--preset", default="small", choices=SUPPORTED_PRESETS)
    p_bench.add_argument("--runs", type=int, default=3)
    p_bench.add_argument("--seed", type=int, default=202602)
    p_bench.add_argument("--out", type=Path, default=None)

    p_pkt = sub.add_parser("build-packet", help="Validate workspace and emit sanitized reviewer packet")
    p_pkt.add_argument("--project", required=True, choices=SUPPORTED_PROJECTS)
    p_pkt.add_argument("--workspace", required=True, type=Path)
    p_pkt.add_argument("--out-dir", required=True, type=Path)
    p_pkt.add_argument("--reviewer-type", default="self-review", choices=VALID_REVIEWER_TYPES)

    args = parser.parse_args(argv)
    try:
        if args.cmd == "generate-dataset":
            meta = generate_synthetic_dataset(args.project, args.preset, args.seed, args.out)
            print(json.dumps(meta, indent=2))
            return 0
        if args.cmd == "benchmark":
            res = run_local_benchmark(args.project, args.preset, args.runs, args.seed)
            out_json = json.dumps(res, indent=2) + "\n"
            if args.out is not None:
                _atomic_write_text(args.out, out_json)
            print(out_json, end="")
            return 0
        if args.cmd == "build-packet":
            md_path, json_path, manifest = build_reviewer_packet(
                args.project, args.workspace, args.out_dir, args.reviewer_type
            )
            print(json.dumps({"markdown": md_path.name, "manifest": json_path.name, "packet_digest": manifest["packet_digest"]}))
            return 0
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
