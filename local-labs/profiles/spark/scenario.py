"""Shared scenario wrapper for the spark local lab."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import labkit

IMBALANCE_THRESHOLD = 2.5
_JOB_MOD = labkit.load_module_from(Path(__file__).resolve().parent / "jobs" / "skew_job.py", "beelzebub_lab_spark_job")


def simulate(plan: str) -> dict[str, Any]:
    return _JOB_MOD.simulate_plan(plan)


def spark_submit_argv(plan: str) -> list[str]:
    return [
        "/opt/spark/bin/spark-submit",
        "--master",
        "local[2]",
        "/opt/lab/jobs/skew_job.py",
        "--plan",
        plan,
    ]
