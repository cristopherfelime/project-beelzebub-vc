"""Machine verification step for the postgres local lab."""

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
    seed_state = ctx.load_state("seed") or {}
    fault_state = ctx.load_state("fault") or {}
    expected = {
        "orders": int(seed_state.get("expected_orders", scenario.expected_report()["orders"])),
        "total_cents": int(seed_state.get("expected_total_cents", scenario.expected_report()["total_cents"])),
    }
    ref_file = ctx.profile_path / "reference_remediation.sql"
    rem_source, rem_sql = ctx.remediation(ref_file)

    if ctx.mode == "offline-fixture":
        db = scenario.fixture_db(ctx)
        blocker = scenario.open_blocker(db) if fault_state.get("blocker_active", True) else None
        try:
            if rem_sql is not None:
                plan = scenario.parse_remediation(rem_sql)
                applied = scenario.apply_remediation_sqlite(db, plan, blocker)
                blocker = applied["blocker"]
            else:
                scenario.sqlite_try_migration(db, 0.15)
            after_raw = scenario.sqlite_measure(db)
            stranded = 1 if blocker is not None else 0
            waiting_locks = 1 if (blocker is not None and not after_raw["migration_applied"]) else 0
            index_present = 1 if after_raw["indexed"] else 0
            after_metrics = {
                "plan_node": after_raw["plan_node"],
                "indexed": bool(after_raw["indexed"]),
                "rows_examined": int(after_raw["rows_examined"]),
                "execution_ms": round(float(after_raw["vm_steps_x100"]) * 0.1, 2),
                "report_orders": int(after_raw["report_orders"]),
                "report_total_cents": int(after_raw["report_total_cents"]),
                "migration_applied": int(after_raw["migration_applied"]),
                "index_present": index_present,
                "stranded_sessions": stranded,
                "waiting_locks": waiting_locks,
                "remediation_source": rem_source,
            }
        finally:
            if blocker is not None:
                if blocker.in_transaction:
                    blocker.rollback()
                blocker.close()
    else:
        runner = ctx.need_runner()
        if rem_sql is not None:
            labkit.require_ok(
                runner.exec("postgres", scenario.PSQL, stdin=rem_sql, timeout=120),
                "postgres remediation",
            )
        ver_res = labkit.require_ok(
            runner.exec("postgres", scenario.PSQL, stdin=scenario.verify_sql(ctx.marker("verify")), timeout=120),
            "postgres verify",
        )
        kv = labkit.parse_kv(ver_res.stdout)
        after_plan = scenario.analyse_plan(kv.get("plan_json", ""))
        after_metrics = {
            "plan_node": after_plan["plan_node"],
            "indexed": bool(after_plan["indexed"]),
            "rows_examined": int(after_plan["rows_examined"]),
            "execution_ms": float(after_plan["execution_ms"]),
            "report_orders": labkit.as_int(kv, "report_orders", -1),
            "report_total_cents": labkit.as_int(kv, "report_total_cents", -1),
            "migration_applied": labkit.as_int(kv, "migration_applied", 0),
            "index_present": labkit.as_int(kv, "index_present", 0),
            "stranded_sessions": labkit.as_int(kv, "stranded_sessions", -1),
            "waiting_locks": labkit.as_int(kv, "waiting_locks", -1),
            "remediation_source": rem_source,
        }

    before_rows = int(fault_state.get("rows_examined", scenario.ROWS))
    before_metrics = {
        "plan_node": fault_state.get("plan_node", "Seq Scan"),
        "indexed": bool(fault_state.get("indexed", False)),
        "rows_examined": before_rows,
        "execution_ms": float(fault_state.get("execution_ms", 0.0)),
        "migration_blocked": int(fault_state.get("migration_blocked", 1)),
        "stranded_sessions": int(fault_state.get("stranded_sessions", 1)),
    }

    checks = [
        labkit.check(
            "report_reconciles",
            after_metrics["report_orders"] == expected["orders"]
            and after_metrics["report_total_cents"] == expected["total_cents"],
            f"orders={after_metrics['report_orders']} (expected {expected['orders']}), total_cents={after_metrics['report_total_cents']}",
        ),
        labkit.check(
            "plan_uses_index",
            bool(after_metrics["indexed"]) and after_metrics["index_present"] == 1,
            f"plan_node={after_metrics['plan_node']} index_present={after_metrics['index_present']}",
        ),
        labkit.check(
            "rows_examined_reduced",
            0 < after_metrics["rows_examined"] < before_rows,
            f"rows_examined {before_rows} -> {after_metrics['rows_examined']}",
        ),
        labkit.check(
            "migration_completed",
            after_metrics["migration_applied"] == 1,
            f"discount_cents column present={after_metrics['migration_applied']}",
        ),
        labkit.check(
            "no_stranded_sessions",
            after_metrics["stranded_sessions"] == 0 and after_metrics["waiting_locks"] == 0,
            f"stranded_sessions={after_metrics['stranded_sessions']} waiting_locks={after_metrics['waiting_locks']}",
        ),
    ]
    return {
        "checks": checks,
        "before_after_metrics": {
            "before": before_metrics,
            "after": after_metrics,
        },
    }


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("verify", __file__))
