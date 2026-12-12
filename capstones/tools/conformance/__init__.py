"""Instructor-owned, offline capstone conformance suite (Beelzebub B2).

Pure Python standard library. Learner adapters are executed only inside an
explicitly selected local workspace through a fixed argument list, a scoped
environment, a timeout, bounded output capture and a disposable fixture
directory. A subprocess is NOT a security sandbox; it only keeps runs
deterministic and tidy. Imported JSON is always parsed as data, never executed.
"""

from __future__ import annotations

from pathlib import Path

CONTRACT_VERSION = "beelzebub.adapter.v1"
FIXTURE_VERSION = "2026.12.v1"
RUBRIC_VERSION = "2026.12.v1"
VERIFY_REPORT_SCHEMA = "beelzebub.verify_report.v2"

PACKAGE_DIR = Path(__file__).resolve().parent
FIXTURES_DIR = PACKAGE_DIR / "fixtures"
REFERENCE_DIR = PACKAGE_DIR / "_reference"
CAPSTONES_ROOT = PACKAGE_DIR.parent.parent

CAPSTONE_IDS: tuple[str, ...] = tuple(f"cap-0{i}" for i in range(8))

__all__ = [
    "CAPSTONE_IDS",
    "CAPSTONES_ROOT",
    "CONTRACT_VERSION",
    "FIXTURES_DIR",
    "FIXTURE_VERSION",
    "PACKAGE_DIR",
    "REFERENCE_DIR",
    "RUBRIC_VERSION",
    "VERIFY_REPORT_SCHEMA",
]
