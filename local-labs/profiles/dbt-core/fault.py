"""Controlled fault step for the dbt-core local lab."""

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
        store = labkit.read_json(scenario.fixture_store_path(ctx))
        if not isinstance(store, dict):
            raise labkit.StepError("fixture warehouse missing; run seed first")
        store["raw_orders"].extend(scenario.fault_order_events(store["raw_orders"]))
        for cust in store["raw_customers"]:
            if int(cust["customer_id"]) == scenario.CHANGED_CUSTOMER_ID:
                cust["tier"] = "enterprise"
                cust["updated_at"] = "2026-10-12 00:00:00"
        labkit.atomic_write_json(scenario.fixture_store_path(ctx), store)
        metrics = scenario.measure_offline(store)
        state = {
            "fct_row_count": metrics["fct_row_count"],
            "fct_revenue_cents": metrics["fct_revenue_cents"],
            "source_revenue_cents": metrics["source_revenue_cents"],
            "revenue_delta_cents": metrics["revenue_delta_cents"],
            "customer_7_versions": metrics["customer_7_versions"],
            "checksum": metrics["checksum"],
        }
    else:
        runner = ctx.need_runner()
        res = labkit.require_ok(
            runner.exec("warehouse", scenario.PSQL, stdin=scenario.fault_sql(ctx.marker("fault")), timeout=120),
            "dbt-core fault injection",
        )
        kv = labkit.parse_kv(res.stdout)
        fct_rev = labkit.as_int(kv, "fct_revenue_cents", 0)
        src_rev = labkit.as_int(kv, "source_revenue_cents", 0)
        state = {
            "fct_row_count": labkit.as_int(kv, "fct_row_count", 0),
            "fct_revenue_cents": fct_rev,
            "source_revenue_cents": src_rev,
            "revenue_delta_cents": fct_rev - src_rev,
            "customer_7_versions": labkit.as_int(kv, "customer_7_versions", 0),
            "checksum": kv.get("checksum", ""),
        }
    if state["revenue_delta_cents"] == 0:
        raise labkit.StepError("fault did not produce expected stale revenue drift")
    ctx.save_state("fault", state)
    return state


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("fault", __file__))
