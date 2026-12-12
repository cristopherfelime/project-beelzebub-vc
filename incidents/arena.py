#!/usr/bin/env python3
"""Beelzebub Production Incident Triage Arena CLI.

Provides a non-destructive workflow that copies ``broken_service/`` into a
gitignored ``work/`` workspace for hands-on debugging, verification, and reset.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from typing import Any

INCIDENTS_ROOT = Path(__file__).resolve().parent
REPORT_SCHEMA_VERSION = "beelzebub.incident_report.v1"
FIXTURE_VERSION = "2026.12.v1"

_IGNORE_DIGEST_PARTS = frozenset({"__pycache__", ".pytest_cache", ".git"})


def _resolve_python() -> str:
    venv_python = INCIDENTS_ROOT.parent / "exercises" / "python" / ".venv" / "bin" / "python"
    if venv_python.is_file() and os.access(venv_python, os.X_OK):
        return str(venv_python)
    return sys.executable


INCIDENT_CATALOG: tuple[tuple[str, str], ...] = (
    ("inc-01-oom-exit137", "Ingestion Worker Memory & Pod Lifecycle"),
    ("inc-02-sql-seqscan-scd2", "Warehouse Query Latency & Dimension Consistency"),
    ("inc-03-kafka-poison-dlq", "Payments Consumer Lag & Reconciliation Drift"),
    ("inc-04-pit-leakage-ttl", "Fraud Pipeline Offline-Online Score Collapse"),
    ("inc-05-rag-injection-mrl", "Support RAG Retrieval & Tool Guardrail Breach"),
    ("inc-06-k8s-rolling-502", "Checkout API Rollout 502s & Broker Connect Failure"),
    ("inc-07-iac-wif-drift", "Cloud Run Budget Spike, CI Auth & Deploy Failure"),
    ("inc-08-airflow-backfill-idempotency", "Revenue Backfill Corruption & Pool Starvation"),
    ("inc-09-db-deadlock-migration-lock", "Ledger Transfer Failures & Migration Traffic Stall"),
    ("inc-10-docker-dns-split-listener", "Containerized Consumer Unreachable & Compose Errors"),
    ("inc-11-privacy-pii-erasure-leak", "SEA Fintech RAG PII Leak, DSAR Zombie Data & Residency Drift"),
    ("inc-12-revenue-reconciliation", "Multi-Currency Merchant Revenue Reconciliation & Cutoff Drift"),
)


def _ignore_pycache(_directory: str, entries: list[str]) -> list[str]:
    return [name for name in entries if name == "__pycache__" or name.endswith(".pyc")]


def _resolve_incident(inc_arg: str) -> Path:
    exact = INCIDENTS_ROOT / inc_arg
    if exact.is_dir() and (exact / "verify.py").is_file():
        return exact

    matches = [
        INCIDENTS_ROOT / inc_id
        for inc_id, _ in INCIDENT_CATALOG
        if inc_id == inc_arg or inc_id.startswith(inc_arg)
    ]
    if len(matches) == 1 and matches[0].is_dir():
        return matches[0]
    if len(matches) > 1:
        names = ", ".join(m.name for m in matches)
        raise SystemExit(f"[ERROR] Ambiguous incident id '{inc_arg}'; matches: {names}")
    raise SystemExit(f"[ERROR] Unknown incident id '{inc_arg}'. Run 'arena.py list' to see valid IDs.")


def _copy_broken_to_work(inc_dir: Path) -> None:
    broken_dir = inc_dir / "broken_service"
    work_dir = inc_dir / "work"
    if not broken_dir.is_dir():
        raise SystemExit(f"[ERROR] Missing broken_service directory: {broken_dir}")
    shutil.copytree(broken_dir, work_dir, ignore=_ignore_pycache)


def _compute_dir_digest(target_dir: Path) -> str:
    hasher = hashlib.sha256()
    if target_dir.is_dir():
        files = [
            p
            for p in sorted(target_dir.rglob("*"))
            if p.is_file()
            and not any(part in _IGNORE_DIGEST_PARTS for part in p.parts)
            and p.suffix not in {".pyc", ".pyo"}
        ]
        for file_path in files:
            rel = file_path.relative_to(target_dir).as_posix()
            hasher.update(rel.encode("utf-8"))
            hasher.update(b"\0")
            hasher.update(file_path.read_bytes())
            hasher.update(b"\0")
    return f"sha256:{hasher.hexdigest()}"


def _atomic_write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=".incident-report-", suffix=".tmp", dir=str(path.parent))
    tmp_path = Path(tmp_name)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(payload, handle, indent=2, sort_keys=True)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp_path, path)
    except Exception:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
        raise


def cmd_list() -> int:
    print("Beelzebub Production Incident Triage Arena")
    print("=" * 78)
    for inc_id, title in INCIDENT_CATALOG:
        inc_dir = INCIDENTS_ROOT / inc_id
        work_exists = (inc_dir / "work").is_dir()
        status = "work/ ready" if work_exists else "not initialized"
        print(f"  {inc_id:<36}  [{status:<15}]  {title}")
    print("\nWorkflow:")
    print("  1. exercises/python/.venv/bin/python incidents/arena.py init <inc-id>")
    print("  2. Read incidents/<inc-id>/PAGER_ALERT.md and inspect artifacts/")
    print("  3. Patch files in incidents/<inc-id>/work/")
    print("  4. exercises/python/.venv/bin/python incidents/arena.py verify <inc-id> --target work")
    return 0


def cmd_init(inc_arg: str, force: bool) -> int:
    inc_dir = _resolve_incident(inc_arg)
    work_dir = inc_dir / "work"
    if work_dir.exists():
        if not force:
            print(
                f"[ERROR] {work_dir} already exists. "
                f"Run 'arena.py reset {inc_dir.name}' or pass '--force' to overwrite."
            )
            return 1
        shutil.rmtree(work_dir)

    _copy_broken_to_work(inc_dir)
    print(f"[OK] Initialized workspace: {work_dir}")
    print(f"  1. Alert brief : incidents/{inc_dir.name}/PAGER_ALERT.md")
    print(f"  2. Artifacts   : incidents/{inc_dir.name}/artifacts/")
    print(f"  3. Patch target: incidents/{inc_dir.name}/work/")
    print(
        f"  4. Verify cmd  : exercises/python/.venv/bin/python incidents/arena.py verify {inc_dir.name} --target work"
    )
    return 0


def cmd_verify(inc_arg: str, target: str, report_path: Path | None = None) -> int:
    inc_dir = _resolve_incident(inc_arg)
    verify_script = inc_dir / "verify.py"
    if not verify_script.is_file():
        print(f"[ERROR] Missing verify script: {verify_script}")
        return 1

    print(f"[TARGET] {target} (incident={inc_dir.name})")
    target_dir = inc_dir / target
    if not target_dir.is_dir():
        print(
            f"[INCOMPLETE-STARTER] Target directory '{target}' is not initialized for {inc_dir.name}. "
            f"Run 'exercises/python/.venv/bin/python incidents/arena.py init {inc_dir.name}' first.",
            file=sys.stderr,
        )
        if report_path is not None:
            _atomic_write_json(
                report_path,
                {
                    "schema_version": REPORT_SCHEMA_VERSION,
                    "task_id": f"incident:{inc_dir.name}",
                    "incident_id": inc_dir.name,
                    "target": target,
                    "eligible_for_credit": False,
                    "tool": "arena.py",
                    "status": "incomplete_starter",
                    "checks_run": 0,
                    "checks_passed": 0,
                    "fixture_version": FIXTURE_VERSION,
                    "source_digest": _compute_dir_digest(target_dir),
                    "generated_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
                },
            )
        return 1

    source_digest = _compute_dir_digest(target_dir)
    proc = subprocess.run(
        [_resolve_python(), str(verify_script), "--target", target],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    if proc.stdout:
        sys.stdout.write(proc.stdout)
    if proc.stderr:
        sys.stderr.write(proc.stderr)

    combined = f"{proc.stdout}\n{proc.stderr}"
    passed_hits = len(re.findall(r"\[PASS\]", combined))
    failed_hits = len(re.findall(r"\[FAIL\]", combined))
    checks_run = passed_hits + failed_hits
    if checks_run == 0 and proc.returncode == 0:
        checks_run = 1
        passed_hits = 1

    status = "passed" if proc.returncode == 0 else "failed"
    if report_path is not None:
        _atomic_write_json(
            report_path,
            {
                "schema_version": REPORT_SCHEMA_VERSION,
                "task_id": f"incident:{inc_dir.name}",
                "incident_id": inc_dir.name,
                "target": target,
                "eligible_for_credit": bool(target == "work" and status == "passed"),
                "tool": "arena.py",
                "status": status,
                "checks_run": checks_run,
                "checks_passed": passed_hits,
                "fixture_version": FIXTURE_VERSION,
                "source_digest": source_digest,
                "generated_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            },
        )
    return proc.returncode


def cmd_reset(inc_arg: str, clean: bool) -> int:
    inc_dir = _resolve_incident(inc_arg)
    work_dir = inc_dir / "work"
    if work_dir.exists():
        shutil.rmtree(work_dir)
        if clean:
            print(f"[OK] Removed workspace: {work_dir}")
            return 0
    elif clean:
        print(f"[OK] No workspace to remove: {work_dir}")
        return 0

    _copy_broken_to_work(inc_dir)
    print(f"[OK] Reset workspace from broken_service/: {work_dir}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Manage non-destructive work/ sandboxes for Beelzebub incident drills.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("list", help="List all incidents and work/ workspace status")

    p_init = sub.add_parser("init", help="Copy broken_service/ into work/")
    p_init.add_argument("inc_id", help="Incident id or unique prefix (e.g. inc-01)")
    p_init.add_argument("--force", action="store_true", help="Overwrite existing work/ directory")

    p_verify = sub.add_parser("verify", help="Run verify.py for an incident")
    p_verify.add_argument("inc_id", help="Incident id or unique prefix")
    p_verify.add_argument(
        "--target",
        choices=("work", "broken_service", "reference_fix"),
        default="work",
        help="Target directory to verify (default: work)",
    )
    p_verify.add_argument(
        "--report",
        dest="report_path",
        default=None,
        help="Optional path to atomically write a privacy-safe machine-readable JSON evidence report.",
    )

    p_reset = sub.add_parser("reset", help="Restore work/ from broken_service/ or remove with --clean")
    p_reset.add_argument("inc_id", help="Incident id or unique prefix")
    p_reset.add_argument(
        "--clean",
        action="store_true",
        help="Remove work/ completely instead of re-copying broken_service/",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    if args.command == "list":
        return cmd_list()
    if args.command == "init":
        return cmd_init(args.inc_id, args.force)
    if args.command == "verify":
        report_path = Path(args.report_path) if args.report_path else None
        return cmd_verify(args.inc_id, args.target, report_path=report_path)
    if args.command == "reset":
        return cmd_reset(args.inc_id, args.clean)
    parser.print_help()
    return 2


if __name__ == "__main__":
    sys.exit(main())
