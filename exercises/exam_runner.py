#!/usr/bin/env python3
"""Offline Graduation Exam local CLI bundle (python / maintenance / change_request).

Pure stdlib. Run it with the exercises virtualenv interpreter so pytest is
importable for the learner suites:

    exercises/python/.venv/bin/python exercises/exam_runner.py list --json
    exercises/python/.venv/bin/python exercises/exam_runner.py init \
        --section python --variant py-de-v1 --out /tmp/exam-py
    exercises/python/.venv/bin/python exercises/exam_runner.py verify \
        --section python --variant py-de-v1 --work-dir /tmp/exam-py \
        --role data-engineer --attempt-id attempt-0001 --report /tmp/report.json

`verify` emits a `beelzebub.exam_cli_report.v1` JSON document that the browser
app validates and imports. The report never contains absolute paths, source
text or raw process logs. Learner code only ever runs inside a disposable
temporary copy of the work dir, in a child process with a fixed argv, a
timeout, resource limits and bounded captured output.

Case layout (exercises/exam_cases/<variant>/):
    case.json      public metadata (never copied to the learner workspace)
    starter/       the only tree copied by `init`
    _reference/    held-out harness, patched reference, diagnosis, mutants
                   (never copied; the learner workspace cannot leak answers)
"""

from __future__ import annotations

import argparse
import ast
import concurrent.futures
import datetime as _dt
import hashlib
import json
import os
import re
import secrets
import shutil
import signal
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

try:  # POSIX only; limits are best-effort elsewhere.
    import resource
except ImportError:  # pragma: no cover
    resource = None  # type: ignore[assignment]

EXERCISES_ROOT = Path(__file__).resolve().parent
CASES_ROOT = EXERCISES_ROOT / "exam_cases"

SCHEMA_VERSION = "beelzebub.exam_cli_report.v1"
BASELINE_SCHEMA = "beelzebub.exam_baseline.v1"
LIST_SCHEMA = "beelzebub.exam_case_list.v1"
POLICY_VERSION = "2026.12.v1"
FIXTURE_VERSION = "2026.12.v1"
BASELINE_FILE = "exam_baseline.json"

SECTIONS = ("python", "maintenance", "change_request")
ROLES = ("full-staff", "data-engineer", "mlops", "applied-genai", "platform-sre")
MAX_SCORE = 20
PASS_SCORE = 16
CHECK_MAX = 5

HELDOUT_TIMEOUT_S = 30
PYTEST_TIMEOUT_S = 60
MAX_OUTPUT_BYTES = 64 * 1024
MAX_CHILD_WRITE_BYTES = 8 * 1024 * 1024
MAX_FILES = 300
MAX_TOTAL_BYTES = 2 * 1024 * 1024

IGNORED_DIRS = {"__pycache__", ".pytest_cache", ".venv", ".git", ".mypy_cache", ".ruff_cache", "node_modules"}
IGNORED_SUFFIXES = (".pyc", ".pyo")
DIGEST_SKIP = {"README.md", BASELINE_FILE}
TEST_FILE_RE = re.compile(r"^(test_.*|.*_test)\.py$")
ATTEMPT_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$")
FORBIDDEN_IMPORT_ROOTS = {"socket", "subprocess", "urllib", "http", "requests", "ftplib", "smtplib", "ctypes"}

CHECK_DEFS = (
    ("core_heldout", "Core behavior on unseen held-out cases", True),
    ("edge_regression", "Edge cases, malformed input and regression reproduction", True),
    ("learner_tests", "Non-trivial learner-authored tests", False),
    ("clean_deterministic", "Cleanliness, determinism and no regressions", False),
)

ANCHORS: dict[str, dict[str, dict[int, str]]] = {
    "python": {
        "core_heldout": {5: "all unseen core cases pass", 3: "at least 60% of core cases pass", 0: "fewer than 60% pass"},
        "edge_regression": {5: "all edge and malformed-input cases pass", 3: "at least 60% pass", 0: "fewer than 60% pass"},
        "learner_tests": {
            5: "3+ non-trivial passing tests that also catch 2+ hidden faulty variants of a correct solution",
            3: "1+ non-trivial passing test but weaker coverage",
            0: "no non-trivial tests (for example `assert True`) or your tests fail on your own solution",
        },
        "clean_deterministic": {
            5: "your tests pass, results are identical under different hash seeds, no network/process imports",
            3: "two of those three hold",
            0: "at most one holds",
        },
    },
    "service": {
        "core_heldout": {5: "all unseen core scenarios pass", 3: "at least 60% pass", 0: "fewer than 60% pass"},
        "edge_regression": {
            5: "a new non-trivial test fails on the original code, passes on yours, and all hidden edge cases pass",
            3: "exactly one of those two holds",
            0: "neither holds",
        },
        "learner_tests": {
            5: "2+ new or modified non-trivial tests that pass",
            3: "exactly 1 new or modified non-trivial passing test",
            0: "none (empty or trivial tests such as `assert True` do not count)",
        },
        "clean_deterministic": {
            5: "still-valid original tests pass, your full suite passes, results are deterministic and original test names are preserved",
            3: "original tests pass and exactly one of the other two holds",
            0: "an original still-valid test fails, or neither of the other two holds",
        },
    },
}


class RunnerError(Exception):
    """Usage or environment problem (exit code 2); never a scoring outcome."""


# --------------------------------------------------------------------------
# Case registry
# --------------------------------------------------------------------------


@dataclass(frozen=True)
class Case:
    variant_id: str
    section_id: str
    title: str
    roles: tuple[str, ...]
    seed: int
    fixture_version: str
    sut_modules: tuple[str, ...]
    required_files: tuple[str, ...]
    superseded_tests: tuple[str, ...]
    directory: Path = field(compare=False)

    @property
    def starter_dir(self) -> Path:
        return self.directory / "starter"

    @property
    def reference_dir(self) -> Path:
        return self.directory / "_reference"

    def public(self) -> dict[str, Any]:
        return {
            "variant_id": self.variant_id,
            "section_id": self.section_id,
            "title": self.title,
            "roles": list(self.roles),
            "seed": self.seed,
            "fixture_version": self.fixture_version,
        }


def load_cases() -> dict[str, Case]:
    cases: dict[str, Case] = {}
    if not CASES_ROOT.is_dir():
        raise RunnerError("exam_cases directory is missing")
    for entry in sorted(CASES_ROOT.iterdir()):
        if not entry.is_dir() or entry.name.startswith("_"):
            continue
        meta_path = entry / "case.json"
        if not meta_path.is_file():
            continue
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            case = Case(
                variant_id=str(meta["variant_id"]),
                section_id=str(meta["section_id"]),
                title=str(meta["title"]),
                roles=tuple(meta["roles"]),
                seed=int(meta["seed"]),
                fixture_version=str(meta["fixture_version"]),
                sut_modules=tuple(meta["sut_modules"]),
                required_files=tuple(meta["required_files"]),
                superseded_tests=tuple(meta.get("superseded_tests", [])),
                directory=entry,
            )
        except (KeyError, TypeError, ValueError) as exc:
            raise RunnerError(f"invalid case metadata in {entry.name}: {type(exc).__name__}") from None
        if case.variant_id != entry.name:
            raise RunnerError(f"case id mismatch in {entry.name}")
        if case.section_id not in SECTIONS or case.fixture_version != FIXTURE_VERSION:
            raise RunnerError(f"case {case.variant_id} has an unsupported section or fixture version")
        if not case.starter_dir.is_dir() or not (case.reference_dir / "heldout.py").is_file():
            raise RunnerError(f"case {case.variant_id} is incomplete")
        cases[case.variant_id] = case
    return cases


def get_case(section: str, variant: str) -> Case:
    cases = load_cases()
    case = cases.get(variant)
    if case is None:
        raise RunnerError(f"unknown variant '{variant}'; run `list` to see valid ids")
    if case.section_id != section:
        raise RunnerError(f"variant '{variant}' belongs to section '{case.section_id}', not '{section}'")
    return case


# --------------------------------------------------------------------------
# Filesystem helpers (digest, snapshot, atomic write)
# --------------------------------------------------------------------------


def is_test_file(rel: str) -> bool:
    return bool(TEST_FILE_RE.match(rel.rsplit("/", 1)[-1]))


def _walk(root: Path):
    for dirpath, dirnames, filenames in os.walk(root, followlinks=False):
        here = Path(dirpath)
        dirnames[:] = sorted(d for d in dirnames if d not in IGNORED_DIRS and not (here / d).is_symlink())
        for name in sorted(filenames):
            if name.endswith(IGNORED_SUFFIXES):
                continue
            path = here / name
            if path.is_symlink() or not path.is_file():
                continue
            yield path.relative_to(root).as_posix(), path


def digest_tree(root: Path) -> str:
    """Stable digest of learner-relevant files (README and baseline marker excluded)."""
    outer = hashlib.sha256()
    for rel, path in _walk(root):
        if rel in DIGEST_SKIP:
            continue
        outer.update(rel.encode("utf-8") + b"\0" + hashlib.sha256(path.read_bytes()).digest())
    return "sha256:" + outer.hexdigest()


def snapshot(work: Path, dest: Path, skip: Path | None = None) -> None:
    count = total = 0
    for rel, path in _walk(work):
        if skip is not None and path.resolve() == skip:
            continue
        count += 1
        total += path.stat().st_size
        if count > MAX_FILES or total > MAX_TOTAL_BYTES:
            raise RunnerError("work dir is too large to verify (file count or size limit)")
        target = dest / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, target)


def clone_tree(src: Path, dest: Path) -> Path:
    shutil.copytree(src, dest)
    return dest


def write_report_atomic(path: Path, report: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=".exam_report.", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(report, handle, indent=2)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.chmod(tmp_name, 0o644)
        os.replace(tmp_name, path)
    except BaseException:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


# --------------------------------------------------------------------------
# Sandboxed child execution
# --------------------------------------------------------------------------


def _apply_limits(cpu_seconds: int):  # pragma: no cover - runs in the child
    def hook() -> None:
        if resource is None:
            return
        resource.setrlimit(resource.RLIMIT_FSIZE, (MAX_CHILD_WRITE_BYTES, MAX_CHILD_WRITE_BYTES))
        resource.setrlimit(resource.RLIMIT_CPU, (cpu_seconds, cpu_seconds))
        resource.setrlimit(resource.RLIMIT_CORE, (0, 0))

    return hook


def run_child(argv: list[str], cwd: Path, home: Path, timeout: int, hashseed: int, nonce: str = "") -> tuple[int | None, str, bool]:
    home.mkdir(parents=True, exist_ok=True)
    env = {
        "PATH": os.environ.get("PATH", "/usr/bin:/bin"),
        "HOME": str(home),
        "TMPDIR": str(home),
        "LANG": "C.UTF-8",
        "LC_ALL": "C.UTF-8",
        "PYTHONDONTWRITEBYTECODE": "1",
        "PYTHONHASHSEED": str(hashseed),
        "PYTHONPATH": str(cwd),
        "PYTHONIOENCODING": "utf-8",
        "PYTHONUTF8": "1",
        "EXAM_NONCE": nonce,
    }
    timed_out = False
    with tempfile.TemporaryFile() as sink:
        proc = subprocess.Popen(
            argv,
            cwd=str(cwd),
            env=env,
            stdin=subprocess.DEVNULL,
            stdout=sink,
            stderr=subprocess.STDOUT,
            start_new_session=True,
            preexec_fn=_apply_limits(timeout + 5) if resource is not None else None,
        )
        try:
            proc.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            timed_out = True
            proc.kill()
            proc.wait()
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except OSError:
            pass
        sink.seek(0, os.SEEK_END)
        size = sink.tell()
        sink.seek(max(0, size - MAX_OUTPUT_BYTES))
        data = sink.read()
    return (None if timed_out else proc.returncode), data.decode("utf-8", "replace"), timed_out


def run_heldout(case: Case, run_dir: Path, tmp: Path, hashseed: int) -> dict[str, Any] | None:
    nonce = secrets.token_hex(8)
    script = case.reference_dir / "heldout.py"
    _, out, _ = run_child(
        [sys.executable, "-B", "-s", str(script), str(run_dir)],
        cwd=run_dir,
        home=tmp / f"home-{secrets.token_hex(4)}",
        timeout=HELDOUT_TIMEOUT_S,
        hashseed=hashseed,
        nonce=nonce,
    )
    prefix = f"EXAM_RESULT:{nonce} "
    for line in reversed(out.splitlines()):
        if line.startswith(prefix):
            try:
                data = json.loads(line[len(prefix):])
            except ValueError:
                return None
            ok = (
                isinstance(data, dict)
                and isinstance(data.get("core"), list)
                and isinstance(data.get("edge"), list)
                and isinstance(data.get("fp"), str)
                and all(isinstance(v, bool) for v in data["core"] + data["edge"])
            )
            return data if ok else None
    return None


# --------------------------------------------------------------------------
# pytest execution + junit parsing
# --------------------------------------------------------------------------

_SEVERITY = {"passed": 0, "skipped": 1, "failed": 2, "error": 3}


@dataclass
class PytestOutcome:
    results: dict[str, str]
    timed_out: bool = False

    @property
    def ran(self) -> bool:
        return bool(self.results)

    @property
    def all_passed(self) -> bool:
        return self.ran and all(s in ("passed", "skipped") for s in self.results.values()) and any(
            s == "passed" for s in self.results.values()
        )

    @property
    def any_failed(self) -> bool:
        return any(s in ("failed", "error") for s in self.results.values())


def _junit_id(classname: str, name: str, root: Path) -> str:
    name = re.sub(r"\[.*\]$", "", name)
    parts = [p for p in classname.split(".") if p]
    for i in range(len(parts), 0, -1):
        rel = "/".join(parts[:i]) + ".py"
        if (root / rel).is_file():
            return f"{rel}::{name}"
    return f"?::{name}"


def _parse_junit(xml_path: Path, root: Path) -> dict[str, str]:
    try:
        tree = ET.parse(xml_path)
    except (ET.ParseError, OSError):
        return {}
    results: dict[str, str] = {}
    for case in tree.getroot().iter("testcase"):
        status = "passed"
        for child in case:
            if child.tag == "error":
                status = "error"
                break
            if child.tag == "failure":
                status = "failed"
                break
            if child.tag == "skipped":
                status = "skipped"
        tid = _junit_id(case.get("classname", ""), case.get("name", ""), root)
        previous = results.get(tid)
        if previous is None or _SEVERITY[status] > _SEVERITY[previous]:
            results[tid] = status
    return results


def run_pytest(run_dir: Path, tmp: Path, extra_args: tuple[str, ...] = ()) -> PytestOutcome:
    (run_dir / "pytest.ini").write_text("[pytest]\npython_files = test_*.py *_test.py\naddopts =\n", encoding="utf-8")
    xml_path = tmp / f"junit-{secrets.token_hex(4)}.xml"
    argv = [
        sys.executable, "-B", "-m", "pytest", "-q", "-p", "no:cacheprovider", "--disable-warnings",
        "-c", "pytest.ini", "--rootdir", ".", "--junitxml", str(xml_path), *extra_args,
    ]
    _, _, timed_out = run_child(
        argv, cwd=run_dir, home=tmp / f"home-{secrets.token_hex(4)}", timeout=PYTEST_TIMEOUT_S, hashseed=0
    )
    return PytestOutcome(results=_parse_junit(xml_path, run_dir), timed_out=timed_out)


# --------------------------------------------------------------------------
# Static analysis of learner tests
# --------------------------------------------------------------------------


@dataclass
class TestInfo:
    __test__ = False  # not a pytest class

    dump: str
    nontrivial: bool


def _has_variable_content(node: ast.AST) -> bool:
    return any(isinstance(n, (ast.Name, ast.Call, ast.Attribute, ast.Subscript)) for n in ast.walk(node))


def _is_tautology(node: ast.AST) -> bool:
    if isinstance(node, ast.Compare) and len(node.ops) == 1:
        same = ast.dump(node.left) == ast.dump(node.comparators[0])
        return same and isinstance(node.ops[0], (ast.Eq, ast.Is, ast.GtE, ast.LtE))
    return False


def _meaningful(node: ast.AST) -> bool:
    return _has_variable_content(node) and not _is_tautology(node)


def _count_assertions(func: ast.AST) -> int:
    count = 0
    for node in ast.walk(func):
        if isinstance(node, ast.Assert) and _meaningful(node.test):
            count += 1
        elif isinstance(node, ast.With):
            for item in node.items:
                ctx = item.context_expr
                if isinstance(ctx, ast.Call) and isinstance(ctx.func, ast.Attribute) and ctx.func.attr in {
                    "raises", "warns", "assertRaises", "assertRaisesRegex",
                }:
                    count += 1
        elif isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr.startswith("assert"):
            args = node.args[:2]
            if args and any(_has_variable_content(a) for a in args):
                if not (len(args) == 2 and ast.dump(args[0]) == ast.dump(args[1])):
                    count += 1
    return count


def _sut_names(tree: ast.AST, sut_roots: set[str]) -> set[str]:
    names: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                root = alias.name.split(".")[0]
                if root in sut_roots:
                    names.add(alias.asname or root)
        elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
            if node.module.split(".")[0] in sut_roots:
                for alias in node.names:
                    names.add(alias.asname or alias.name)
    return names


def analyze_tests(root: Path, sut_roots: set[str]) -> dict[str, TestInfo]:
    found: dict[str, TestInfo] = {}
    for rel, path in _walk(root):
        if not is_test_file(rel):
            continue
        try:
            tree = ast.parse(path.read_text(encoding="utf-8"))
        except (SyntaxError, ValueError, UnicodeDecodeError):
            continue
        sut = _sut_names(tree, sut_roots)
        funcs: list[ast.AST] = []
        for node in tree.body:
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name.startswith("test"):
                funcs.append(node)
            elif isinstance(node, ast.ClassDef):
                funcs.extend(
                    sub for sub in node.body
                    if isinstance(sub, (ast.FunctionDef, ast.AsyncFunctionDef)) and sub.name.startswith("test")
                )
        for func in funcs:
            uses_sut = any(isinstance(n, ast.Name) and n.id in sut for n in ast.walk(func))
            found[f"{rel}::{func.name}"] = TestInfo(
                dump=ast.dump(func), nontrivial=uses_sut and _count_assertions(func) > 0
            )
    return found


def uses_forbidden_imports(root: Path, case: Case) -> bool:
    for rel, path in _walk(root):
        if not rel.endswith(".py") or is_test_file(rel):
            continue
        try:
            tree = ast.parse(path.read_text(encoding="utf-8"))
        except (SyntaxError, ValueError, UnicodeDecodeError):
            continue
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                if any(a.name.split(".")[0] in FORBIDDEN_IMPORT_ROOTS for a in node.names):
                    return True
            elif isinstance(node, ast.ImportFrom) and node.module and node.level == 0:
                if node.module.split(".")[0] in FORBIDDEN_IMPORT_ROOTS:
                    return True
    return False


# --------------------------------------------------------------------------
# Scoring
# --------------------------------------------------------------------------


def _fraction_points(results: list[bool]) -> int:
    if not results:
        return 0
    ok = sum(results)
    if ok == len(results):
        return 5
    return 3 if ok / len(results) >= 0.6 else 0


def _make_check(index: int, points: int, note: str) -> dict[str, Any]:
    check_id, label, critical = CHECK_DEFS[index]
    return {
        "check_id": check_id,
        "label": label,
        "points": points,
        "max_points": CHECK_MAX,
        "critical": critical,
        "passed": points == CHECK_MAX,
        "anchor_note": note,
    }


def _run_dir(snap: Path, tmp: Path, label: str) -> Path:
    return clone_tree(snap, tmp / f"run-{label}-{secrets.token_hex(3)}")


def _heldout_summary(h0: dict[str, Any] | None, h1: dict[str, Any] | None) -> tuple[list[bool], list[bool], bool]:
    core = list(h0["core"]) if h0 else []
    edge = list(h0["edge"]) if h0 else []
    deterministic = bool(h0 and h1 and h0["fp"] == h1["fp"] and h0["core"] == h1["core"] and h0["edge"] == h1["edge"])
    return core, edge, deterministic


def _two_of_three(flags: list[bool]) -> int:
    return {3: 5, 2: 3}.get(sum(flags), 0)


def score_python(case: Case, snap: Path, tmp: Path) -> tuple[list[dict[str, Any]], bool]:
    sut = set(case.sut_modules)
    mutants_file = case.reference_dir / "mutants.json"
    mutants = json.loads(mutants_file.read_text(encoding="utf-8")) if mutants_file.is_file() else []
    reference_src = (case.reference_dir / "patched" / "solution.py").read_text(encoding="utf-8")

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        f_h0 = pool.submit(run_heldout, case, _run_dir(snap, tmp, "h0"), tmp, 0)
        f_h1 = pool.submit(run_heldout, case, _run_dir(snap, tmp, "h1"), tmp, 1)
        f_own = pool.submit(run_pytest, _run_dir(snap, tmp, "own"), tmp)
        mutant_futures = []
        for mutant in mutants:
            mutant_dir = _run_dir(snap, tmp, "mut")
            (mutant_dir / "solution.py").write_text(reference_src.replace(mutant["old"], mutant["new"], 1), encoding="utf-8")
            mutant_futures.append(pool.submit(run_pytest, mutant_dir, tmp))
        h0, h1, own = f_h0.result(), f_h1.result(), f_own.result()
        kills = sum(1 for f in mutant_futures if f.result().any_failed or not f.result().ran)

    core, edge, deterministic = _heldout_summary(h0, h1)
    static = analyze_tests(snap, sut)
    passing_nontrivial = [i for i, t in static.items() if t.nontrivial and own.results.get(i) == "passed"]
    tests_pass = own.all_passed

    c1 = _fraction_points(core)
    c2 = _fraction_points(edge)
    if not passing_nontrivial or not tests_pass:
        c3 = 0
    elif len(passing_nontrivial) >= 3 and kills >= 2:
        c3 = 5
    else:
        c3 = 3
    c4 = _two_of_three([tests_pass, deterministic, not uses_forbidden_imports(snap, case)])

    anchors = ANCHORS["python"]
    checks = [
        _make_check(0, c1, f"{sum(core)}/{len(core)} held-out core cases passed; 5={anchors['core_heldout'][5]}"),
        _make_check(1, c2, f"{sum(edge)}/{len(edge)} edge cases passed; 5={anchors['edge_regression'][5]}"),
        _make_check(
            2, c3,
            f"{len(passing_nontrivial)} non-trivial passing tests, {kills}/{len(mutants)} hidden faulty variants caught; "
            f"5={anchors['learner_tests'][5]}",
        ),
        _make_check(
            3, c4,
            f"tests_pass={str(tests_pass).lower()}, deterministic={str(deterministic).lower()}; 5={anchors['clean_deterministic'][5]}",
        ),
    ]
    return checks, False


def _is_starter_code(rel: str) -> bool:
    return not is_test_file(rel)


def score_service(case: Case, snap: Path, tmp: Path) -> tuple[list[dict[str, Any]], bool]:
    sut = set(case.sut_modules)
    static_learner = analyze_tests(snap, sut)
    static_base = analyze_tests(case.starter_dir, sut)
    new_ids = {i for i, t in static_learner.items() if i not in static_base or static_base[i].dump != t.dump}
    superseded = set(case.superseded_tests)

    base_dir = _run_dir(snap, tmp, "base")
    for rel, path in _walk(case.starter_dir):
        if _is_starter_code(rel) and rel not in DIGEST_SKIP:
            (base_dir / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, base_dir / rel)

    guard_dir = _run_dir(snap, tmp, "guard")
    for rel, _ in list(_walk(guard_dir)):
        if is_test_file(rel):
            (guard_dir / rel).unlink()
    for rel, path in _walk(case.starter_dir):
        if is_test_file(rel):
            (guard_dir / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, guard_dir / rel)
    deselect = tuple(arg for sid in sorted(superseded) for arg in ("--deselect", sid))

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        f_h0 = pool.submit(run_heldout, case, _run_dir(snap, tmp, "h0"), tmp, 0)
        f_h1 = pool.submit(run_heldout, case, _run_dir(snap, tmp, "h1"), tmp, 1)
        f_suite = pool.submit(run_pytest, _run_dir(snap, tmp, "suite"), tmp)
        f_base = pool.submit(run_pytest, base_dir, tmp)
        f_guard = pool.submit(run_pytest, guard_dir, tmp, deselect)
        h0, h1, suite, base, guard = f_h0.result(), f_h1.result(), f_suite.result(), f_base.result(), f_guard.result()

    core, edge, deterministic = _heldout_summary(h0, h1)
    new_passing = [
        i for i in sorted(new_ids)
        if static_learner[i].nontrivial and suite.results.get(i) == "passed"
    ]
    regression_verified = any(base.results.get(i) == "failed" for i in new_passing)
    edge_all = bool(edge) and all(edge)
    names_preserved = all(i in static_learner for i in static_base if i not in superseded)

    c1 = _fraction_points(core)
    c2 = 5 if (regression_verified and edge_all) else 3 if (regression_verified or edge_all) else 0
    c3 = 5 if len(new_passing) >= 2 else 3 if len(new_passing) == 1 else 0
    guard_ok = guard.all_passed
    others = [suite.all_passed, deterministic and names_preserved]
    c4 = 0 if not guard_ok else {2: 5, 1: 3}.get(sum(others), 0)

    anchors = ANCHORS["service"]
    checks = [
        _make_check(0, c1, f"{sum(core)}/{len(core)} held-out core scenarios passed; 5={anchors['core_heldout'][5]}"),
        _make_check(
            1, c2,
            f"regression_verified={str(regression_verified).lower()}, edge_cases_ok={str(edge_all).lower()}; "
            f"5={anchors['edge_regression'][5]}",
        ),
        _make_check(2, c3, f"{len(new_passing)} new or modified non-trivial passing tests; 5={anchors['learner_tests'][5]}"),
        _make_check(
            3, c4,
            f"original_tests_pass={str(guard_ok).lower()}, own_suite_pass={str(suite.all_passed).lower()}, "
            f"deterministic={str(deterministic).lower()}, names_preserved={str(names_preserved).lower()}; "
            f"5={anchors['clean_deterministic'][5]}",
        ),
    ]
    return checks, regression_verified


def incomplete_checks() -> list[dict[str, Any]]:
    note = "starter unchanged or required files missing; no checks executed"
    return [_make_check(i, 0, note) for i in range(len(CHECK_DEFS))]


# --------------------------------------------------------------------------
# Report assembly + schema validation
# --------------------------------------------------------------------------

REPORT_KEYS = (
    "schema_version", "policy_version", "exam_attempt_id", "role_id", "section_id", "variant_id", "fixture_version",
    "target", "status", "score", "max_score", "critical_passed", "checks", "submission_digest",
    "regression_test_verified", "completed_at",
)
CHECK_KEYS = ("check_id", "label", "points", "max_points", "critical", "passed", "anchor_note")
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_TIME_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$")


def validate_report_schema(report: Any) -> list[str]:
    """Return a list of problems (empty when the report matches the v1 contract)."""
    problems: list[str] = []
    if not isinstance(report, dict):
        return ["report is not an object"]
    if set(report.keys()) != set(REPORT_KEYS):
        problems.append("top-level keys differ from the v1 contract")
        return problems
    expect = {
        "schema_version": SCHEMA_VERSION, "policy_version": POLICY_VERSION,
        "fixture_version": FIXTURE_VERSION, "target": "work", "max_score": MAX_SCORE,
    }
    for key, value in expect.items():
        if report[key] != value:
            problems.append(f"{key} must be {value!r}")
    if report["role_id"] not in ROLES:
        problems.append("role_id invalid")
    if report["section_id"] not in SECTIONS:
        problems.append("section_id invalid")
    if not isinstance(report["exam_attempt_id"], str) or not ATTEMPT_ID_RE.match(report["exam_attempt_id"]):
        problems.append("exam_attempt_id invalid")
    if not isinstance(report["variant_id"], str) or not report["variant_id"]:
        problems.append("variant_id invalid")
    if report["status"] not in ("passed", "failed", "incomplete_starter"):
        problems.append("status invalid")
    for key in ("critical_passed", "regression_test_verified"):
        if not isinstance(report[key], bool):
            problems.append(f"{key} must be boolean")
    score = report["score"]
    if isinstance(score, bool) or not isinstance(score, int) or not 0 <= score <= MAX_SCORE:
        problems.append("score out of range")
    if not isinstance(report["submission_digest"], str) or not _DIGEST_RE.match(report["submission_digest"]):
        problems.append("submission_digest invalid")
    if not isinstance(report["completed_at"], str) or not _TIME_RE.match(report["completed_at"]):
        problems.append("completed_at invalid")
    checks = report["checks"]
    if not isinstance(checks, list) or len(checks) != 4:
        problems.append("checks must contain exactly four entries")
        return problems
    total = 0
    critical_ok = True
    for idx, check in enumerate(checks):
        if not isinstance(check, dict) or set(check.keys()) != set(CHECK_KEYS):
            problems.append(f"check {idx} keys invalid")
            continue
        expected_id, _, expected_critical = CHECK_DEFS[idx]
        if check["check_id"] != expected_id or check["critical"] is not expected_critical:
            problems.append(f"check {idx} identity invalid")
        if check["points"] not in (0, 3, 5) or isinstance(check["points"], bool) or check["max_points"] != CHECK_MAX:
            problems.append(f"check {idx} points invalid")
            continue
        if check["passed"] is not (check["points"] == CHECK_MAX):
            problems.append(f"check {idx} passed flag inconsistent")
        if not isinstance(check["anchor_note"], str) or not isinstance(check["label"], str):
            problems.append(f"check {idx} text invalid")
        total += check["points"]
        if check["critical"] and check["points"] != CHECK_MAX:
            critical_ok = False
    if not problems:
        if total != score:
            problems.append("score does not equal sum of check points")
        if report["critical_passed"] is not critical_ok:
            problems.append("critical_passed inconsistent")
        should_pass = score >= PASS_SCORE and critical_ok
        if report["status"] == "passed" and not should_pass:
            problems.append("status passed without meeting the pass rule")
        if report["status"] == "failed" and should_pass:
            problems.append("status failed despite meeting the pass rule")
        if report["status"] == "incomplete_starter" and score != 0:
            problems.append("incomplete_starter must score 0")
    return problems


def _now() -> str:
    return _dt.datetime.now(_dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def evaluate(case: Case, work: Path, role: str, attempt_id: str, report_path: Path | None) -> dict[str, Any]:
    baseline_digest = digest_tree(case.starter_dir)
    with tempfile.TemporaryDirectory(prefix="exam_verify_") as tmp_name:
        tmp = Path(tmp_name)
        snap = tmp / "snapshot"
        snap.mkdir()
        skip = report_path.resolve() if report_path is not None else None
        snapshot(work, snap, skip=skip)
        digest = digest_tree(snap)
        missing = [f for f in case.required_files if not (snap / f).is_file()]
        if digest == baseline_digest or missing:
            status, checks, regression = "incomplete_starter", incomplete_checks(), False
        else:
            scorer = score_python if case.section_id == "python" else score_service
            try:
                checks, regression = scorer(case, snap, tmp)
            except Exception:  # scoring must never crash a learner attempt
                checks = [_make_check(i, 0, "verification could not complete for this attempt") for i in range(4)]
                regression = False
            status = "scored"
    score = sum(c["points"] for c in checks)
    critical_passed = all(c["passed"] for c in checks if c["critical"])
    if status != "incomplete_starter":
        status = "passed" if (score >= PASS_SCORE and critical_passed) else "failed"
    return {
        "schema_version": SCHEMA_VERSION,
        "policy_version": POLICY_VERSION,
        "exam_attempt_id": attempt_id,
        "role_id": role,
        "section_id": case.section_id,
        "variant_id": case.variant_id,
        "fixture_version": FIXTURE_VERSION,
        "target": "work",
        "status": status,
        "score": score,
        "max_score": MAX_SCORE,
        "critical_passed": critical_passed,
        "checks": checks,
        "submission_digest": digest,
        "regression_test_verified": bool(regression),
        "completed_at": _now(),
    }


# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------


def _scoring_markdown(case: Case) -> str:
    anchors = ANCHORS["python" if case.section_id == "python" else "service"]
    lines = [
        "", "## Scoring (published anchors)", "",
        f"Four checks, 5 points each (anchors 0 / 3 / 5). Pass requires {PASS_SCORE}/{MAX_SCORE} and both critical checks at 5.", "",
    ]
    for index, (check_id, label, critical) in enumerate(CHECK_DEFS, start=1):
        tag = " (critical)" if critical else ""
        lines.append(f"{index}. **{label}**{tag}")
        for points in (5, 3, 0):
            lines.append(f"   - {points}: {anchors[check_id][points]}")
    lines += ["", "Verify with:", "", "```", f"python exercises/exam_runner.py verify --section {case.section_id} --variant {case.variant_id} \\",
              "    --work-dir . --role <role> --attempt-id <id> --report report.json", "```", ""]
    return "\n".join(lines)


def cmd_list(args: argparse.Namespace) -> int:
    cases = [c for c in load_cases().values()]
    if args.role and args.role != "full-staff":
        cases = [c for c in cases if args.role in c.roles]
    if args.section:
        cases = [c for c in cases if c.section_id == args.section]
    cases.sort(key=lambda c: (SECTIONS.index(c.section_id), c.variant_id))
    if args.json:
        print(json.dumps({"schema_version": LIST_SCHEMA, "fixture_version": FIXTURE_VERSION, "cases": [c.public() for c in cases]}, indent=2))
    else:
        for c in cases:
            print(f"{c.variant_id:<18} {c.section_id:<15} roles={','.join(c.roles)}  {c.title}")
    return 0


def cmd_init(args: argparse.Namespace) -> int:
    case = get_case(args.section, args.variant)
    out = Path(args.out)
    if out.exists() and not out.is_dir():
        raise RunnerError("--out must be a directory path")
    if out.is_dir() and any(out.iterdir()):
        if not args.force:
            raise RunnerError("output directory is not empty; use --force to reset an exam workspace")
        if not (out / BASELINE_FILE).is_file():
            raise RunnerError("refusing to overwrite a directory that is not an exam workspace")
        for child in out.iterdir():
            if child.is_dir() and not child.is_symlink():
                shutil.rmtree(child)
            else:
                child.unlink()
    out.mkdir(parents=True, exist_ok=True)
    for rel, path in _walk(case.starter_dir):
        target = out / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, target)
    readme = out / "README.md"
    base = readme.read_text(encoding="utf-8") if readme.is_file() else f"# {case.title}\n"
    readme.write_text(base.rstrip("\n") + "\n" + _scoring_markdown(case), encoding="utf-8")
    baseline = {
        "schema_version": BASELINE_SCHEMA,
        "section_id": case.section_id,
        "variant_id": case.variant_id,
        "fixture_version": FIXTURE_VERSION,
        "baseline_digest": digest_tree(case.starter_dir),
    }
    (out / BASELINE_FILE).write_text(json.dumps(baseline, indent=2) + "\n", encoding="utf-8")
    print(f"initialized {case.variant_id} ({case.section_id}) workspace; fixture_version={FIXTURE_VERSION}")
    return 0


def cmd_verify(args: argparse.Namespace) -> int:
    case = get_case(args.section, args.variant)
    if not ATTEMPT_ID_RE.match(args.attempt_id):
        raise RunnerError("attempt id must match [A-Za-z0-9][A-Za-z0-9._:-]{0,63}")
    work = Path(args.work_dir)
    if not work.is_dir():
        raise RunnerError("work dir does not exist")
    marker = work / BASELINE_FILE
    if marker.is_file():
        try:
            meta = json.loads(marker.read_text(encoding="utf-8"))
        except ValueError:
            meta = {}
        if meta.get("variant_id") not in (None, case.variant_id) or meta.get("section_id") not in (None, case.section_id):
            raise RunnerError("work dir was initialized for a different section or variant")
    report_path = Path(args.report) if args.report else None
    report = evaluate(case, work, args.role, args.attempt_id, report_path)
    problems = validate_report_schema(report)
    if problems:  # pragma: no cover - internal consistency guard
        raise RunnerError("internal report validation failed: " + "; ".join(problems))
    if report_path is not None:
        write_report_atomic(report_path, report)
    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print(f"{report['variant_id']} [{report['status']}] score {report['score']}/{MAX_SCORE} critical_passed={report['critical_passed']}")
        for check in report["checks"]:
            print(f"  {check['check_id']:<20} {check['points']}/{check['max_points']}  {check['anchor_note']}")
    return 0 if report["status"] == "passed" else 1


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="exam_runner.py", description=__doc__.split("\n\n")[0])
    sub = parser.add_subparsers(dest="command", required=True)

    p_list = sub.add_parser("list", help="list exam variants")
    p_list.add_argument("--role", choices=ROLES)
    p_list.add_argument("--section", choices=SECTIONS)
    p_list.add_argument("--json", action="store_true")
    p_list.set_defaults(func=cmd_list)

    p_init = sub.add_parser("init", help="create a disposable learner workspace")
    p_init.add_argument("--section", required=True, choices=SECTIONS)
    p_init.add_argument("--variant", required=True)
    p_init.add_argument("--out", required=True)
    p_init.add_argument("--force", action="store_true")
    p_init.set_defaults(func=cmd_init)

    p_verify = sub.add_parser("verify", help="score a learner workspace")
    p_verify.add_argument("--section", required=True, choices=SECTIONS)
    p_verify.add_argument("--variant", required=True)
    p_verify.add_argument("--work-dir", required=True)
    p_verify.add_argument("--role", required=True, choices=ROLES)
    p_verify.add_argument("--attempt-id", required=True)
    p_verify.add_argument("--report")
    p_verify.add_argument("--json", action="store_true")
    p_verify.set_defaults(func=cmd_verify)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        return args.func(args)
    except RunnerError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
