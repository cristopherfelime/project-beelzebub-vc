"""Instructor-only reference adapters (valid + realistic broken) for cap-00..cap-07.

Kept strictly outside learner imports for verifier self-tests and conformance
suite validation. Each adapter script is standalone Python stdlib and implements
the ``beelzebub.adapter.v1`` CLI contract (``--input <path> --output <path>``).
"""

from __future__ import annotations

import shutil
from pathlib import Path

REFERENCE_ROOT = Path(__file__).resolve().parent


def adapter_script_path(capstone_id: str, *, valid: bool = True) -> Path:
    slug = capstone_id.replace("-", "_")
    variant = "valid" if valid else "broken"
    path = REFERENCE_ROOT / f"{slug}_{variant}.py"
    if not path.is_file():
        raise FileNotFoundError(f"Missing reference adapter: {path}")
    return path


def install_reference_adapter(workspace: Path, capstone_id: str, *, valid: bool = True) -> Path:
    src = adapter_script_path(capstone_id, valid=valid)
    dst = workspace / "beelzebub_adapter.py"
    shutil.copyfile(src, dst)
    return dst
