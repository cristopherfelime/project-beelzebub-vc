"""Seed step for the spark local lab."""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

LOCAL_LABS_DIR = Path(__file__).resolve().parents[2]
if str(LOCAL_LABS_DIR) not in sys.path:
    sys.path.insert(0, str(LOCAL_LABS_DIR))

import labkit  # noqa: E402

scenario = labkit.load_sibling(__file__, "scenario")


def run(ctx: labkit.LabContext) -> dict[str, Any]:
    state = {
        "total_rows": 50_000,
        "merchants": 100,
        "hot_key_percent": 70,
        "shuffle_partitions": 8,
    }
    if ctx.mode == "local-service":
        runner = ctx.need_runner()
        labkit.require_ok(
            runner.exec("spark", ["test", "-f", "/opt/lab/jobs/skew_job.py"], timeout=30),
            "spark verify job mounted",
        )
    ctx.save_state("seed", state)
    return state


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("seed", __file__))
