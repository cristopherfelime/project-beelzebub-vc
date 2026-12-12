"""Machine verification step for the dbt-core local lab."""

from __future__ import annotations

import re
import sys
from pathlib import Path
from typing import Any

LOCAL_LABS_DIR = Path(__file__).resolve().parents[2]
if str(LOCAL_LABS_DIR) not in sys.path:
    sys.path.insert(0, str(LOCAL_LABS_DIR))

import labkit  # noqa: E402

scenario = labkit.load_sibling(__file__, "scenario")


def run(ctx: labkit.LabContext) -> dict[str, Any]:
    fault_state = ctx.load_state("fault") or {}
    truth = scenario.expected_truth(after_fault=True)

    if ctx.mode == "offline-fixture":
        store = labkit.read_json(scenario.fixture_store_path(ctx))
        if not isinstance(store, dict):
            raise labkit.StepError("fixture warehouse missing; run seed first")
        run1 = scenario.run_dbt_build_offline(store)
        run2 = scenario.run_dbt_build_offline(store)
        labkit.atomic_write_json(scenario.fixture_store_path(ctx), store)
        build1_ok = True
        build2_ok = True
        tests_ok = bool(run1["schema_tests_passed"] and run2["schema_tests_passed"])
    else:
        runner = ctx.need_runner()
        res1 = runner.exec("dbt", scenario.DBT_BUILD, timeout=180)
        build1_ok = res1.ok
        insp1 = labkit.require_ok(
            runner.exec("warehouse", scenario.PSQL, stdin=scenario.inspect_sql(), timeout=60),
            "dbt-core inspect run 1",
        )
        kv1 = labkit.parse_kv(insp1.stdout)
        run1 = {
            "fct_row_count": labkit.as_int(kv1, "fct_row_count", 0),
            "fct_revenue_cents": labkit.as_int(kv1, "fct_revenue_cents", 0),
            "source_revenue_cents": labkit.as_int(kv1, "source_revenue_cents", 0),
            "revenue_delta_cents": labkit.as_int(kv1, "fct_revenue_cents", 0) - labkit.as_int(kv1, "source_revenue_cents", 0),
            "checksum": kv1.get("checksum", ""),
            "customer_7_versions": labkit.as_int(kv1, "customer_7_versions", 0),
        }
        res2 = runner.exec("dbt", scenario.DBT_BUILD, timeout=180)
        build2_ok = res2.ok
        insp2 = labkit.require_ok(
            runner.exec("warehouse", scenario.PSQL, stdin=scenario.inspect_sql(), timeout=60),
            "dbt-core inspect run 2",
        )
        kv2 = labkit.parse_kv(insp2.stdout)
        run2 = {
            "fct_row_count": labkit.as_int(kv2, "fct_row_count", 0),
            "fct_revenue_cents": labkit.as_int(kv2, "fct_revenue_cents", 0),
            "source_revenue_cents": labkit.as_int(kv2, "source_revenue_cents", 0),
            "revenue_delta_cents": labkit.as_int(kv2, "fct_revenue_cents", 0) - labkit.as_int(kv2, "source_revenue_cents", 0),
            "checksum": kv2.get("checksum", ""),
            "customer_7_versions": labkit.as_int(kv2, "customer_7_versions", 0),
        }
        combined_out = res1.stdout + "\n" + res2.stdout
        tests_ok = build1_ok and build2_ok and not re.search(r"\bERROR=[1-9]\d*", combined_out)

    second_run_stable = (
        build2_ok
        and run1["fct_row_count"] == run2["fct_row_count"] == truth["row_count"]
        and run1["fct_revenue_cents"] == run2["fct_revenue_cents"] == truth["revenue_cents"]
        and bool(run1["checksum"])
        and run1["checksum"] == run2["checksum"]
        and run1["customer_7_versions"] == run2["customer_7_versions"] == 2
    )

    checks = [
        labkit.check("dbt_build_passed", build1_ok and build2_ok, f"run1_ok={build1_ok} run2_ok={build2_ok}"),
        labkit.check("schema_tests_passed", tests_ok, f"unique_not_null_tests={tests_ok}"),
        labkit.check(
            "late_update_reconciled",
            run2["revenue_delta_cents"] == 0 and run2["fct_revenue_cents"] == truth["revenue_cents"],
            f"fct_revenue_cents={run2['fct_revenue_cents']} delta={run2['revenue_delta_cents']}",
        ),
        labkit.check(
            "snapshot_two_versions",
            run2["customer_7_versions"] == 2,
            f"customer_7_versions={run2['customer_7_versions']} (expected 2)",
        ),
        labkit.check(
            "second_run_idempotent",
            second_run_stable,
            f"rows={run1['fct_row_count']}->{run2['fct_row_count']} checksum_match={run1['checksum'] == run2['checksum']}",
        ),
    ]
    return {
        "checks": checks,
        "before_after_metrics": {
            "before": {
                "fct_row_count": int(fault_state.get("fct_row_count", scenario.ORDERS_COUNT)),
                "revenue_delta_cents": int(fault_state.get("revenue_delta_cents", -scenario.LATE_DELTA_CENTS)),
                "customer_7_versions": int(fault_state.get("customer_7_versions", 1)),
            },
            "after": {
                "fct_row_count": int(run2["fct_row_count"]),
                "fct_revenue_cents": int(run2["fct_revenue_cents"]),
                "revenue_delta_cents": int(run2["revenue_delta_cents"]),
                "customer_7_versions": int(run2["customer_7_versions"]),
                "second_run_idempotent": bool(second_run_stable),
            },
        },
    }


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("verify", __file__))
