"""Airflow DAG for the Beelzebub daily partition backfill lab.

Also exposes pure-Python ``process_partition`` so both Airflow CLI task runs
and offline-fixture verification use the exact same partition logic.
"""

from __future__ import annotations

import json
import os
from datetime import datetime
from pathlib import Path
from typing import Any

PARTITIONS = [f"2026-10-0{d}" for d in range(1, 8)]


def process_partition(
    data_dir: Path,
    partition_date: str,
    *,
    write_mode: str = "overwrite",
    fail_on_date: str | None = None,
) -> dict[str, Any]:
    """Load one daily partition into ``output_rows.json`` using overwrite or append."""
    if fail_on_date and partition_date == fail_on_date:
        raise RuntimeError(f"simulated upstream failure for partition {partition_date}")
    src_file = Path(data_dir) / "source" / f"{partition_date}.json"
    rows = json.loads(src_file.read_text(encoding="utf-8"))
    out_file = Path(data_dir) / "output_rows.json"
    existing = json.loads(out_file.read_text(encoding="utf-8")) if out_file.exists() else []
    if write_mode == "overwrite":
        kept = [r for r in existing if r["partition_date"] != partition_date]
        updated = kept + rows
    else:
        updated = existing + rows
    out_file.parent.mkdir(parents=True, exist_ok=True)
    out_file.write_text(json.dumps(updated, indent=2) + "\n", encoding="utf-8")
    return {"partition_date": partition_date, "rows_written": len(rows), "write_mode": write_mode}


try:  # pragma: no cover - optional when apache-airflow is installed inside container
    from airflow import DAG
    from airflow.operators.python import PythonOperator

    def _run_task(ds: str, **context: Any) -> dict[str, Any]:
        data_dir = Path(os.environ.get("LAB_DATA_DIR", "/opt/airflow/data/partitions"))
        conf = (context.get("dag_run").conf if context.get("dag_run") else None) or {}
        mode = str(conf.get("write_mode", "overwrite"))
        fail_on = conf.get("fail_on_date")
        return process_partition(data_dir, ds, write_mode=mode, fail_on_date=fail_on)

    with DAG(
        dag_id="beelzebub_daily_partitions",
        start_date=datetime(2026, 10, 1),
        end_date=datetime(2026, 10, 7),
        schedule="@daily",
        catchup=True,
        tags=["beelzebub-lab"],
    ) as dag:
        PythonOperator(task_id="load_daily_partition", python_callable=_run_task)
except ImportError:
    dag = None
