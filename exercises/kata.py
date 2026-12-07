#!/usr/bin/env python3
"""Offline polyglot kata runner replacing a hard `make` dependency."""

from __future__ import annotations

import argparse
import ast
import os
from pathlib import Path
import random
import shutil
import subprocess
import sys
import tempfile
from typing import Any

EXERCISES_DIR = Path(__file__).resolve().parent
VENV_PYTHON = EXERCISES_DIR / "python" / ".venv" / "bin" / "python"
VENV_PYTEST = EXERCISES_DIR / "python" / ".venv" / "bin" / "pytest"

PACK_REGISTRY: dict[str, dict[str, Any]] = {
    "python": {
        "starter_dir": "python/starter",
        "practice_dir": "python/.practice",
        "runner": "pytest",
        "pytest_path": "python",
        "practice_sentinel": "python/.practice/katas.py",
        "optional": False,
    },
    "sql-de": {
        "starter_dir": "sql-de/starter",
        "practice_dir": "sql-de/.practice",
        "runner": "pytest",
        "pytest_path": "sql-de",
        "practice_sentinel": "sql-de/.practice/queries.py",
        "optional": False,
    },
    "dsa": {
        "starter_dir": "dsa/starter",
        "practice_dir": "dsa/.practice",
        "runner": "pytest",
        "pytest_path": "dsa",
        "practice_sentinel": "dsa/.practice/problems.py",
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
        "runner": "pytest",
        "pytest_path": "iac",
        "practice_sentinel": "iac/.practice/main.tf",
        "optional": False,
    },
    "go": {
        "starter_dir": "go/starter",
        "practice_dir": "go/.practice",
        "runner": "go",
        "cwd": "go",
        "overlay_subdir": "",
        "optional": False,
    },
    "rust": {
        "starter_dir": "rust/starter",
        "practice_dir": "rust/.practice",
        "runner": "cargo",
        "cwd": "rust",
        "overlay_subdir": "src",
        "optional": False,
    },
    "scala": {
        "starter_dir": "scala/starter",
        "practice_dir": "scala/.practice",
        "runner": "sbt",
        "cwd": "scala",
        "overlay_subdir": "src/main/scala",
        "optional": False,
    },
    "genai": {
        "starter_dir": "genai/starter",
        "practice_dir": "genai/.practice",
        "runner": "pytest",
        "pytest_path": "genai",
        "practice_sentinel": "genai/.practice/katas.py",
        "optional": False,
    },
    "data-platform": {
        "starter_dir": "data-platform/starter",
        "practice_dir": "data-platform/.practice",
        "runner": "pytest",
        "pytest_path": "data-platform",
        "practice_sentinel": "data-platform/.practice/katas.py",
        "optional": False,
    },
    "privacy": {
        "starter_dir": "privacy/starter",
        "practice_dir": "privacy/.practice",
        "runner": "pytest",
        "pytest_path": "privacy",
        "practice_sentinel": "privacy/.practice/katas.py",
        "optional": False,
    },
    "polars-duckdb": {
        "starter_dir": "sql-de/polars_duckdb/starter",
        "practice_dir": "sql-de/polars_duckdb/.practice",
        "runner": "pytest",
        "pytest_path": "sql-de/polars_duckdb",
        "practice_sentinel": "sql-de/polars_duckdb/.practice/katas.py",
        "optional": False,
        "covered_by": "sql-de",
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


def _resolve_pytest_cmd() -> list[str]:
    if VENV_PYTEST.is_file():
        return [str(VENV_PYTEST)]
    if VENV_PYTHON.is_file():
        return [str(VENV_PYTHON), "-m", "pytest"]
    return [sys.executable, "-m", "pytest"]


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
    import json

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


def _copy_tree_to_practice(src_dir: Path, dst_dir: Path) -> int:
    copied = 0
    for src_file in sorted(src_dir.rglob("*")):
        if not src_file.is_file():
            continue
        rel = src_file.relative_to(src_dir)
        if "__pycache__" in rel.parts or src_file.suffix in {".pyc", ".pyo"}:
            continue
        dst_file = dst_dir / rel
        dst_file.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src_file, dst_file)
        copied += 1
    return copied


def _reset_single_pack(pack: str, *, explicit: bool) -> int:
    meta = PACK_REGISTRY[pack]
    starter_dir = EXERCISES_DIR / meta["starter_dir"]
    practice_dir = EXERCISES_DIR / meta["practice_dir"]

    if starter_dir.is_dir():
        count = _copy_tree_to_practice(starter_dir, practice_dir)
        if count == 0 and not meta.get("optional"):
            print(f"[WARN] {pack}: no starter files found under {starter_dir}")
        else:
            print(f"[RESET] {pack:<13} -> {practice_dir.relative_to(EXERCISES_DIR)} ({count} file(s))")
        return 0

    fallback_files = meta.get("fallback_files")
    if fallback_files:
        copied = 0
        iac_root = EXERCISES_DIR / pack
        for rel_str in fallback_files:
            src_file = EXERCISES_DIR / rel_str
            if not src_file.is_file():
                continue
            rel_inside = src_file.relative_to(iac_root)
            dst_file = practice_dir / rel_inside
            dst_file.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src_file, dst_file)
            copied += 1
        print(f"[RESET] {pack:<13} -> {practice_dir.relative_to(EXERCISES_DIR)} ({copied} file(s))")
        return 0

    if meta.get("optional"):
        if not explicit:
            print(f"[SKIP]  {pack:<13} : optional pack not provisioned yet (registry hook ready)")
            return 0
        print(f"[SKIP]  {pack} starter directory does not exist yet at {starter_dir}.")
        return 1

    print(f"[ERROR] Missing starter directory for {pack}: {starter_dir}", file=sys.stderr)
    return 1


def cmd_reset(pack: str) -> int:
    if pack == "all":
        rc = 0
        for name in PACK_REGISTRY:
            step_rc = _reset_single_pack(name, explicit=False)
            if step_rc != 0:
                rc = step_rc
        return rc
    if pack not in PACK_REGISTRY:
        print(
            f"[ERROR] Unknown pack '{pack}'. Choose one of: {', '.join(PACK_REGISTRY)}, all",
            file=sys.stderr,
        )
        return 1
    rc = _reset_single_pack(pack, explicit=True)
    for sub_name, sub_meta in PACK_REGISTRY.items():
        if sub_meta.get("covered_by") == pack:
            sub_rc = _reset_single_pack(sub_name, explicit=True)
            if sub_rc != 0:
                rc = sub_rc
    return rc


def _run_compiled_pack(pack: str, meta: dict[str, Any], *, target: str) -> int:
    tool = str(meta["runner"])
    practice_dir = EXERCISES_DIR / str(meta["practice_dir"])
    if target == "practice":
        has_practice_files = practice_dir.is_dir() and any(
            p.is_file() for p in practice_dir.rglob("*")
        )
        if not has_practice_files:
            print(
                f"[ERROR] Practice sandbox missing for compiled pack '{pack}': {practice_dir}. "
                f"Run 'exercises/python/.venv/bin/python exercises/kata.py reset {pack}' first.",
                file=sys.stderr,
            )
            return 1

    tool_path = shutil.which(tool)
    if tool_path is None:
        print(
            f"[OPTIONAL-MISSING] '{tool}' is not on PATH for pack '{pack}'. "
            "Run 'exercises/python/.venv/bin/python exercises/kata.py doctor' for WSL install tips."
        )
        return 1

    cwd = EXERCISES_DIR / str(meta["cwd"])
    if tool == "go":
        cmd = [tool_path, "test", "-race", "-v", "./..."]
    elif tool == "cargo":
        cmd = [tool_path, "test"]
    elif tool == "sbt":
        cmd = [tool_path, "test"]
    else:
        print(f"[ERROR] Unsupported compiled runner '{tool}'", file=sys.stderr)
        return 1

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
            _copy_tree_to_practice(practice_dir, dst_overlay)
            res = subprocess.run(cmd, cwd=str(tmp_root), check=False)
            return res.returncode

    res = subprocess.run(cmd, cwd=str(cwd), check=False)
    return res.returncode


def cmd_test(pack: str, *, target: str, k_expr: str | None) -> int:
    if pack != "all" and pack not in PACK_REGISTRY:
        print(
            f"[ERROR] Unknown pack '{pack}'. Choose one of: {', '.join(PACK_REGISTRY)}, all",
            file=sys.stderr,
        )
        return 1

    env = os.environ.copy()
    env["BEELZEBUB_TARGET"] = target
    pytest_cmd = _resolve_pytest_cmd()

    if pack == "all":
        pytest_paths: list[str] = []
        missing_practice: list[str] = []
        for name, meta in PACK_REGISTRY.items():
            if meta["runner"] != "pytest":
                continue
            pack_dir = EXERCISES_DIR / str(meta["pytest_path"])
            if not pack_dir.is_dir():
                continue
            sentinel = meta.get("practice_sentinel")
            if target == "practice" and sentinel and not (EXERCISES_DIR / sentinel).is_file():
                missing_practice.append(name)
            if not meta.get("covered_by"):
                pytest_paths.append(str(pack_dir))

        if missing_practice:
            joined = ", ".join(missing_practice)
            print(
                f"[ERROR] Practice sandbox missing for: {joined}. "
                "Run 'exercises/python/.venv/bin/python exercises/kata.py reset all' first.",
                file=sys.stderr,
            )
            return 1

        cmd = [*pytest_cmd, "-q"]
        if k_expr:
            cmd.extend(["-k", k_expr])
        cmd.extend(pytest_paths)
        res = subprocess.run(cmd, env=env, check=False)

        for name, meta in PACK_REGISTRY.items():
            if meta["runner"] == "pytest":
                continue
            tool = str(meta["runner"])
            status = "FOUND" if shutil.which(tool) else "OPTIONAL-MISSING"
            print(f"[{status}] {name} (run 'kata.py test {name} --target {target}' to execute '{tool}' suite)")
        return res.returncode

    meta = PACK_REGISTRY[pack]
    if meta["runner"] != "pytest":
        return _run_compiled_pack(pack, meta, target=target)

    pack_dir = EXERCISES_DIR / str(meta["pytest_path"])
    if not pack_dir.is_dir():
        print(
            f"[SKIP] Pack '{pack}' directory not present yet at {pack_dir}.",
            file=sys.stderr,
        )
        return 1

    sentinels_to_check: list[tuple[str, str]] = []
    if meta.get("practice_sentinel"):
        sentinels_to_check.append((pack, str(meta["practice_sentinel"])))
    for sub_name, sub_meta in PACK_REGISTRY.items():
        if sub_meta.get("covered_by") == pack and sub_meta.get("practice_sentinel"):
            sentinels_to_check.append((sub_name, str(sub_meta["practice_sentinel"])))

    if target == "practice":
        for check_pack, sentinel in sentinels_to_check:
            if not (EXERCISES_DIR / sentinel).is_file():
                print(
                    f"[ERROR] Practice file not initialized for '{check_pack}': {EXERCISES_DIR / sentinel}. "
                    f"Run 'exercises/python/.venv/bin/python exercises/kata.py reset {pack}' first.",
                    file=sys.stderr,
                )
                return 1

    cmd = [*pytest_cmd, "-q"]
    if k_expr:
        cmd.extend(["-k", k_expr])
    cmd.append(str(pack_dir))
    res = subprocess.run(cmd, env=env, check=False)
    return res.returncode


def _discover_dsa_katas(starter_path: Path) -> list[tuple[int, str, str]]:
    source = starter_path.read_text(encoding="utf-8")
    tree = ast.parse(source)
    items: list[tuple[int, str, str]] = []
    idx = 0
    for node in tree.body:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            idx += 1
            doc = ast.get_docstring(node) or ""
            first_line = doc.strip().splitlines()[0] if doc.strip() else "Implement contract matching starter signature."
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
        _reset_single_pack("dsa", explicit=True)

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
        f"  Verify : BEELZEBUB_TARGET=practice { ' '.join(_resolve_pytest_cmd()) } -q {test_file} -k {filter_expr}"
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
        description="Beelzebub offline exercises task runner (replaces make dependency)."
    )
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("doctor", help="Check Python packages and optional polyglot toolchains.")

    reset_p = sub.add_parser("reset", help="Copy starter/ stubs into non-destructive .practice/ sandboxes.")
    reset_p.add_argument("pack", help=f"Target pack ({', '.join(PACK_REGISTRY)}, all)")

    test_p = sub.add_parser("test", help="Run tests against solutions or .practice/ sandboxes.")
    test_p.add_argument("pack", help=f"Target pack ({', '.join(PACK_REGISTRY)}, all)")
    test_p.add_argument(
        "--target",
        choices=["solutions", "practice"],
        default="solutions",
        help="Target module source (default: solutions)",
    )
    test_p.add_argument("-k", dest="k_expr", default=None, help="Optional pytest -k filter")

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
        return cmd_reset(args.pack)
    if args.command == "test":
        return cmd_test(args.pack, target=args.target, k_expr=args.k_expr)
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
