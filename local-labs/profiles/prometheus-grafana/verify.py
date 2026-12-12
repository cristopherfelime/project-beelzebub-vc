"""Machine verification step (admission control recovery) for prometheus-grafana lab."""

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
    fault_state = ctx.load_state("fault") or scenario.simulate_load(admission_cap=None)
    dashboard_ok = scenario.validate_dashboard_provisioning(ctx.profile_path)
    after = scenario.simulate_load(admission_cap=scenario.ADMISSION_CAP)
    if ctx.mode == "local-service":
        runner = ctx.need_runner()
        labkit.require_ok(
            runner.exec("grafana", ["test", "-f", "/var/lib/grafana/dashboards/lab_latency.json"], timeout=30),
            "grafana dashboard file check",
        )

    corr = float(fault_state.get("saturation_latency_r", 0.0))
    checks = [
        labkit.check("dashboard_reproducible", dashboard_ok, f"lab_latency_dashboard_valid={dashboard_ok}"),
        labkit.check(
            "saturation_correlates_with_latency",
            corr >= scenario.MIN_CORRELATION,
            f"pearson_r={corr} (min {scenario.MIN_CORRELATION})",
        ),
        labkit.check(
            "p99_restored_under_slo",
            float(after["p99_ms"]) <= scenario.SLO_P99_MS and float(after["p99_ms"]) < float(fault_state.get("p99_ms", 999.0)),
            f"p99_ms {fault_state.get('p99_ms')} -> {after['p99_ms']} (slo {scenario.SLO_P99_MS})",
        ),
        labkit.check(
            "admission_control_active",
            int(after["rejected_requests"]) > 0,
            f"shed_requests={after['rejected_requests']} cap={scenario.ADMISSION_CAP}",
        ),
    ]
    return {
        "checks": checks,
        "before_after_metrics": {
            "before": {
                "p50_ms": float(fault_state.get("p50_ms", 0.0)),
                "p95_ms": float(fault_state.get("p95_ms", 0.0)),
                "p99_ms": float(fault_state.get("p99_ms", 0.0)),
                "peak_saturation": float(fault_state.get("peak_saturation", 0.0)),
                "saturation_latency_r": corr,
            },
            "after": {
                "p50_ms": float(after["p50_ms"]),
                "p95_ms": float(after["p95_ms"]),
                "p99_ms": float(after["p99_ms"]),
                "peak_saturation": float(after["peak_saturation"]),
                "rejected_requests": int(after["rejected_requests"]),
            },
        },
    }


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("verify", __file__))
