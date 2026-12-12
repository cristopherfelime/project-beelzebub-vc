#!/usr/bin/env python3
"""Verification harness for INC-12: Merchant Revenue Reconciliation Discrepancy."""

from __future__ import annotations

import argparse
import importlib.util
import os
from pathlib import Path
import random
import subprocess
import sys
from types import ModuleType

INCIDENT_DIR = Path(__file__).resolve().parent


def _load_target_modules(target_dir: Path) -> tuple[ModuleType, ModuleType, ModuleType]:
    for mod_name in ("ingest", "transform", "report"):
        sys.modules.pop(mod_name, None)

    def _load(mod_name: str, filename: str) -> ModuleType:
        path = target_dir / filename
        if not path.is_file():
            raise FileNotFoundError(f"Missing required service module: {path}")
        spec = importlib.util.spec_from_file_location(mod_name, path)
        if spec is None or spec.loader is None:
            raise RuntimeError(f"Cannot load {path}")
        module = importlib.util.module_from_spec(spec)
        sys.modules[mod_name] = module
        return module

    ingest_mod = _load("ingest", "ingest.py")
    transform_mod = _load("transform", "transform.py")
    report_mod = _load("report", "report.py")

    assert ingest_mod.__spec__ and ingest_mod.__spec__.loader
    assert transform_mod.__spec__ and transform_mod.__spec__.loader
    assert report_mod.__spec__ and report_mod.__spec__.loader

    ingest_mod.__spec__.loader.exec_module(ingest_mod)
    transform_mod.__spec__.loader.exec_module(transform_mod)
    report_mod.__spec__.loader.exec_module(report_mod)
    return ingest_mod, transform_mod, report_mod


def _run_pytest_against(test_file: Path, module_dir: Path) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    env["INC12_MODULE_DIR"] = str(module_dir.resolve())
    return subprocess.run(
        [sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", str(test_file)],
        cwd=str(INCIDENT_DIR),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )


def _check_deliverables(target_dir: Path, failures: list[str]) -> None:
    deliv_path = target_dir / "DELIVERABLES.md"
    if not deliv_path.is_file():
        failures.append(f"Missing required handoff file: {deliv_path.name}")
        return
    text = deliv_path.read_text(encoding="utf-8")
    lower = text.lower()
    if "todo:" in lower:
        failures.append("DELIVERABLES.md still contains unfilled TODO placeholders")
        return
    required_headings = (
        "## 1. Reproduction",
        "## 2. Backfill Plan",
        "## 3. PR Summary",
        "## 4. Response to Reviewer Change Request",
    )
    missing = [h for h in required_headings if h not in text]
    if missing:
        failures.append(f"DELIVERABLES.md missing sections: {missing}")
        return
    if "backfill" not in lower or "myr" not in lower or "sgd" not in lower:
        failures.append("DELIVERABLES.md must cover backfill scope and MYR/SGD isolation")
        return
    if "zerodivisionerror" not in lower and "none" not in lower:
        failures.append("DELIVERABLES.md reviewer response must address zero-settled / None behavior")
        return
    print("[PASS] DELIVERABLES.md completes reproduction, backfill plan, PR summary, and reviewer response")


def run_verification(target_name: str) -> int:
    target_dir = INCIDENT_DIR / target_name
    if not target_dir.is_dir():
        print(f"[FAIL] Target directory does not exist: {target_dir}")
        if target_name == "work":
            print(
                f"Hint: Run exercises/python/.venv/bin/python incidents/arena.py init {INCIDENT_DIR.name}"
            )
        return 1

    failures: list[str] = []

    try:
        ingest_mod, _transform_mod, report_mod = _load_target_modules(target_dir)
        sample_path = INCIDENT_DIR / "artifacts" / "merchant_settlement_sample.jsonl"
        sample_events = ingest_mod.load_events_from_jsonl(sample_path)

        # ------------------------------------------------------------------
        # 1. Existing baseline Product report stays green
        # ------------------------------------------------------------------
        baseline = report_mod.build_baseline_product_report(sample_events, report_date="2026-11-20")
        if (
            baseline.get("total_events") != 9
            or baseline.get("distinct_merchants") != 4
            or baseline.get("currencies_seen") != ["MYR", "SGD"]
        ):
            failures.append(f"Baseline Product report regressed: {baseline}")
        else:
            print("[PASS] Existing baseline Product activity report stays green")

        # ------------------------------------------------------------------
        # 2. Canonical acceptance fixture: MYR net settled == 13,000 minor units
        # ------------------------------------------------------------------
        acceptance_events = [
            {
                "event_id": "a-1",
                "order_id": "O-1001",
                "merchant_id": "M-001",
                "currency": "MYR",
                "event_type": "settled",
                "amount_minor": 10000,
                "event_ts": "2026-11-20T02:00:00Z",
            },
            {
                "event_id": "a-2",
                "order_id": "O-1002",
                "merchant_id": "M-001",
                "currency": "MYR",
                "event_type": "settled",
                "amount_minor": 5000,
                "event_ts": "2026-11-20T03:00:00Z",
            },
            {
                "event_id": "a-3",
                "order_id": "O-1002",
                "merchant_id": "M-001",
                "currency": "MYR",
                "event_type": "settled",
                "amount_minor": 5000,
                "event_ts": "2026-11-20T03:01:00Z",
            },
            {
                "event_id": "a-4",
                "order_id": "O-1001",
                "merchant_id": "M-001",
                "currency": "MYR",
                "event_type": "refund",
                "amount_minor": 2000,
                "event_ts": "2026-11-20T05:00:00Z",
            },
            {
                "event_id": "a-5",
                "order_id": "O-1003",
                "merchant_id": "M-001",
                "currency": "MYR",
                "event_type": "cancelled",
                "amount_minor": 3500,
                "event_ts": "2026-11-20T06:00:00Z",
            },
        ]
        acc_rep = report_mod.build_finance_reconciliation_report(
            acceptance_events, reporting_tz="Asia/Kuala_Lumpur"
        )
        acc_myr = acc_rep.get("by_currency", {}).get("MYR", {})
        if (
            acc_myr.get("gross_order_minor") != 23500
            or acc_myr.get("duplicate_minor") != 5000
            or acc_myr.get("cancelled_minor") != 3500
            or acc_myr.get("settled_minor") != 15000
            or acc_myr.get("refund_minor") != 2000
            or acc_myr.get("net_settled_minor") != 13000
            or acc_myr.get("unexplained_residual_minor") != 0
            or acc_rep.get("unexplained_residual_zero") is not True
        ):
            failures.append(f"Acceptance reconciliation failed (expected net=13000): {acc_rep}")
        else:
            print("[PASS] Canonical MYR acceptance waterfall reconciles cleanly to 13,000 minor units")

        # ------------------------------------------------------------------
        # 3. Multi-currency isolation, late adjustments, and dynamic anti-hardcode check
        # ------------------------------------------------------------------
        fin_nov20 = report_mod.build_finance_reconciliation_report(
            sample_events, reporting_tz="Asia/Kuala_Lumpur", report_date="2026-11-20"
        )
        forbidden_cross_currency = [
            key
            for key in ("combined_net_minor", "combined_minor", "total_net_minor", "total_minor")
            if key in fin_nov20
        ]
        myr_20 = fin_nov20.get("by_currency", {}).get("MYR", {})
        sgd_20 = fin_nov20.get("by_currency", {}).get("SGD", {})
        if forbidden_cross_currency:
            failures.append(
                f"Report still combines unlike currencies via keys: {forbidden_cross_currency}"
            )
        elif (
            myr_20.get("net_settled_minor") != 14950
            or myr_20.get("duplicate_minor") != 12500
            or myr_20.get("late_adjustment_minor") != 750
            or sgd_20.get("net_settled_minor") != 8500
            or sgd_20.get("late_adjustment_minor") != -500
            or fin_nov20.get("unexplained_residual_zero") is not True
        ):
            failures.append(f"2026-11-20 MYR/SGD Finance reconciliation mismatch: {fin_nov20}")
        else:
            # Dynamic randomized check prevents hardcoded totals or stripping refunds
            rng = random.Random(20261120)
            s1 = rng.randint(5000, 15000)
            s2 = rng.randint(2000, 8000)
            ref = rng.randint(500, 1500)
            adj = rng.randint(-400, 900)
            sgd_s = rng.randint(4000, 9000)
            dyn_events = [
                {
                    "event_id": "d-1",
                    "order_id": "OD-1",
                    "merchant_id": "M-001",
                    "currency": "MYR",
                    "event_type": "settled",
                    "amount_minor": s1,
                    "event_ts": "2026-11-20T03:00:00Z",
                },
                {
                    "event_id": "d-2",
                    "order_id": "OD-2",
                    "merchant_id": "M-001",
                    "currency": "MYR",
                    "event_type": "settled",
                    "amount_minor": s2,
                    "event_ts": "2026-11-20T04:00:00Z",
                },
                {
                    "event_id": "d-3",
                    "order_id": "OD-2",
                    "merchant_id": "M-001",
                    "currency": "MYR",
                    "event_type": "settled",
                    "amount_minor": s2,
                    "event_ts": "2026-11-20T04:01:00Z",
                },
                {
                    "event_id": "d-4",
                    "order_id": "OD-1",
                    "merchant_id": "M-001",
                    "currency": "MYR",
                    "event_type": "refund",
                    "amount_minor": ref,
                    "event_ts": "2026-11-20T05:00:00Z",
                },
                {
                    "event_id": "d-5",
                    "order_id": "OD-0",
                    "merchant_id": "M-001",
                    "currency": "MYR",
                    "event_type": "late_adjustment",
                    "amount_minor": adj,
                    "event_ts": "2026-11-20T06:00:00Z",
                },
                {
                    "event_id": "d-6",
                    "order_id": "OD-3",
                    "merchant_id": "M-005",
                    "currency": "SGD",
                    "event_type": "settled",
                    "amount_minor": sgd_s,
                    "event_ts": "2026-11-20T07:00:00Z",
                },
            ]
            dyn_rep = report_mod.build_finance_reconciliation_report(
                dyn_events, reporting_tz="Asia/Kuala_Lumpur", report_date="2026-11-20"
            )
            if (
                dyn_rep["by_currency"]["MYR"]["net_settled_minor"] != (s1 + s2 - ref + adj)
                or dyn_rep["by_currency"]["SGD"]["net_settled_minor"] != sgd_s
            ):
                failures.append(f"Dynamic multi-currency anti-hardcode check failed: {dyn_rep}")
            else:
                print("[PASS] Multi-currency isolation, late adjustments, and dynamic ledger reconciliation verified")

        # ------------------------------------------------------------------
        # 4. Local-midnight timezone cutoff explanation (Asia/Kuala_Lumpur vs UTC)
        # ------------------------------------------------------------------
        diff = report_mod.explain_finance_vs_product_diff(sample_events, "2026-11-20")
        diff_myr = diff.get("by_currency", {}).get("MYR", {})
        if (
            diff.get("all_explained") is not True
            or diff_myr.get("finance_net_minor") != 14950
            or diff_myr.get("product_net_minor") != 18750
            or diff_myr.get("net_delta_minor") != -3800
            or diff_myr.get("unexplained_diff_minor") != 0
            or diff_myr.get("finance_only_order_ids") != ["O-2000"]
            or diff_myr.get("product_only_order_ids") != ["O-2002"]
        ):
            failures.append(f"Finance vs Product cutoff attribution mismatch: {diff}")
        else:
            print("[PASS] Asia/Kuala_Lumpur vs UTC midnight boundary divergence fully explained")

        # ------------------------------------------------------------------
        # 5. Zero-denominator safe rates, empty filters, and strict integer amounts
        # ------------------------------------------------------------------
        quiet_rep = report_mod.build_finance_reconciliation_report(
            sample_events,
            reporting_tz="Asia/Kuala_Lumpur",
            report_date="2026-11-20",
            merchant_ids=["M-007"],
        )
        empty_rep = report_mod.build_finance_reconciliation_report(
            sample_events,
            reporting_tz="Asia/Kuala_Lumpur",
            report_date="2026-11-20",
            merchant_ids=["M-999"],
        )
        float_rejected = False
        try:
            ingest_mod.normalize_events([dict(sample_events[0], amount_minor=12.5)])
        except TypeError:
            float_rejected = True

        if quiet_rep.get("by_currency", {}).get("MYR", {}).get("refund_rate") is not None:
            failures.append(f"Zero-settled merchant slice did not return refund_rate=None: {quiet_rep}")
        elif empty_rep.get("by_currency") != {} or empty_rep.get("unexplained_residual_zero") is not True:
            failures.append(f"Empty filtered reconciliation failed: {empty_rep}")
        elif not float_rejected:
            failures.append("normalize_events accepted float amount_minor instead of raising TypeError")
        else:
            print("[PASS] Zero-denominator safe rates, empty filter slices, and strict integer minor units verified")

        # ------------------------------------------------------------------
        # 6. Learner regression test passes on target and FAILS on original broken_service
        # ------------------------------------------------------------------
        test_file = target_dir / "test_service.py"
        if not test_file.is_file():
            failures.append(f"Missing unit/regression test suite: {test_file.name}")
        else:
            res_target = _run_pytest_against(test_file, target_dir)
            res_broken = _run_pytest_against(test_file, INCIDENT_DIR / "broken_service")
            if res_target.returncode != 0:
                failures.append(
                    f"test_service.py failed against {target_name}:\n{res_target.stdout}{res_target.stderr}"
                )
            elif res_broken.returncode == 0:
                failures.append(
                    "test_service.py still passed against broken_service/ — add a regression test that fails before the fix"
                )
            else:
                print("[PASS] Regression test in test_service.py fails on broken_service/ and passes on patched code")

        # ------------------------------------------------------------------
        # 7. Incident handoff deliverables (reproduction, backfill, PR, reviewer response)
        # ------------------------------------------------------------------
        _check_deliverables(target_dir, failures)

    except Exception as exc:
        failures.append(f"Verification crashed: {type(exc).__name__}: {exc}")

    if failures:
        for msg in failures:
            print(f"[FAIL] {msg}")
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify INC-12 revenue reconciliation remediation")
    parser.add_argument(
        "--target",
        choices=("broken_service", "work", "reference_fix"),
        default="broken_service",
        help="Subdirectory to verify",
    )
    args = parser.parse_args()
    return run_verification(args.target)


if __name__ == "__main__":
    sys.exit(main())
