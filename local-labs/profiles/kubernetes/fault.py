"""Controlled fault step (unhealthy v2 release) for the kubernetes local lab."""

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
    if ctx.mode == "offline-fixture":
        cur = labkit.read_json(ctx.fixture_dir / "cluster_state.json") or scenario.initial_cluster_state()
        updated = scenario.apply_unhealthy_v2(cur)
        labkit.atomic_write_json(ctx.fixture_dir / "cluster_state.json", updated)
    else:
        runner = ctx.need_runner()
        bad = ctx.profile_path / "release-v2-unhealthy.yaml"
        labkit.require_ok(runner.kubectl("apply", "-f", str(bad), timeout=60), "kubectl apply v2 unhealthy")
        res = labkit.require_ok(
            runner.kubectl(
                "get",
                f"deployment/{scenario.DEPLOYMENT}",
                "-n",
                scenario.NAMESPACE,
                "-o",
                "jsonpath={.status.readyReplicas}",
                timeout=30,
            ),
            "kubectl get readyReplicas",
        )
        ready = int(res.stdout.strip() or "0")
        updated = scenario.apply_unhealthy_v2(scenario.initial_cluster_state())
        updated["ready_replicas"] = ready
        updated["min_ready_observed"] = ready
    ctx.save_state("fault", updated)
    return {
        "ready_replicas": updated["ready_replicas"],
        "unready_surge_pods": updated["unready_surge_pods"],
        "rollout_status": updated["rollout_status"],
        "probe_error_rate": updated["probe_error_rate"],
    }


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("fault", __file__))
