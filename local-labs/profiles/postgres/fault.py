"""Controlled fault step for the postgres local lab."""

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
        db = scenario.fixture_db(ctx)
        scenario.sqlite_drop_fix(db)
        baseline = scenario.sqlite_measure(db)
        blocker = scenario.open_blocker(db)
        try:
            migrated = scenario.sqlite_try_migration(db, 0.2)
        finally:
            if blocker.in_transaction:
                blocker.rollback()
            blocker.close()
        state = {
            "plan_node": baseline["plan_node"],
            "indexed": bool(baseline["indexed"]),
            "rows_examined": int(baseline["rows_examined"]),
            "execution_ms": round(float(baseline["vm_steps_x100"]) * 0.1, 2),
            "report_orders": int(baseline["report_orders"]),
            "report_total_cents": int(baseline["report_total_cents"]),
            "migration_blocked": 0 if migrated else 1,
            "stranded_sessions": 0 if migrated else 1,
            "blocker_active": not migrated,
        }
    else:
        runner = ctx.need_runner()
        base_res = labkit.require_ok(
            runner.exec("postgres", scenario.PSQL, stdin=scenario.fault_baseline_sql(ctx.marker("fault_baseline")), timeout=120),
            "postgres fault baseline",
        )
        base_kv = labkit.parse_kv(base_res.stdout)
        plan = scenario.analyse_plan(base_kv.get("plan_json", ""))
        labkit.require_ok(
            runner.exec("postgres", scenario.blocker_argv(ctx.marker("blocker", comment="")), detach=True, timeout=30),
            "postgres start blocker",
        )
        mig_res = labkit.require_ok(
            runner.exec("postgres", scenario.PSQL, stdin=scenario.fault_migration_sql(ctx.marker("fault_migration")), timeout=60),
            "postgres fault migration",
        )
        mig_kv = labkit.parse_kv(mig_res.stdout)
        state = {
            "plan_node": plan["plan_node"],
            "indexed": bool(plan["indexed"]),
            "rows_examined": int(plan["rows_examined"]),
            "execution_ms": float(plan["execution_ms"]),
            "report_orders": labkit.as_int(base_kv, "report_orders", -1),
            "report_total_cents": labkit.as_int(base_kv, "report_total_cents", -1),
            "migration_blocked": labkit.as_int(mig_kv, "migration_blocked", 0),
            "stranded_sessions": labkit.as_int(mig_kv, "stranded_sessions", 0),
            "blocker_active": True,
        }
    if state["migration_blocked"] != 1:
        raise labkit.StepError("fault failed to reproduce blocked DDL migration")
    ctx.save_state("fault", state)
    return {
        "plan_node": state["plan_node"],
        "rows_examined": state["rows_examined"],
        "migration_blocked": state["migration_blocked"],
        "stranded_sessions": state["stranded_sessions"],
    }


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("fault", __file__))
