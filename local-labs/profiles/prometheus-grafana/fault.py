"""Controlled fault step (unbounded saturation overload) for prometheus-grafana lab."""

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
    overloaded = scenario.simulate_load(admission_cap=None)
    if ctx.mode == "local-service":
        runner = ctx.need_runner()
        labkit.require_ok(
            runner.exec("prometheus", ["promtool", "check", "config", "/etc/prometheus/prometheus.yml"], timeout=30),
            "prometheus config check",
        )
    if overloaded["p99_ms"] <= scenario.SLO_P99_MS:
        raise labkit.StepError("fault load did not breach p99 SLO")
    ctx.save_state("fault", overloaded)
    return overloaded


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("fault", __file__))
