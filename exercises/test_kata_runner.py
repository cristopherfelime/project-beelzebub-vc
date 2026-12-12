"""End-to-end verification tests for exercises/kata.py, practice isolation,
compiled runner dispatch, dbt/Rust/IaC starter parity, and opt-in JSON reports.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
import sys

import pytest

EXERCISES_ROOT = Path(__file__).resolve().parent
KATA_SCRIPT = EXERCISES_ROOT / "kata.py"
VENV_PYTHON = EXERCISES_ROOT / "python" / ".venv" / "bin" / "python"
PYTHON_BIN = str(VENV_PYTHON) if VENV_PYTHON.is_file() else sys.executable


def _make_disposable_exercises(tmp_path: Path) -> Path:
    """Create an isolated disposable copy of exercises/ symlinking only .venv."""
    dst = tmp_path / "exercises"
    dst.mkdir()
    for item in EXERCISES_ROOT.iterdir():
        if item.name in {"__pycache__", ".pytest_cache"}:
            continue
        target = dst / item.name
        if item.is_file():
            shutil.copyfile(item, target)
        elif item.is_dir():
            shutil.copytree(
                item,
                target,
                ignore=lambda d, names: [
                    n
                    for n in names
                    if n in {".venv", ".practice", "__pycache__", ".pytest_cache", "target"}
                ],
            )
    real_venv = EXERCISES_ROOT / "python" / ".venv"
    if real_venv.is_dir():
        (dst / "python" / ".venv").symlink_to(real_venv, target_is_directory=True)
    return dst


def _run_kata(
    exercises_dir: Path,
    *args: str,
    extra_env: dict[str, str] | None = None,
) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    if extra_env:
        env.update(extra_env)
    return subprocess.run(
        [PYTHON_BIN, str(exercises_dir / "kata.py"), *args],
        cwd=str(exercises_dir.parent),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )


def _assert_privacy_safe_report(report_path: Path, forbidden_fragments: list[str]) -> dict:
    raw = report_path.read_text(encoding="utf-8")
    for frag in forbidden_fragments:
        assert frag not in raw, f"Sensitive or path fragment {frag!r} leaked into report"
    assert "/home/" not in raw and "/tmp/" not in raw and "C:\\" not in raw
    data = json.loads(raw)
    assert data["schema_version"] == "beelzebub.practice_report.v1"
    assert isinstance(data["tasks"], list) and len(data["tasks"]) >= 1
    for task in data["tasks"]:
        for key in (
            "task_id",
            "pack",
            "target",
            "eligible_for_credit",
            "tool",
            "status",
            "checks_run",
            "fixture_version",
            "source_digest",
        ):
            assert key in task, f"Missing key {key} in task report"
        assert task["source_digest"].startswith("sha256:")
    return data


def test_rust_starter_and_solutions_match_all_src_modules() -> None:
    rust_src = EXERCISES_ROOT / "rust" / "src"
    rust_starter = EXERCISES_ROOT / "rust" / "starter"
    rust_solutions = EXERCISES_ROOT / "rust" / "solutions"

    src_files = sorted(p.name for p in rust_src.glob("*.rs"))
    assert "lib.rs" in src_files
    assert "traits_and_async.rs" in src_files
    for fname in src_files:
        assert (rust_starter / fname).is_file(), f"Missing Rust starter module: {fname}"
        assert (rust_solutions / fname).is_file(), f"Missing Rust solution module: {fname}"
        assert "todo!(" in (rust_starter / fname).read_text(encoding="utf-8")


def test_default_target_is_practice_and_never_substitutes_solutions(tmp_path: Path) -> None:
    disp = _make_disposable_exercises(tmp_path)
    report_path = tmp_path / "missing_practice_report.json"

    # Without reset, default target=practice MUST fail with incomplete_starter (never grade solutions!)
    res = _run_kata(disp, "test", "privacy", "--report", str(report_path))
    assert res.returncode != 0
    assert "[TARGET] practice" in res.stdout
    assert "INCOMPLETE-STARTER" in res.stderr or "INCOMPLETE_STARTER" in res.stdout
    report = _assert_privacy_safe_report(report_path, [str(tmp_path), "def scrub_sea_pii"])
    assert report["target"] == "practice"
    assert report["eligible_for_credit"] is False
    assert report["tasks"][0]["status"] == "incomplete_starter"

    # Reset initializes starter; starter fails against practice even beside valid solutions
    reset_res = _run_kata(disp, "reset", "privacy")
    assert reset_res.returncode == 0, reset_res.stdout + reset_res.stderr

    # Non-destructive reset preserves existing learner edits unless --force is passed
    practice_file = disp / "privacy" / ".practice" / "katas.py"
    practice_file.write_text("# learner work in progress\n", encoding="utf-8")
    keep_res = _run_kata(disp, "reset", "privacy")
    assert keep_res.returncode == 0
    assert "# learner work in progress" in practice_file.read_text(encoding="utf-8")

    # --force overwrites back to fresh starter
    force_res = _run_kata(disp, "reset", "privacy", "--force")
    assert force_res.returncode == 0
    assert "NotImplementedError" in practice_file.read_text(encoding="utf-8")

    # Broken starter in .practice/ fails and writes atomic failure report
    fail_report = tmp_path / "fail_report.json"
    fail_res = _run_kata(disp, "test", "privacy", "--report", str(fail_report))
    assert fail_res.returncode != 0
    fail_data = _assert_privacy_safe_report(fail_report, [str(tmp_path), "NotImplementedError"])
    assert fail_data["overall_status"] == "failed"
    assert fail_data["eligible_for_credit"] is False
    assert fail_data["tasks"][0]["status"] == "failed"
    assert fail_data["tasks"][0]["checks_run"] >= 10
    digest_broken = fail_data["tasks"][0]["source_digest"]

    # Repaired practice passes and earns eligible_for_credit=True
    shutil.copyfile(disp / "privacy" / "solutions" / "katas.py", practice_file)
    pass_report = tmp_path / "pass_report.json"
    pass_res = _run_kata(disp, "test", "privacy", "--report", str(pass_report))
    assert pass_res.returncode == 0, pass_res.stdout + pass_res.stderr
    pass_data = _assert_privacy_safe_report(pass_report, [str(tmp_path), "CryptoShredVault"])
    assert pass_data["overall_status"] == "passed"
    assert pass_data["eligible_for_credit"] is True
    assert pass_data["tasks"][0]["status"] == "passed"
    digest_pass = pass_data["tasks"][0]["source_digest"]
    assert digest_pass != digest_broken

    filtered = _run_kata(disp, "test", "privacy", "-k", "scrub", "--report", str(tmp_path / "partial.json"))
    assert filtered.returncode != 0
    assert not (tmp_path / "partial.json").exists()

    # Regression after pass invalidates digest and status
    practice_file.write_text(
        practice_file.read_text(encoding="utf-8") + "\nraise RuntimeError('regression')\n",
        encoding="utf-8",
    )
    reg_report = tmp_path / "reg_report.json"
    reg_res = _run_kata(disp, "test", "privacy", "--report", str(reg_report))
    assert reg_res.returncode != 0
    reg_data = _assert_privacy_safe_report(reg_report, [str(tmp_path), "regression"])
    assert reg_data["overall_status"] == "failed"
    assert reg_data["eligible_for_credit"] is False
    assert reg_data["tasks"][0]["source_digest"] != digest_pass

    # Explicit --target solutions passes but MUST NOT earn eligible_for_credit
    sol_report = tmp_path / "sol_report.json"
    sol_res = _run_kata(disp, "test", "privacy", "--target", "solutions", "--report", str(sol_report))
    assert sol_res.returncode == 0
    sol_data = _assert_privacy_safe_report(sol_report, [str(tmp_path)])
    assert sol_data["target"] == "solutions"
    assert sol_data["overall_status"] == "passed"
    assert sol_data["eligible_for_credit"] is False
    assert sol_data["tasks"][0]["eligible_for_credit"] is False


def test_dbt_and_iac_practice_fail_on_starter_and_pass_when_repaired(tmp_path: Path) -> None:
    disp = _make_disposable_exercises(tmp_path)

    # dbt-duckdb starter fails, repaired practice passes
    assert _run_kata(disp, "reset", "dbt-duckdb").returncode == 0
    dbt_fail = _run_kata(disp, "test", "dbt-duckdb", "--target", "practice")
    assert dbt_fail.returncode != 0

    dbt_dir = disp / "sql-de" / "dbt_mini_project"
    for rel in (
        "models/staging/stg_orders.sql",
        "models/marts/fct_orders.sql",
        "snapshots/dim_merchant_snapshot.sql",
        "tests/assert_single_current_scd2.sql",
    ):
        shutil.copyfile(dbt_dir / rel, dbt_dir / ".practice" / rel)
    dbt_pass = _run_kata(disp, "test", "dbt-duckdb", "--target", "practice")
    assert dbt_pass.returncode == 0, dbt_pass.stdout + dbt_pass.stderr

    # iac starter fails, repaired practice passes
    assert _run_kata(disp, "reset", "iac").returncode == 0
    iac_fail = _run_kata(disp, "test", "iac", "--target", "practice")
    assert iac_fail.returncode != 0

    iac_dir = disp / "iac"
    shutil.copyfile(iac_dir / "main.tf", iac_dir / ".practice" / "main.tf")
    shutil.copyfile(iac_dir / "variables.tf", iac_dir / ".practice" / "variables.tf")
    shutil.copyfile(iac_dir / "outputs.tf", iac_dir / ".practice" / "outputs.tf")
    (iac_dir / ".practice" / "modules" / "cloud_run_wif").mkdir(parents=True, exist_ok=True)
    shutil.copyfile(
        iac_dir / "modules" / "cloud_run_wif" / "main.tf",
        iac_dir / ".practice" / "modules" / "cloud_run_wif" / "main.tf",
    )
    shutil.copyfile(
        iac_dir / "ci-deploy-template.yml", iac_dir / ".practice" / "ci-deploy-template.yml"
    )
    iac_pass = _run_kata(disp, "test", "iac", "--target", "practice")
    assert iac_pass.returncode == 0, iac_pass.stdout + iac_pass.stderr


def test_all_dispatches_compiled_runners_with_fake_executables_and_runs_nested_once(
    tmp_path: Path,
) -> None:
    disp = _make_disposable_exercises(tmp_path)
    fake_bin = tmp_path / "fake_bin"
    fake_bin.mkdir()
    invocations_log = tmp_path / "invocations.log"

    def _write_fake_tool(name: str, body: str) -> None:
        script = fake_bin / name
        script.write_text(f"#!/usr/bin/env bash\n{body}\n", encoding="utf-8")
        script.chmod(script.stat().st_mode | stat.S_IXUSR)

    _write_fake_tool(
        "go",
        f'echo "go:$*" >> "{invocations_log}"\necho "--- PASS: TestPool (0.00s)"\nexit 0',
    )
    _write_fake_tool(
        "cargo",
        f'echo "cargo:$*" >> "{invocations_log}"\necho "test result: ok. 5 passed; 0 failed;"\nexit 0',
    )
    _write_fake_tool(
        "sbt",
        f'echo "sbt:$*" >> "{invocations_log}"\necho "Total number of tests run: 4"\nexit 0',
    )

    empty = tmp_path / "empty-bin"
    empty.mkdir()
    fake = empty / "cargo"
    fake.write_text("#!/bin/sh\necho 'test result: ok. 0 passed; 0 failed;'\n", encoding="utf-8")
    fake.chmod(0o755)
    report = tmp_path / "empty.json"
    zero = _run_kata(disp, "test", "rust", "--target", "solutions", "--report", str(report),
                     extra_env={"PATH": f"{empty}:{os.environ['PATH']}"})
    assert zero.returncode != 0
    assert json.loads(report.read_text())["tasks"][0]["status"] == "no_tests_collected"

    # 1. With fake go/cargo/sbt on PATH: test all --target solutions dispatches ALL 3 compiled tools
    #    AND executes polars-duckdb / dbt-duckdb exactly once (inside sql-de).
    report_all = tmp_path / "all_solutions.json"
    env_with_fakes = {"PATH": f"{fake_bin}:{os.environ.get('PATH', '')}"}
    res_all = _run_kata(
        disp,
        "test",
        "all",
        "--target",
        "solutions",
        "--report",
        str(report_all),
        extra_env=env_with_fakes,
    )
    assert res_all.returncode == 0, res_all.stdout + res_all.stderr
    logged = invocations_log.read_text(encoding="utf-8").splitlines()
    assert any(line.startswith("go:test") for line in logged)
    assert any(line.startswith("cargo:test") for line in logged)
    assert any(line.startswith("sbt:test") for line in logged)

    data_all = _assert_privacy_safe_report(report_all, [str(tmp_path)])
    task_by_pack = {t["pack"]: t for t in data_all["tasks"]}
    assert "polars-duckdb" not in task_by_pack, "Nested pack must not run twice under test all"
    assert "dbt-duckdb" not in task_by_pack, "Nested pack must not run twice under test all"
    assert task_by_pack["go"]["status"] == "passed"
    assert task_by_pack["go"]["checks_run"] == 1
    assert task_by_pack["rust"]["status"] == "passed"
    assert task_by_pack["rust"]["checks_run"] == 5
    assert task_by_pack["scala"]["status"] == "passed"
    assert task_by_pack["scala"]["checks_run"] == 4

    # 2. --python-only marks go/rust/scala as skipped explicitly
    report_py = tmp_path / "py_only.json"
    res_py = _run_kata(
        disp,
        "test",
        "all",
        "--target",
        "solutions",
        "--python-only",
        "--report",
        str(report_py),
        extra_env=env_with_fakes,
    )
    assert res_py.returncode == 0
    data_py = _assert_privacy_safe_report(report_py, [str(tmp_path)])
    py_by_pack = {t["pack"]: t for t in data_py["tasks"]}
    for comp in ("go", "rust", "scala"):
        assert py_by_pack[comp]["status"] == "skipped"

    # 3. Missing compiled toolchain exits nonzero when requested directly or via --require-compiled
    empty_bin = tmp_path / "empty_bin"
    empty_bin.mkdir()
    report_missing = tmp_path / "missing_go.json"
    res_missing = _run_kata(
        disp,
        "test",
        "go",
        "--target",
        "solutions",
        "--report",
        str(report_missing),
        extra_env={"PATH": str(empty_bin)},
    )
    assert res_missing.returncode != 0
    missing_data = _assert_privacy_safe_report(report_missing, [str(tmp_path)])
    assert missing_data["tasks"][0]["status"] == "missing_toolchain"

    # 4. Failing compiled runner causes test all to exit nonzero
    _write_fake_tool(
        "cargo",
        'echo "test result: FAILED. 1 passed; 1 failed;"\nexit 1',
    )
    res_fail_comp = _run_kata(
        disp,
        "test",
        "all",
        "--target",
        "solutions",
        extra_env=env_with_fakes,
    )
    assert res_fail_comp.returncode != 0
