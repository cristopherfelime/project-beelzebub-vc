"""Conformance runner: executes a learner adapter against instructor fixtures.

Safety envelope (a subprocess is NOT a security sandbox):
- runs only inside the explicitly selected local learner workspace (cwd),
- fixed argument list (no shell), resolved by ``adapter_contract``,
- scoped environment (PATH, locale, deterministic hash seed; no credentials),
- per-case timeout and bounded stdout/stderr/result capture,
- disposable fixture directory removed after each case,
- fixture and result JSON are parsed as data only, never executed.

CLI::

    python -m conformance.runner --capstone cap-01 --workspace ./workspace-you --json
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    __package__ = "conformance"  # noqa: A001

from . import CAPSTONE_IDS, CONTRACT_VERSION, FIXTURE_VERSION, FIXTURES_DIR  # noqa: E402
from .adapter_contract import AdapterResolution, resolve_adapter  # noqa: E402
from .checks import CHECKERS  # noqa: E402

DEFAULT_TIMEOUT_S = 30.0
MAX_STREAM_BYTES = 4096
MAX_RESULT_BYTES = 1024 * 1024
MAX_DIAGNOSTICS_PER_CASE = 20

_SCOPED_ENV_PASSTHROUGH = ("PATH", "SYSTEMROOT", "GOPATH", "GOMODCACHE", "GOCACHE", "CARGO_HOME", "RUSTUP_HOME")


def load_fixture(capstone_id: str) -> dict[str, Any]:
    if capstone_id not in CAPSTONE_IDS:
        raise ValueError(f"Unknown capstone '{capstone_id}'.")
    path = FIXTURES_DIR / f"{capstone_id}.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    if data.get("capstone_id") != capstone_id:
        raise ValueError(f"Fixture {path.name} declares capstone_id {data.get('capstone_id')!r}.")
    if data.get("fixture_version") != FIXTURE_VERSION:
        raise ValueError(f"Fixture {path.name} has unexpected fixture_version {data.get('fixture_version')!r}.")
    return data


def _scoped_env(home_dir: Path) -> dict[str, str]:
    env: dict[str, str] = {}
    for key in _SCOPED_ENV_PASSTHROUGH:
        val = os.environ.get(key)
        if val:
            env[key] = val
    env.update(
        {
            "HOME": str(home_dir),
            "TMPDIR": str(home_dir),
            "LANG": "C.UTF-8",
            "LC_ALL": "C.UTF-8",
            "TZ": "UTC",
            "PYTHONHASHSEED": "0",
            "PYTHONDONTWRITEBYTECODE": "1",
            "PYTHONIOENCODING": "utf-8",
            "PYTHONNOUSERSITE": "1",
            "BEELZEBUB_CONFORMANCE": "1",
            "NO_PROXY": "*",
        }
    )
    return env


def _read_bounded(path: Path, limit: int) -> tuple[str, bool]:
    if not path.is_file():
        return "", False
    with path.open("rb") as fh:
        data = fh.read(limit + 1)
    truncated = len(data) > limit
    return data[:limit].decode("utf-8", errors="replace"), truncated


def _sanitize(text: str, *paths: Path) -> str:
    out = text
    for p, label in zip(paths, ("<fixture-dir>", "<workspace>")):
        out = out.replace(str(p), label)
    return " ".join(out.split())[:600]


def run_adapter_once(
    workspace: Path,
    adapter: AdapterResolution,
    request: dict[str, Any],
    *,
    timeout_s: float = DEFAULT_TIMEOUT_S,
) -> tuple[dict[str, Any] | None, list[str]]:
    """Run the adapter once on ``request``. Returns (response, diagnostics)."""
    workspace = workspace.resolve()
    with tempfile.TemporaryDirectory(prefix="beelzebub-conf-") as tmp:
        tmp_dir = Path(tmp)
        in_path = tmp_dir / "fixture.json"
        out_path = tmp_dir / "result.json"
        in_path.write_text(json.dumps(request, sort_keys=True), encoding="utf-8")
        stdout_path = tmp_dir / "stdout.log"
        stderr_path = tmp_dir / "stderr.log"
        argv = [*adapter.argv, "--input", str(in_path), "--output", str(out_path)]
        timed_out = False
        with stdout_path.open("wb") as out_fh, stderr_path.open("wb") as err_fh:
            try:
                proc = subprocess.run(
                    argv,
                    cwd=str(workspace),
                    env=_scoped_env(tmp_dir),
                    stdin=subprocess.DEVNULL,
                    stdout=out_fh,
                    stderr=err_fh,
                    timeout=timeout_s,
                    check=False,
                )
                returncode = proc.returncode
            except subprocess.TimeoutExpired:
                timed_out = True
                returncode = -1
            except OSError as exc:
                return None, [f"adapter could not be launched: {exc.strerror or exc}"]
        if timed_out:
            return None, [f"adapter timed out after {timeout_s:.0f}s"]
        stderr_text, _ = _read_bounded(stderr_path, MAX_STREAM_BYTES)
        if returncode != 0:
            tail = _sanitize(stderr_text, tmp_dir, workspace)
            return None, [f"adapter exited with code {returncode}" + (f": {tail}" if tail else "")]
        if not out_path.is_file():
            return None, ["adapter did not write the --output result file"]
        if out_path.stat().st_size > MAX_RESULT_BYTES:
            return None, [f"adapter result exceeds {MAX_RESULT_BYTES} bytes"]
        try:
            response = json.loads(out_path.read_text(encoding="utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            return None, [f"adapter result is not valid JSON: {exc}"]
    diags: list[str] = []
    if not isinstance(response, dict):
        return None, ["adapter result must be a JSON object"]
    if response.get("contract_version") != CONTRACT_VERSION:
        diags.append(
            f"contract_version expected {CONTRACT_VERSION!r}, got {response.get('contract_version')!r}"
        )
    if response.get("case_id") != request["case_id"]:
        diags.append(f"case_id expected {request['case_id']!r}, got {response.get('case_id')!r}")
    if not isinstance(response.get("result"), dict):
        diags.append("result must be a JSON object")
        return None, diags
    return response, diags


def build_request(fixture: dict[str, Any], case: dict[str, Any]) -> dict[str, Any]:
    return {
        "contract_version": CONTRACT_VERSION,
        "fixture_version": fixture["fixture_version"],
        "capstone_id": fixture["capstone_id"],
        "case_id": case["case_id"],
        "operation": fixture["operation"],
        "payload": case["payload"],
    }


def run_conformance(
    capstone_id: str,
    workspace: Path,
    *,
    timeout_s: float = DEFAULT_TIMEOUT_S,
) -> dict[str, Any]:
    """Run every fixture case for ``capstone_id`` against the workspace adapter."""
    fixture = load_fixture(capstone_id)
    workspace = Path(workspace).resolve()
    adapter = resolve_adapter(workspace, expected_capstone=capstone_id)
    checker = CHECKERS[capstone_id]

    case_reports: list[dict[str, Any]] = []
    for case in fixture["cases"]:
        diags: list[str] = []
        if not adapter.ok:
            diags.append(f"not run: {adapter.error or 'adapter unavailable'}")
        else:
            request = build_request(fixture, case)
            results: list[dict[str, Any]] = []
            for _ in range(int(case.get("repeat", 1))):
                response, run_diags = run_adapter_once(workspace, adapter, request, timeout_s=timeout_s)
                diags.extend(run_diags)
                if response is None:
                    break
                results.append(response["result"])
            if results and len(results) == int(case.get("repeat", 1)):
                try:
                    diags.extend(checker(case, results))
                except Exception as exc:  # malformed learner output must never crash the verifier
                    diags.append(f"result shape rejected by checker: {type(exc).__name__}: {exc}")
        case_reports.append(
            {
                "case_id": case["case_id"],
                "description": case.get("description", ""),
                "essential": bool(case.get("essential", True)),
                "rubric_criteria": list(case.get("rubric_criteria", [])),
                "passed": not diags,
                "diagnostics": [f"{case['case_id']}: {d}" for d in diags[:MAX_DIAGNOSTICS_PER_CASE]],
            }
        )

    passed = adapter.ok and all(c["passed"] for c in case_reports)
    return {
        "capstone_id": capstone_id,
        "contract_version": CONTRACT_VERSION,
        "fixture_version": fixture["fixture_version"],
        "operation": fixture["operation"],
        "adapter": {
            "found": adapter.found,
            "ok": adapter.ok,
            "source": adapter.source,
            "command": adapter.display,
            "error": adapter.error,
        },
        "cases": case_reports,
        "passed": passed,
    }


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Run Beelzebub instructor conformance fixtures.")
    parser.add_argument("--capstone", required=True, choices=CAPSTONE_IDS)
    parser.add_argument("--workspace", required=True, help="Explicitly selected local learner workspace")
    parser.add_argument("--timeout", type=float, default=DEFAULT_TIMEOUT_S)
    parser.add_argument("--json", action="store_true")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = _build_parser().parse_args(argv)
    workspace = Path(args.workspace)
    if not workspace.is_dir():
        print(f"[ERROR] workspace is not a directory: {workspace}", file=sys.stderr)
        return 1
    report = run_conformance(args.capstone, workspace, timeout_s=args.timeout)
    if args.json:
        print(json.dumps(report, indent=2, sort_keys=True))
    else:
        print(f"Conformance {report['capstone_id']}: {'PASS' if report['passed'] else 'FAIL'}")
        if report["adapter"]["error"]:
            print(f"  adapter: {report['adapter']['error']}")
        for case in report["cases"]:
            print(f"  [{'PASS' if case['passed'] else 'FAIL'}] {case['case_id']}")
            for diag in case["diagnostics"]:
                print(f"      - {diag}")
    return 0 if report["passed"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
