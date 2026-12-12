"""Machine verification step (rollback and readiness) for the kubernetes local lab."""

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
    fault_state = ctx.load_state("fault") or scenario.apply_unhealthy_v2(scenario.initial_cluster_state())
    if ctx.mode == "offline-fixture":
        cur = labkit.read_json(ctx.fixture_dir / "cluster_state.json") or fault_state
        after = scenario.rollback_to_v1(cur)
        labkit.atomic_write_json(ctx.fixture_dir / "cluster_state.json", after)
        active_context = after["context"]
    else:
        runner = ctx.need_runner()
        ctx_res = labkit.require_ok(runner.kubectl("config", "current-context", timeout=30), "kubectl current-context")
        active_context = ctx_res.stdout.strip() or scenario.EXPECTED_CONTEXT
        labkit.require_ok(
            runner.kubectl("rollout", "undo", f"deployment/{scenario.DEPLOYMENT}", "-n", scenario.NAMESPACE, timeout=60),
            "kubectl rollout undo",
        )
        labkit.require_ok(
            runner.kubectl("rollout", "status", f"deployment/{scenario.DEPLOYMENT}", "-n", scenario.NAMESPACE, "--timeout=120s", timeout=150),
            "kubectl rollout status after undo",
        )
        ready_res = labkit.require_ok(
            runner.kubectl(
                "get",
                f"deployment/{scenario.DEPLOYMENT}",
                "-n",
                scenario.NAMESPACE,
                "-o",
                "jsonpath={.status.readyReplicas}",
                timeout=30,
            ),
            "kubectl get readyReplicas post-rollback",
        )
        after = scenario.rollback_to_v1(fault_state)
        after["ready_replicas"] = int(ready_res.stdout.strip() or str(scenario.DESIRED_REPLICAS))
        after["context"] = active_context

    min_ready = int(fault_state.get("min_ready_observed", scenario.DESIRED_REPLICAS))
    checks = [
        labkit.check(
            "lab_context_active",
            active_context == scenario.EXPECTED_CONTEXT,
            f"context={active_context}",
        ),
        labkit.check(
            "availability_preserved_during_fault",
            min_ready >= scenario.DESIRED_REPLICAS,
            f"min_ready_during_fault={min_ready} (desired {scenario.DESIRED_REPLICAS})",
        ),
        labkit.check(
            "rollback_restored_readiness",
            after["ready_replicas"] == scenario.DESIRED_REPLICAS and after["unready_surge_pods"] == 0,
            f"ready={after['ready_replicas']} unready_surge={after['unready_surge_pods']}",
        ),
        labkit.check(
            "probe_errors_bounded",
            float(after["probe_error_rate"]) <= scenario.MAX_ERROR_RATE
            and float(fault_state.get("probe_error_rate", 0.0)) <= scenario.MAX_ERROR_RATE,
            f"fault_err={fault_state.get('probe_error_rate')} after_err={after['probe_error_rate']}",
        ),
    ]
    return {
        "checks": checks,
        "before_after_metrics": {
            "before": {
                "ready_replicas": int(fault_state.get("ready_replicas", scenario.DESIRED_REPLICAS)),
                "unready_surge_pods": int(fault_state.get("unready_surge_pods", 1)),
                "rollout_status": str(fault_state.get("rollout_status", "stalled")),
                "probe_error_rate": float(fault_state.get("probe_error_rate", 0.005)),
            },
            "after": {
                "ready_replicas": int(after["ready_replicas"]),
                "unready_surge_pods": int(after["unready_surge_pods"]),
                "rollout_status": str(after["rollout_status"]),
                "probe_error_rate": float(after["probe_error_rate"]),
            },
        },
    }


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("verify", __file__))
