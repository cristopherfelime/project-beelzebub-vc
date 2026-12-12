#!/usr/bin/env python3
"""Offline polyglot kata runner replacing a hard `make` dependency."""

from __future__ import annotations

import argparse
import ast
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import random
import re
import shutil
import subprocess
import sys
import tempfile
from typing import Any

EXERCISES_DIR = Path(__file__).resolve().parent
VENV_PYTHON = EXERCISES_DIR / "python" / ".venv" / "bin" / "python"
VENV_PYTEST = EXERCISES_DIR / "python" / ".venv" / "bin" / "pytest"

REPORT_SCHEMA_VERSION = "beelzebub.practice_report.v1"
FIXTURE_VERSION = "2026.12.v1"

PACK_REGISTRY: dict[str, dict[str, Any]] = {
    "python": {
        "starter_dir": "python/starter",
        "practice_dir": "python/.practice",
        "solution_dir": "python/solutions",
        "runner": "pytest",
        "pytest_path": "python",
        "practice_sentinels": ["python/.practice/katas.py"],
        "optional": False,
    },
    "sql-de": {
        "starter_dir": "sql-de/starter",
        "practice_dir": "sql-de/.practice",
        "solution_dir": "sql-de/solutions",
        "runner": "pytest",
        "pytest_path": "sql-de",
        "practice_sentinels": [
            "sql-de/.practice/queries.py",
            "sql-de/.practice/pyspark_katas.py",
        ],
        "optional": False,
    },
    "dsa": {
        "starter_dir": "dsa/starter",
        "practice_dir": "dsa/.practice",
        "solution_dir": "dsa/solutions",
        "runner": "pytest",
        "pytest_path": "dsa",
        "practice_sentinels": ["dsa/.practice/problems.py"],
        "optional": False,
    },
    "iac": {
        "starter_dir": "iac/starter",
        "fallback_files": [
            "iac/main.tf",
            "iac/variables.tf",
            "iac/outputs.tf",
            "iac/modules/cloud_run_wif/main.tf",
            "iac/ci-deploy-template.yml",
        ],
        "practice_dir": "iac/.practice",
        "solution_dir": "iac",
        "runner": "pytest",
        "pytest_path": "iac",
        "practice_sentinels": [
            "iac/.practice/main.tf",
            "iac/.practice/ci-deploy-template.yml",
        ],
        "optional": False,
    },
    "go": {
        "starter_dir": "go/starter",
        "practice_dir": "go/.practice",
        "solution_dir": "go/solutions",
        "runner": "go",
        "cwd": "go",
        "overlay_subdir": "",
        "practice_sentinels": [
            "go/.practice/pool.go",
            "go/.practice/http_server.go",
        ],
        "optional": True,
    },
    "rust": {
        "starter_dir": "rust/starter",
        "practice_dir": "rust/.practice",
        "solution_dir": "rust/solutions",
        "runner": "cargo",
        "cwd": "rust",
        "overlay_subdir": "src",
        "practice_sentinels": [
            "rust/.practice/lib.rs",
            "rust/.practice/traits_and_async.rs",
        ],
        "optional": True,
    },
    "scala": {
        "starter_dir": "scala/starter",
        "practice_dir": "scala/.practice",
        "solution_dir": "scala/solutions",
        "runner": "sbt",
        "cwd": "scala",
        "overlay_subdir": "src/main/scala",
        "practice_sentinels": ["scala/.practice/Exercises.scala"],
        "optional": True,
    },
    "genai": {
        "starter_dir": "genai/starter",
        "practice_dir": "genai/.practice",
        "solution_dir": "genai/solutions",
        "runner": "pytest",
        "pytest_path": "genai",
        "practice_sentinels": ["genai/.practice/katas.py"],
        "optional": False,
    },
    "data-platform": {
        "starter_dir": "data-platform/starter",
        "practice_dir": "data-platform/.practice",
        "solution_dir": "data-platform/solutions",
        "runner": "pytest",
        "pytest_path": "data-platform",
        "practice_sentinels": ["data-platform/.practice/katas.py"],
        "optional": False,
    },
    "privacy": {
        "starter_dir": "privacy/starter",
        "practice_dir": "privacy/.practice",
        "solution_dir": "privacy/solutions",
        "runner": "pytest",
        "pytest_path": "privacy",
        "practice_sentinels": ["privacy/.practice/katas.py"],
        "optional": False,
    },
    "polars-duckdb": {
        "starter_dir": "sql-de/polars_duckdb/starter",
        "practice_dir": "sql-de/polars_duckdb/.practice",
        "solution_dir": "sql-de/polars_duckdb/solutions",
        "runner": "pytest",
        "pytest_path": "sql-de/polars_duckdb",
        "practice_sentinels": ["sql-de/polars_duckdb/.practice/katas.py"],
        "optional": False,
        "covered_by": "sql-de",
    },
    "dbt-duckdb": {
        "starter_dir": "sql-de/dbt_mini_project/starter",
        "practice_dir": "sql-de/dbt_mini_project/.practice",
        "solution_dir": "sql-de/dbt_mini_project/models",
        "runner": "pytest",
        "pytest_path": "sql-de/dbt_mini_project",
        "practice_sentinels": [
            "sql-de/dbt_mini_project/.practice/models/staging/stg_orders.sql",
            "sql-de/dbt_mini_project/.practice/models/marts/fct_orders.sql",
            "sql-de/dbt_mini_project/.practice/snapshots/dim_merchant_snapshot.sql",
            "sql-de/dbt_mini_project/.practice/tests/assert_single_current_scd2.sql",
        ],
        "optional": False,
        "covered_by": "sql-de",
    },
    "analytics": {
        "starter_dir": "analytics/starter",
        "practice_dir": "analytics/.practice",
        "solution_dir": "analytics/solutions",
        "runner": "pytest",
        "pytest_path": "analytics",
        "practice_sentinels": ["analytics/.practice/reconcile.py"],
        "optional": False,
    },
    "math": {
        "starter_dir": "math/starter",
        "practice_dir": "math/.practice",
        "solution_dir": "math/solutions",
        "runner": "pytest",
        "pytest_path": "math",
        "practice_sentinels": ["math/.practice/math_foundations.py"],
        "optional": False,
    },
}

_REQUIRED_PY_PACKAGES = ("duckdb", "polars", "pydantic", "pytest")

_WSL_INSTALL_TIPS: dict[str, str] = {
    "python3": "sudo apt-get update && sudo apt-get install -y python3 python3-venv",
    "uv": "curl -LsSf https://astral.sh/uv/install.sh | sh",
    ".venv": "cd exercises/python && uv sync",
    "duckdb": "cd exercises/python && uv sync",
    "polars": "cd exercises/python && uv sync",
    "pydantic": "cd exercises/python && uv sync",
    "pytest": "cd exercises/python && uv sync",
    "node": "curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs",
    "go": "sudo apt-get update && sudo apt-get install -y golang-go",
    "cargo": "curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh",
    "sbt": "sudo apt-get update && sudo apt-get install -y default-jdk && echo 'deb https://repo.scala-sbt.org/scalasbt/debian all main' | sudo tee /etc/apt/sources.list.d/sbt.list && sudo apt-get update && sudo apt-get install -y sbt",
    "tofu": "curl -fsSL https://get.opentofu.org/install-opentofu.sh | sh -s -- --install-method deb",
    "docker": "Enable Docker Desktop WSL2 integration or run: sudo apt-get install -y docker.io docker-compose-plugin",
}

_IGNORE_DIGEST_PARTS = frozenset(
    {"__pycache__", ".pytest_cache", ".git", "target", ".venv", "node_modules"}
)


def _resolve_pytest_cmd() -> list[str]:
    if VENV_PYTEST.is_file():
        return [str(VENV_PYTEST)]
    if VENV_PYTHON.is_file():
        return [str(VENV_PYTHON), "-m", "pytest"]
    return [sys.executable, "-m", "pytest"]


def _atomic_write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=".report-", suffix=".tmp", dir=str(path.parent))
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


def _compute_tree_digest(paths: list[Path], base_dir: Path) -> str:
    hasher = hashlib.sha256()
    seen: set[Path] = set()
    files: list[Path] = []
    for root in paths:
        if root.is_file():
            resolved = root.resolve()
            if resolved not in seen:
                seen.add(resolved)
                files.append(root)
        elif root.is_dir():
            for child in sorted(root.rglob("*")):
                if not child.is_file():
                    continue
                if any(part in _IGNORE_DIGEST_PARTS for part in child.parts):
                    continue
                if child.suffix in {".pyc", ".pyo"}:
                    continue
                resolved = child.resolve()
                if resolved not in seen:
                    seen.add(resolved)
                    files.append(child)
    files.sort(key=lambda p: p.relative_to(base_dir).as_posix() if p.is_relative_to(base_dir) else p.name)
    for file_path in files:
        rel = file_path.relative_to(base_dir).as_posix() if file_path.is_relative_to(base_dir) else file_path.name
        hasher.update(rel.encode("utf-8"))
        hasher.update(b"\0")
        hasher.update(file_path.read_bytes())
        hasher.update(b"\0")
    return f"sha256:{hasher.hexdigest()}"


def _pack_digest_roots(pack: str, target: str) -> list[Path]:
    meta = PACK_REGISTRY[pack]
    roots: list[Path] = []
    if target == "practice":
        roots.append(EXERCISES_DIR / str(meta["practice_dir"]))
        for sub_name, sub_meta in PACK_REGISTRY.items():
            if sub_meta.get("covered_by") == pack:
                roots.append(EXERCISES_DIR / str(sub_meta["practice_dir"]))
    else:
        sol_dir = meta.get("solution_dir")
        if sol_dir:
            roots.append(EXERCISES_DIR / str(sol_dir))
        if pack == "sql-de":
            roots.append(EXERCISES_DIR / "sql-de" / "pyspark_katas.py")
            roots.append(EXERCISES_DIR / "sql-de" / "polars_duckdb" / "solutions")
            roots.append(EXERCISES_DIR / "sql-de" / "dbt_mini_project" / "models")
            roots.append(EXERCISES_DIR / "sql-de" / "dbt_mini_project" / "snapshots")
            roots.append(EXERCISES_DIR / "sql-de" / "dbt_mini_project" / "tests")
        elif pack == "iac":
            roots = [
                p
                for p in sorted((EXERCISES_DIR / "iac").rglob("*"))
                if p.is_file()
                and p.suffix in {".tf", ".yml"}
                and "starter" not in p.parts
                and ".practice" not in p.parts
            ]
    return roots


def _parse_pytest_checks_run(output: str) -> int:
    total = 0
    for keyword in ("passed", "failed", "error", "errors", "xfailed", "xpassed"):
        for m in re.finditer(rf"(\d+)\s+{keyword}\b", output):
            total += int(m.group(1))
    return total


def _parse_compiled_checks_run(tool: str, output: str) -> int:
    if tool == "go":
        return len(re.findall(r"^---\s+(?:PASS|FAIL):", output, flags=re.MULTILINE))
    if tool == "cargo":
        total = 0
        for m in re.finditer(r"(\d+)\s+passed;\s+(\d+)\s+failed;", output):
            total += int(m.group(1)) + int(m.group(2))
        return total
    if tool == "sbt":
        m = re.search(r"Total number of tests run:\s*(\d+)", output)
        if m:
            return int(m.group(1))
        return len(re.findall(r"^\s*-\s+", output, flags=re.MULTILINE))
    return 0


def _probe_python_packages(py_bin: Path) -> dict[str, bool]:
    probe_code = (
        "import importlib.util, json; "
        f"pkgs = {list(_REQUIRED_PY_PACKAGES)!r}; "
        "print(json.dumps({p: bool(importlib.util.find_spec(p)) for p in pkgs}))"
    )
    res = subprocess.run(
        [str(py_bin), "-c", probe_code],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    if res.returncode != 0:
        return {pkg: False for pkg in _REQUIRED_PY_PACKAGES}
    try:
        parsed = json.loads(res.stdout.strip())
        return {pkg: bool(parsed.get(pkg, False)) for pkg in _REQUIRED_PY_PACKAGES}
    except json.JSONDecodeError:
        return {pkg: False for pkg in _REQUIRED_PY_PACKAGES}


def cmd_doctor() -> int:
    print("Beelzebub Exercises Toolchain Doctor")
    print("=" * 42)
    required_failures = 0

    def report(name: str, ok: bool, detail: str, *, required: bool) -> None:
        nonlocal required_failures
        if ok:
            status = "PASS"
        elif required:
            status = "FAIL"
            required_failures += 1
        else:
            status = "OPTIONAL-MISSING"
        print(f"[{status:<16}] {name:<10} : {detail}")
        if not ok:
            print(f"                   WSL tip -> {_WSL_INSTALL_TIPS[name]}")

    py3_path = shutil.which("python3")
    report("python3", py3_path is not None, py3_path or "not found on PATH", required=True)

    uv_path = shutil.which("uv")
    if uv_path is None:
        local_uv = Path.home() / ".local" / "bin" / "uv"
        if local_uv.is_file():
            uv_path = str(local_uv)
    report("uv", uv_path is not None, uv_path or "not found on PATH", required=False)

    venv_ok = VENV_PYTHON.is_file()
    report(".venv", venv_ok, str(VENV_PYTHON) if venv_ok else f"missing {VENV_PYTHON}", required=True)

    probe_py = VENV_PYTHON if venv_ok else Path(sys.executable)
    pkg_map = _probe_python_packages(probe_py)
    for pkg in _REQUIRED_PY_PACKAGES:
        found = pkg_map.get(pkg, False)
        report(
            pkg,
            found,
            f"available in {probe_py.parent.parent.name if venv_ok else 'python'}"
            if found
            else "module not installed",
            required=True,
        )

    for tool in ("node", "go", "cargo", "sbt", "tofu", "docker"):
        found_path = shutil.which(tool)
        report(tool, found_path is not None, found_path or "not found on PATH", required=False)

    print("-" * 42)
    if required_failures == 0:
        print("Result: PASS (all required Python offline packs ready; optional compiled toolchains noted above).")
        return 0
    print(f"Result: FAIL ({required_failures} required check(s) missing).")
    return 1


def _copy_tree_to_practice(src_dir: Path, dst_dir: Path, *, overwrite: bool) -> tuple[int, int]:
    copied = 0
    preserved = 0
    for src_file in sorted(src_dir.rglob("*")):
        if not src_file.is_file():
            continue
        rel = src_file.relative_to(src_dir)
        if "__pycache__" in rel.parts or src_file.suffix in {".pyc", ".pyo"}:
            continue
        dst_file = dst_dir / rel
        if dst_file.exists() and not overwrite:
            preserved += 1
            continue
        dst_file.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src_file, dst_file)
        copied += 1
    return copied, preserved


def _reset_single_pack(pack: str, *, explicit: bool, force: bool) -> int:
    meta = PACK_REGISTRY[pack]
    starter_dir = EXERCISES_DIR / meta["starter_dir"]
    practice_dir = EXERCISES_DIR / meta["practice_dir"]

    if starter_dir.is_dir():
        copied, preserved = _copy_tree_to_practice(starter_dir, practice_dir, overwrite=force)
        rel_dst = practice_dir.relative_to(EXERCISES_DIR)
        if copied == 0 and preserved > 0:
            print(
                f"[KEEP]  {pack:<13} -> {rel_dst} ({preserved} existing file(s) preserved; pass --force to overwrite)"
            )
        elif copied == 0 and not meta.get("optional"):
            print(f"[WARN]  {pack}: no starter files found under {starter_dir}")
        else:
            extra = f", {preserved} preserved" if preserved > 0 else ""
            print(f"[RESET] {pack:<13} -> {rel_dst} ({copied} file(s) initialized{extra})")
        return 0

    fallback_files = meta.get("fallback_files")
    if fallback_files:
        copied = 0
        preserved = 0
        iac_root = EXERCISES_DIR / pack
        for rel_str in fallback_files:
            src_file = EXERCISES_DIR / rel_str
            if not src_file.is_file():
                continue
            rel_inside = src_file.relative_to(iac_root)
            dst_file = practice_dir / rel_inside
            if dst_file.exists() and not force:
                preserved += 1
                continue
            dst_file.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src_file, dst_file)
            copied += 1
        print(
            f"[RESET] {pack:<13} -> {practice_dir.relative_to(EXERCISES_DIR)} "
            f"({copied} file(s), {preserved} preserved)"
        )
        return 0

    if meta.get("optional"):
        if not explicit:
            print(f"[SKIP]  {pack:<13} : optional pack not provisioned yet")
            return 0
        print(f"[SKIP]  {pack} starter directory does not exist yet at {starter_dir}.")
        return 1

    print(f"[ERROR] Missing starter directory for {pack}: {starter_dir}", file=sys.stderr)
    return 1


def cmd_reset(pack: str, *, force: bool = False) -> int:
    if pack == "all":
        rc = 0
        for name in PACK_REGISTRY:
            step_rc = _reset_single_pack(name, explicit=False, force=force)
            if step_rc != 0:
                rc = step_rc
        return rc
    if pack not in PACK_REGISTRY:
        print(
            f"[ERROR] Unknown pack '{pack}'. Choose one of: {', '.join(PACK_REGISTRY)}, all",
            file=sys.stderr,
        )
        return 1
    rc = _reset_single_pack(pack, explicit=True, force=force)
    for sub_name, sub_meta in PACK_REGISTRY.items():
        if sub_meta.get("covered_by") == pack:
            sub_rc = _reset_single_pack(sub_name, explicit=True, force=force)
            if sub_rc != 0:
                rc = sub_rc
    return rc


def _missing_practice_sentinels(pack: str) -> list[str]:
    meta = PACK_REGISTRY[pack]
    sentinels: list[str] = list(meta.get("practice_sentinels", []))
    for sub_name, sub_meta in PACK_REGISTRY.items():
        if sub_meta.get("covered_by") == pack:
            sentinels.extend(sub_meta.get("practice_sentinels", []))
    missing: list[str] = []
    for rel in sentinels:
        if not (EXERCISES_DIR / rel).is_file():
            missing.append(rel)
    return missing


def _make_task_record(
    *,
    pack: str,
    target: str,
    tool: str,
    status: str,
    checks_run: int,
    source_digest: str,
) -> dict[str, Any]:
    return {
        "task_id": f"kata:{pack}",
        "pack": pack,
        "target": target,
        "eligible_for_credit": bool(target == "practice" and status == "passed"),
        "tool": tool,
        "status": status,
        "checks_run": int(max(0, checks_run)),
        "fixture_version": FIXTURE_VERSION,
        "source_digest": source_digest,
    }


def _run_compiled_pack(pack: str, meta: dict[str, Any], *, target: str) -> tuple[int, dict[str, Any]]:
    tool = str(meta["runner"])
    practice_dir = EXERCISES_DIR / str(meta["practice_dir"])
    digest = _compute_tree_digest(_pack_digest_roots(pack, target), EXERCISES_DIR)

    if target == "practice":
        missing = _missing_practice_sentinels(pack)
        if missing:
            print(
                f"[INCOMPLETE-STARTER] Practice sandbox missing for '{pack}': {', '.join(missing)}. "
                f"Run 'exercises/python/.venv/bin/python exercises/kata.py reset {pack}' first.",
                file=sys.stderr,
            )
            return 1, _make_task_record(
                pack=pack,
                target=target,
                tool=tool,
                status="incomplete_starter",
                checks_run=0,
                source_digest=digest,
            )

    tool_path = shutil.which(tool)
    if tool_path is None:
        print(
            f"[MISSING-TOOLCHAIN] '{tool}' is not on PATH for pack '{pack}' (no automatic downloads). "
            "Run 'exercises/python/.venv/bin/python exercises/kata.py doctor' for local install tips."
        )
        return 2, _make_task_record(
            pack=pack,
            target=target,
            tool=tool,
            status="missing_toolchain",
            checks_run=0,
            source_digest=digest,
        )

    cwd = EXERCISES_DIR / str(meta["cwd"])
    if tool == "go":
        cmd = [tool_path, "test", "-race", "-v", "./..."]
    elif tool == "cargo":
        cmd = [tool_path, "test"]
    elif tool == "sbt":
        cmd = [tool_path, "test"]
    else:
        print(f"[ERROR] Unsupported compiled runner '{tool}'", file=sys.stderr)
        return 1, _make_task_record(
            pack=pack,
            target=target,
            tool=tool,
            status="failed",
            checks_run=0,
            source_digest=digest,
        )

    if target == "practice":
        overlay_subdir = str(meta.get("overlay_subdir", ""))
        ignore_dirs = {"starter", "solutions", ".practice", "target", ".git"}
        with tempfile.TemporaryDirectory(prefix=f"beelzebub-{pack}-") as tmp_str:
            tmp_root = Path(tmp_str) / pack
            shutil.copytree(
                cwd,
                tmp_root,
                ignore=lambda _d, names: [n for n in names if n in ignore_dirs],
            )
            dst_overlay = tmp_root / overlay_subdir if overlay_subdir else tmp_root
            _copy_tree_to_practice(practice_dir, dst_overlay, overwrite=True)
            res = subprocess.run(
                cmd,
                cwd=str(tmp_root),
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                check=False,
            )
    else:
        res = subprocess.run(
            cmd,
            cwd=str(cwd),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=False,
        )

    if res.stdout:
        sys.stdout.write(res.stdout)
    if res.stderr:
        sys.stderr.write(res.stderr)

    combined = f"{res.stdout}\n{res.stderr}"
    checks_run = _parse_compiled_checks_run(tool, combined)
    if res.returncode == 0:
        status = "no_tests_collected" if checks_run == 0 else "passed"
        rc = 0 if status == "passed" else 1
    else:
        status = "failed"
        rc = res.returncode
    return rc, _make_task_record(
        pack=pack,
        target=target,
        tool=tool,
        status=status,
        checks_run=checks_run,
        source_digest=digest,
    )


def _run_pytest_pack(
    pack: str,
    meta: dict[str, Any],
    *,
    target: str,
    k_expr: str | None,
    pytest_cmd: list[str],
    env: dict[str, str],
) -> tuple[int, dict[str, Any]]:
    pack_dir = EXERCISES_DIR / str(meta["pytest_path"])
    digest = _compute_tree_digest(_pack_digest_roots(pack, target), EXERCISES_DIR)

    if not pack_dir.is_dir():
        print(f"[SKIP] Pack '{pack}' directory not present at {pack_dir}.", file=sys.stderr)
        return 1, _make_task_record(
            pack=pack,
            target=target,
            tool="pytest",
            status="skipped",
            checks_run=0,
            source_digest=digest,
        )

    if target == "practice":
        missing = _missing_practice_sentinels(pack)
        if missing:
            print(
                f"[INCOMPLETE-STARTER] Practice files missing for '{pack}': {', '.join(missing)}. "
                f"Run 'exercises/python/.venv/bin/python exercises/kata.py reset {pack}' first.",
                file=sys.stderr,
            )
            return 1, _make_task_record(
                pack=pack,
                target=target,
                tool="pytest",
                status="incomplete_starter",
                checks_run=0,
                source_digest=digest,
            )

    cmd = [*pytest_cmd, "-q"]
    if k_expr:
        cmd.extend(["-k", k_expr])
    cmd.append(str(pack_dir))
    res = subprocess.run(
        cmd,
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    if res.stdout:
        sys.stdout.write(res.stdout)
    if res.stderr:
        sys.stderr.write(res.stderr)

    combined = f"{res.stdout}\n{res.stderr}"
    checks_run = _parse_pytest_checks_run(combined)
    if res.returncode == 5 or (res.returncode == 0 and checks_run == 0):
        status = "no_tests_collected"
        rc = 1
    elif res.returncode == 0:
        status = "passed"
        rc = 0
    else:
        status = "failed"
        rc = res.returncode

    return rc, _make_task_record(
        pack=pack,
        target=target,
        tool="pytest",
        status=status,
        checks_run=checks_run,
        source_digest=digest,
    )


def _write_kata_report(
    report_path: Path,
    *,
    target: str,
    tasks: list[dict[str, Any]],
) -> None:
    statuses = {t["status"] for t in tasks}
    if any(s in statuses for s in ("failed", "no_tests_collected")):
        overall_status = "failed"
    elif any(s in statuses for s in ("incomplete_starter", "missing_toolchain", "skipped")):
        overall_status = "incomplete"
    else:
        overall_status = "passed"

    payload: dict[str, Any] = {
        "schema_version": REPORT_SCHEMA_VERSION,
        "fixture_version": FIXTURE_VERSION,
        "runner": "kata.py",
        "target": target,
        "eligible_for_credit": bool(target == "practice" and overall_status == "passed"),
        "overall_status": overall_status,
        "generated_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "tasks": tasks,
    }
    _atomic_write_json(report_path, payload)


def cmd_test(
    pack: str,
    *,
    target: str,
    k_expr: str | None,
    python_only: bool = False,
    require_compiled: bool = False,
    report_path: Path | None = None,
) -> int:
    if pack != "all" and pack not in PACK_REGISTRY:
        print(
            f"[ERROR] Unknown pack '{pack}'. Choose one of: {', '.join(PACK_REGISTRY)}, all",
            file=sys.stderr,
        )
        return 1

    if k_expr and report_path is not None:
        print("[ERROR] Filtered practice runs cannot generate full-pack reports. Remove -k or --report.", file=sys.stderr)
        return 1

    print(f"[TARGET] {target} (pack={pack})")
    env = os.environ.copy()
    env["BEELZEBUB_TARGET"] = target
    pytest_cmd = _resolve_pytest_cmd()

    tasks: list[dict[str, Any]] = []
    exit_code = 0

    if pack == "all":
        # Run each top-level pytest pack individually (nested packs like polars-duckdb & dbt-duckdb
        # live inside sql-de and are therefore executed exactly once via sql-de).
        for name, meta in PACK_REGISTRY.items():
            if meta["runner"] != "pytest" or meta.get("covered_by"):
                continue
            rc, rec = _run_pytest_pack(
                name,
                meta,
                target=target,
                k_expr=k_expr,
                pytest_cmd=pytest_cmd,
                env=env,
            )
            tasks.append(rec)
            print(f"[{rec['status'].upper():<18}] {name:<15} (tool=pytest, checks={rec['checks_run']})")
            if rc != 0:
                exit_code = 1

        # Dispatch compiled packs (go, rust, scala) unless --python-only
        for name, meta in PACK_REGISTRY.items():
            if meta["runner"] == "pytest":
                continue
            tool = str(meta["runner"])
            if python_only:
                digest = _compute_tree_digest(_pack_digest_roots(name, target), EXERCISES_DIR)
                rec = _make_task_record(
                    pack=name,
                    target=target,
                    tool=tool,
                    status="skipped",
                    checks_run=0,
                    source_digest=digest,
                )
                tasks.append(rec)
                print(f"[SKIPPED           ] {name:<15} (tool={tool}, --python-only)")
                continue

            rc, rec = _run_compiled_pack(name, meta, target=target)
            tasks.append(rec)
            print(f"[{rec['status'].upper():<18}] {name:<15} (tool={tool}, checks={rec['checks_run']})")
            if rec["status"] == "missing_toolchain":
                if require_compiled:
                    exit_code = 1
            elif rc != 0:
                exit_code = 1

        if report_path is not None:
            _write_kata_report(report_path, target=target, tasks=tasks)
        return exit_code

    meta = PACK_REGISTRY[pack]
    if meta["runner"] != "pytest":
        rc, rec = _run_compiled_pack(pack, meta, target=target)
        tasks.append(rec)
        print(f"[{rec['status'].upper():<18}] {pack:<15} (tool={rec['tool']}, checks={rec['checks_run']})")
        if report_path is not None:
            _write_kata_report(report_path, target=target, tasks=tasks)
        return rc

    rc, rec = _run_pytest_pack(
        pack,
        meta,
        target=target,
        k_expr=k_expr,
        pytest_cmd=pytest_cmd,
        env=env,
    )
    tasks.append(rec)
    print(f"[{rec['status'].upper():<18}] {pack:<15} (tool=pytest, checks={rec['checks_run']})")
    if report_path is not None:
        _write_kata_report(report_path, target=target, tasks=tasks)
    return rc


def _discover_dsa_katas(starter_path: Path) -> list[tuple[int, str, str]]:
    source = starter_path.read_text(encoding="utf-8")
    tree = ast.parse(source)
    items: list[tuple[int, str, str]] = []
    idx = 0
    for node in tree.body:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            idx += 1
            doc = ast.get_docstring(node) or ""
            first_line = (
                doc.strip().splitlines()[0]
                if doc.strip()
                else "Implement contract matching starter signature."
            )
            items.append((idx, node.name, first_line))
    return items


def cmd_timed_dsa(
    *,
    kata: str | None,
    minutes: int,
    seed: int | None,
    no_test: bool,
) -> int:
    starter_path = EXERCISES_DIR / "dsa" / "starter" / "problems.py"
    practice_path = EXERCISES_DIR / "dsa" / ".practice" / "problems.py"
    test_file = EXERCISES_DIR / "dsa" / "test_dsa.py"

    items = _discover_dsa_katas(starter_path)
    if not items:
        print("[ERROR] No DSA katas found in dsa/starter/problems.py", file=sys.stderr)
        return 1

    if not practice_path.is_file():
        _reset_single_pack("dsa", explicit=True, force=False)

    if kata:
        matches = [item for item in items if item[1] == kata]
        if not matches:
            names = ", ".join(name for _, name, _ in items)
            print(f"[ERROR] Unknown DSA kata '{kata}'. Available: {names}", file=sys.stderr)
            return 1
        idx, picked_name, picked_doc = matches[0]
    else:
        rng = random.Random(seed) if seed is not None else random.Random()
        idx, picked_name, picked_doc = rng.choice(items)

    filter_expr = f"test_{idx:02d}_"
    print(f"TIMED DSA SPRINT ({minutes}m): #{idx:02d} {picked_name}")
    print(f"  Prompt : {picked_doc}")
    print(f"  Target : {practice_path}")
    print(
        f"  Verify : BEELZEBUB_TARGET=practice {' '.join(_resolve_pytest_cmd())} -q {test_file} -k {filter_expr}"
    )

    if no_test:
        return 0

    env = os.environ.copy()
    env["BEELZEBUB_TARGET"] = "practice"
    cmd = [*_resolve_pytest_cmd(), "-q", str(test_file), "-k", filter_expr]
    res = subprocess.run(cmd, env=env, check=False)
    return res.returncode


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Beelzebub offline exercises task runner (defaults to learner .practice/ sandboxes)."
    )
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("doctor", help="Check Python packages and optional polyglot toolchains.")

    reset_p = sub.add_parser(
        "reset",
        help="Initialize .practice/ sandboxes from starter/ without overwriting existing edits (use --force to overwrite).",
    )
    reset_p.add_argument("pack", help=f"Target pack ({', '.join(PACK_REGISTRY)}, all)")
    reset_p.add_argument(
        "--force",
        action="store_true",
        help="Overwrite existing files inside .practice/ with fresh starter stubs.",
    )

    test_p = sub.add_parser(
        "test",
        help="Run tests against .practice/ sandboxes (default) or reference --target solutions.",
    )
    test_p.add_argument("pack", help=f"Target pack ({', '.join(PACK_REGISTRY)}, all)")
    test_p.add_argument(
        "--target",
        choices=["practice", "solutions"],
        default="practice",
        help="Target module source (default: practice)",
    )
    test_p.add_argument("-k", dest="k_expr", default=None, help="Optional pytest -k filter")
    test_p.add_argument(
        "--python-only",
        action="store_true",
        help="When testing 'all', run Python pytest packs only and mark Go/Rust/Scala as skipped.",
    )
    test_p.add_argument(
        "--require-compiled",
        action="store_true",
        help="When testing 'all', fail nonzero if Go, Rust, or Scala toolchains are missing.",
    )
    test_p.add_argument(
        "--report",
        dest="report_path",
        default=None,
        help="Optional path to atomically write a privacy-safe machine-readable JSON evidence report.",
    )

    dsa_p = sub.add_parser("timed-dsa", help="Pick a DSA kata and test it against dsa/.practice/problems.py.")
    dsa_p.add_argument("--kata", default=None, help="Specific DSA function or class name")
    dsa_p.add_argument("--minutes", type=int, default=25, help="Sprint duration label in minutes (default: 25)")
    dsa_p.add_argument("--seed", type=int, default=None, help="Optional deterministic RNG seed")
    dsa_p.add_argument("--no-test", action="store_true", help="Print the timed prompt without running pytest")

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)

    if args.command == "doctor":
        return cmd_doctor()
    if args.command == "reset":
        return cmd_reset(args.pack, force=args.force)
    if args.command == "test":
        report_path = Path(args.report_path) if args.report_path else None
        return cmd_test(
            args.pack,
            target=args.target,
            k_expr=args.k_expr,
            python_only=args.python_only,
            require_compiled=args.require_compiled,
            report_path=report_path,
        )
    if args.command == "timed-dsa":
        return cmd_timed_dsa(
            kata=args.kata,
            minutes=args.minutes,
            seed=args.seed,
            no_test=args.no_test,
        )
    parser.print_help()
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
