"""Controlled fault step (naive keyword-overlap baseline) for the local-model lab."""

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
    spec = scenario.load_spec(ctx.profile_path)
    baseline = scenario.evaluate_strategy("keyword_overlap", spec)
    ctx.save_state("fault", baseline)
    return baseline


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("fault", __file__))
