"""Deterministic queueing + saturation-latency simulator for prometheus-grafana lab."""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

SLO_P99_MS = 150.0
MIN_CORRELATION = 0.70
ADMISSION_CAP = 8


def _percentile(sorted_vals: list[float], pct: float) -> float:
    if not sorted_vals:
        return 0.0
    idx = int(math.ceil((pct / 100.0) * len(sorted_vals))) - 1
    idx = max(0, min(len(sorted_vals) - 1, idx))
    return round(sorted_vals[idx], 2)


def pearson_r(xs: list[float], ys: list[float]) -> float:
    n = min(len(xs), len(ys))
    if n < 2:
        return 0.0
    mx = sum(xs[:n]) / n
    my = sum(ys[:n]) / n
    num = sum((xs[i] - mx) * (ys[i] - my) for i in range(n))
    den_x = math.sqrt(sum((xs[i] - mx) ** 2 for i in range(n)))
    den_y = math.sqrt(sum((ys[i] - my) ** 2 for i in range(n)))
    if den_x == 0.0 or den_y == 0.0:
        return 0.0
    return round(num / (den_x * den_y), 4)


def simulate_load(*, admission_cap: int | None) -> dict[str, Any]:
    """Simulate 240 requests across deterministic concurrency ramp (2..32)."""
    workers = 8
    base_service_ms = 22.0
    latencies: list[float] = []
    saturations: list[float] = []
    window_lats: list[float] = []
    rejected = 0

    for tick in range(24):
        concurrency = 2 + int((tick % 12) * 2.7)
        if admission_cap is not None and concurrency > admission_cap:
            rejected += concurrency - admission_cap
            admitted = admission_cap
        else:
            admitted = concurrency
        sat = round(min(0.99, admitted / 32.0), 4)
        queue_depth = max(0, admitted - workers)
        tick_lats: list[float] = []
        for req in range(10):
            jitter = (req * 3.1) + ((tick * 1.7) % 9.0)
            queue_wait = queue_depth * 18.5 + (queue_depth ** 1.35) * 4.0
            lat = round(base_service_ms + jitter + queue_wait, 2)
            latencies.append(lat)
            tick_lats.append(lat)
        saturations.append(sat)
        window_lats.append(sum(tick_lats) / len(tick_lats))

    latencies.sort()
    return {
        "p50_ms": _percentile(latencies, 50),
        "p95_ms": _percentile(latencies, 95),
        "p99_ms": _percentile(latencies, 99),
        "peak_saturation": max(saturations),
        "rejected_requests": rejected,
        "saturation_latency_r": pearson_r(saturations, window_lats),
        "samples": len(latencies),
    }


def validate_dashboard_provisioning(profile_path: Path) -> bool:
    dash = profile_path / "grafana" / "dashboards" / "lab_latency.json"
    ds = profile_path / "grafana" / "provisioning" / "datasources" / "prometheus.yml"
    prov = profile_path / "grafana" / "provisioning" / "dashboards" / "dashboards.yml"
    if not (dash.is_file() and ds.is_file() and prov.is_file()):
        return False
    doc = json.loads(dash.read_text(encoding="utf-8"))
    panels = doc.get("panels") or []
    return doc.get("uid") == "beelzebub-lab-latency" and len(panels) >= 3
