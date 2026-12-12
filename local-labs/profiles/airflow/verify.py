"""Machine verification step for the airflow local lab."""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

LOCAL_LABS_DIR = Path(__file__).resolve().parents[2]
if str(LOCAL_LABS_DIR) not in sys.path:
    sys.path.insert(0, str(LOCAL_LABS_DIR))

import labkit  # noqa: E402

scenario = labkit.load_sibling(__file__, "scenario")
dag_mod = labkit.load_module_from(Path(__file__).resolve().parent / "dags" / "lab_partitions.py", "beelzebub_lab_airflow_dag")


def run(ctx: labkit.LabContext) -> dict[str, Any]:
    fault_state = ctx.load_state("fault") or {}
    exp = scenario.expected_totals()
    history: dict[str, str] = {}

    if ctx.mode == "offline-fixture":
        data_dir = ctx.fixture_dir / "partitions"
        # Idempotent overwrite backfill across all 7 partitions
        for ds in scenario.PARTITIONS:
            dag_mod.process_partition(data_dir, ds, write_mode="overwrite")
            history[ds] = "success"
        # Second pass on DUPLICATED_PARTITION proves idempotency
        dag_mod.process_partition(data_dir, scenario.DUPLICATED_PARTITION, write_mode="overwrite")
        after = scenario.inspect_output(data_dir, history)
    else:
        runner = ctx.need_runner()
        labkit.require_ok(
            runner.exec(
                "airflow",
                [
                    "airflow",
                    "dags",
                    "backfill",
                    "--reset-dagruns",
                    "--yes",
                    "-s",
                    scenario.PARTITIONS[0],
                    "-e",
                    scenario.PARTITIONS[-1],
                    "beelzebub_daily_partitions",
                ],
                timeout=300,
            ),
            "airflow backfill",
        )
        script = (
            "import json, pathlib; "
            "rows = json.loads(pathlib.Path('/opt/airflow/data/partitions/output_rows.json').read_text()); "
            "keys = [(r['partition_date'], r['event_id']) for r in rows]; "
            "print(f'output_rows={len(rows)}'); "
            "print(f'duplicate_rows={len(keys) - len(set(keys))}'); "
            "print(f'output_cents={sum(int(r[\"amount_cents\"]) for r in rows)}')"
        )
        res = labkit.require_ok(runner.exec("airflow", ["python3", "-c", script], timeout=60), "airflow inspect")
        kv = labkit.parse_kv(res.stdout)
        out_cents = labkit.as_int(kv, "output_cents", 0)
        after = {
            "succeeded_partitions": len(scenario.PARTITIONS),
            "failed_partitions": 0,
            "output_rows": labkit.as_int(kv, "output_rows", 0),
            "duplicate_rows": labkit.as_int(kv, "duplicate_rows", -1),
            "output_cents": out_cents,
            "expected_cents": exp["total_cents"],
            "revenue_delta_cents": out_cents - exp["total_cents"],
        }

    checks = [
        labkit.check(
            "all_partitions_succeeded",
            after["succeeded_partitions"] == exp["partitions"] and after["failed_partitions"] == 0,
            f"succeeded={after['succeeded_partitions']} of {exp['partitions']}",
        ),
        labkit.check(
            "zero_duplicate_rows",
            after["duplicate_rows"] == 0 and after["output_rows"] == exp["total_rows"],
            f"output_rows={after['output_rows']} duplicate_rows={after['duplicate_rows']}",
        ),
        labkit.check(
            "totals_reconcile",
            after["revenue_delta_cents"] == 0 and after["output_cents"] == exp["total_cents"],
            f"output_cents={after['output_cents']} delta={after['revenue_delta_cents']}",
        ),
    ]
    return {
        "checks": checks,
        "before_after_metrics": {
            "before": {
                "succeeded_partitions": int(fault_state.get("succeeded_partitions", 6)),
                "failed_partitions": int(fault_state.get("failed_partitions", 1)),
                "duplicate_rows": int(fault_state.get("duplicate_rows", scenario.ROWS_PER_PARTITION)),
            },
            "after": {
                "succeeded_partitions": int(after["succeeded_partitions"]),
                "failed_partitions": int(after["failed_partitions"]),
                "output_rows": int(after["output_rows"]),
                "duplicate_rows": int(after["duplicate_rows"]),
                "revenue_delta_cents": int(after["revenue_delta_cents"]),
            },
        },
    }


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("verify", __file__))
