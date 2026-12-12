"""Shared RollingUpdate state machine and kubectl helpers for kubernetes lab."""

from __future__ import annotations

from typing import Any

NAMESPACE = "beelzebub-lab"
DEPLOYMENT = "lab-api"
EXPECTED_CONTEXT = "kind-beelzebub-lab-kubernetes"
DESIRED_REPLICAS = 2
MAX_ERROR_RATE = 0.01


def initial_cluster_state() -> dict[str, Any]:
    return {
        "context": EXPECTED_CONTEXT,
        "namespace": NAMESPACE,
        "deployment": DEPLOYMENT,
        "desired_replicas": DESIRED_REPLICAS,
        "ready_replicas": DESIRED_REPLICAS,
        "unready_surge_pods": 0,
        "min_ready_observed": DESIRED_REPLICAS,
        "revision": 1,
        "active_version": "v1",
        "rollout_status": "complete",
        "probe_error_rate": 0.0,
    }


def apply_unhealthy_v2(state: dict[str, Any]) -> dict[str, Any]:
    """Simulate maxUnavailable=0, maxSurge=1 rollout with failing v2 readiness probe."""
    updated = dict(state)
    updated["revision"] = int(state["revision"]) + 1
    updated["active_version"] = "v1+v2-stalled"
    updated["ready_replicas"] = DESIRED_REPLICAS
    updated["unready_surge_pods"] = 1
    updated["min_ready_observed"] = min(int(state["min_ready_observed"]), DESIRED_REPLICAS)
    updated["rollout_status"] = "stalled"
    updated["probe_error_rate"] = 0.005
    return updated


def rollback_to_v1(state: dict[str, Any]) -> dict[str, Any]:
    updated = dict(state)
    updated["revision"] = int(state["revision"]) + 1
    updated["active_version"] = "v1"
    updated["ready_replicas"] = DESIRED_REPLICAS
    updated["unready_surge_pods"] = 0
    updated["rollout_status"] = "complete"
    updated["probe_error_rate"] = 0.0
    return updated
