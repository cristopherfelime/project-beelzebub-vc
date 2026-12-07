#!/usr/bin/env python3
"""Beelzebub Production Incident Triage Arena CLI.

Provides a non-destructive workflow that copies ``broken_service/`` into a
gitignored ``work/`` workspace for hands-on debugging, verification, and reset.
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

INCIDENTS_ROOT = Path(__file__).resolve().parent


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


def cmd_verify(inc_arg: str, target: str) -> int:
    inc_dir = _resolve_incident(inc_arg)
    verify_script = inc_dir / "verify.py"
    if not verify_script.is_file():
        print(f"[ERROR] Missing verify script: {verify_script}")
        return 1
    proc = subprocess.run(
        [_resolve_python(), str(verify_script), "--target", target],
        check=False,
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
        return cmd_verify(args.inc_id, args.target)
    if args.command == "reset":
        return cmd_reset(args.inc_id, args.clean)
    parser.print_help()
    return 2


if __name__ == "__main__":
    sys.exit(main())
