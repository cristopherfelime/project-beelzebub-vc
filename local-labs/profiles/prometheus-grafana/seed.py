"""Seed step for the prometheus-grafana local lab."""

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
    dashboard_ok = scenario.validate_dashboard_provisioning(ctx.profile_path)
    if not dashboard_ok:
        raise labkit.StepError("Grafana dashboard provisioning files are missing or invalid")
    if ctx.mode == "local-service":
        runner = ctx.need_runner()
        labkit.require_ok(
            runner.exec("app", ["python3", "-c", "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8090/metrics').status)"], timeout=30),
            "app metrics readiness",
        )
    state = {"dashboard_provisioned": dashboard_ok, "slo_p99_ms": scenario.SLO_P99_MS}
    ctx.save_state("seed", state)
    return state


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("seed", __file__))
