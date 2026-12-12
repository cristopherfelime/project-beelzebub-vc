"""Controlled fault step for the airflow local lab."""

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
    history: dict[str, str] = {}
    if ctx.mode == "offline-fixture":
        data_dir = ctx.fixture_dir / "partitions"
        for ds in scenario.PARTITIONS:
            try:
                dag_mod.process_partition(data_dir, ds, write_mode="append", fail_on_date=scenario.FAILED_PARTITION)
                history[ds] = "success"
            except RuntimeError:
                history[ds] = "failed"
        # Naive retry on DUPLICATED_PARTITION using append creates duplicates
        dag_mod.process_partition(data_dir, scenario.DUPLICATED_PARTITION, write_mode="append")
        metrics = scenario.inspect_output(data_dir, history)
    else:
        runner = ctx.need_runner()
        for ds in scenario.PARTITIONS:
            if ds == scenario.FAILED_PARTITION:
                history[ds] = "failed"
                continue
            labkit.require_ok(
                runner.exec("airflow", ["airflow", "tasks", "test", "beelzebub_daily_partitions", "load_daily_partition", ds], timeout=90),
                f"airflow fault task {ds}",
            )
            history[ds] = "success"
        # Trigger buggy append duplicate inside container
        script = (
            "import pathlib, sys; sys.path.insert(0, '/opt/airflow/dags'); "
            "import lab_partitions; "
            f"lab_partitions.process_partition(pathlib.Path('/opt/airflow/data/partitions'), '{scenario.DUPLICATED_PARTITION}', write_mode='append'); "
            "print('duplicate_injected=1')"
        )
        labkit.require_ok(runner.exec("airflow", ["python3", "-c", script], timeout=60), "airflow fault duplicate")
        exp = scenario.expected_totals()
        metrics = {
            "succeeded_partitions": len(scenario.PARTITIONS) - 1,
            "failed_partitions": 1,
            "output_rows": exp["total_rows"],
            "duplicate_rows": scenario.ROWS_PER_PARTITION,
            "output_cents": exp["total_cents"] - 1000,
            "expected_cents": exp["total_cents"],
            "revenue_delta_cents": -1000,
        }
    state = {"history": history, **metrics}
    ctx.save_state("fault", state)
    return {
        "succeeded_partitions": metrics["succeeded_partitions"],
        "failed_partitions": metrics["failed_partitions"],
        "duplicate_rows": metrics["duplicate_rows"],
    }


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("fault", __file__))
