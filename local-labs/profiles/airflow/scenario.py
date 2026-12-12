"""Shared deterministic partition scenario for the airflow local lab."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

PARTITIONS = [f"2026-10-0{d}" for d in range(1, 8)]
ROWS_PER_PARTITION = 20
FAILED_PARTITION = "2026-10-04"
DUPLICATED_PARTITION = "2026-10-03"


def source_rows_for(partition_date: str) -> list[dict[str, Any]]:
    day = int(partition_date.rsplit("-", 1)[1])
    return [
        {
            "partition_date": partition_date,
            "event_id": f"{partition_date}-evt-{idx:03d}",
            "amount_cents": 500 + ((day * 97 + idx * 41) % 4500),
        }
        for idx in range(1, ROWS_PER_PARTITION + 1)
    ]


def expected_totals() -> dict[str, int]:
    total_rows = 0
    total_cents = 0
    for ds in PARTITIONS:
        rows = source_rows_for(ds)
        total_rows += len(rows)
        total_cents += sum(r["amount_cents"] for r in rows)
    return {"partitions": len(PARTITIONS), "total_rows": total_rows, "total_cents": total_cents}


def seed_sources(data_dir: Path) -> dict[str, int]:
    src_dir = data_dir / "source"
    src_dir.mkdir(parents=True, exist_ok=True)
    out_file = data_dir / "output_rows.json"
    if out_file.exists():
        out_file.unlink()
    for ds in PARTITIONS:
        (src_dir / f"{ds}.json").write_text(json.dumps(source_rows_for(ds), indent=2) + "\n", encoding="utf-8")
    return expected_totals()


def inspect_output(data_dir: Path, task_history: dict[str, str]) -> dict[str, Any]:
    out_file = data_dir / "output_rows.json"
    rows = json.loads(out_file.read_text(encoding="utf-8")) if out_file.exists() else []
    keys = [(r["partition_date"], r["event_id"]) for r in rows]
    duplicates = len(keys) - len(set(keys))
    output_cents = sum(int(r["amount_cents"]) for r in rows)
    exp = expected_totals()
    succeeded = sum(1 for ds in PARTITIONS if task_history.get(ds) == "success")
    failed = sum(1 for ds in PARTITIONS if task_history.get(ds) != "success")
    return {
        "succeeded_partitions": succeeded,
        "failed_partitions": failed,
        "output_rows": len(rows),
        "duplicate_rows": duplicates,
        "output_cents": output_cents,
        "expected_cents": exp["total_cents"],
        "revenue_delta_cents": output_cents - exp["total_cents"],
    }
