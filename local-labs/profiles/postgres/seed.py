"""Seed step for the postgres local lab."""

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
    expected = scenario.expected_report()
    if ctx.mode == "offline-fixture":
        rows_loaded = scenario.sqlite_seed(scenario.fixture_db(ctx))
    else:
        runner = ctx.need_runner()
        res = labkit.require_ok(
            runner.exec("postgres", scenario.PSQL, stdin=scenario.seed_sql(ctx.marker("seed")), timeout=120),
            "postgres seed",
        )
        kv = labkit.parse_kv(res.stdout)
        rows_loaded = labkit.as_int(kv, "rows_loaded", 0)
    if rows_loaded != scenario.ROWS:
        raise labkit.StepError(f"expected {scenario.ROWS} seeded rows, got {rows_loaded}")
    state = {
        "rows_loaded": rows_loaded,
        "expected_orders": expected["orders"],
        "expected_total_cents": expected["total_cents"],
    }
    ctx.save_state("seed", state)
    return state


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("seed", __file__))
