"""Versioned learner adapter contract (`beelzebub.adapter.v1`).

A learner workspace exposes exactly one adapter entry point:

1. ``beelzebub_adapter.json`` manifest (preferred, language agnostic)::

       {
         "contract_version": "beelzebub.adapter.v1",
         "capstone_id": "cap-03",
         "command": ["go", "run", "./cmd/beelzebub-adapter"]
       }

2. ``beelzebub_adapter.py`` at the workspace root (Python fallback, run with the
   workspace ``.venv`` interpreter when present, else the verifier interpreter).

The conformance runner appends ``--input <fixture.json> --output <result.json>``
to the resolved argument list. No shell is ever involved.
"""

from __future__ import annotations

import json
import os
import shutil
import sys
from dataclasses import dataclass, field
from pathlib import Path

from . import CONTRACT_VERSION

MANIFEST_NAME = "beelzebub_adapter.json"
PYTHON_ADAPTER_NAME = "beelzebub_adapter.py"

# Program names a manifest may launch by name (resolved on PATH). Anything else
# must be a relative path that stays inside the selected learner workspace.
ALLOWED_PROGRAMS = frozenset({"python", "python3", "go", "cargo", "node", "uv"})
MAX_ARGS = 12
MAX_ARG_LEN = 256
MAX_MANIFEST_BYTES = 16 * 1024


@dataclass
class AdapterResolution:
    found: bool
    source: str | None = None
    argv: list[str] = field(default_factory=list)
    display: list[str] = field(default_factory=list)
    error: str | None = None

    @property
    def ok(self) -> bool:
        return self.found and self.error is None and bool(self.argv)


def _workspace_python(workspace: Path) -> str:
    for rel in (".venv/bin/python", "venv/bin/python", ".venv/Scripts/python.exe"):
        candidate = workspace / rel
        if candidate.is_file() and os.access(candidate, os.X_OK):
            return str(candidate)
    return sys.executable


def _is_within(child: Path, parent: Path) -> bool:
    try:
        child.resolve().relative_to(parent.resolve())
    except ValueError:
        return False
    return True


def resolve_adapter(
    workspace: Path,
    *,
    expected_capstone: str | None = None,
    path_env: str | None = None,
) -> AdapterResolution:
    """Locate and validate the learner adapter without executing anything."""
    workspace = workspace.resolve()
    manifest = workspace / MANIFEST_NAME
    py_adapter = workspace / PYTHON_ADAPTER_NAME
    search_path = path_env if path_env is not None else os.environ.get("PATH", "")

    if manifest.is_file():
        if manifest.stat().st_size > MAX_MANIFEST_BYTES:
            return AdapterResolution(True, MANIFEST_NAME, error=f"{MANIFEST_NAME} exceeds {MAX_MANIFEST_BYTES} bytes.")
        try:
            raw = json.loads(manifest.read_text(encoding="utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            return AdapterResolution(True, MANIFEST_NAME, error=f"{MANIFEST_NAME} is not valid JSON: {exc}")
        if not isinstance(raw, dict):
            return AdapterResolution(True, MANIFEST_NAME, error=f"{MANIFEST_NAME} must be a JSON object.")
        if raw.get("contract_version") != CONTRACT_VERSION:
            return AdapterResolution(
                True,
                MANIFEST_NAME,
                error=(
                    f"{MANIFEST_NAME} contract_version must be '{CONTRACT_VERSION}' "
                    f"(got {raw.get('contract_version')!r})."
                ),
            )
        if expected_capstone and raw.get("capstone_id") not in (None, expected_capstone):
            return AdapterResolution(
                True,
                MANIFEST_NAME,
                error=f"{MANIFEST_NAME} capstone_id {raw.get('capstone_id')!r} does not match {expected_capstone!r}.",
            )
        command = raw.get("command")
        if (
            not isinstance(command, list)
            or not command
            or len(command) > MAX_ARGS
            or not all(isinstance(a, str) and a and len(a) <= MAX_ARG_LEN and "\x00" not in a for a in command)
        ):
            return AdapterResolution(
                True,
                MANIFEST_NAME,
                error=f"{MANIFEST_NAME} 'command' must be a list of 1..{MAX_ARGS} non-empty strings.",
            )
        program = command[0]
        if program in ALLOWED_PROGRAMS:
            if program in {"python", "python3"}:
                resolved_program = _workspace_python(workspace)
            else:
                found = shutil.which(program, path=search_path)
                if not found:
                    return AdapterResolution(
                        True,
                        MANIFEST_NAME,
                        display=list(command),
                        error=f"Adapter toolchain '{program}' was not found on PATH.",
                    )
                resolved_program = found
        else:
            if os.path.isabs(program) or "/" not in program:
                return AdapterResolution(
                    True,
                    MANIFEST_NAME,
                    display=list(command),
                    error=(
                        f"Adapter program '{program}' must be one of {sorted(ALLOWED_PROGRAMS)} "
                        "or a relative path inside the workspace."
                    ),
                )
            candidate = (workspace / program).resolve()
            if not _is_within(candidate, workspace) or not candidate.is_file() or not os.access(candidate, os.X_OK):
                return AdapterResolution(
                    True,
                    MANIFEST_NAME,
                    display=list(command),
                    error=f"Adapter program '{program}' must be an executable file inside the workspace.",
                )
            resolved_program = str(candidate)
        return AdapterResolution(
            True,
            MANIFEST_NAME,
            argv=[resolved_program, *command[1:]],
            display=list(command),
        )

    if py_adapter.is_file():
        return AdapterResolution(
            True,
            PYTHON_ADAPTER_NAME,
            argv=[_workspace_python(workspace), PYTHON_ADAPTER_NAME],
            display=["python", PYTHON_ADAPTER_NAME],
        )

    return AdapterResolution(
        False,
        None,
        error=(
            f"Missing learner adapter: add {MANIFEST_NAME} (contract {CONTRACT_VERSION}) "
            f"or {PYTHON_ADAPTER_NAME} at the workspace root."
        ),
    )
