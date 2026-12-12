"""Seed step for the dbt-core local lab."""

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
        store = {
            "raw_customers": scenario.initial_customers(),
            "raw_orders": scenario.initial_orders(),
            "fct_orders": [],
            "snap_customers": [],
        }
        metrics = scenario.run_dbt_build_offline(store)
        labkit.atomic_write_json(scenario.fixture_store_path(ctx), store)
        state = {
            "raw_orders_loaded": len(store["raw_orders"]),
            "fct_row_count": metrics["fct_row_count"],
            "fct_revenue_cents": metrics["fct_revenue_cents"],
            "customer_7_versions": metrics["customer_7_versions"],
        }
    else:
        runner = ctx.need_runner()
        seed_res = labkit.require_ok(
            runner.exec("warehouse", scenario.PSQL, stdin=scenario.seed_sql(ctx.marker("seed")), timeout=120),
            "dbt-core warehouse seed",
        )
        seed_kv = labkit.parse_kv(seed_res.stdout)
        labkit.require_ok(
            runner.exec("dbt", scenario.DBT_BUILD, timeout=180),
            "dbt-core initial build",
        )
        insp_res = labkit.require_ok(
            runner.exec("warehouse", scenario.PSQL, stdin=scenario.inspect_sql(), timeout=60),
            "dbt-core baseline inspect",
        )
        insp_kv = labkit.parse_kv(insp_res.stdout)
        state = {
            "raw_orders_loaded": labkit.as_int(seed_kv, "raw_orders_loaded", 0),
            "fct_row_count": labkit.as_int(insp_kv, "fct_row_count", 0),
            "fct_revenue_cents": labkit.as_int(insp_kv, "fct_revenue_cents", 0),
            "customer_7_versions": labkit.as_int(insp_kv, "customer_7_versions", 0),
        }
    if state["fct_row_count"] != scenario.ORDERS_COUNT:
        raise labkit.StepError(f"expected {scenario.ORDERS_COUNT} fct_orders rows, got {state['fct_row_count']}")
    ctx.save_state("seed", state)
    return state


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("seed", __file__))
