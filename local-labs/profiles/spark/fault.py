"""Controlled fault step (unsalted skewed plan) for the spark local lab."""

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
        res = scenario.simulate("plain")
    else:
        runner = ctx.need_runner()
        out = labkit.require_ok(runner.exec("spark", scenario.spark_submit_argv("plain"), timeout=180), "spark plain plan")
        kv = labkit.parse_kv(out.stdout)
        res = {
            "plan": "plain",
            "total_rows": labkit.as_int(kv, "total_rows", 50_000),
            "merchants": labkit.as_int(kv, "merchants", 100),
            "max_partition_rows": labkit.as_int(kv, "max_partition_rows", 0),
            "median_partition_rows": labkit.as_int(kv, "median_partition_rows", 1),
            "imbalance_ratio": labkit.as_float(kv, "imbalance_ratio", 0.0),
            "aggregate_checksum": kv.get("aggregate_checksum", ""),
        }
    if res["imbalance_ratio"] <= scenario.IMBALANCE_THRESHOLD:
        raise labkit.StepError("plain plan did not exhibit expected key skew")
    ctx.save_state("fault", res)
    return res


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("fault", __file__))
