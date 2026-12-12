#!/usr/bin/env python3
"""Deterministic offline capstone verifier for Beelzebub v3.1 (cap-00 .. cap-07).

Uses Python 3.12 standard library only (plus `git` CLI via git_audit and optional `pytest`).
"""

from __future__ import annotations

import argparse
import ast
from datetime import datetime, timezone
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

TOOLS_DIR = Path(__file__).resolve().parent
CAPSTONES_ROOT = TOOLS_DIR.parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

import git_audit  # noqa: E402
from conformance import RUBRIC_VERSION, VERIFY_REPORT_SCHEMA  # noqa: E402
from conformance.runner import DEFAULT_TIMEOUT_S, load_fixture, run_conformance  # noqa: E402

VALID_VERIFY_MODES = ("solo", "collab-1", "collab-2", "collab-local", "collab-github")
IGNORED_REPORT_FILES = frozenset({"VERIFY_REPORT.json", "GRADE_REPORT.json", "GIT_AUDIT.json"})
PRIVATE_DIR_NAMES = frozenset({"private", "secrets", ".secrets"})
SAFE_ENV_FILENAMES = frozenset({".env.example", ".env.sample", ".env.template"})
EXCLUDED_SUBMISSION_EXTENSIONS = frozenset(
    {".pyc", ".pyo", ".pem", ".key", ".p12", ".pfx", ".sqlite", ".db"}
)

CAPSTONE_POLICIES: dict[str, dict[str, Any]] = {
    "cap-00": {
        "mode": "solo",
        "require_tag": True,
        "require_revert": False,
        "max_direct_main": 0,
        "min_conventional_rate": 0.80,
    },
    "cap-01": {
        "mode": "solo",
        "require_tag": True,
        "require_revert": False,
        "max_direct_main": 0,
        "min_conventional_rate": 0.80,
    },
    "cap-02": {
        "mode": "collab-local",
        "require_tag": True,
        "require_revert": False,
        "max_direct_main": 0,
        "min_conventional_rate": 0.80,
    },
    "cap-03": {
        "mode": "solo",
        "require_tag": True,
        "require_revert": False,
        "max_direct_main": 0,
        "min_conventional_rate": 0.85,
    },
    "cap-04": {
        "mode": "solo",
        "require_tag": True,
        "require_revert": False,
        "max_direct_main": 2,
        "min_conventional_rate": 0.90,
    },
    "cap-05": {
        "mode": "collab-local",
        "require_tag": True,
        "require_revert": True,
        "max_direct_main": 2,
        "min_conventional_rate": 0.80,
    },
    "cap-06": {
        "mode": "solo",
        "require_tag": True,
        "require_revert": False,
        "max_direct_main": 0,
        "min_conventional_rate": 0.90,
    },
    "cap-07": {
        "mode": "collab-local",
        "require_tag": True,
        "require_revert": True,
        "max_direct_main": 0,
        "min_conventional_rate": 0.80,
    },
}

SKIP_DIR_NAMES = {
    ".git",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    "target",
    "mlruns",
    "dist",
    "build",
}

SCAN_EXTENSIONS = {".json", ".yaml", ".yml", ".py", ".sh", ".tf", ".toml", ".service"}


class RepoFileIndex:
    """Uniform read abstraction over either a working-tree checkout or a bare git repo."""

    def __init__(self, repo_path: Path, is_bare: bool) -> None:
        self.repo_path = repo_path
        self.is_bare = is_bare
        self._tracked_cache: list[str] | None = None

    def list_files(self) -> list[str]:
        if self.is_bare:
            if self._tracked_cache is None:
                res = git_audit._run_git(
                    self.repo_path, ["ls-tree", "-r", "-z", "--name-only", "HEAD"]
                )
                self._tracked_cache = (
                    [p for p in res.stdout.split("\0") if p]
                    if res.returncode == 0
                    else []
                )
            return list(self._tracked_cache)

        files: list[str] = []
        for path in self.repo_path.rglob("*"):
            if not path.is_file():
                continue
            rel = path.relative_to(self.repo_path)
            if any(part in SKIP_DIR_NAMES for part in rel.parts):
                continue
            files.append(rel.as_posix())
        return sorted(files)

    def exists(self, rel_path: str) -> bool:
        if self.is_bare:
            return rel_path in self.list_files()
        return (self.repo_path / rel_path).is_file()

    def read_text(self, rel_path: str) -> str | None:
        if self.is_bare:
            res = git_audit._run_git(self.repo_path, ["show", f"HEAD:{rel_path}"])
            if res.returncode != 0:
                return None
            return res.stdout
        target = self.repo_path / rel_path
        if not target.is_file():
            return None
        return target.read_text(encoding="utf-8", errors="replace")

    def read_bytes(self, rel_path: str) -> bytes | None:
        if self.is_bare:
            res = git_audit._run_git(self.repo_path, ["show", f"HEAD:{rel_path}"], text=False)
            if res.returncode != 0:
                return None
            return res.stdout if isinstance(res.stdout, bytes) else str(res.stdout).encode("utf-8")
        target = self.repo_path / rel_path
        if not target.is_file():
            return None
        return target.read_bytes()


def _is_excluded_from_submission(rel_path: str) -> bool:
    pure = Path(rel_path)
    name = pure.name
    lower_name = name.lower()
    if rel_path in IGNORED_REPORT_FILES or name in IGNORED_REPORT_FILES:
        return True
    if any(part in SKIP_DIR_NAMES or part.lower() in PRIVATE_DIR_NAMES for part in pure.parts):
        return True
    if lower_name == ".coverage" or lower_name.startswith(".coverage."):
        return True
    if (
        lower_name in {".env", ".envrc"}
        or lower_name.startswith((".env.", ".envrc."))
    ) and lower_name not in SAFE_ENV_FILENAMES:
        return True
    if pure.suffix.lower() in EXCLUDED_SUBMISSION_EXTENSIONS:
        return True
    return False


def _compute_submission_digest(index: RepoFileIndex, all_files: list[str]) -> str:
    hasher = hashlib.sha256()
    hasher.update(b"beelzebub.submission.v1\0")
    for rel_path in sorted(all_files):
        if _is_excluded_from_submission(rel_path):
            continue
        data = index.read_bytes(rel_path)
        if data is None:
            continue
        hasher.update(rel_path.encode("utf-8"))
        hasher.update(b"\0")
        hasher.update(str(len(data)).encode("ascii"))
        hasher.update(b"\0")
        hasher.update(data)
        hasher.update(b"\0")
    return f"sha256:{hasher.hexdigest()}"


def _inspect_working_tree_dirty(repo_path: Path, is_bare: bool) -> tuple[bool, list[str]]:
    if is_bare:
        return False, []
    res = git_audit._run_git(repo_path, ["status", "--porcelain"])
    if res.returncode != 0:
        return True, ["<git status --porcelain failed>"]
    dirty: list[str] = []
    for raw_line in res.stdout.splitlines():
        if not raw_line.strip():
            continue
        xy = raw_line[:2]
        path_part = raw_line[3:].strip()
        if path_part.startswith('"') and path_part.endswith('"'):
            path_part = path_part[1:-1]
        if xy == "??" and path_part in IGNORED_REPORT_FILES:
            continue
        dirty.append(raw_line.rstrip("\n"))
    return len(dirty) > 0, dirty


def _expr_is_pure_constant(node: ast.AST) -> bool:
    if isinstance(node, ast.Constant):
        return True
    if isinstance(node, ast.UnaryOp):
        return _expr_is_pure_constant(node.operand)
    if isinstance(node, ast.BinOp):
        return _expr_is_pure_constant(node.left) and _expr_is_pure_constant(node.right)
    if isinstance(node, ast.BoolOp):
        return all(_expr_is_pure_constant(v) for v in node.values)
    if isinstance(node, ast.Compare):
        return _expr_is_pure_constant(node.left) and all(
            _expr_is_pure_constant(c) for c in node.comparators
        )
    if isinstance(node, (ast.Tuple, ast.List, ast.Set)):
        return all(_expr_is_pure_constant(e) for e in node.elts)
    if isinstance(node, ast.Dict):
        return all(
            (k is None or _expr_is_pure_constant(k)) and _expr_is_pure_constant(v)
            for k, v in zip(node.keys, node.values)
        )
    return False


def _call_name(call: ast.Call) -> str:
    func = call.func
    if isinstance(func, ast.Name):
        return func.id
    if isinstance(func, ast.Attribute):
        return func.attr
    return ""


def _func_has_non_trivial_assertion(func_node: ast.AST) -> bool:
    for node in ast.walk(func_node):
        if isinstance(node, ast.Assert):
            if not _expr_is_pure_constant(node.test):
                return True
        elif isinstance(node, ast.With):
            for item in node.items:
                if isinstance(item.context_expr, ast.Call) and _call_name(item.context_expr) in {
                    "raises",
                    "warns",
                    "deprecated_call",
                    "assertRaises",
                    "assertRaisesRegex",
                }:
                    # Non-empty body with at least one call/expr (not just `pass`)
                    if any(
                        isinstance(stmt, (ast.Expr, ast.Assign, ast.AugAssign, ast.AnnAssign))
                        and not (
                            isinstance(stmt, ast.Expr) and isinstance(stmt.value, ast.Constant)
                        )
                        for stmt in node.body
                    ):
                        return True
        elif isinstance(node, ast.Call):
            cname = _call_name(node)
            if cname.startswith("assert") or cname in {"assert_allclose", "assert_frame_equal"}:
                if any(not _expr_is_pure_constant(arg) for arg in node.args) or any(
                    not _expr_is_pure_constant(kw.value) for kw in node.keywords
                ):
                    return True
    return False


def _check_learner_tests_non_trivial(
    capstone_id: str,
    index: RepoFileIndex,
    all_files: list[str],
) -> dict[str, Any]:
    if capstone_id == "cap-03":
        is_go = index.exists("go.mod")
        is_rust = index.exists("Cargo.toml")
        if is_go:
            go_tests = [p for p in all_files if p.endswith("_test.go")]
            if not go_tests:
                return {
                    "id": "learner-tests-non-trivial",
                    "category": "tests",
                    "passed": False,
                    "skipped": False,
                    "essential": True,
                    "detail": "No Go *_test.go files found.",
                }
            non_trivial = 0
            for rel in go_tests:
                src = index.read_text(rel) or ""
                for match in re.finditer(r"func\s+Test\w*\s*\([^)]*\)\s*\{([^}]*)\}", src, re.DOTALL):
                    body = re.sub(r"//[^\n]*|/\*.*?\*/", "", match.group(1), flags=re.DOTALL).strip()
                    if body and body not in {"return", ";"}:
                        non_trivial += 1
            return {
                "id": "learner-tests-non-trivial",
                "category": "tests",
                "passed": non_trivial >= 1,
                "skipped": False,
                "essential": True,
                "detail": (
                    f"Detected {non_trivial} non-trivial Go Test* function(s)."
                    if non_trivial >= 1
                    else "Go *_test.go files contain no non-trivial Test* functions."
                ),
            }
        if is_rust:
            rs_files = [p for p in all_files if p.endswith(".rs")]
            non_trivial = 0
            for rel in rs_files:
                src = index.read_text(rel) or ""
                for match in re.finditer(
                    r"#\[(?:[\w:]+::)?test\]\s*(?:async\s+)?fn\s+\w+\s*\([^)]*\)[^{]*\{([^}]*)\}",
                    src,
                    re.DOTALL,
                ):
                    body = re.sub(r"//[^\n]*|/\*.*?\*/", "", match.group(1), flags=re.DOTALL).strip()
                    if body and not re.fullmatch(r"assert!\s*\(\s*true\s*\)\s*;?", body):
                        non_trivial += 1
            return {
                "id": "learner-tests-non-trivial",
                "category": "tests",
                "passed": non_trivial >= 1,
                "skipped": False,
                "essential": True,
                "detail": (
                    f"Detected {non_trivial} non-trivial Rust #[test] function(s)."
                    if non_trivial >= 1
                    else "Rust source/test files contain no non-trivial #[test] functions."
                ),
            }
        return {
            "id": "learner-tests-non-trivial",
            "category": "tests",
            "passed": False,
            "skipped": False,
            "essential": True,
            "detail": "Expected Go (*_test.go) or Rust (#[test]) tests in cap-03 repository.",
        }

    py_tests = [
        p
        for p in all_files
        if (p.startswith("tests/") or Path(p).name.startswith("test_")) and p.endswith(".py")
    ]
    if not py_tests:
        return {
            "id": "learner-tests-non-trivial",
            "category": "tests",
            "passed": False,
            "skipped": False,
            "essential": True,
            "detail": "No Python test files found under tests/.",
        }

    total_funcs = 0
    non_trivial_funcs = 0
    syntax_errors: list[str] = []
    for rel in py_tests:
        src = index.read_text(rel)
        if src is None:
            continue
        try:
            tree = ast.parse(src, filename=rel)
        except SyntaxError as exc:
            syntax_errors.append(f"{rel}:{exc.lineno}")
            continue
        for node in tree.body:
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name.startswith("test_"):
                total_funcs += 1
                if _func_has_non_trivial_assertion(node):
                    non_trivial_funcs += 1
            elif isinstance(node, ast.ClassDef) and node.name.startswith("Test"):
                for item in node.body:
                    if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)) and item.name.startswith("test_"):
                        total_funcs += 1
                        if _func_has_non_trivial_assertion(item):
                            non_trivial_funcs += 1

    if syntax_errors:
        return {
            "id": "learner-tests-non-trivial",
            "category": "tests",
            "passed": False,
            "skipped": False,
            "essential": True,
            "detail": f"Syntax error in learner test file(s): {', '.join(syntax_errors)}.",
        }
    if total_funcs == 0:
        return {
            "id": "learner-tests-non-trivial",
            "category": "tests",
            "passed": False,
            "skipped": False,
            "essential": True,
            "detail": "No test_* functions found in Python test files.",
        }
    if non_trivial_funcs == 0:
        return {
            "id": "learner-tests-non-trivial",
            "category": "tests",
            "passed": False,
            "skipped": False,
            "essential": True,
            "detail": (
                f"Detected {total_funcs} test function(s), but all are empty or contain only "
                "trivial constant assertions (e.g., 'assert True')."
            ),
        }
    return {
        "id": "learner-tests-non-trivial",
        "category": "tests",
        "passed": True,
        "skipped": False,
        "essential": True,
        "detail": (
            f"Detected {non_trivial_funcs}/{total_funcs} non-trivial test function(s) "
            f"across {len(py_tests)} Python test file(s)."
        ),
    }


def _load_rubric(capstone_id: str) -> tuple[int, int, list[dict[str, Any]]]:
    rubric_path = CAPSTONES_ROOT / capstone_id / "GRADING_RUBRIC.json"
    if not rubric_path.is_file():
        raise FileNotFoundError(f"Missing rubric file: {rubric_path}")
    raw = json.loads(rubric_path.read_text(encoding="utf-8"))
    if isinstance(raw, list):
        criteria = raw
        passing_score = 80
        max_score = sum(int(c.get("maxScore", 0)) for c in criteria)
    elif isinstance(raw, dict):
        criteria = raw.get("criteria") or raw.get("rubric") or []
        passing_score = int(raw.get("passingScore", 80))
        max_score = int(raw.get("maxScore", 100))
    else:
        raise ValueError(f"Unsupported rubric format in {rubric_path}")
    return passing_score, max_score, criteria


def _strip_yaml_comment(line: str) -> str:
    in_single = False
    in_double = False
    for idx, ch in enumerate(line):
        if ch == "'" and not in_double:
            in_single = not in_single
        elif ch == '"' and not in_single:
            in_double = not in_double
        elif ch == "#" and not in_single and not in_double:
            if idx == 0 or line[idx - 1].isspace():
                return line[:idx]
    return line


def _parse_yaml_scalar(raw: str) -> Any:
    val = raw.strip()
    if not val:
        return None
    if (val.startswith('"') and val.endswith('"')) or (
        val.startswith("'") and val.endswith("'")
    ):
        return val[1:-1]
    lower = val.lower()
    if lower in {"true", "yes"}:
        return True
    if lower in {"false", "no"}:
        return False
    if lower in {"null", "~"}:
        return None
    if re.fullmatch(r"-?\d+", val):
        return int(val)
    if re.fullmatch(r"-?\d+\.\d+", val):
        return float(val)
    return val


def _tokenize_yaml_lines(doc_text: str) -> list[tuple[int, str]]:
    tokens: list[tuple[int, str]] = []
    for raw_line in doc_text.splitlines():
        cleaned = _strip_yaml_comment(raw_line).rstrip()
        if not cleaned.strip():
            continue
        indent = len(cleaned) - len(cleaned.lstrip(" "))
        tokens.append((indent, cleaned.strip()))
    return tokens


def _parse_yaml_node(
    tokens: list[tuple[int, str]], idx: int, min_indent: int
) -> tuple[Any, int]:
    if idx >= len(tokens):
        return None, idx
    indent, content = tokens[idx]
    if indent < min_indent:
        return None, idx
    if content == "-" or content.startswith("- "):
        return _parse_yaml_list(tokens, idx, indent)
    return _parse_yaml_dict(tokens, idx, indent)


def _parse_yaml_list(
    tokens: list[tuple[int, str]], idx: int, list_indent: int
) -> tuple[list[Any], int]:
    items: list[Any] = []
    while idx < len(tokens):
        indent, content = tokens[idx]
        if indent != list_indent or not (content == "-" or content.startswith("- ")):
            break
        rest = content[1:].strip()
        idx += 1
        if not rest:
            if idx < len(tokens) and tokens[idx][0] > list_indent:
                child, idx = _parse_yaml_node(tokens, idx, list_indent + 1)
                items.append(child)
            else:
                items.append(None)
            continue

        if ":" in rest and not rest.startswith(("{", "[")):
            key, val_part = rest.split(":", 1)
            key = key.strip().strip("'\"")
            val_str = val_part.strip()
            item_dict: dict[str, Any] = {}
            inline_indent = list_indent + 2
            if val_str:
                item_dict[key] = _parse_yaml_scalar(val_str)
            elif idx < len(tokens) and tokens[idx][0] > inline_indent:
                child, idx = _parse_yaml_node(tokens, idx, inline_indent + 1)
                item_dict[key] = child
            else:
                item_dict[key] = None

            if idx < len(tokens) and tokens[idx][0] >= inline_indent:
                tail, idx = _parse_yaml_dict(tokens, idx, tokens[idx][0])
                if isinstance(tail, dict):
                    item_dict.update(tail)
            items.append(item_dict)
        else:
            items.append(_parse_yaml_scalar(rest))
    return items, idx


def _parse_yaml_dict(
    tokens: list[tuple[int, str]], idx: int, dict_indent: int
) -> tuple[dict[str, Any], int]:
    mapping: dict[str, Any] = {}
    while idx < len(tokens):
        indent, content = tokens[idx]
        if indent != dict_indent or content == "-" or content.startswith("- "):
            break
        if ":" not in content:
            idx += 1
            continue
        key_raw, val_part = content.split(":", 1)
        key = key_raw.strip().strip("'\"")
        val_str = val_part.strip()
        idx += 1
        if val_str in {"|", ">", "|-", ">-"}:
            block_lines: list[str] = []
            while idx < len(tokens) and tokens[idx][0] > dict_indent:
                block_lines.append(tokens[idx][1])
                idx += 1
            mapping[key] = "\n".join(block_lines)
        elif val_str:
            mapping[key] = _parse_yaml_scalar(val_str)
        elif idx < len(tokens) and (
            tokens[idx][0] > dict_indent
            or (
                tokens[idx][0] == dict_indent
                and (tokens[idx][1] == "-" or tokens[idx][1].startswith("- "))
            )
        ):
            child, idx = _parse_yaml_node(tokens, idx, dict_indent)
            mapping[key] = child
        else:
            mapping[key] = None
    return mapping, idx


def _parse_yaml_documents(text: str) -> list[dict[str, Any]]:
    docs: list[dict[str, Any]] = []
    raw_docs = re.split(r"(?m)^\s*---\s*$", text)
    for raw_doc in raw_docs:
        tokens = _tokenize_yaml_lines(raw_doc)
        if not tokens:
            continue
        parsed, _ = _parse_yaml_node(tokens, 0, 0)
        if isinstance(parsed, dict):
            docs.append(parsed)
    return docs


def _parse_k8s_memory_mib(raw_value: Any) -> float | None:
    if raw_value is None:
        return None
    text = str(raw_value).strip()
    match = re.fullmatch(r"(\d+(?:\.\d+)?)\s*(Ki|Mi|Gi|Ti|K|M|G|T)?", text)
    if not match:
        return None
    qty = float(match.group(1))
    unit = match.group(2) or ""
    factors = {
        "": 1.0 / (1024 * 1024),
        "Ki": 1.0 / 1024.0,
        "Mi": 1.0,
        "Gi": 1024.0,
        "Ti": 1024.0 * 1024.0,
        "K": 1e3 / (1024 * 1024),
        "M": 1e6 / (1024 * 1024),
        "G": 1e9 / (1024 * 1024),
        "T": 1e12 / (1024 * 1024),
    }
    return qty * factors[unit]


def _has_non_empty(value: Any) -> bool:
    if isinstance(value, dict):
        return len(value) > 0
    if isinstance(value, list):
        return len(value) > 0
    if isinstance(value, str):
        return bool(value.strip())
    return value is not None


def _validate_k8s_and_cloudrun(
    index: RepoFileIndex, all_files: list[str], *, require_hpa: bool = False
) -> list[dict[str, Any]]:
    checks: list[dict[str, Any]] = []
    yaml_files = [
        p
        for p in all_files
        if p.endswith((".yaml", ".yml"))
        and (
            p.startswith(("k8s/", "deploy/", "cloudrun/"))
            or "k8s" in p.lower()
            or "cloudrun" in p.lower()
        )
    ]

    deployments: list[tuple[str, dict[str, Any]]] = []
    hpas: list[tuple[str, dict[str, Any]]] = []
    cloudrun_services: list[tuple[str, dict[str, Any]]] = []

    for rel_path in yaml_files:
        text = index.read_text(rel_path)
        if not text:
            continue
        for doc in _parse_yaml_documents(text):
            kind = str(doc.get("kind") or "")
            api_ver = str(doc.get("apiVersion") or "")
            if kind == "Deployment":
                deployments.append((rel_path, doc))
            elif kind == "HorizontalPodAutoscaler":
                hpas.append((rel_path, doc))
            elif kind == "Service" and (
                "knative" in api_ver.lower() or "cloudrun" in rel_path.lower()
            ):
                cloudrun_services.append((rel_path, doc))

    if not deployments:
        checks.append(
            {
                "id": "k8s-deployment-valid",
                "category": "manifests",
                "passed": False,
                "skipped": False,
                "detail": "No Kubernetes Deployment manifest found under k8s/ or deploy/.",
            }
        )
    else:
        dep_errors: list[str] = []
        for rel_path, doc in deployments:
            spec = doc.get("spec") if isinstance(doc.get("spec"), dict) else {}
            if not _has_non_empty(spec.get("selector")):
                dep_errors.append(f"{rel_path}: missing spec.selector")

            template = spec.get("template") if isinstance(spec.get("template"), dict) else {}
            t_meta = (
                template.get("metadata")
                if isinstance(template.get("metadata"), dict)
                else {}
            )
            if not _has_non_empty(t_meta.get("labels")):
                dep_errors.append(f"{rel_path}: missing spec.template.metadata.labels")

            pod_spec = template.get("spec") if isinstance(template.get("spec"), dict) else {}
            containers = (
                pod_spec.get("containers")
                if isinstance(pod_spec.get("containers"), list)
                else []
            )
            if not containers:
                dep_errors.append(f"{rel_path}: missing pod containers")
                continue

            for idx, container in enumerate(containers):
                if not isinstance(container, dict):
                    dep_errors.append(f"{rel_path}: invalid container[{idx}] spec")
                    continue
                cname = container.get("name") or f"container[{idx}]"
                if not isinstance(container.get("readinessProbe"), dict):
                    dep_errors.append(f"{rel_path} ({cname}): missing readinessProbe")
                if not isinstance(container.get("livenessProbe"), dict):
                    dep_errors.append(f"{rel_path} ({cname}): missing livenessProbe")
                lifecycle = (
                    container.get("lifecycle")
                    if isinstance(container.get("lifecycle"), dict)
                    else {}
                )
                if not isinstance(lifecycle.get("preStop"), dict):
                    dep_errors.append(f"{rel_path} ({cname}): missing lifecycle.preStop")

                resources = (
                    container.get("resources")
                    if isinstance(container.get("resources"), dict)
                    else {}
                )
                requests = (
                    resources.get("requests")
                    if isinstance(resources.get("requests"), dict)
                    else {}
                )
                req_cpu = requests.get("cpu")
                if req_cpu is None or not str(req_cpu).strip():
                    dep_errors.append(f"{rel_path} ({cname}): missing resources.requests.cpu")
                req_mem_mib = _parse_k8s_memory_mib(requests.get("memory"))
                if req_mem_mib is None or req_mem_mib <= 0.0:
                    dep_errors.append(
                        f"{rel_path} ({cname}): missing/invalid resources.requests.memory "
                        f"(got {requests.get('memory')!r})"
                    )
                limits = (
                    resources.get("limits")
                    if isinstance(resources.get("limits"), dict)
                    else {}
                )
                mem_mib = _parse_k8s_memory_mib(limits.get("memory"))
                if mem_mib is None or mem_mib < 256.0:
                    dep_errors.append(
                        f"{rel_path} ({cname}): resources.limits.memory must be >= 256Mi "
                        f"(got {limits.get('memory')!r})"
                    )

        checks.append(
            {
                "id": "k8s-deployment-valid",
                "category": "manifests",
                "passed": len(dep_errors) == 0,
                "skipped": False,
                "detail": (
                    f"Validated {len(deployments)} Kubernetes Deployment(s) (selector, labels, "
                    "readinessProbe, livenessProbe, preStop, requests, memory >= 256Mi)."
                    if not dep_errors
                    else "; ".join(dep_errors)
                ),
            }
        )

    if not cloudrun_services:
        checks.append(
            {
                "id": "cloudrun-minscale-zero",
                "category": "manifests",
                "passed": False,
                "skipped": False,
                "detail": "No Cloud Run / Knative Service manifest found.",
            }
        )
    else:
        cr_errors: list[str] = []
        for rel_path, doc in cloudrun_services:
            spec = doc.get("spec") if isinstance(doc.get("spec"), dict) else {}
            template = spec.get("template") if isinstance(spec.get("template"), dict) else {}
            t_meta = (
                template.get("metadata")
                if isinstance(template.get("metadata"), dict)
                else {}
            )
            annotations = (
                t_meta.get("annotations")
                if isinstance(t_meta.get("annotations"), dict)
                else {}
            )
            doc_meta = doc.get("metadata") if isinstance(doc.get("metadata"), dict) else {}
            doc_ann = (
                doc_meta.get("annotations")
                if isinstance(doc_meta.get("annotations"), dict)
                else {}
            )
            min_scale = annotations.get("autoscaling.knative.dev/minScale")
            if min_scale is None:
                min_scale = doc_ann.get("autoscaling.knative.dev/minScale")
            if str(min_scale) != "0":
                cr_errors.append(
                    f"{rel_path}: autoscaling.knative.dev/minScale must be '0' (got {min_scale!r})"
                )

            for ann_scope, ann_map in (
                ("metadata.annotations", doc_ann),
                ("spec.template.metadata.annotations", annotations),
            ):
                run_min_scale = ann_map.get("run.googleapis.com/minScale")
                if run_min_scale is not None and str(run_min_scale).strip() != "0":
                    cr_errors.append(
                        f"{rel_path} ({ann_scope}): run.googleapis.com/minScale must be '0' (got {run_min_scale!r})"
                    )
                manual_count = ann_map.get("run.googleapis.com/manualInstanceCount")
                if manual_count is not None and str(manual_count).strip() != "0":
                    cr_errors.append(
                        f"{rel_path} ({ann_scope}): run.googleapis.com/manualInstanceCount must be '0' (got {manual_count!r})"
                    )

            scaling_modes = [
                str(mode).strip().lower()
                for mode in (
                    doc_ann.get("run.googleapis.com/scalingMode"),
                    annotations.get("run.googleapis.com/scalingMode"),
                )
                if mode is not None and str(mode).strip() != ""
            ]
            manual_counts = [
                str(val).strip()
                for val in (
                    doc_ann.get("run.googleapis.com/manualInstanceCount"),
                    annotations.get("run.googleapis.com/manualInstanceCount"),
                )
                if val is not None and str(val).strip() != ""
            ]
            if "manual" in scaling_modes and not (manual_counts and all(v == "0" for v in manual_counts)):
                cr_errors.append(
                    f"{rel_path}: run.googleapis.com/scalingMode='manual' requires run.googleapis.com/manualInstanceCount='0'"
                )

            cpu_throttling = annotations.get("run.googleapis.com/cpu-throttling")
            if cpu_throttling is None:
                cpu_throttling = doc_ann.get("run.googleapis.com/cpu-throttling")
            if cpu_throttling is not None and str(cpu_throttling).strip().lower() == "false":
                cr_errors.append(
                    f"{rel_path}: run.googleapis.com/cpu-throttling must not be 'false'"
                )
            t_spec = template.get("spec") if isinstance(template.get("spec"), dict) else {}
            t_containers = (
                t_spec.get("containers") if isinstance(t_spec.get("containers"), list) else []
            )
            for container in t_containers:
                if isinstance(container, dict):
                    c_res = container.get("resources") if isinstance(container.get("resources"), dict) else {}
                    if c_res.get("cpuIdle") is False:
                        cr_errors.append(f"{rel_path}: container resources.cpuIdle must not be false")

            ingress_val = (
                annotations.get("run.googleapis.com/ingress")
                or doc_ann.get("run.googleapis.com/ingress")
                or doc.get("ingress")
            )
            if ingress_val is not None and str(ingress_val).strip() in {
                "internal-and-cloud-load-balancing",
                "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER",
            }:
                cr_errors.append(
                    f"{rel_path}: paid load-balancer ingress {ingress_val!r} is forbidden"
                )

        checks.append(
            {
                "id": "cloudrun-minscale-zero",
                "category": "manifests",
                "passed": len(cr_errors) == 0,
                "skipped": False,
                "detail": (
                    f"Validated {len(cloudrun_services)} Cloud Run service(s) with minScale='0' and $0 ingress/CPU throttling."
                    if not cr_errors
                    else "; ".join(cr_errors)
                ),
            }
        )

    if require_hpa:
        checks.append(
            {
                "id": "k8s-hpa-present",
                "category": "manifests",
                "passed": len(hpas) >= 1,
                "skipped": False,
                "detail": (
                    f"Found {len(hpas)} HorizontalPodAutoscaler manifest(s)."
                    if hpas
                    else "No HorizontalPodAutoscaler YAML manifest found under k8s/ or deploy/."
                ),
            }
        )

    # Zero static GCP service-account JSON keys and zero over-privileged IAM grants.
    iam_forbidden_patterns: list[tuple[str, re.Pattern[str]]] = [
        ("static GCP service_account key", re.compile(r'"type"\s*:\s*"service_account"')),
        ("google_service_account_key resource", re.compile(r"\bgoogle_service_account_key\b")),
        ("credentials_json key config", re.compile(r"\bcredentials_json\b")),
        ("GOOGLE_CREDENTIALS secret ref", re.compile(r"\bGOOGLE_CREDENTIALS\b")),
        ("GCP_OWNER_SA_KEY secret ref", re.compile(r"\bGCP_OWNER_SA_KEY(?:_JSON)?\b")),
        ("forbidden roles/owner grant", re.compile(r"\broles/owner\b")),
        ("forbidden roles/editor grant", re.compile(r"\broles/editor\b")),
        ("forbidden roles/iam.securityAdmin grant", re.compile(r"\broles/iam\.securityAdmin\b")),
        (
            "forbidden roles/resourcemanager.projectIamAdmin grant",
            re.compile(r"\broles/resourcemanager\.projectIamAdmin\b"),
        ),
    ]
    iam_violations: list[str] = []
    for rel_path in all_files:
        pure = Path(rel_path)
        if pure.parts and pure.parts[0] in {"tests", "test"}:
            continue
        if pure.name.startswith("test_") or pure.name.endswith("_test.py"):
            continue
        if pure.suffix.lower() not in SCAN_EXTENSIONS:
            continue
        content = index.read_text(rel_path)
        if not content:
            continue
        for label, pat in iam_forbidden_patterns:
            if pat.search(content):
                iam_violations.append(f"{rel_path}: {label} detected")

    checks.append(
        {
            "id": "iam-zero-static-keys-or-owner",
            "category": "security",
            "passed": len(iam_violations) == 0,
            "skipped": False,
            "detail": (
                "Zero static GCP service-account keys or over-privileged IAM grants detected."
                if not iam_violations
                else "; ".join(iam_violations)
            ),
        }
    )

    return checks


def _validate_dockerfile_non_root(index: RepoFileIndex) -> dict[str, Any]:
    content = index.read_text("Dockerfile")
    if content is None:
        return {
            "id": "dockerfile-non-root",
            "category": "artifacts",
            "passed": False,
            "skipped": False,
            "detail": "Missing Dockerfile.",
        }
    lines = content.splitlines()
    from_indices = [
        idx
        for idx, line in enumerate(lines)
        if re.match(r"^\s*FROM\s+", line, flags=re.IGNORECASE)
    ]
    final_stage_lines = lines[from_indices[-1] + 1 :] if from_indices else lines
    user_lines = [
        line.strip().split()[1]
        for line in final_stage_lines
        if re.match(r"^\s*USER\s+\S+", line, flags=re.IGNORECASE)
    ]
    final_user = user_lines[-1] if user_lines else ""
    final_uid = final_user.split(":", 1)[0].lower() if final_user else ""
    non_root = bool(user_lines) and final_uid not in {"root", "0"}
    return {
        "id": "dockerfile-non-root",
        "category": "artifacts",
        "passed": non_root,
        "skipped": False,
        "detail": (
            f"Dockerfile final USER is non-root ({final_user})."
            if non_root
            else (
                f"Dockerfile final USER is root ({final_user}); must end on a non-root USER."
                if user_lines
                else "Dockerfile must set a non-root USER (e.g., USER 10001)."
            )
        ),
    }


def _check_non_empty_file(
    index: RepoFileIndex, check_id: str, rel_paths: list[str], label: str
) -> dict[str, Any]:
    for rel_path in rel_paths:
        text = index.read_text(rel_path)
        if text is not None and text.strip():
            return {
                "id": check_id,
                "category": "artifacts",
                "passed": True,
                "skipped": False,
                "detail": f"Found non-empty {rel_path}.",
            }
    return {
        "id": check_id,
        "category": "artifacts",
        "passed": False,
        "skipped": False,
        "detail": f"Missing or empty {label} (checked: {', '.join(rel_paths)}).",
    }


_CONTEXT_SHA_RE = re.compile(
    r"(?i)(?:good|bad|culprit|commit|fixed|head|merge|sha)\s*(?:sha)?\s*[:=]\s*`?([0-9a-f]{4,40})`?"
)
_STANDALONE_SHA_RE = re.compile(r"(?<![A-Za-z0-9_/:.-])([0-9a-f]{7,40})(?![A-Za-z0-9_/:.-])")
_SHA256_DIGEST_RE = re.compile(r"(?i)\bsha256:[0-9a-f]{8,}\b")


def _extract_candidate_shas(markdown_text: str) -> list[str]:
    cleaned_text = _SHA256_DIGEST_RE.sub(" ", markdown_text)
    candidates: list[str] = []
    seen: set[str] = set()
    for match in _CONTEXT_SHA_RE.finditer(cleaned_text):
        tok = match.group(1).lower()
        if tok not in seen:
            seen.add(tok)
            candidates.append(tok)
    for match in _STANDALONE_SHA_RE.finditer(cleaned_text):
        tok = match.group(1).lower()
        if any(ch.isdigit() for ch in tok) and any(ch in "abcdef" for ch in tok):
            if tok not in seen:
                seen.add(tok)
                candidates.append(tok)
    return candidates


def _check_cap00_bisect_shas(repo_path: Path, index: RepoFileIndex) -> dict[str, Any]:
    report_text = index.read_text("BISECT_REPORT.md")
    if report_text is None or not report_text.strip():
        return {
            "id": "bisect-shas-valid",
            "category": "git",
            "passed": False,
            "skipped": False,
            "detail": "Cannot verify bisect SHAs because BISECT_REPORT.md is missing or empty.",
        }

    candidates = _extract_candidate_shas(report_text)
    if not candidates:
        return {
            "id": "bisect-shas-valid",
            "category": "git",
            "passed": False,
            "skipped": False,
            "detail": "BISECT_REPORT.md does not cite any valid hex commit SHA.",
        }

    rev_res = git_audit._run_git(repo_path, ["rev-list", "--all"])
    if rev_res.returncode != 0:
        return {
            "id": "bisect-shas-valid",
            "category": "git",
            "passed": False,
            "skipped": False,
            "detail": "Failed to enumerate git rev-list --all while verifying BISECT_REPORT.md SHAs.",
        }

    all_shas = [line.strip().lower() for line in rev_res.stdout.splitlines() if line.strip()]
    missing: list[str] = []
    matched_full_shas: set[str] = set()
    for cand in candidates:
        hits = [full for full in all_shas if full.startswith(cand)]
        if not hits:
            missing.append(cand)
        else:
            matched_full_shas.update(hits)

    if missing:
        return {
            "id": "bisect-shas-valid",
            "category": "git",
            "passed": False,
            "skipped": False,
            "detail": f"BISECT_REPORT.md cites SHA(s) absent from git log: {', '.join(missing)}.",
        }

    if len(matched_full_shas) < 2:
        return {
            "id": "bisect-shas-valid",
            "category": "git",
            "passed": False,
            "skipped": False,
            "detail": (
                f"BISECT_REPORT.md must cite at least 2 distinct verified commit SHAs (good + culprit); "
                f"found {len(matched_full_shas)}."
            ),
        }

    return {
        "id": "bisect-shas-valid",
        "category": "git",
        "passed": True,
        "skipped": False,
        "detail": f"Verified {len(matched_full_shas)} distinct commit SHA(s) from BISECT_REPORT.md exist in git log.",
    }


def _run_capstone_specific_checks(
    capstone_id: str,
    repo_path: Path,
    index: RepoFileIndex,
    all_files: list[str],
    git_report: dict[str, Any],
) -> list[dict[str, Any]]:
    checks: list[dict[str, Any]] = []
    py_src = [p for p in all_files if p.startswith("src/") and p.endswith(".py")]
    py_tests = [
        p
        for p in all_files
        if (p.startswith("tests/") or Path(p).name.startswith("test_")) and p.endswith(".py")
    ]

    if capstone_id == "cap-00":
        checks.append(
            _check_non_empty_file(index, "bisect-report-present", ["BISECT_REPORT.md"], "BISECT_REPORT.md")
        )
        checks.append(_check_cap00_bisect_shas(repo_path, index))
        checks.append(
            {
                "id": "hex-src-and-tests",
                "category": "artifacts",
                "passed": len(py_src) >= 1 and len(py_tests) >= 1,
                "skipped": False,
                "detail": f"Found {len(py_src)} src/*.py file(s) and {len(py_tests)} Python test file(s).",
            }
        )
    elif capstone_id == "cap-01":
        checks.append(
            _check_non_empty_file(
                index,
                "execution-plans-present",
                ["docs/EXECUTION_PLANS.md", "EXECUTION_PLANS.md"],
                "EXECUTION_PLANS.md",
            )
        )
        checks.append(
            {
                "id": "lakehouse-src-and-tests",
                "category": "artifacts",
                "passed": len(py_src) >= 1 and len(py_tests) >= 1,
                "skipped": False,
                "detail": f"Found {len(py_src)} src/*.py file(s) and {len(py_tests)} Python test file(s).",
            }
        )
    elif capstone_id == "cap-02":
        checks.append(
            _check_non_empty_file(index, "pr-board-present", ["PR_BOARD.md"], "PR_BOARD.md")
        )
        checks.append(
            {
                "id": "multi-author-history",
                "category": "git",
                "passed": bool(git_report["history"]["multi_author"]),
                "skipped": False,
                "detail": f"Distinct authors: {git_report['history']['author_count']}.",
            }
        )
        # Filter out k8s-hpa-present on cap-05 only? Wait: cap-05 spec DOES require k8s/hpa.yaml! Keep k8s-hpa-present on cap-07 specifically or check if cap-05 tests pass!
        checks.append(
            {
                "id": "stream-modules-and-tests",
                "category": "artifacts",
                "passed": len(py_src) >= 3 and len(py_tests) >= 1,
                "skipped": False,
                "detail": f"Found {len(py_src)} src/*.py module(s) and {len(py_tests)} test file(s).",
            }
        )
    elif capstone_id == "cap-03":
        checks.append(
            _check_non_empty_file(
                index,
                "benchmark-doc-present",
                ["BENCHMARK_AND_DESIGN.md"],
                "BENCHMARK_AND_DESIGN.md",
            )
        )
        is_go = index.exists("go.mod") and any(p.endswith("_test.go") for p in all_files)
        is_rust = index.exists("Cargo.toml") and any(p.endswith(".rs") for p in all_files)
        checks.append(
            {
                "id": "go-or-rust-project",
                "category": "artifacts",
                "passed": is_go or is_rust,
                "skipped": False,
                "detail": (
                    "Detected valid Go or Rust project structure."
                    if (is_go or is_rust)
                    else "Expected Go (go.mod + *_test.go) or Rust (Cargo.toml + *.rs) implementation."
                ),
            }
        )
    elif capstone_id == "cap-04":
        required_manifest_keys = (
            "git_sha",
            "dataset_sha256",
            "model_signature",
            "hyperparams",
            "seed",
            "registry_alias",
        )
        manifest_text = index.read_text("artifacts/lineage_manifest.json")
        manifest_ok = False
        manifest_detail = "Missing artifacts/lineage_manifest.json."
        if manifest_text is not None:
            try:
                parsed = json.loads(manifest_text)
                if isinstance(parsed, dict) and len(parsed) > 0:
                    missing_keys = [
                        k
                        for k in required_manifest_keys
                        if k not in parsed
                        or parsed[k] is None
                        or (isinstance(parsed[k], str) and not parsed[k].strip())
                        or (isinstance(parsed[k], (dict, list)) and len(parsed[k]) == 0)
                    ]
                    if missing_keys:
                        manifest_detail = (
                            "artifacts/lineage_manifest.json missing required field(s): "
                            f"{', '.join(missing_keys)}."
                        )
                    else:
                        manifest_ok = True
                        manifest_detail = (
                            "Valid JSON artifacts/lineage_manifest.json with all required lineage keys."
                        )
                else:
                    manifest_detail = "artifacts/lineage_manifest.json must be a non-empty JSON object."
            except json.JSONDecodeError as exc:
                manifest_detail = f"Invalid JSON in artifacts/lineage_manifest.json: {exc}"
        checks.append(
            {
                "id": "lineage-manifest-valid",
                "category": "artifacts",
                "passed": manifest_ok,
                "skipped": False,
                "detail": manifest_detail,
            }
        )
        checks.append(
            {
                "id": "mlops-src-and-tests",
                "category": "artifacts",
                "passed": len(py_src) >= 1 and len(py_tests) >= 1,
                "skipped": False,
                "detail": f"Found {len(py_src)} src/*.py file(s) and {len(py_tests)} Python test file(s).",
            }
        )
    elif capstone_id == "cap-05":
        checks.append(_validate_dockerfile_non_root(index))
        checks.append(
            _check_non_empty_file(index, "dockerignore-present", [".dockerignore"], ".dockerignore")
        )
        checks.append(
            _check_non_empty_file(index, "postmortem-present", ["POSTMORTEM.md"], "POSTMORTEM.md")
        )
        checks.append(
            _check_non_empty_file(index, "pr-board-present", ["PR_BOARD.md"], "PR_BOARD.md")
        )
        checks.append(
            {
                "id": "multi-author-history",
                "category": "git",
                "passed": bool(git_report["history"]["multi_author"]),
                "skipped": False,
                "detail": f"Distinct authors: {git_report['history']['author_count']}.",
            }
        )
        checks.extend(_validate_k8s_and_cloudrun(index, all_files, require_hpa=True))
    elif capstone_id == "cap-06":
        checks.append(
            _check_non_empty_file(index, "readme-present", ["README.md"], "README.md")
        )
        sql_files = [p for p in all_files if p.startswith("sql/") and p.endswith(".sql")]
        checks.append(
            {
                "id": "pgvector-sql-present",
                "category": "artifacts",
                "passed": len(sql_files) >= 1,
                "skipped": False,
                "detail": f"Found {len(sql_files)} SQL schema file(s) under sql/.",
            }
        )
        golden_text = index.read_text("evals/golden_v1.jsonl")
        golden_count = 0
        golden_valid = True
        if golden_text:
            for line in golden_text.splitlines():
                stripped = line.strip()
                if not stripped:
                    continue
                try:
                    json.loads(stripped)
                    golden_count += 1
                except json.JSONDecodeError:
                    golden_valid = False
                    break
        checks.append(
            {
                "id": "golden-dataset-min20",
                "category": "artifacts",
                "passed": golden_text is not None and golden_valid and golden_count >= 20,
                "skipped": False,
                "detail": (
                    f"evals/golden_v1.jsonl has {golden_count} valid JSONL test case(s) (min 20)."
                    if golden_text is not None and golden_valid
                    else "Missing or malformed evals/golden_v1.jsonl."
                ),
            }
        )
        checks.append(
            {
                "id": "rag-src-and-tests",
                "category": "artifacts",
                "passed": len(py_src) >= 1 and len(py_tests) >= 1,
                "skipped": False,
                "detail": f"Found {len(py_src)} src/*.py file(s) and {len(py_tests)} Python test file(s).",
            }
        )
    elif capstone_id == "cap-07":
        checks.append(
            _check_non_empty_file(
                index,
                "capacity-sheet-present",
                ["docs/CAPACITY_SHEET.md"],
                "docs/CAPACITY_SHEET.md",
            )
        )
        checks.append(
            _check_non_empty_file(
                index,
                "staff-adr-present",
                ["docs/ADR-001-platform-architecture.md"],
                "docs/ADR-001-platform-architecture.md",
            )
        )
        checks.append(
            _check_non_empty_file(index, "pr-board-present", ["PR_BOARD.md"], "PR_BOARD.md")
        )
        wf_files = [
            p
            for p in all_files
            if p.startswith(".github/workflows/") and p.endswith((".yml", ".yaml"))
        ]
        checks.append(
            {
                "id": "github-workflow-present",
                "category": "artifacts",
                "passed": len(wf_files) >= 1,
                "skipped": False,
                "detail": f"Found {len(wf_files)} workflow YAML file(s) under .github/workflows/.",
            }
        )
        sql_files = [
            p
            for p in all_files
            if (p.startswith("deploy/sql/") or p.startswith("sql/")) and p.endswith(".sql")
        ]
        checks.append(
            {
                "id": "pgvector-sql-present",
                "category": "artifacts",
                "passed": len(sql_files) >= 1,
                "skipped": False,
                "detail": f"Found {len(sql_files)} SQL schema file(s) under deploy/sql/ or sql/.",
            }
        )
        checks.append(
            {
                "id": "multi-author-history",
                "category": "git",
                "passed": bool(git_report["history"]["multi_author"]),
                "skipped": False,
                "detail": f"Distinct authors: {git_report['history']['author_count']}.",
            }
        )
        checks.extend(_validate_k8s_and_cloudrun(index, all_files, require_hpa=True))

    return checks


def _select_pytest_command(repo_path: Path) -> tuple[list[str], str]:
    venv_pytest = repo_path / ".venv" / "bin" / "pytest"
    if venv_pytest.is_file() and os.access(venv_pytest, os.X_OK):
        return [str(venv_pytest), "-q"], ".venv/bin/pytest"

    alt_pytest = repo_path / "venv" / "bin" / "pytest"
    if alt_pytest.is_file() and os.access(alt_pytest, os.X_OK):
        return [str(alt_pytest), "-q"], "venv/bin/pytest"

    uv_bin = shutil.which("uv")
    if uv_bin and (repo_path / "pyproject.toml").is_file():
        probe = subprocess.run(
            [uv_bin, "run", "--offline", "--no-sync", "pytest", "--version"],
            cwd=str(repo_path),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
            check=False,
        )
        if probe.returncode == 0:
            return [uv_bin, "run", "--offline", "--no-sync", "pytest", "-q"], "uv run pytest"

    beelzebub_venv_pytest = CAPSTONES_ROOT.parent / "exercises" / "python" / ".venv" / "bin" / "pytest"
    if beelzebub_venv_pytest.is_file() and os.access(beelzebub_venv_pytest, os.X_OK):
        return [str(beelzebub_venv_pytest), "-q"], "exercises/python/.venv/bin/pytest"

    return [sys.executable, "-m", "pytest", "-q"], "sys.executable -m pytest"


def _run_cap03_systems_tests(
    repo_path: Path, index: RepoFileIndex
) -> tuple[bool, dict[str, Any]]:
    is_go = index.exists("go.mod")
    is_rust = index.exists("Cargo.toml")

    if is_go:
        go_bin = shutil.which("go")
        if not go_bin:
            return False, {
                "id": "systems-test-suite",
                "category": "tests",
                "passed": False,
                "skipped": True,
                "essential": True,
                "detail": "Skipped 'go test -race ./...' because 'go' was not found on PATH.",
            }
        proc = subprocess.run(
            [go_bin, "test", "-race", "./..."],
            cwd=str(repo_path),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=180,
            check=False,
        )
        ok = proc.returncode == 0
        tail = (proc.stdout + "\n" + proc.stderr).strip().splitlines()[-3:]
        summary = " | ".join(line.strip() for line in tail if line.strip())
        return ok, {
            "id": "systems-test-suite",
            "category": "tests",
            "passed": ok,
            "skipped": False,
            "essential": True,
            "detail": summary or f"go test -race ./... exited with code {proc.returncode}.",
        }

    if is_rust:
        cargo_bin = shutil.which("cargo")
        if not cargo_bin:
            return False, {
                "id": "systems-test-suite",
                "category": "tests",
                "passed": False,
                "skipped": True,
                "essential": True,
                "detail": "Skipped 'cargo test' because 'cargo' was not found on PATH.",
            }
        proc = subprocess.run(
            [cargo_bin, "test"],
            cwd=str(repo_path),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=180,
            check=False,
        )
        ok = proc.returncode == 0
        tail = (proc.stdout + "\n" + proc.stderr).strip().splitlines()[-3:]
        summary = " | ".join(line.strip() for line in tail if line.strip())
        return ok, {
            "id": "systems-test-suite",
            "category": "tests",
            "passed": ok,
            "skipped": False,
            "essential": True,
            "detail": summary or f"cargo test exited with code {proc.returncode}.",
        }

    return False, {
        "id": "systems-test-suite",
        "category": "tests",
        "passed": False,
        "skipped": False,
        "essential": True,
        "detail": "Expected go.mod or Cargo.toml in cap-03 repository.",
    }


def _run_pytest_check(
    capstone_id: str,
    repo_path: Path,
    index: RepoFileIndex,
    is_bare: bool,
    all_files: list[str],
    skip_pytest: bool,
) -> tuple[bool, dict[str, Any]]:
    check_id = "systems-test-suite" if capstone_id == "cap-03" else "pytest-suite"
    if skip_pytest:
        return False, {
            "id": check_id,
            "category": "tests",
            "passed": False,
            "skipped": True,
            "essential": True,
            "detail": "Skipped via --skip-pytest (essential test suite skipped).",
        }
    if is_bare:
        return False, {
            "id": check_id,
            "category": "tests",
            "passed": False,
            "skipped": False,
            "essential": True,
            "detail": (
                "Cannot execute test suite on a bare git repository; point --repo to a "
                "working-tree checkout (e.g. workspace-you)."
            ),
        }
    if capstone_id == "cap-03":
        return _run_cap03_systems_tests(repo_path, index)

    py_tests = [
        p
        for p in all_files
        if (p.startswith("tests/") or Path(p).name.startswith("test_")) and p.endswith(".py")
    ]
    if not py_tests:
        return False, {
            "id": "pytest-suite",
            "category": "tests",
            "passed": False,
            "skipped": False,
            "essential": True,
            "detail": "No Python pytest files found under tests/.",
        }

    cmd, runner_label = _select_pytest_command(repo_path)
    run_env = os.environ.copy()
    run_env["PYTHONDONTWRITEBYTECODE"] = "1"
    existing_pp = run_env.get("PYTHONPATH", "")
    run_env["PYTHONPATH"] = (
        f"{repo_path}{os.pathsep}{existing_pp}" if existing_pp else str(repo_path)
    )
    proc = subprocess.run(
        [*cmd, "-p", "no:cacheprovider"],
        cwd=str(repo_path),
        env=run_env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=120,
        check=False,
    )
    ok = proc.returncode == 0
    tail = (proc.stdout + "\n" + proc.stderr).strip().splitlines()[-3:]
    summary = " | ".join(line.strip() for line in tail if line.strip())
    return ok, {
        "id": "pytest-suite",
        "category": "tests",
        "passed": ok,
        "skipped": False,
        "essential": True,
        "detail": f"[{runner_label}] {summary}" if summary else f"[{runner_label}] exited {proc.returncode}.",
    }


# Explicit 100% coverage mapping for every criterion across cap-00..cap-07:
# criterion_id -> (automated_checks, reviewer_required, essential)
_RUBRIC_COVERAGE_MAP: dict[str, dict[str, tuple[tuple[str, ...], bool, bool]]] = {
    "cap-00": {
        "hex-architecture": (("hex-src-and-tests", "conformance.cap00-replay-stable-ids"), True, True),
        "validator-correctness": (
            ("conformance.cap00-exact-money-and-quarantine", "conformance.cap00-replay-stable-ids"),
            False,
            True,
        ),
        "pytest-coverage": (("pytest-suite", "learner-tests-non-trivial"), False, True),
        "git-bisect-proof": (("bisect-report-present", "bisect-shas-valid"), True, True),
        "git-hygiene-audit": (("git_audit",), False, True),
    },
    "cap-01": {
        "medallion-lazy-pipeline": (
            ("lakehouse-src-and-tests", "conformance.cap01-idempotent-replay"),
            True,
            True,
        ),
        "scd2-idempotency": (
            ("conformance.cap01-idempotent-replay", "conformance.cap01-scd2-multichange-and-backfill"),
            False,
            True,
        ),
        "dq-assertions-tests": (
            (
                "pytest-suite",
                "learner-tests-non-trivial",
                "conformance.cap01-idempotent-replay",
                "conformance.cap01-scd2-multichange-and-backfill",
            ),
            False,
            True,
        ),
        "storage-sql-diagnostics": (("execution-plans-present",), True, False),
        "git-hygiene-audit": (("git_audit",), False, True),
    },
    "cap-02": {
        "idempotent-sharded-engine": (
            ("stream-modules-and-tests", "conformance.cap02-ooo-stale-late-poison"),
            True,
            True,
        ),
        "poison-pill-dlq-tests": (
            (
                "pytest-suite",
                "learner-tests-non-trivial",
                "conformance.cap02-ooo-stale-late-poison",
                "conformance.cap02-poison-isolation-and-recovery",
            ),
            False,
            True,
        ),
        "three-way-rebase-conflict": ((), True, False),
        "teammate-pr-bug-review": (("pr-board-present",), True, False),
        "git-hygiene-audit": (("git_audit", "multi-author-history"), False, True),
    },
    "cap-03": {
        "core-concurrency-memory": (
            (
                "go-or-rust-project",
                "conformance.cap03-bounded-deterministic",
                "conformance.cap03-error-propagation-cleanup",
            ),
            True,
            True,
        ),
        "cancellation-error-handling": (
            ("conformance.cap03-cancellation-cleanup", "conformance.cap03-error-propagation-cleanup"),
            True,
            True,
        ),
        "automated-tests-race-safety": (
            ("systems-test-suite", "learner-tests-non-trivial", "conformance.cap03-bounded-deterministic"),
            False,
            True,
        ),
        "benchmark-architecture-doc": (("benchmark-doc-present",), True, False),
        "git-hygiene-audit": (("git_audit",), False, True),
    },
    "cap-04": {
        "pit-leakage-pipeline": (
            ("mlops-src-and-tests", "conformance.cap04-pit-coldstart-embargo-onnx"),
            True,
            True,
        ),
        "gbdt-reproducibility-onnx": (
            ("conformance.cap04-pit-coldstart-embargo-onnx",),
            True,
            True,
        ),
        "imbalanced-eval-calibration": ((), True, False),
        "lineage-mlflow-vertex": (("lineage-manifest-valid",), True, False),
        "git-hygiene-testing": (("git_audit", "pytest-suite", "learner-tests-non-trivial"), False, True),
    },
    "cap-05": {
        "serving-api-container": (
            (
                "dockerfile-non-root",
                "dockerignore-present",
                "conformance.cap05-readiness-backpressure-drift",
            ),
            True,
            True,
        ),
        "k8s-manifests-cloudrun": (
            (
                "k8s-deployment-valid",
                "k8s-hpa-present",
                "cloudrun-minscale-zero",
                "iam-zero-static-keys-or-owner",
            ),
            True,
            True,
        ),
        "incident-revert-hotfix": (("git-require-revert",), True, True),
        "observability-postmortem": (
            ("postmortem-present", "conformance.cap05-readiness-backpressure-drift"),
            True,
            False,
        ),
        "team-git-audit-collab": (
            ("git_audit", "multi-author-history", "pr-board-present", "pytest-suite", "learner-tests-non-trivial"),
            True,
            True,
        ),
    },
    "cap-06": {
        "hybrid-retrieval-rrf": (
            ("pgvector-sql-present", "rag-src-and-tests", "conformance.cap06-mrl-retries-and-regression-fail"),
            True,
            True,
        ),
        "structured-output-guardrails": (
            ("conformance.cap06-mrl-retries-and-regression-fail",),
            True,
            True,
        ),
        "golden-eval-ci-gate": (
            (
                "golden-dataset-min20",
                "conformance.cap06-mrl-retries-and-regression-fail",
                "conformance.cap06-eval-gate-pass-no-regression",
            ),
            True,
            True,
        ),
        "offline-tests-determinism": (
            (
                "pytest-suite",
                "learner-tests-non-trivial",
                "conformance.cap06-mrl-retries-and-regression-fail",
                "conformance.cap06-eval-gate-pass-no-regression",
            ),
            False,
            True,
        ),
        "cloud-adapter-and-docs": (("readme-present",), True, False),
        "git-workflow-hygiene": (("git_audit",), False, True),
    },
    "cap-07": {
        "end-to-end-platform-pipeline": (
            (
                "pgvector-sql-present",
                "pytest-suite",
                "learner-tests-non-trivial",
                "conformance.cap07-e2e-degraded-and-capacity",
            ),
            True,
            True,
        ),
        "capacity-sheet-and-staff-adr": (
            (
                "capacity-sheet-present",
                "staff-adr-present",
                "conformance.cap07-e2e-degraded-and-capacity",
            ),
            True,
            True,
        ),
        "deploy-manifests-and-finops": (
            (
                "k8s-deployment-valid",
                "cloudrun-minscale-zero",
                "k8s-hpa-present",
                "conformance.cap07-e2e-degraded-and-capacity",
            ),
            True,
            True,
        ),
        "security-iam-pii-eval-gate": (
            ("iam-zero-static-keys-or-owner", "github-workflow-present"),
            True,
            True,
        ),
        "multi-agent-collab-and-remediation": (("pr-board-present",), True, False),
        "git-tech-lead-hygiene": (("git_audit", "multi-author-history"), False, True),
    },
}


def _evaluate_rubric_coverage(
    capstone_id: str,
    criteria: list[dict[str, Any]],
    checks: list[dict[str, Any]],
    git_audit_passed: bool,
) -> tuple[list[dict[str, Any]], int]:
    coverage_spec = _RUBRIC_COVERAGE_MAP.get(capstone_id)
    if coverage_spec is None:
        raise ValueError(f"Missing rubric coverage map for {capstone_id}.")
    checks_by_id = {c["id"]: c for c in checks}
    coverage: list[dict[str, Any]] = []
    total_achievable = 0

    for item in criteria:
        cid = str(item["id"])
        c_max = int(item["maxScore"])
        if cid not in coverage_spec:
            raise ValueError(f"Unmapped rubric criterion '{cid}' in {capstone_id}.")
        auto_checks, reviewer_required, essential = coverage_spec[cid]
        if not auto_checks and not reviewer_required:
            raise ValueError(
                f"Criterion '{cid}' in {capstone_id} has neither automated_checks nor reviewer_required."
            )
        if not auto_checks:
            auto_passed = True
        else:
            auto_passed = True
            for chk_id in auto_checks:
                if chk_id == "git_audit":
                    if not git_audit_passed:
                        auto_passed = False
                        break
                else:
                    chk = checks_by_id.get(chk_id)
                    if chk is None or not chk.get("passed") or chk.get("skipped"):
                        auto_passed = False
                        break
        achievable = c_max if auto_passed else 0
        total_achievable += achievable
        coverage.append(
            {
                "criterion_id": cid,
                "max_score": c_max,
                "automated_checks": list(auto_checks),
                "automated_passed": auto_passed,
                "reviewer_required": reviewer_required,
                "essential": essential,
                "max_achievable_score": achievable,
            }
        )
    return coverage, total_achievable


def _build_provisional_grade_skeleton(
    capstone_id: str,
    mode: str,
    max_score: int,
    criteria: list[dict[str, Any]],
    rubric_coverage: list[dict[str, Any]],
    max_achievable: int,
    git_report: dict[str, Any],
    git_audit_passed: bool,
    git_audit_digest: str,
    submission_digest: str,
    verification_run_id: str,
    conformance_passed: bool,
    checks: list[dict[str, Any]],
    failed_checks: list[str],
    verified_passed: bool,
) -> dict[str, Any]:
    cov_by_id = {entry["criterion_id"]: entry for entry in rubric_coverage}
    rubric_scores: list[dict[str, Any]] = []
    for item in criteria:
        cid = str(item["id"])
        label = str(item["label"])
        c_max = int(item["maxScore"])
        cov = cov_by_id[cid]
        achievable = int(cov["max_achievable_score"])
        if not cov["automated_passed"]:
            reason = (
                "Automated check(s) failed or skipped: "
                + ", ".join(cov["automated_checks"])
                + "."
            )
        elif cov["reviewer_required"]:
            reason = (
                f"Provisional ceiling {achievable}/{c_max}; requires offline human or AI rubric review."
            )
        else:
            reason = (
                f"Automated checks passed (ceiling {achievable}/{c_max}); provisional until review finalization."
            )
        rubric_scores.append(
            {
                "criterionId": cid,
                "label": label,
                "score": achievable,
                "maxScore": c_max,
                "passed": False,
                "notes": reason,
            }
        )

    git_notes = [
        f"audit_passed={git_audit_passed}",
        f"audit_digest={git_audit_digest}",
    ]
    if git_report.get("valid_repo"):
        hist = git_report["history"]
        tags = git_report["tags"]
        git_notes.append(
            f"conventional_rate={hist['conventional_commit_rate']}, "
            f"direct_main={hist['direct_main_commits']}, "
            f"real_reverts={hist['real_revert_commits']}, "
            f"annotated_tags={tags['annotated_tag_count']}"
        )

    return {
        "capstoneId": capstone_id,
        "mode": mode,
        "graderAgent": "Beelzebub Deterministic Pre-Verifier",
        "graderType": "automated-precheck",
        "reviewStatus": "pending-review",
        "status": "provisional",
        "provisional": True,
        "rubricVersion": RUBRIC_VERSION,
        "verificationRunId": verification_run_id,
        "gitAuditDigest": git_audit_digest,
        "submissionDigest": submission_digest,
        "maxAchievableScore": max_achievable,
        "conformancePassed": conformance_passed,
        "totalScore": max_achievable,
        "maxScore": max_score,
        "passed": False,
        "summary": (
            "Provisional automated pre-check passed; pair with a reviewed GRADE_REPORT.json to award credit."
            if verified_passed
            else f"Provisional automated pre-check failed ({len(failed_checks)} failed check(s))."
        ),
        "rubricScores": rubric_scores,
        "gitHygieneNotes": git_notes,
        "revisionRequests": [
            f"{c['id']}: {c['detail']}" for c in checks if not c["passed"] and not c.get("skipped")
        ],
        "gradedAt": 0,
    }


def _run_conformance_checks(
    capstone_id: str,
    repo_path: Path,
    *,
    is_bare: bool,
    skip_conformance: bool,
    timeout_s: float,
) -> tuple[bool, list[dict[str, Any]]]:
    fixture = load_fixture(capstone_id)
    if skip_conformance:
        skipped_checks: list[dict[str, Any]] = [
            {
                "id": "conformance-adapter",
                "category": "conformance",
                "passed": False,
                "skipped": True,
                "essential": True,
                "detail": "Skipped via --skip-conformance.",
            }
        ]
        for case in fixture["cases"]:
            skipped_checks.append(
                {
                    "id": f"conformance.{case['case_id']}",
                    "category": "conformance",
                    "passed": False,
                    "skipped": True,
                    "essential": bool(case.get("essential", True)),
                    "detail": "Skipped via --skip-conformance.",
                }
            )
        return False, skipped_checks

    if is_bare:
        bare_msg = (
            "Cannot execute conformance adapter on a bare git repository; point --repo to a "
            "working-tree checkout (e.g. workspace-you)."
        )
        bare_checks: list[dict[str, Any]] = [
            {
                "id": "conformance-adapter",
                "category": "conformance",
                "passed": False,
                "skipped": False,
                "essential": True,
                "detail": bare_msg,
            }
        ]
        for case in fixture["cases"]:
            bare_checks.append(
                {
                    "id": f"conformance.{case['case_id']}",
                    "category": "conformance",
                    "passed": False,
                    "skipped": False,
                    "essential": bool(case.get("essential", True)),
                    "detail": bare_msg,
                }
            )
        return False, bare_checks

    conf_report = run_conformance(capstone_id, repo_path, timeout_s=timeout_s)
    adapter_info = conf_report["adapter"]
    checks: list[dict[str, Any]] = [
        {
            "id": "conformance-adapter",
            "category": "conformance",
            "passed": bool(adapter_info["ok"]),
            "skipped": False,
            "essential": True,
            "detail": (
                f"Resolved learner adapter via {adapter_info['source']} ({' '.join(adapter_info['command'])})."
                if adapter_info["ok"]
                else str(adapter_info.get("error") or "Missing or invalid learner adapter.")
            ),
        }
    ]
    for case in conf_report["cases"]:
        diags = case.get("diagnostics") or []
        checks.append(
            {
                "id": f"conformance.{case['case_id']}",
                "category": "conformance",
                "passed": bool(case["passed"]),
                "skipped": False,
                "essential": bool(case.get("essential", True)),
                "detail": (
                    f"Passed conformance case {case['case_id']}."
                    if case["passed"]
                    else "; ".join(diags)
                ),
            }
        )
    return bool(conf_report["passed"]), checks


def verify_capstone(
    capstone_id: str,
    repo_path: Path,
    *,
    mode: str | None = None,
    skip_pytest: bool = False,
    skip_conformance: bool = False,
    conformance_timeout_s: float = DEFAULT_TIMEOUT_S,
) -> dict[str, Any]:
    if capstone_id not in CAPSTONE_POLICIES:
        raise ValueError(
            f"Unknown capstone '{capstone_id}'. Expected one of: {', '.join(sorted(CAPSTONE_POLICIES))}"
        )

    policy = CAPSTONE_POLICIES[capstone_id]
    resolved_mode = mode if mode is not None else str(policy["mode"])
    if resolved_mode not in VALID_VERIFY_MODES:
        raise ValueError(
            f"Invalid mode '{resolved_mode}'. Expected one of: {', '.join(VALID_VERIFY_MODES)}"
        )

    passing_score, max_score, criteria = _load_rubric(capstone_id)
    resolved_repo = repo_path.resolve()

    git_report = git_audit.audit_repository(
        resolved_repo,
        require_tag=bool(policy["require_tag"]),
        require_revert=bool(policy["require_revert"]),
        max_direct_main=int(policy["max_direct_main"]),
        min_conventional_rate=float(policy["min_conventional_rate"]),
    )
    if not git_report.get("valid_repo"):
        raise FileNotFoundError(git_report.get("error") or f"Invalid repository: {resolved_repo}")

    is_bare = bool(git_report["head"]["is_bare"])
    dirty_working_tree, dirty_entries = _inspect_working_tree_dirty(resolved_repo, is_bare)

    index = RepoFileIndex(resolved_repo, is_bare)
    all_files = index.list_files()
    submission_digest = _compute_submission_digest(index, all_files)

    checks: list[dict[str, Any]] = []
    adjusted_policy_checks: list[dict[str, Any]] = []
    for pcheck in git_report.get("policy_checks", []):
        name = str(pcheck["name"])
        passed = bool(pcheck["passed"])
        detail = str(pcheck["detail"])
        if name == "working-tree-clean":
            passed = not dirty_working_tree
            detail = (
                "Working tree is clean (excluding untracked generated reports)."
                if passed
                else f"Working tree has {len(dirty_entries)} dirty/untracked path(s)."
            )
        adjusted_policy_checks.append({"name": name, "passed": passed, "detail": detail})
        checks.append(
            {
                "id": f"git-{name}",
                "category": "git",
                "passed": passed,
                "skipped": False,
                "essential": True,
                "detail": detail,
            }
        )

    git_audit_passed = all(c["passed"] for c in adjusted_policy_checks)
    raw_wt_clean = bool(git_report["working_tree"]["clean"])
    if git_report["working_tree"].get("checked") and raw_wt_clean != (not dirty_working_tree):
        hist = git_report["history"]
        tags = git_report["tags"]
        digest_payload = {
            "head_sha": git_report["head"]["sha"],
            "audit_passed": git_audit_passed,
            "conventional_commit_rate": hist["conventional_commit_rate"],
            "real_revert_commits": hist["real_revert_commits"],
            "main_real_revert_commits": hist["main_real_revert_commits"],
            "direct_main_commits": hist["direct_main_commits"],
            "hygiene_clean": bool(git_report["hygiene"]["clean"]),
            "working_tree_clean": not dirty_working_tree,
            "annotated_tag_count": tags["annotated_tag_count"],
        }
        git_audit_digest = hashlib.sha256(
            json.dumps(digest_payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
        ).hexdigest()
    else:
        git_audit_digest = str(git_report.get("audit_digest") or "")

    checks.extend(
        _run_capstone_specific_checks(capstone_id, resolved_repo, index, all_files, git_report)
    )

    non_trivial_check = _check_learner_tests_non_trivial(capstone_id, index, all_files)
    checks.append(non_trivial_check)

    suite_passed, test_check = _run_pytest_check(
        capstone_id, resolved_repo, index, is_bare, all_files, skip_pytest
    )
    checks.append(test_check)
    tests_passed = bool(suite_passed and non_trivial_check["passed"])

    conformance_passed, conf_checks = _run_conformance_checks(
        capstone_id,
        resolved_repo,
        is_bare=is_bare,
        skip_conformance=skip_conformance,
        timeout_s=conformance_timeout_s,
    )
    checks.extend(conf_checks)

    failed_checks = [c["id"] for c in checks if not c["passed"] and not c.get("skipped")]
    essential_checks_skipped = any(
        bool(c.get("essential", False)) and bool(c.get("skipped", False)) for c in checks
    )

    rubric_coverage, max_achievable = _evaluate_rubric_coverage(
        capstone_id, criteria, checks, git_audit_passed
    )
    essential_criterion_failed = any(
        entry["essential"] and entry["automated_checks"] and not entry["automated_passed"]
        for entry in rubric_coverage
    )

    verified_passed = (
        conformance_passed
        and git_audit_passed
        and tests_passed
        and (not dirty_working_tree)
        and (not essential_checks_skipped)
        and (not essential_criterion_failed)
        and (len(failed_checks) == 0)
    )

    run_seed = json.dumps(
        {
            "schema_version": VERIFY_REPORT_SCHEMA,
            "rubric_version": RUBRIC_VERSION,
            "capstone_id": capstone_id,
            "mode": resolved_mode,
            "git_audit_digest": git_audit_digest,
            "submission_digest": submission_digest,
        },
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")
    verification_run_id = f"vrun-{capstone_id}-{hashlib.sha256(run_seed).hexdigest()[:24]}"
    verified_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    skeleton = _build_provisional_grade_skeleton(
        capstone_id=capstone_id,
        mode=resolved_mode,
        max_score=max_score,
        criteria=criteria,
        rubric_coverage=rubric_coverage,
        max_achievable=max_achievable,
        git_report=git_report,
        git_audit_passed=git_audit_passed,
        git_audit_digest=git_audit_digest,
        submission_digest=submission_digest,
        verification_run_id=verification_run_id,
        conformance_passed=conformance_passed,
        checks=checks,
        failed_checks=failed_checks,
        verified_passed=verified_passed,
    )

    return {
        "schema_version": VERIFY_REPORT_SCHEMA,
        "rubric_version": RUBRIC_VERSION,
        "capstone_id": capstone_id,
        "mode": resolved_mode,
        "verification_run_id": verification_run_id,
        "verified_passed": verified_passed,
        "conformance_passed": conformance_passed,
        "essential_checks_skipped": essential_checks_skipped,
        "dirty_working_tree": dirty_working_tree,
        "passing_score": passing_score,
        "max_score": max_score,
        "max_achievable_score": max_achievable,
        "git_audit_passed": git_audit_passed,
        "git_audit_digest": git_audit_digest,
        "submission_digest": submission_digest,
        "tests_passed": tests_passed,
        "checks": checks,
        "failed_checks": failed_checks,
        "rubric_coverage": rubric_coverage,
        "verified_at": verified_at,
        "suggested_grade_skeleton": skeleton,
    }


def _format_human(report: dict[str, Any]) -> str:
    lines = [
        f"Beelzebub Capstone Verifier v2: {report['capstone_id']} ({report['mode']})",
        f"Schema / Rubric     : {report['schema_version']} / {report['rubric_version']}",
        f"Run ID              : {report['verification_run_id']}",
        f"Verified Passed     : {'PASS' if report['verified_passed'] else 'FAIL'}",
        f"Conformance Passed  : {'yes' if report['conformance_passed'] else 'no'}",
        f"Essential Skipped   : {'yes' if report['essential_checks_skipped'] else 'no'}",
        f"Dirty Working Tree  : {'yes' if report['dirty_working_tree'] else 'no'}",
        f"Passing Score Gate  : {report['passing_score']} / {report['max_score']}",
        f"Max Achievable      : {report['max_achievable_score']} / {report['max_score']}",
        f"Git Audit Passed    : {'yes' if report['git_audit_passed'] else 'no'}",
        f"Git Audit Digest    : {report['git_audit_digest']}",
        f"Submission Digest   : {report['submission_digest']}",
        f"Tests Passed        : {'yes' if report['tests_passed'] else 'no'}",
        "",
        "Checks:",
    ]
    for check in report["checks"]:
        tag = "SKIP" if check.get("skipped") else ("PASS" if check["passed"] else "FAIL")
        lines.append(f"  [{tag}] {check['id']}: {check['detail']}")
    return "\n".join(lines)


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Deterministic offline verifier v2 for Beelzebub capstones (cap-00 .. cap-07)."
    )
    parser.add_argument("--capstone", required=True, help="Capstone ID (e.g., cap-00 .. cap-07)")
    parser.add_argument("--repo", required=True, help="Path to target capstone Git repository")
    parser.add_argument(
        "--mode",
        choices=VALID_VERIFY_MODES,
        default=None,
        help="Optional mode override (default: capstone policy mode)",
    )
    parser.add_argument("--json", action="store_true", help="Emit strict JSON output")
    parser.add_argument("--out", help="Optional path to write JSON report")
    parser.add_argument(
        "--skip-pytest",
        action="store_true",
        help="Skip running learner tests (marks essential_checks_skipped=true)",
    )
    parser.add_argument(
        "--skip-conformance",
        action="store_true",
        help="Skip instructor conformance adapter checks (marks essential_checks_skipped=true)",
    )
    parser.add_argument(
        "--conformance-timeout",
        type=float,
        default=DEFAULT_TIMEOUT_S,
        help="Per-case timeout seconds for learner conformance adapter",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)

    try:
        report = verify_capstone(
            args.capstone,
            Path(args.repo),
            mode=args.mode,
            skip_pytest=args.skip_pytest,
            skip_conformance=args.skip_conformance,
            conformance_timeout_s=args.conformance_timeout,
        )
    except (ValueError, FileNotFoundError, json.JSONDecodeError) as exc:
        err_payload = {"error": str(exc), "capstone_id": args.capstone, "verified_passed": False}
        if args.json:
            print(json.dumps(err_payload, indent=2))
        else:
            print(f"[ERROR] {exc}", file=sys.stderr)
        return 1

    rendered_json = json.dumps(report, indent=2)
    if args.out:
        Path(args.out).write_text(rendered_json + "\n", encoding="utf-8")

    if args.json:
        print(rendered_json)
    else:
        print(_format_human(report))

    return 0 if report["verified_passed"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
