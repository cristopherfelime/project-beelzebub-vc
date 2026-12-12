"""Seed step for the airflow local lab."""

from __future__ import annotations

import json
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
        totals = scenario.seed_sources(ctx.fixture_dir / "partitions")
    else:
        runner = ctx.need_runner()
        payload = json.dumps({ds: scenario.source_rows_for(ds) for ds in scenario.PARTITIONS})
        script = (
            "import json, pathlib, sys; "
            "base = pathlib.Path('/opt/airflow/data/partitions'); "
            "src = base / 'source'; src.mkdir(parents=True, exist_ok=True); "
            "out = base / 'output_rows.json'; out.unlink(missing_ok=True); "
            "data = json.loads(sys.stdin.read()); "
            "[ (src / f'{k}.json').write_text(json.dumps(v)) for k, v in data.items() ]; "
            "print(f'partitions={len(data)}')"
        )
        labkit.require_ok(runner.exec("airflow", ["python3", "-c", script], stdin=payload, timeout=60), "airflow seed")
        totals = scenario.expected_totals()
    ctx.save_state("seed", totals)
    return totals


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("seed", __file__))
