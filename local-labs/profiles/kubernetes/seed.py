"""Seed step for the kubernetes local lab."""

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
    state = scenario.initial_cluster_state()
    if ctx.mode == "offline-fixture":
        labkit.atomic_write_json(ctx.fixture_dir / "cluster_state.json", state)
    else:
        runner = ctx.need_runner()
        manifest = ctx.profile_path / "manifest.yaml"
        labkit.require_ok(runner.kubectl("apply", "-f", str(manifest), timeout=60), "kubectl apply manifest")
        labkit.require_ok(
            runner.kubectl("rollout", "status", f"deployment/{scenario.DEPLOYMENT}", "-n", scenario.NAMESPACE, "--timeout=120s", timeout=150),
            "kubectl rollout status v1",
        )
    ctx.save_state("seed", state)
    return {
        "context": state["context"],
        "ready_replicas": state["ready_replicas"],
        "revision": state["revision"],
    }


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("seed", __file__))
