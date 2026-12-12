"""Machine verification step (salted plan comparison) for the spark local lab."""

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
    fault_state = ctx.load_state("fault") or scenario.simulate("plain")
    if ctx.mode == "offline-fixture":
        after = scenario.simulate("salted")
    else:
        runner = ctx.need_runner()
        out = labkit.require_ok(runner.exec("spark", scenario.spark_submit_argv("salted"), timeout=180), "spark salted plan")
        kv = labkit.parse_kv(out.stdout)
        after = {
            "plan": "salted",
            "total_rows": labkit.as_int(kv, "total_rows", 50_000),
            "merchants": labkit.as_int(kv, "merchants", 100),
            "max_partition_rows": labkit.as_int(kv, "max_partition_rows", 0),
            "median_partition_rows": labkit.as_int(kv, "median_partition_rows", 1),
            "imbalance_ratio": labkit.as_float(kv, "imbalance_ratio", 99.0),
            "aggregate_checksum": kv.get("aggregate_checksum", ""),
        }

    same_aggregates = bool(after["aggregate_checksum"]) and after["aggregate_checksum"] == fault_state.get("aggregate_checksum")
    balanced = 0.0 < float(after["imbalance_ratio"]) <= scenario.IMBALANCE_THRESHOLD
    improved = float(after["imbalance_ratio"]) < float(fault_state.get("imbalance_ratio", 99.0))

    checks = [
        labkit.check("aggregates_identical", same_aggregates, f"plain={fault_state.get('aggregate_checksum')} salted={after['aggregate_checksum']}"),
        labkit.check("imbalance_under_threshold", balanced, f"salted_imbalance_ratio={after['imbalance_ratio']} (limit {scenario.IMBALANCE_THRESHOLD})"),
        labkit.check("imbalance_improved", improved, f"imbalance_ratio {fault_state.get('imbalance_ratio')} -> {after['imbalance_ratio']}"),
    ]
    return {
        "checks": checks,
        "before_after_metrics": {
            "before": {
                "plan": "plain",
                "max_partition_rows": int(fault_state.get("max_partition_rows", 0)),
                "median_partition_rows": int(fault_state.get("median_partition_rows", 0)),
                "imbalance_ratio": float(fault_state.get("imbalance_ratio", 0.0)),
            },
            "after": {
                "plan": "salted",
                "max_partition_rows": int(after["max_partition_rows"]),
                "median_partition_rows": int(after["median_partition_rows"]),
                "imbalance_ratio": float(after["imbalance_ratio"]),
                "aggregates_identical": same_aggregates,
            },
        },
    }


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("verify", __file__))
