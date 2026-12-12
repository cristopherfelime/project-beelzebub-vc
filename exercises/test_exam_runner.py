"""End-to-end tests for exercises/exam_runner.py (Offline Graduation Exam local CLI bundle).

Runs fully offline with the exercises virtualenv: every scenario initializes a disposable
learner workspace through the real CLI, mutates it, and verifies through the real CLI.
"""

from __future__ import annotations

import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time

import pytest

EXERCISES_ROOT = Path(__file__).resolve().parent
RUNNER = EXERCISES_ROOT / "exam_runner.py"
CASES_ROOT = EXERCISES_ROOT / "exam_cases"
SAMPLE_FIXTURE = CASES_ROOT / "sample_cli_report_v1.json"
VENV_PYTHON = EXERCISES_ROOT / "python" / ".venv" / "bin" / "python"
PYTHON_BIN = str(VENV_PYTHON) if VENV_PYTHON.is_file() else sys.executable

_spec = importlib.util.spec_from_file_location("exam_runner_under_test", RUNNER)
exam_runner = importlib.util.module_from_spec(_spec)
sys.modules["exam_runner_under_test"] = exam_runner
_spec.loader.exec_module(exam_runner)

FIXTURE_VERSION = "2026.12.v1"
SCHEMA_VERSION = "beelzebub.exam_cli_report.v1"

VARIANTS = {
    "py-de-v1": {"section": "python", "role": "data-engineer", "root": "solution"},
    "py-mlops-v2": {"section": "python", "role": "mlops", "root": "solution"},
    "maint-de-v1": {"section": "maintenance", "role": "data-engineer", "root": "service"},
    "maint-platform-v2": {"section": "maintenance", "role": "platform-sre", "root": "rollout"},
    "chg-cap01-v1": {"section": "change_request", "role": "data-engineer", "root": "orders"},
    "chg-cap06-v2": {"section": "change_request", "role": "mlops", "root": "gate"},
}
SERVICE_VARIANTS = [v for v, m in VARIANTS.items() if m["section"] != "python"]
PYTHON_VARIANTS = [v for v, m in VARIANTS.items() if m["section"] == "python"]

# One mutation per variant that must break held-out behavior of the reference solution.
BREAKS = {
    "py-de-v1": ("solution.py", "totals[key] = totals.get(key, 0) + amount", "totals[key] = amount"),
    "py-mlops-v2": ("solution.py", "if ts - self._window < t <= ts", "if ts - self._window <= t <= ts"),
    "maint-de-v1": ("service/watermark.py", "return ts < watermark", "return ts <= watermark"),
    "maint-platform-v2": ("rollout/gate.py", 'if stage["requests"] < policy["min_requests"]:', "if False:"),
    "chg-cap01-v1": ("orders/revenue.py", 'order["updated_at"] >= current["updated_at"]', "False"),
    "chg-cap06-v2": ("gate/promote.py", "> max_slice_drop", "> 5.0"),
}

# Tests that exercise the code but do NOT discriminate the bug / requirement delta.
NEUTRAL = {
    "maint-de-v1": (
        "tests/test_neutral.py",
        "from service.pipeline import process\n\n\n"
        "def test_older_event_is_still_dropped():\n"
        "    _, state = process([{'id': 'a', 'ts': 10}])\n"
        "    accepted, _ = process([{'id': 'b', 'ts': 3}], state)\n"
        "    assert accepted == []\n\n\n"
        "def test_batch_order_is_kept():\n"
        "    accepted, _ = process([{'id': 'a', 'ts': 1}, {'id': 'b', 'ts': 2}])\n"
        "    assert [e['id'] for e in accepted] == ['a', 'b']\n",
    ),
    "maint-platform-v2": (
        "tests/test_neutral.py",
        "from rollout.gate import decide\nfrom rollout.policy import load_policy\n\n\n"
        "def test_busy_clean_stage_promotes():\n"
        "    assert decide({'name': 'c', 'requests': 5000, 'errors': 0}, load_policy()) == 'promote'\n\n\n"
        "def test_busy_failing_stage_rolls_back():\n"
        "    assert decide({'name': 'c', 'requests': 5000, 'errors': 900}, load_policy()) == 'rollback'\n",
    ),
    "chg-cap01-v1": (
        "tests/test_neutral.py",
        "from orders.revenue import daily_revenue\n\n\n"
        "def test_cancelled_only_gives_empty_report():\n"
        "    rows = [{'order_id': 'a', 'day': '2026-01-01', 'amount_cents': 5, 'status': 'cancelled'}]\n"
        "    assert daily_revenue(rows) == {}\n\n\n"
        "def test_single_order_is_reported():\n"
        "    rows = [{'order_id': 'a', 'day': '2026-01-01', 'amount_cents': 5}]\n"
        "    assert daily_revenue(rows) == {'2026-01-01': 5}\n",
    ),
    "chg-cap06-v2": (
        "tests/test_neutral.py",
        "from gate.promote import evaluate_candidate\n\n\n"
        "def test_equal_models_are_not_promoted():\n"
        "    card = {'model_id': 'm', 'auc': 0.9}\n"
        "    assert evaluate_candidate(card, card)['promote'] is False\n\n\n"
        "def test_big_gain_promotes():\n"
        "    result = evaluate_candidate({'model_id': 'n', 'auc': 0.95}, {'model_id': 'm', 'auc': 0.9})\n"
        "    assert result['promote'] is True\n",
    ),
}


# --------------------------------------------------------------------------
# helpers
# --------------------------------------------------------------------------


def run_cli(*args: str, cwd: Path | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [PYTHON_BIN, str(RUNNER), *args],
        cwd=str(cwd or EXERCISES_ROOT.parent),
        capture_output=True,
        text=True,
        timeout=180,
        env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"},
    )


def init_ws(tmp: Path, variant: str, name: str | None = None) -> Path:
    meta = VARIANTS[variant]
    out = tmp / (name or variant)
    proc = run_cli("init", "--section", meta["section"], "--variant", variant, "--out", str(out))
    assert proc.returncode == 0, proc.stderr
    return out


def overlay(src: Path, dst: Path) -> None:
    if src.is_dir():
        shutil.copytree(src, dst, dirs_exist_ok=True)


def apply_reference(ws: Path, variant: str, *, tests: bool = True) -> None:
    ref = CASES_ROOT / variant / "_reference"
    overlay(ref / "patched", ws)
    if tests:
        overlay(ref / "learner_tests", ws)


def verify(ws: Path, variant: str, *, attempt: str = "attempt-0001", role: str | None = None, report: Path | None = None):
    meta = VARIANTS[variant]
    args = [
        "verify", "--section", meta["section"], "--variant", variant, "--work-dir", str(ws),
        "--role", role or meta["role"], "--attempt-id", attempt, "--json",
    ]
    if report is not None:
        args += ["--report", str(report)]
    proc = run_cli(*args)
    assert proc.returncode in (0, 1), proc.stderr
    return proc, json.loads(proc.stdout)


def check_points(report: dict, check_id: str) -> int:
    return next(c["points"] for c in report["checks"] if c["check_id"] == check_id)


def tree_state(root: Path) -> dict[str, bytes]:
    return {p.relative_to(root).as_posix(): p.read_bytes() for p in sorted(root.rglob("*")) if p.is_file()}


def strict_schema_problems(report: dict) -> list[str]:
    """Independent re-statement of the beelzebub.exam_cli_report.v1 contract."""
    problems = []
    expected_keys = [
        "schema_version", "policy_version", "exam_attempt_id", "role_id", "section_id", "variant_id",
        "fixture_version", "target", "status", "score", "max_score", "critical_passed", "checks",
        "submission_digest", "regression_test_verified", "completed_at",
    ]
    if sorted(report) != sorted(expected_keys):
        return [f"keys: {sorted(report)}"]
    if report["schema_version"] != SCHEMA_VERSION:
        problems.append("schema_version")
    if report["policy_version"] != FIXTURE_VERSION or report["fixture_version"] != FIXTURE_VERSION:
        problems.append("versions")
    if report["target"] != "work" or report["max_score"] != 20:
        problems.append("target/max_score")
    if report["role_id"] not in {"full-staff", "data-engineer", "mlops", "applied-genai", "platform-sre"}:
        problems.append("role_id")
    if report["section_id"] not in {"python", "maintenance", "change_request"}:
        problems.append("section_id")
    if report["status"] not in {"passed", "failed", "incomplete_starter"}:
        problems.append("status")
    if type(report["score"]) is not int or not 0 <= report["score"] <= 20:
        problems.append("score")
    if type(report["critical_passed"]) is not bool or type(report["regression_test_verified"]) is not bool:
        problems.append("bools")
    if not re.fullmatch(r"sha256:[0-9a-f]{64}", report["submission_digest"]):
        problems.append("digest")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z", report["completed_at"]):
        problems.append("completed_at")
    checks = report["checks"]
    if len(checks) != 4 or [c["critical"] for c in checks] != [True, True, False, False]:
        problems.append("checks shape")
        return problems
    for c in checks:
        if sorted(c) != sorted(["check_id", "label", "points", "max_points", "critical", "passed", "anchor_note"]):
            problems.append("check keys")
        if c["points"] not in (0, 3, 5) or c["max_points"] != 5 or c["passed"] is not (c["points"] == 5):
            problems.append(f"check {c['check_id']}")
    if sum(c["points"] for c in checks) != report["score"]:
        problems.append("score sum")
    critical_ok = all(c["passed"] for c in checks if c["critical"])
    if report["critical_passed"] is not critical_ok:
        problems.append("critical_passed")
    if report["status"] == "passed" and not (report["score"] >= 16 and critical_ok):
        problems.append("status passed rule")
    if report["status"] == "failed" and report["score"] >= 16 and critical_ok:
        problems.append("status failed rule")
    return problems


@pytest.fixture(scope="module")
def solved(tmp_path_factory):
    """Lazily build + verify the reference-solved workspace once per variant."""
    root = tmp_path_factory.mktemp("exam_solved")
    cache: dict[str, tuple[Path, dict]] = {}

    def get(variant: str):
        if variant not in cache:
            ws = init_ws(root, variant)
            apply_reference(ws, variant)
            _, report = verify(ws, variant)
            cache[variant] = (ws, report)
        return cache[variant]

    return get


@pytest.fixture(scope="module")
def starters(tmp_path_factory):
    root = tmp_path_factory.mktemp("exam_starters")
    cache: dict[str, tuple[Path, dict]] = {}

    def get(variant: str):
        if variant not in cache:
            ws = init_ws(root, variant)
            _, report = verify(ws, variant)
            cache[variant] = (ws, report)
        return cache[variant]

    return get


# --------------------------------------------------------------------------
# registry / list
# --------------------------------------------------------------------------


def test_list_json_exposes_all_variants_and_filters():
    proc = run_cli("list", "--json")
    assert proc.returncode == 0, proc.stderr
    data = json.loads(proc.stdout)
    assert data["fixture_version"] == FIXTURE_VERSION
    ids = {c["variant_id"] for c in data["cases"]}
    assert ids == set(VARIANTS)
    by_section: dict[str, int] = {}
    for case in data["cases"]:
        by_section[case["section_id"]] = by_section.get(case["section_id"], 0) + 1
        assert case["fixture_version"] == FIXTURE_VERSION
        assert isinstance(case["seed"], int)
        assert "_reference" not in json.dumps(case)
    assert by_section == {"python": 2, "maintenance": 2, "change_request": 2}

    sre = json.loads(run_cli("list", "--role", "platform-sre", "--json").stdout)
    assert {c["variant_id"] for c in sre["cases"]} == {"py-mlops-v2", "maint-platform-v2", "chg-cap06-v2"}
    only_maint = json.loads(run_cli("list", "--section", "maintenance", "--json").stdout)
    assert {c["variant_id"] for c in only_maint["cases"]} == {"maint-de-v1", "maint-platform-v2"}
    assert len(json.loads(run_cli("list", "--role", "full-staff", "--json").stdout)["cases"]) == 6
    text = run_cli("list")
    assert text.returncode == 0 and "py-de-v1" in text.stdout


def test_variant_metadata_and_mutants_are_sound():
    cases = exam_runner.load_cases()
    assert set(cases) == set(VARIANTS)
    seeds = [c.seed for c in cases.values()]
    assert len(set(seeds)) == len(seeds)
    roles = {r for c in cases.values() for r in c.roles}
    assert {"data-engineer", "mlops", "applied-genai", "platform-sre", "full-staff"} <= roles
    for variant in PYTHON_VARIANTS:
        ref_src = (CASES_ROOT / variant / "_reference" / "patched" / "solution.py").read_text()
        mutants = json.loads((CASES_ROOT / variant / "_reference" / "mutants.json").read_text())
        assert len(mutants) >= 3
        for mutant in mutants:
            assert ref_src.count(mutant["old"]) == 1, (variant, mutant["name"])
            assert mutant["old"] != mutant["new"]
    for variant in SERVICE_VARIANTS:
        assert (CASES_ROOT / variant / "_reference" / "DIAGNOSIS.md").is_file()
        rel, old, _ = BREAKS[variant]
        patched = CASES_ROOT / variant / "_reference" / "patched" / rel
        assert old in patched.read_text()


# --------------------------------------------------------------------------
# init: clean workspaces, no leaks, non-destructive
# --------------------------------------------------------------------------


def _reference_only_lines(variant: str) -> set[str]:
    case_dir = CASES_ROOT / variant
    starter_text = "\n".join(
        p.read_text(errors="ignore") for p in (case_dir / "starter").rglob("*") if p.is_file()
    )
    lines = set()
    for p in (case_dir / "_reference").rglob("*"):
        if not p.is_file() or p.suffix not in {".py", ".md", ".json"}:
            continue
        if "learner_tests" in p.parts:
            continue  # reference learner tests legitimately mirror starter style
        for raw in p.read_text(errors="ignore").splitlines():
            line = raw.strip()
            if len(line) >= 18 and line not in starter_text:
                lines.add(line)
    return lines


@pytest.mark.parametrize("variant", list(VARIANTS))
def test_init_creates_clean_workspace_without_leaking_answers(variant, tmp_path):
    ws = init_ws(tmp_path, variant)
    names = {p.relative_to(ws).as_posix() for p in ws.rglob("*")}
    assert "README.md" in names and "exam_baseline.json" in names
    forbidden = ("_reference", "heldout", "DIAGNOSIS", "mutants", "patched", "learner_tests", "case.json")
    assert not [n for n in names if any(f in n for f in forbidden)]
    workspace_text = "\n".join(p.read_text(errors="ignore") for p in ws.rglob("*") if p.is_file())
    leaked = [line for line in _reference_only_lines(variant) if line in workspace_text]
    assert leaked == []
    baseline = json.loads((ws / "exam_baseline.json").read_text())
    assert baseline["variant_id"] == variant
    assert baseline["section_id"] == VARIANTS[variant]["section"]
    assert baseline["fixture_version"] == FIXTURE_VERSION
    assert baseline["baseline_digest"] == exam_runner.digest_tree(CASES_ROOT / variant / "starter")
    assert "Scoring (published anchors)" in (ws / "README.md").read_text()
    assert str(tmp_path) not in json.dumps(baseline)


@pytest.mark.parametrize("variant", SERVICE_VARIANTS)
def test_starter_existing_suites_pass_on_the_original_code(variant, tmp_path):
    ws = init_ws(tmp_path, variant)
    proc = subprocess.run(
        [PYTHON_BIN, "-B", "-m", "pytest", "-q", "-p", "no:cacheprovider"],
        cwd=str(ws), capture_output=True, text=True, timeout=120,
        env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"},
    )
    assert proc.returncode == 0, proc.stdout[-800:]


def test_init_is_non_destructive_without_force(tmp_path):
    out = tmp_path / "ws"
    out.mkdir()
    (out / "mine.txt").write_text("keep me")
    proc = run_cli("init", "--section", "python", "--variant", "py-de-v1", "--out", str(out))
    assert proc.returncode == 2
    assert (out / "mine.txt").read_text() == "keep me"
    assert not (out / "solution.py").exists()


def test_init_force_resets_exam_workspaces_only(tmp_path):
    ws = init_ws(tmp_path, "py-de-v1")
    (ws / "solution.py").write_text("print('edited')\n")
    (ws / "scratch.txt").write_text("x")
    again = run_cli("init", "--section", "python", "--variant", "py-de-v1", "--out", str(ws), "--force")
    assert again.returncode == 0, again.stderr
    assert "NotImplementedError" in (ws / "solution.py").read_text()
    assert not (ws / "scratch.txt").exists()

    foreign = tmp_path / "foreign"
    foreign.mkdir()
    (foreign / "precious.txt").write_text("data")
    refuse = run_cli("init", "--section", "python", "--variant", "py-de-v1", "--out", str(foreign), "--force")
    assert refuse.returncode == 2
    assert (foreign / "precious.txt").read_text() == "data"


def test_cli_usage_errors_exit_2(tmp_path):
    ws = init_ws(tmp_path, "py-de-v1")
    base = ["--role", "data-engineer", "--attempt-id", "a1", "--work-dir", str(ws)]
    assert run_cli("verify", "--section", "python", "--variant", "nope", *base).returncode == 2
    assert run_cli("verify", "--section", "maintenance", "--variant", "py-de-v1", *base).returncode == 2
    assert run_cli("verify", "--section", "python", "--variant", "py-de-v1", "--role", "wizard", "--attempt-id", "a1", "--work-dir", str(ws)).returncode == 2
    assert run_cli("verify", "--section", "python", "--variant", "py-de-v1", "--role", "mlops", "--attempt-id", "../bad", "--work-dir", str(ws)).returncode == 2
    assert run_cli("verify", "--section", "python", "--variant", "py-de-v1", "--role", "mlops", "--attempt-id", "a1", "--work-dir", str(tmp_path / "missing")).returncode == 2
    other = init_ws(tmp_path, "py-mlops-v2")
    mismatch = run_cli("verify", "--section", "python", "--variant", "py-de-v1", "--role", "mlops", "--attempt-id", "a1", "--work-dir", str(other))
    assert mismatch.returncode == 2


# --------------------------------------------------------------------------
# scoring outcomes
# --------------------------------------------------------------------------


@pytest.mark.parametrize("variant", list(VARIANTS))
def test_unmodified_starter_is_incomplete(variant, starters):
    ws, report = starters(variant)
    assert report["status"] == "incomplete_starter"
    assert report["score"] == 0 and report["critical_passed"] is False
    assert report["regression_test_verified"] is False
    assert all(c["points"] == 0 for c in report["checks"])
    baseline = json.loads((ws / "exam_baseline.json").read_text())
    assert report["submission_digest"] == baseline["baseline_digest"]
    assert strict_schema_problems(report) == []


@pytest.mark.parametrize("variant", list(VARIANTS))
def test_reference_solution_passes_with_full_marks(variant, solved):
    ws, report = solved(variant)
    meta = VARIANTS[variant]
    assert report["status"] == "passed", report["checks"]
    assert report["score"] == 20 and report["max_score"] == 20
    assert report["critical_passed"] is True
    assert [c["points"] for c in report["checks"]] == [5, 5, 5, 5]
    assert report["variant_id"] == variant and report["section_id"] == meta["section"]
    assert report["role_id"] == meta["role"] and report["fixture_version"] == FIXTURE_VERSION
    assert report["regression_test_verified"] is (meta["section"] != "python")
    baseline = json.loads((ws / "exam_baseline.json").read_text())
    assert report["submission_digest"] != baseline["baseline_digest"]
    assert strict_schema_problems(report) == []
    assert exam_runner.validate_report_schema(report) == []


@pytest.mark.parametrize("variant", PYTHON_VARIANTS)
def test_empty_implementation_with_passing_self_tests_fails(variant, tmp_path):
    ws = init_ws(tmp_path, variant)
    root = VARIANTS[variant]["root"]
    (ws / "test_solution.py").write_text(f"import {root}\n\n\ndef test_trivial():\n    assert True\n")
    _, report = verify(ws, variant)
    assert report["status"] == "failed"
    assert check_points(report, "core_heldout") == 0
    assert check_points(report, "learner_tests") == 0
    assert report["critical_passed"] is False


@pytest.mark.parametrize("variant", list(VARIANTS))
def test_trivial_learner_tests_fail_check_three(variant, tmp_path):
    ws = init_ws(tmp_path, variant)
    apply_reference(ws, variant, tests=False)
    root = VARIANTS[variant]["root"]
    if VARIANTS[variant]["section"] == "python":
        names = {"py-de-v1": "reconcile", "py-mlops-v2": "RollingRateLimiter"}
        (ws / "test_solution.py").write_text(
            f"from solution import {names[variant]}\n\n\ndef test_a():\n    assert True\n\n\ndef test_b():\n    assert 1 == 1\n\n\n"
            f"def test_c():\n    {names[variant]}\n    assert not False\n"
        )
    else:
        (ws / "tests" / "test_trivial.py").write_text(
            f"import {root}\n\n\ndef test_a():\n    assert True\n\n\ndef test_b():\n    x = 1\n    assert x == x\n"
        )
    _, report = verify(ws, variant)
    assert check_points(report, "learner_tests") == 0
    assert report["status"] == "failed"
    assert report["score"] < 16
    assert report["regression_test_verified"] is False


@pytest.mark.parametrize("variant", SERVICE_VARIANTS)
def test_regression_test_must_fail_on_original_code(variant, tmp_path):
    """New passing tests that do not fail on the original code cannot earn check 2."""
    ws = init_ws(tmp_path, variant)
    apply_reference(ws, variant, tests=False)
    rel, src = NEUTRAL[variant]
    (ws / rel).write_text(src)
    _, report = verify(ws, variant)
    assert report["regression_test_verified"] is False
    assert check_points(report, "core_heldout") == 5
    assert check_points(report, "edge_regression") == 3
    assert report["critical_passed"] is False
    assert report["status"] == "failed"


@pytest.mark.parametrize("variant", SERVICE_VARIANTS)
def test_fix_without_any_new_test_is_not_enough(variant, tmp_path):
    ws = init_ws(tmp_path, variant)
    apply_reference(ws, variant, tests=False)
    _, report = verify(ws, variant)
    assert report["regression_test_verified"] is False
    assert check_points(report, "learner_tests") == 0
    assert report["status"] == "failed"


@pytest.mark.parametrize("variant", list(VARIANTS))
def test_regression_after_pass_changes_digest_and_fails(variant, solved, tmp_path):
    ws, first = solved(variant)
    assert first["status"] == "passed"
    copy = tmp_path / "copy"
    shutil.copytree(ws, copy)
    rel, old, new = BREAKS[variant]
    target = copy / rel
    text = target.read_text()
    assert old in text
    target.write_text(text.replace(old, new, 1))
    _, second = verify(copy, variant, attempt="attempt-0002")
    assert second["submission_digest"] != first["submission_digest"]
    assert second["status"] == "failed"
    assert second["critical_passed"] is False
    assert second["exam_attempt_id"] == "attempt-0002"
    assert second["score"] < first["score"]
    assert strict_schema_problems(second) == []


def test_digest_ignores_readme_and_baseline_but_tracks_code(tmp_path):
    ws = init_ws(tmp_path, "py-de-v1")
    before = exam_runner.digest_tree(ws)
    (ws / "README.md").write_text("notes")
    (ws / "exam_baseline.json").write_text("{}")
    assert exam_runner.digest_tree(ws) == before
    (ws / "solution.py").write_text("# changed\n")
    assert exam_runner.digest_tree(ws) != before
    (ws / "__pycache__").mkdir()
    (ws / "__pycache__" / "x.pyc").write_bytes(b"1")
    changed = exam_runner.digest_tree(ws)
    (ws / "__pycache__" / "x.pyc").write_bytes(b"2")
    assert exam_runner.digest_tree(ws) == changed


# --------------------------------------------------------------------------
# privacy, atomicity, isolation, bounds
# --------------------------------------------------------------------------

ABS_PATH_RE = re.compile(r"(?<![\w/])/(?:[\w.-]+/)+[\w.-]+|[A-Za-z]:\\")


@pytest.mark.parametrize("variant", ["py-de-v1", "maint-de-v1", "chg-cap06-v2"])
def test_report_file_is_private_atomic_and_exact(variant, tmp_path):
    ws = init_ws(tmp_path, variant)
    apply_reference(ws, variant)
    before = tree_state(ws)
    report_path = tmp_path / "out" / "report.json"
    proc, report = verify(ws, variant, report=report_path)
    assert proc.returncode == 0
    on_disk_text = report_path.read_text()
    on_disk = json.loads(on_disk_text)
    assert {k: v for k, v in on_disk.items() if k != "completed_at"} == {k: v for k, v in report.items() if k != "completed_at"}
    assert strict_schema_problems(on_disk) == []
    # learner files are never touched and no scratch files appear in the work dir
    assert tree_state(ws) == before
    # no leftover temp files next to the report
    assert [p.name for p in report_path.parent.iterdir()] == ["report.json"]
    # privacy: no absolute paths, source text, or raw logs
    assert not ABS_PATH_RE.search(on_disk_text), ABS_PATH_RE.search(on_disk_text)
    for needle in (str(tmp_path), "/tmp", "/home", str(EXERCISES_ROOT), "Traceback", "AssertionError", "def ", "import "):
        assert needle not in on_disk_text
    for path in ws.rglob("*.py"):
        for raw in path.read_text().splitlines():
            line = raw.strip()
            if len(line) >= 20:
                assert line not in on_disk_text
    assert proc.stdout.count("Traceback") == 0


def test_failed_run_still_writes_a_report_atomically(tmp_path):
    ws = init_ws(tmp_path, "py-de-v1")
    (ws / "solution.py").write_text("def reconcile(ledger, bank):\n    return {}\n")
    report_path = tmp_path / "failed.json"
    report_path.write_text("stale previous report")
    proc, report = verify(ws, "py-de-v1", report=report_path)
    assert proc.returncode == 1
    on_disk = json.loads(report_path.read_text())
    assert on_disk["status"] == "failed" and on_disk["submission_digest"] == report["submission_digest"]
    assert [p.name for p in tmp_path.iterdir() if p.name.startswith(".exam_report")] == []


def test_incomplete_report_is_written_for_starter(tmp_path):
    ws = init_ws(tmp_path, "maint-de-v1")
    report_path = tmp_path / "r.json"
    proc, _ = verify(ws, "maint-de-v1", report=report_path)
    assert proc.returncode == 1
    assert json.loads(report_path.read_text())["status"] == "incomplete_starter"


def test_atomic_write_keeps_previous_report_when_replace_fails(tmp_path, monkeypatch):
    target = tmp_path / "report.json"
    target.write_text('{"old": true}')

    def boom(src, dst):
        raise OSError("simulated crash")

    monkeypatch.setattr(exam_runner.os, "replace", boom)
    with pytest.raises(OSError):
        exam_runner.write_report_atomic(target, {"new": True})
    assert json.loads(target.read_text()) == {"old": True}
    assert [p.name for p in tmp_path.iterdir()] == ["report.json"]


def test_report_inside_work_dir_does_not_change_digest(tmp_path):
    ws = init_ws(tmp_path, "py-de-v1")
    apply_reference(ws, "py-de-v1")
    report_path = ws / "report.json"
    _, first = verify(ws, "py-de-v1", report=report_path)
    _, second = verify(ws, "py-de-v1", report=report_path)
    assert first["submission_digest"] == second["submission_digest"]


def test_learner_code_is_time_limited_and_output_is_bounded(tmp_path, monkeypatch):
    ws = init_ws(tmp_path, "py-de-v1")
    ref_src = (CASES_ROOT / "py-de-v1" / "_reference" / "patched" / "solution.py").read_text()
    (ws / "solution.py").write_text(ref_src + "\nwhile True:\n    pass\n")
    monkeypatch.setattr(exam_runner, "HELDOUT_TIMEOUT_S", 2)
    monkeypatch.setattr(exam_runner, "PYTEST_TIMEOUT_S", 2)
    case = exam_runner.get_case("python", "py-de-v1")
    started = time.monotonic()
    report = exam_runner.evaluate(case, ws, "data-engineer", "attempt-timeout", None)
    assert time.monotonic() - started < 25
    assert report["status"] == "failed" and report["score"] < 16
    assert exam_runner.validate_report_schema(report) == []
    monkeypatch.undo()

    noisy = tmp_path / "noisy"
    shutil.copytree(CASES_ROOT / "py-de-v1" / "starter", noisy)
    apply_reference(noisy, "py-de-v1")
    src = (noisy / "solution.py").read_text()
    (noisy / "solution.py").write_text(src + "\n" + "print('XNOISEX' * 200)\n" * 3000)
    report = exam_runner.evaluate(case, noisy, "data-engineer", "attempt-noisy", None)
    assert report["status"] == "passed"
    assert "XNOISEX" not in json.dumps(report)


# --------------------------------------------------------------------------
# static analysis of learner tests
# --------------------------------------------------------------------------


def test_static_analysis_rejects_trivial_tests(tmp_path):
    (tmp_path / "test_x.py").write_text(
        "import unittest\n"
        "from solution import f\n\n"
        "def test_true():\n    assert True\n\n"
        "def test_const():\n    f(1)\n    assert 1 == 1\n\n"
        "def test_tautology():\n    v = f(1)\n    assert v == v\n\n"
        "def test_no_sut():\n    assert len([1]) == 1\n\n"
        "def test_real():\n    assert f(2) == 4\n\n"
        "def test_raises():\n    import pytest\n    with pytest.raises(ValueError):\n        f(-1)\n\n"
        "class T(unittest.TestCase):\n"
        "    def test_trivial(self):\n        f(1)\n        self.assertTrue(True)\n"
        "    def test_equal(self):\n        self.assertEqual(f(3), 9)\n"
    )
    info = exam_runner.analyze_tests(tmp_path, {"solution"})
    nontrivial = {k.split("::")[1] for k, v in info.items() if v.nontrivial}
    assert nontrivial == {"test_real", "test_raises", "test_equal"}


# --------------------------------------------------------------------------
# schema contract + shared sample fixture
# --------------------------------------------------------------------------


def test_schema_validator_rejects_contract_violations(solved):
    _, report = solved("py-de-v1")
    assert exam_runner.validate_report_schema(report) == []
    import copy

    def bad(mutator):
        mutated = copy.deepcopy(report)
        mutator(mutated)
        return exam_runner.validate_report_schema(mutated)

    assert bad(lambda r: r.__setitem__("extra", 1))
    assert bad(lambda r: r.__setitem__("score", 19))
    assert bad(lambda r: r.__setitem__("status", "failed"))
    assert bad(lambda r: r["checks"].pop())
    assert bad(lambda r: r["checks"][0].__setitem__("points", 4))
    assert bad(lambda r: r.__setitem__("submission_digest", "sha256:abc"))
    assert bad(lambda r: r.__setitem__("target", "reference"))
    assert bad(lambda r: r.__setitem__("completed_at", "yesterday"))
    assert bad(lambda r: r.__setitem__("role_id", "intern"))


def _sample_report(solved):
    _, report = solved("py-de-v1")
    return report


def test_sample_fixture_is_schema_valid_and_in_sync(solved):
    assert SAMPLE_FIXTURE.is_file(), "regenerate with: python exercises/test_exam_runner.py --write-sample"
    sample = json.loads(SAMPLE_FIXTURE.read_text())
    assert strict_schema_problems(sample) == []
    assert exam_runner.validate_report_schema(sample) == []
    assert sample["status"] == "passed" and sample["score"] == 20
    assert sample["exam_attempt_id"] == "attempt-0001"
    assert not ABS_PATH_RE.search(SAMPLE_FIXTURE.read_text())
    live = _sample_report(solved)
    drop = {"completed_at"}
    assert {k: v for k, v in sample.items() if k not in drop} == {k: v for k, v in live.items() if k not in drop}


if __name__ == "__main__":  # pragma: no cover - fixture regeneration helper
    if "--write-sample" in sys.argv:
        import tempfile

        with tempfile.TemporaryDirectory() as tmp_name:
            tmp = Path(tmp_name)
            workspace = init_ws(tmp, "py-de-v1")
            apply_reference(workspace, "py-de-v1")
            _, produced = verify(workspace, "py-de-v1")
        produced["completed_at"] = "2026-12-12T00:00:00Z"
        assert strict_schema_problems(produced) == []
        SAMPLE_FIXTURE.write_text(json.dumps(produced, indent=2) + "\n", encoding="utf-8")
        print(f"wrote {SAMPLE_FIXTURE.name}")
    else:
        print("usage: test_exam_runner.py --write-sample")
