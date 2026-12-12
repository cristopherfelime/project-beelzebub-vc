#!/usr/bin/env python3
"""Offline pytest suite for Beelzebub capstone conformance & verifier v2 (B2-A)."""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

TOOLS_DIR = Path(__file__).resolve().parent
CAPSTONES_DIR = TOOLS_DIR.parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

import verify_capstone  # noqa: E402
from conformance import CAPSTONE_IDS, CONTRACT_VERSION, RUBRIC_VERSION, VERIFY_REPORT_SCHEMA  # noqa: E402
from conformance._reference import install_reference_adapter  # noqa: E402
from conformance.adapter_contract import resolve_adapter  # noqa: E402
from conformance.runner import load_fixture, run_conformance  # noqa: E402

SAMPLE_PAIRED_PATH = TOOLS_DIR / "conformance" / "sample_paired_cap01.json"


def _git(repo: Path, *args: str) -> str:
    res = subprocess.run(
        ["git", "-C", str(repo), *args],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    assert res.returncode == 0, f"git {' '.join(args)} failed: {res.stderr}\n{res.stdout}"
    return res.stdout.strip()


def _init_repo(repo: Path, name: str = "Jeremie", email: str = "jeremie@sim.local") -> None:
    repo.mkdir(parents=True, exist_ok=True)
    _git(repo, "init", "-b", "main")
    _git(repo, "config", "user.name", name)
    _git(repo, "config", "user.email", email)
    _git(repo, "config", "commit.gpgsign", "false")


def _build_minimal_cap01_repo(repo: Path, *, with_adapter: bool = True, valid_adapter: bool = True, trivial_tests: bool = False) -> None:
    _init_repo(repo)
    (repo / ".gitignore").write_text(".venv/\n__pycache__/\n.pytest_cache/\n", encoding="utf-8")
    _git(repo, "add", ".gitignore")
    _git(repo, "commit", "-m", "chore(init): seed repo")

    _git(repo, "switch", "-c", "feat/lakehouse")
    (repo / "src").mkdir()
    (repo / "tests").mkdir()
    (repo / "docs").mkdir()
    (repo / "src" / "lakehouse.py").write_text(
        "from decimal import Decimal\ndef cents(v: str) -> int:\n    return int(Decimal(v) * 100)\n",
        encoding="utf-8",
    )
    if trivial_tests:
        (repo / "tests" / "test_lakehouse.py").write_text(
            "def test_trivial():\n    assert True\n\ndef test_empty():\n    pass\n",
            encoding="utf-8",
        )
    else:
        (repo / "tests" / "test_lakehouse.py").write_text(
            "from src.lakehouse import cents\ndef test_cents():\n    assert cents('0.10') + cents('0.20') == 30\n",
            encoding="utf-8",
        )
    (repo / "docs" / "EXECUTION_PLANS.md").write_text("# Plans\nPartition pruned.\n", encoding="utf-8")
    if with_adapter:
        install_reference_adapter(repo, "cap-01", valid=valid_adapter)
    _git(repo, "add", ".")
    _git(repo, "commit", "-m", "feat(lakehouse): implement pipeline")
    _git(repo, "switch", "main")
    _git(repo, "merge", "--no-ff", "feat/lakehouse", "-m", "merge: feat/lakehouse")
    _git(repo, "tag", "-a", "v0.1.0", "-m", "cap-01 release")


def test_rubric_coverage_100_percent_across_all_8_capstones() -> None:
    for cap_id in CAPSTONE_IDS:
        rubric_path = CAPSTONES_DIR / cap_id / "GRADING_RUBRIC.json"
        rubric = json.loads(rubric_path.read_text(encoding="utf-8"))
        criteria = rubric["criteria"]
        criteria_ids = [c["id"] for c in criteria]
        assert sum(int(c["maxScore"]) for c in criteria) == 100

        coverage_map = verify_capstone._RUBRIC_COVERAGE_MAP[cap_id]
        assert set(coverage_map.keys()) == set(criteria_ids), f"Mismatch in {cap_id}"

        fixture = load_fixture(cap_id)
        fixture_case_ids = {f"conformance.{case['case_id']}" for case in fixture["cases"]}

        # Evaluate coverage with all automated checks passing
        synthetic_checks = [
            {"id": chk_id, "passed": True, "skipped": False}
            for auto_checks, _, _ in coverage_map.values()
            for chk_id in auto_checks
            if chk_id != "git_audit"
        ]
        coverage_entries, max_ach = verify_capstone._evaluate_rubric_coverage(
            cap_id, criteria, synthetic_checks, git_audit_passed=True
        )
        assert len(coverage_entries) == len(criteria)
        assert max_ach == 100

        mapped_conformance_ids: set[str] = set()
        for entry in coverage_entries:
            assert entry["automated_checks"] or entry["reviewer_required"] is True
            assert entry["automated_passed"] is True
            assert entry["max_achievable_score"] == entry["max_score"]
            for cid in entry["automated_checks"]:
                if cid.startswith("conformance."):
                    assert cid in fixture_case_ids, f"{cap_id} references unknown fixture check {cid}"
                    mapped_conformance_ids.add(cid)
        assert mapped_conformance_ids == fixture_case_ids, f"Unmapped fixture cases in {cap_id}"


@pytest.mark.parametrize("capstone_id", CAPSTONE_IDS)
def test_all_8_capstones_valid_and_broken_reference_adapters(
    tmp_path: Path, capstone_id: str
) -> None:
    valid_ws = tmp_path / f"{capstone_id}-valid"
    valid_ws.mkdir()
    install_reference_adapter(valid_ws, capstone_id, valid=True)
    valid_report = run_conformance(capstone_id, valid_ws)
    assert valid_report["adapter"]["ok"] is True
    assert valid_report["passed"] is True, json.dumps(valid_report, indent=2)
    assert all(case["passed"] for case in valid_report["cases"])

    broken_ws = tmp_path / f"{capstone_id}-broken"
    broken_ws.mkdir()
    install_reference_adapter(broken_ws, capstone_id, valid=False)
    broken_report = run_conformance(capstone_id, broken_ws)
    assert broken_report["adapter"]["ok"] is True
    assert broken_report["passed"] is False, f"Broken adapter unexpectedly passed {capstone_id}"
    assert any(not case["passed"] and case["diagnostics"] for case in broken_report["cases"])


def test_empty_implementation_with_trivial_assert_true_tests_fails_verification(
    tmp_path: Path,
) -> None:
    # Case A: missing adapter + trivial `assert True` tests
    empty_repo = tmp_path / "cap01-empty-trivial"
    _build_minimal_cap01_repo(empty_repo, with_adapter=False, trivial_tests=True)
    report_empty = verify_capstone.verify_capstone("cap-01", empty_repo)
    assert report_empty["verified_passed"] is False
    assert report_empty["tests_passed"] is False
    assert report_empty["conformance_passed"] is False
    assert "learner-tests-non-trivial" in report_empty["failed_checks"]
    assert "conformance-adapter" in report_empty["failed_checks"]

    # Case B: even WITH a valid adapter, trivial `assert True` tests MUST prevent verified_passed=True
    trivial_only_repo = tmp_path / "cap01-trivial-only"
    _build_minimal_cap01_repo(trivial_only_repo, with_adapter=True, valid_adapter=True, trivial_tests=True)
    report_trivial = verify_capstone.verify_capstone("cap-01", trivial_only_repo)
    assert report_trivial["conformance_passed"] is True
    assert report_trivial["tests_passed"] is False
    assert "learner-tests-non-trivial" in report_trivial["failed_checks"]
    assert report_trivial["verified_passed"] is False


def test_cap03_pure_go_and_rust_without_pytest_pass_native_tests(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # 1. Pure Go repo (zero Python test files) using fake `go` executable + manifest adapter
    go_repo = tmp_path / "cap03-pure-go"
    _init_repo(go_repo)
    (go_repo / "go.mod").write_text("module example.com/workerpool\ngo 1.23\n", encoding="utf-8")
    (go_repo / "pool.go").write_text("package main\nfunc Digest(v uint64) uint64 { return (v * 2654435761) % 4294967296 }\n", encoding="utf-8")
    (go_repo / "pool_test.go").write_text(
        'package main\nimport "testing"\nfunc TestDigest(t *testing.T) {\n\tif Digest(1) == 0 {\n\t\tt.Fatal("unexpected zero")\n\t}\n}\n',
        encoding="utf-8",
    )
    install_reference_adapter(go_repo, "cap-03", valid=True)
    _git(go_repo, "add", ".")
    _git(go_repo, "commit", "-m", "chore(init): seed go worker pool")
    _git(go_repo, "switch", "-c", "feat/docs")
    (go_repo / "BENCHMARK_AND_DESIGN.md").write_text("# Benchmark\n120k ops/s.\n", encoding="utf-8")
    _git(go_repo, "add", "BENCHMARK_AND_DESIGN.md")
    _git(go_repo, "commit", "-m", "docs(bench): add benchmark results")
    _git(go_repo, "switch", "main")
    _git(go_repo, "merge", "--no-ff", "feat/docs", "-m", "merge: feat/docs")
    _git(go_repo, "tag", "-a", "v0.3.0", "-m", "cap-03 go release")

    fake_bin = tmp_path / "fake-go-bin"
    fake_bin.mkdir()
    fake_go = fake_bin / "go"
    fake_go.write_text("#!/bin/sh\necho 'ok example.com/workerpool 0.02s'\nexit 0\n", encoding="utf-8")
    os.chmod(fake_go, 0o755)
    monkeypatch.setenv("PATH", f"{fake_bin}{os.pathsep}{os.environ.get('PATH', '')}")

    go_report = verify_capstone.verify_capstone("cap-03", go_repo)
    assert go_report["verified_passed"] is True, json.dumps(go_report, indent=2)
    assert go_report["tests_passed"] is True
    assert go_report["conformance_passed"] is True
    assert any(c["id"] == "systems-test-suite" and c["passed"] for c in go_report["checks"])
    assert not any(c["id"] == "pytest-suite" for c in go_report["checks"])

    # 2. Pure Rust repo (zero Python test files) using fake `cargo` executable
    rust_repo = tmp_path / "cap03-pure-rust"
    _init_repo(rust_repo)
    (rust_repo / "Cargo.toml").write_text('[package]\nname = "workerpool"\nversion = "0.1.0"\nedition = "2021"\n', encoding="utf-8")
    (rust_repo / "src").mkdir()
    (rust_repo / "src" / "lib.rs").write_text(
        "pub fn digest(v: u64) -> u64 { (v.wrapping_mul(2654435761)) % 4294967296 }\n"
        "#[cfg(test)]\nmod tests {\n  use super::*;\n  #[test]\n  fn test_digest() { assert_eq!(digest(1), 2654435761); }\n}\n",
        encoding="utf-8",
    )
    install_reference_adapter(rust_repo, "cap-03", valid=True)
    _git(rust_repo, "add", ".")
    _git(rust_repo, "commit", "-m", "chore(init): seed rust worker pool")
    _git(rust_repo, "switch", "-c", "feat/docs")
    (rust_repo / "BENCHMARK_AND_DESIGN.md").write_text("# Benchmark\nZero-copy Rust parser.\n", encoding="utf-8")
    _git(rust_repo, "add", "BENCHMARK_AND_DESIGN.md")
    _git(rust_repo, "commit", "-m", "docs(bench): add rust benchmark")
    _git(rust_repo, "switch", "main")
    _git(rust_repo, "merge", "--no-ff", "feat/docs", "-m", "merge: feat/docs")
    _git(rust_repo, "tag", "-a", "v0.3.1", "-m", "cap-03 rust release")

    fake_cargo = fake_bin / "cargo"
    fake_cargo.write_text("#!/bin/sh\necho 'test result: ok. 1 passed; 0 failed'\nexit 0\n", encoding="utf-8")
    os.chmod(fake_cargo, 0o755)

    rust_report = verify_capstone.verify_capstone("cap-03", rust_repo)
    assert rust_report["verified_passed"] is True, json.dumps(rust_report, indent=2)
    assert rust_report["tests_passed"] is True
    assert rust_report["conformance_passed"] is True
    assert any(c["id"] == "systems-test-suite" and c["passed"] for c in rust_report["checks"])


def test_dirty_working_tree_blocks_verified_but_ignores_untracked_reports(
    tmp_path: Path,
) -> None:
    repo = tmp_path / "cap01-dirty"
    _build_minimal_cap01_repo(repo, with_adapter=True, valid_adapter=True)

    clean = verify_capstone.verify_capstone("cap-01", repo)
    assert clean["dirty_working_tree"] is False
    assert clean["verified_passed"] is True

    # Untracked generated reports MUST be ignored and keep digests identical.
    (repo / "VERIFY_REPORT.json").write_text(json.dumps(clean, indent=2), encoding="utf-8")
    (repo / "GRADE_REPORT.json").write_text("{}\n", encoding="utf-8")
    (repo / "GIT_AUDIT.json").write_text("{}\n", encoding="utf-8")
    with_reports = verify_capstone.verify_capstone("cap-01", repo)
    assert with_reports["dirty_working_tree"] is False
    assert with_reports["verified_passed"] is True
    assert with_reports["git_audit_digest"] == clean["git_audit_digest"]
    assert with_reports["submission_digest"] == clean["submission_digest"]

    # Any other untracked or modified file triggers dirty_working_tree=True and blocks pass.
    (repo / "scratch_uncommitted.py").write_text("X = 1\n", encoding="utf-8")
    dirty = verify_capstone.verify_capstone("cap-01", repo)
    assert dirty["dirty_working_tree"] is True
    assert dirty["verified_passed"] is False
    assert "git-working-tree-clean" in dirty["failed_checks"]


def test_digests_distinct_change_on_source_edit_and_sample_paired_fixture(
    tmp_path: Path,
) -> None:
    repo = tmp_path / "cap01-digests"
    _build_minimal_cap01_repo(repo, with_adapter=True, valid_adapter=True)

    rep1 = verify_capstone.verify_capstone("cap-01", repo)
    assert rep1["verified_passed"] is True
    assert re.fullmatch(r"sha256:[0-9a-f]{64}", rep1["submission_digest"])
    assert rep1["git_audit_digest"] != rep1["submission_digest"]

    # Altering source changes submission_digest and verification_run_id even before commit, and after commit.
    (repo / "src" / "lakehouse.py").write_text(
        "from decimal import Decimal\ndef cents(v: str) -> int:\n    return int((Decimal(v) * Decimal('100')).to_integral_value())\n",
        encoding="utf-8",
    )
    rep2 = verify_capstone.verify_capstone("cap-01", repo)
    assert rep2["submission_digest"] != rep1["submission_digest"]
    assert rep2["verification_run_id"] != rep1["verification_run_id"]
    assert rep2["dirty_working_tree"] is True
    assert rep2["verified_passed"] is False

    # Validate cross-language fixture sample_paired_cap01.json
    assert SAMPLE_PAIRED_PATH.is_file()
    paired = json.loads(SAMPLE_PAIRED_PATH.read_text(encoding="utf-8"))
    vr = paired["verify_report"]
    gr = paired["grade_report"]

    assert vr["schema_version"] == VERIFY_REPORT_SCHEMA
    assert vr["rubric_version"] == RUBRIC_VERSION
    assert vr["capstone_id"] == "cap-01"
    assert vr["verified_passed"] is True
    assert vr["conformance_passed"] is True
    assert vr["essential_checks_skipped"] is False
    assert vr["dirty_working_tree"] is False
    assert vr["git_audit_passed"] is True
    assert vr["tests_passed"] is True
    assert vr["git_audit_digest"] != vr["submission_digest"]
    assert re.fullmatch(r"sha256:[0-9a-f]{64}", vr["submission_digest"])

    skel = vr["suggested_grade_skeleton"]
    assert skel["provisional"] is True
    assert skel["status"] == "provisional"
    assert skel["graderType"] == "automated-precheck"
    assert skel["graderAgent"] == "Beelzebub Deterministic Pre-Verifier"
    assert skel["passed"] is False

    # Pairing consistency between verify_report and human-offline grade_report
    assert gr["capstoneId"] == vr["capstone_id"]
    assert gr["mode"] == vr["mode"]
    assert gr["graderType"] == "human-offline"
    assert gr["reviewStatus"] == "reviewed"
    assert gr["provisional"] is False
    assert gr["rubricVersion"] == vr["rubric_version"]
    assert gr["verificationRunId"] == vr["verification_run_id"]
    assert gr["gitAuditDigest"] == vr["git_audit_digest"]
    assert gr["submissionDigest"] == vr["submission_digest"]
    assert gr["maxScore"] == vr["max_score"]
    assert gr["totalScore"] <= vr["max_achievable_score"]
    assert gr["totalScore"] == sum(s["score"] for s in gr["rubricScores"])
    assert gr["passed"] is True

    rubric = json.loads((CAPSTONES_DIR / "cap-01" / "GRADING_RUBRIC.json").read_text(encoding="utf-8"))
    expected_ids = [c["id"] for c in rubric["criteria"]]
    assert [c["criterion_id"] for c in vr["rubric_coverage"]] == expected_ids
    assert [s["criterionId"] for s in gr["rubricScores"]] == expected_ids


def test_adapter_contract_manifest_and_safety_boundaries(tmp_path: Path) -> None:
    ws = tmp_path / "ws-manifest"
    ws.mkdir()
    # Reject path traversal outside workspace
    (ws / "beelzebub_adapter.json").write_text(
        json.dumps(
            {
                "contract_version": CONTRACT_VERSION,
                "capstone_id": "cap-01",
                "command": ["../outside.sh"],
            }
        ),
        encoding="utf-8",
    )
    bad = resolve_adapter(ws, expected_capstone="cap-01")
    assert bad.ok is False

    # Reject mismatched capstone_id
    (ws / "beelzebub_adapter.json").write_text(
        json.dumps(
            {
                "contract_version": CONTRACT_VERSION,
                "capstone_id": "cap-02",
                "command": ["python3", "beelzebub_adapter.py"],
            }
        ),
        encoding="utf-8",
    )
    mismatch = resolve_adapter(ws, expected_capstone="cap-01")
    assert mismatch.ok is False

    # Accept valid manifest invoking local python script
    install_reference_adapter(ws, "cap-01", valid=True)
    (ws / "beelzebub_adapter.json").write_text(
        json.dumps(
            {
                "contract_version": CONTRACT_VERSION,
                "capstone_id": "cap-01",
                "command": ["python3", "beelzebub_adapter.py"],
            }
        ),
        encoding="utf-8",
    )
    good = resolve_adapter(ws, expected_capstone="cap-01")
    assert good.ok is True
    assert good.source == "beelzebub_adapter.json"
    rep = run_conformance("cap-01", ws)
    assert rep["passed"] is True
