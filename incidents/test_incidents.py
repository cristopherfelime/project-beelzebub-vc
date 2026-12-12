#!/usr/bin/env python3
"""Pytest verification harness covering all 11 Beelzebub production incident drills."""

from __future__ import annotations

import ast
import re
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

INCIDENTS_ROOT = Path(__file__).resolve().parent
ARENA_SCRIPT = INCIDENTS_ROOT / "arena.py"

INCIDENT_IDS = (
    "inc-01-oom-exit137",
    "inc-02-sql-seqscan-scd2",
    "inc-03-kafka-poison-dlq",
    "inc-04-pit-leakage-ttl",
    "inc-05-rag-injection-mrl",
    "inc-06-k8s-rolling-502",
    "inc-07-iac-wif-drift",
    "inc-08-airflow-backfill-idempotency",
    "inc-09-db-deadlock-migration-lock",
    "inc-10-docker-dns-split-listener",
    "inc-11-privacy-pii-erasure-leak",
    "inc-12-revenue-reconciliation",
)

FORBIDDEN_THIRD_PARTY_IMPORTS = frozenset({"yaml", "duckdb", "polars", "fastapi", "requests", "docker", "kubernetes"})
BUG_SPOILER_RE = re.compile(r"(#\s*BUG\b|\bBUG\s*[0-9]*:)", re.IGNORECASE)
SPOILER_DOC_PATTERNS = ("# BUG", "Remediation Requirements", "grep -nE")


def _run_verify(incident_id: str, target: str) -> subprocess.CompletedProcess[str]:
    verify_script = INCIDENTS_ROOT / incident_id / "verify.py"
    return subprocess.run(
        [sys.executable, str(verify_script), "--target", target],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )


def _run_arena(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(ARENA_SCRIPT), *args],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )


def _ignore_pycache(_directory: str, entries: list[str]) -> list[str]:
    return [name for name in entries if name == "__pycache__" or name.endswith(".pyc")]


def _contains_emoji(text: str) -> list[str]:
    hits: list[str] = []
    for ch in text:
        cp = ord(ch)
        if (
            0x1F300 <= cp <= 0x1FAFF
            or 0x2600 <= cp <= 0x27BF
            or cp in (0xFE0E, 0xFE0F, 0x200D)
        ):
            hits.append(f"U+{cp:04X}")
    return hits


@pytest.mark.parametrize("incident_id", INCIDENT_IDS)
def test_incident_docs_exist_and_spoiler_free(incident_id: str) -> None:
    inc_dir = INCIDENTS_ROOT / incident_id
    brief_path = inc_dir / "INCIDENT_BRIEF.md"
    alert_path = inc_dir / "PAGER_ALERT.md"
    hints_path = inc_dir / "HINTS.md"

    for doc in (brief_path, alert_path, hints_path):
        assert doc.is_file(), f"Missing {doc}"
        assert len(doc.read_text(encoding="utf-8")) >= 300, f"{doc} is too short"

    brief_text = brief_path.read_text(encoding="utf-8")
    alert_text = alert_path.read_text(encoding="utf-8")
    hints_text = hints_path.read_text(encoding="utf-8")

    assert "verify.py" in brief_text, f"{brief_path} should reference verify.py"
    assert "PAGER_ALERT.md" in brief_text, f"{brief_path} should link PAGER_ALERT.md"
    assert "HINTS.md" in brief_text, f"{brief_path} should link HINTS.md"
    assert "Hint 1:" in hints_text and "Hint 2:" in hints_text and "Hint 3:" in hints_text, (
        f"{hints_path} must provide 3 progressive hints"
    )

    for doc_name, text in (("INCIDENT_BRIEF.md", brief_text), ("PAGER_ALERT.md", alert_text)):
        for pat in SPOILER_DOC_PATTERNS:
            assert pat not in text, f"Spoiler marker {pat!r} leaked into {incident_id}/{doc_name}"


@pytest.mark.parametrize("incident_id", INCIDENT_IDS)
def test_broken_service_has_no_bug_spoilers(incident_id: str) -> None:
    broken_dir = INCIDENTS_ROOT / incident_id / "broken_service"
    assert broken_dir.is_dir(), f"Missing {broken_dir}"
    files = [
        p
        for p in broken_dir.rglob("*")
        if p.is_file() and "__pycache__" not in p.parts and p.suffix != ".pyc"
    ]
    assert files, f"No files found in {broken_dir}"
    for path in files:
        content = path.read_text(encoding="utf-8")
        assert not BUG_SPOILER_RE.search(content), f"Spoiler BUG comment/docstring left in {path}"


@pytest.mark.parametrize("incident_id", INCIDENT_IDS)
def test_artifacts_app_log_and_dumps(incident_id: str) -> None:
    artifacts_dir = INCIDENTS_ROOT / incident_id / "artifacts"
    assert artifacts_dir.is_dir(), f"Missing {artifacts_dir}"

    app_log = artifacts_dir / "app.log"
    assert app_log.is_file(), f"Missing {app_log}"
    log_lines = app_log.read_text(encoding="utf-8").splitlines()
    assert len(log_lines) >= 220, f"{app_log} has only {len(log_lines)} lines (expected >= 220)"

    extra_artifacts = [p for p in artifacts_dir.iterdir() if p.is_file() and p.name != "app.log"]
    assert extra_artifacts, f"{artifacts_dir} must contain diagnostic dumps/CSVs besides app.log"
    for artifact in extra_artifacts:
        assert artifact.stat().st_size > 0, f"Empty artifact file: {artifact}"


def test_inc01_log_respects_cgroup_128mib_limit() -> None:
    app_log = INCIDENTS_ROOT / "inc-01-oom-exit137" / "artifacts" / "app.log"
    lines = app_log.read_text(encoding="utf-8").splitlines()
    rss_values: list[float] = []
    oom_lines = 0
    for line in lines:
        match = re.search(r"\brss_mib=([0-9]+(?:\.[0-9]+)?)", line)
        if not match:
            continue
        rss = float(match.group(1))
        rss_values.append(rss)
        assert rss <= 128.0, f"Impossible cgroup RSS > 128.0 MiB in line: {line}"
        if "OOMKilled" in line:
            oom_lines += 1
            assert rss == 128.0, f"OOMKilled event should trigger right at 128.0 MiB limit: {line}"
        else:
            assert rss < 128.0, f"Non-OOM tick reached/exceeded 128.0 MiB without OOMKilled: {line}"

    assert len(rss_values) >= 100
    assert oom_lines >= 1
    assert max(rss_values) == 128.0


@pytest.mark.parametrize("incident_id", INCIDENT_IDS)
def test_broken_service_fails_verification(incident_id: str) -> None:
    res = _run_verify(incident_id, "broken_service")
    assert res.returncode != 0, (
        f"{incident_id}/broken_service unexpectedly passed!\nstdout:\n{res.stdout}\nstderr:\n{res.stderr}"
    )


@pytest.mark.parametrize("incident_id", INCIDENT_IDS)
def test_reference_fix_passes_verification(incident_id: str) -> None:
    res = _run_verify(incident_id, "reference_fix")
    assert res.returncode == 0, (
        f"{incident_id}/reference_fix failed (exit={res.returncode})!\n"
        f"stdout:\n{res.stdout}\nstderr:\n{res.stderr}"
    )


def test_arena_list_all_incidents() -> None:
    res = _run_arena("list")
    assert res.returncode == 0, f"arena.py list failed: {res.stderr}\n{res.stdout}"
    for incident_id in INCIDENT_IDS:
        assert incident_id in res.stdout, f"arena.py list missing {incident_id}"


@pytest.mark.parametrize("incident_id", INCIDENT_IDS)
def test_arena_work_lifecycle(incident_id: str) -> None:
    inc_dir = INCIDENTS_ROOT / incident_id
    work_dir = inc_dir / "work"
    ref_dir = inc_dir / "reference_fix"

    try:
        clean_pre = _run_arena("reset", incident_id, "--clean")
        assert clean_pre.returncode == 0, clean_pre.stdout + clean_pre.stderr
        assert not work_dir.exists()

        init_res = _run_arena("init", incident_id)
        assert init_res.returncode == 0, f"arena init failed: {init_res.stdout}\n{init_res.stderr}"
        assert work_dir.is_dir()

        init_dup = _run_arena("init", incident_id)
        assert init_dup.returncode != 0, "arena init without --force must refuse overwriting existing work/"

        fail_res = _run_arena("verify", incident_id, "--target", "work")
        assert fail_res.returncode != 0, f"Unpatched work/ unexpectedly passed for {incident_id}"

        shutil.rmtree(work_dir)
        shutil.copytree(ref_dir, work_dir, ignore=_ignore_pycache)

        pass_res = _run_arena("verify", incident_id, "--target", "work")
        assert pass_res.returncode == 0, (
            f"Patched work/ failed for {incident_id}:\nstdout:\n{pass_res.stdout}\nstderr:\n{pass_res.stderr}"
        )

        reset_res = _run_arena("reset", incident_id)
        assert reset_res.returncode == 0, reset_res.stdout + reset_res.stderr

        fail_after_reset = _run_arena("verify", incident_id, "--target", "work")
        assert fail_after_reset.returncode != 0, (
            f"Reset work/ unexpectedly passed for {incident_id}"
        )
    finally:
        clean_post = _run_arena("reset", incident_id, "--clean")
        assert clean_post.returncode == 0, clean_post.stdout + clean_post.stderr
        assert not work_dir.exists(), f"Leftover work/ directory still exists: {work_dir}"


def test_arena_verify_report_lifecycle_and_privacy(tmp_path: Path) -> None:
    import json

    incident_id = "inc-03-kafka-poison-dlq"
    inc_dir = INCIDENTS_ROOT / incident_id
    work_dir = inc_dir / "work"
    ref_dir = inc_dir / "reference_fix"

    try:
        assert _run_arena("reset", incident_id, "--clean").returncode == 0
        # Missing work/ writes incomplete_starter report atomically
        missing_report = tmp_path / "inc_missing.json"
        res_missing = _run_arena("verify", incident_id, "--target", "work", "--report", str(missing_report))
        assert res_missing.returncode != 0
        raw_missing = missing_report.read_text(encoding="utf-8")
        assert "/home/" not in raw_missing and str(tmp_path) not in raw_missing
        data_missing = json.loads(raw_missing)
        assert data_missing["status"] == "incomplete_starter"
        assert data_missing["eligible_for_credit"] is False

        # Init broken work -> failed report with checks_run > 0 and eligible_for_credit=False
        assert _run_arena("init", incident_id).returncode == 0
        fail_report = tmp_path / "inc_fail.json"
        res_fail = _run_arena("verify", incident_id, "--target", "work", "--report", str(fail_report))
        assert res_fail.returncode != 0
        raw_fail = fail_report.read_text(encoding="utf-8")
        assert "/home/" not in raw_fail and "[FAIL]" not in raw_fail and "def " not in raw_fail
        data_fail = json.loads(raw_fail)
        assert data_fail["schema_version"] == "beelzebub.incident_report.v1"
        assert data_fail["task_id"] == f"incident:{incident_id}"
        assert data_fail["target"] == "work"
        assert data_fail["status"] == "failed"
        assert data_fail["eligible_for_credit"] is False
        assert data_fail["checks_run"] >= 1
        broken_digest = data_fail["source_digest"]

        # Patch work with reference fix -> passed & eligible_for_credit=True
        shutil.rmtree(work_dir)
        shutil.copytree(ref_dir, work_dir, ignore=_ignore_pycache)
        pass_report = tmp_path / "inc_pass.json"
        res_pass = _run_arena("verify", incident_id, "--target", "work", "--report", str(pass_report))
        assert res_pass.returncode == 0
        data_pass = json.loads(pass_report.read_text(encoding="utf-8"))
        assert data_pass["status"] == "passed"
        assert data_pass["eligible_for_credit"] is True
        assert data_pass["source_digest"] != broken_digest

        # Regression invalidates digest and status
        first_py = sorted(work_dir.glob("*.py"))[0]
        first_py.write_text("# broken regression\n", encoding="utf-8")
        reg_report = tmp_path / "inc_reg.json"
        res_reg = _run_arena("verify", incident_id, "--target", "work", "--report", str(reg_report))
        assert res_reg.returncode != 0
        data_reg = json.loads(reg_report.read_text(encoding="utf-8"))
        assert data_reg["status"] == "failed"
        assert data_reg["eligible_for_credit"] is False
        assert data_reg["source_digest"] != data_pass["source_digest"]

        # reference_fix passes but NEVER counts for credit
        ref_report = tmp_path / "inc_ref.json"
        res_ref = _run_arena("verify", incident_id, "--target", "reference_fix", "--report", str(ref_report))
        assert res_ref.returncode == 0
        data_ref = json.loads(ref_report.read_text(encoding="utf-8"))
        assert data_ref["status"] == "passed"
        assert data_ref["eligible_for_credit"] is False
    finally:
        assert _run_arena("reset", incident_id, "--clean").returncode == 0


def test_readme_zero_emojis_and_offline_stdlib_imports() -> None:
    readme = INCIDENTS_ROOT / "README.md"
    assert readme.is_file()
    readme_text = readme.read_text(encoding="utf-8")
    assert "arena.py" in readme_text
    for incident_id in INCIDENT_IDS:
        assert incident_id in readme_text, f"incidents/README.md missing catalog entry for {incident_id}"

    for path in INCIDENTS_ROOT.rglob("*"):
        if not path.is_file() or "__pycache__" in path.parts or ".pytest_cache" in path.parts:
            continue
        text = path.read_text(encoding="utf-8")
        emojis = _contains_emoji(text)
        assert not emojis, f"Forbidden emoji codepoints {emojis} found in {path}"

        if path.suffix == ".py":
            tree = ast.parse(text, filename=str(path))
            for node in ast.walk(tree):
                if isinstance(node, ast.Import):
                    for alias in node.names:
                        top_pkg = alias.name.split(".")[0]
                        assert top_pkg not in FORBIDDEN_THIRD_PARTY_IMPORTS, (
                            f"Forbidden offline import '{top_pkg}' in {path}"
                        )
                elif isinstance(node, ast.ImportFrom) and node.module:
                    top_pkg = node.module.split(".")[0]
                    assert top_pkg not in FORBIDDEN_THIRD_PARTY_IMPORTS, (
                        f"Forbidden offline import '{top_pkg}' in {path}"
                    )
