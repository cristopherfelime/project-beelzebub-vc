"""Shared scenario for the postgres local lab.

The dataset is a pure function of the row number, so PostgreSQL
(``generate_series``), the SQLite offline replay and the Python oracle below
all produce identical rows without any randomness or downloads.
"""

from __future__ import annotations

import json
import re
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

ROWS = 200_000
REGIONS = ("amer", "emea", "apac", "latam", "anz")
REPORT_REGION = "apac"
REPORT_START = "2026-10-01 00:00:00"
REPORT_END = "2026-11-01 00:00:00"
INDEX_NAME = "orders_region_created_idx"
BLOCKER_APP = "lab_blocker"
INDEXED_NODE_TYPES = {"Index Scan", "Index Only Scan", "Bitmap Heap Scan", "Bitmap Index Scan"}
PSQL = ["psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-At", "-U", "lab_user", "-d", "lab"]

REPORT_SQL = (
    "SELECT count(*) AS orders, coalesce(sum(amount_cents), 0) AS total_cents "
    f"FROM lab.orders WHERE region = '{REPORT_REGION}' "
    f"AND created_at >= '{REPORT_START}' AND created_at < '{REPORT_END}'"
)


# --------------------------------------------------------------------------
# Deterministic oracle
# --------------------------------------------------------------------------


def row(i: int) -> tuple[int, int, str, str, int]:
    created = datetime(2026, 1, 1) + timedelta(days=(i * 37) % 365, seconds=(i * 13) % 86400)
    return (
        i,
        1 + (i * 31) % 5000,
        REGIONS[(i * 7) % 5],
        created.strftime("%Y-%m-%d %H:%M:%S"),
        500 + (i * 7919) % 99500,
    )


def expected_report(rows: int = ROWS) -> dict[str, int]:
    count = 0
    total = 0
    for i in range(1, rows + 1):
        _, _, region, created, amount = row(i)
        if region == REPORT_REGION and REPORT_START <= created < REPORT_END:
            count += 1
            total += amount
    return {"orders": count, "total_cents": total}


# --------------------------------------------------------------------------
# PostgreSQL scripts (local-service mode)
# --------------------------------------------------------------------------

_REGION_ARRAY = "ARRAY[" + ", ".join(f"'{r}'" for r in REGIONS) + "]"

PLAN_FUNCTION = """
CREATE OR REPLACE FUNCTION pg_temp.lab_plan(q text) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE r json;
BEGIN
  EXECUTE 'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ' || q INTO r;
  RETURN r::jsonb;
END $fn$;
"""

STRANDED_SQL = (
    "SELECT 'stranded_sessions=' || count(*) FROM pg_stat_activity "
    "WHERE datname = current_database() AND pid <> pg_backend_pid() "
    "AND (application_name LIKE 'lab\\_%' OR state LIKE 'idle in transaction%');"
)


def report_block() -> str:
    return (
        PLAN_FUNCTION
        + f"SELECT 'plan_json=' || pg_temp.lab_plan($q${REPORT_SQL}$q$)::text;\n"
        + f"SELECT 'report_orders=' || orders, 'report_total_cents=' || total_cents FROM ({REPORT_SQL}) r;\n"
    )


def seed_sql(marker: str) -> str:
    return f"""{marker}
SELECT 'terminated_leftover=' || count(pg_terminate_backend(pid)) FROM pg_stat_activity
  WHERE application_name LIKE 'lab\\_%' AND pid <> pg_backend_pid();
DROP SCHEMA IF EXISTS lab CASCADE;
CREATE SCHEMA lab;
CREATE TABLE lab.orders (
  order_id bigint PRIMARY KEY,
  customer_id integer NOT NULL,
  region text NOT NULL,
  created_at timestamp NOT NULL,
  amount_cents integer NOT NULL
);
INSERT INTO lab.orders
SELECT i,
       (1 + (i * 31) % 5000)::int,
       ({_REGION_ARRAY})[1 + ((i * 7) % 5)::int],
       timestamp '2026-01-01' + make_interval(days => ((i * 37) % 365)::int, secs => ((i * 13) % 86400)::int),
       (500 + (i * 7919) % 99500)::int
FROM generate_series(1::bigint, {ROWS}::bigint) AS g(i);
VACUUM ANALYZE lab.orders;
SELECT 'rows_loaded=' || count(*) FROM lab.orders;
"""


def fault_baseline_sql(marker: str) -> str:
    return f"""{marker}
SELECT 'terminated_leftover=' || count(pg_terminate_backend(pid)) FROM pg_stat_activity
  WHERE application_name = '{BLOCKER_APP}' AND pid <> pg_backend_pid();
DROP INDEX IF EXISTS lab.{INDEX_NAME};
ALTER TABLE lab.orders DROP COLUMN IF EXISTS discount_cents;
ANALYZE lab.orders;
{report_block()}"""


def blocker_argv(marker_text: str) -> list[str]:
    sql = (
        f"/* {marker_text} */ BEGIN; LOCK TABLE lab.orders IN ACCESS SHARE MODE; "
        "SELECT pg_sleep(900); COMMIT;"
    )
    return ["psql", "-X", "-q", f"dbname=lab user=lab_user application_name={BLOCKER_APP}", "-c", sql]


def fault_migration_sql(marker: str) -> str:
    return f"""{marker}
CREATE TEMP TABLE lab_result(k text, v text);
DO $$
DECLARE i int := 0;
BEGIN
  WHILE i < 50 AND NOT EXISTS (
    SELECT 1 FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid
    WHERE a.application_name = '{BLOCKER_APP}' AND l.relation = 'lab.orders'::regclass AND l.granted
  ) LOOP
    PERFORM pg_sleep(0.2);
    i := i + 1;
  END LOOP;
  BEGIN
    PERFORM set_config('lock_timeout', '1500ms', true);
    ALTER TABLE lab.orders ADD COLUMN discount_cents integer NOT NULL DEFAULT 0;
    INSERT INTO lab_result VALUES ('migration_blocked', '0');
  EXCEPTION WHEN lock_not_available THEN
    INSERT INTO lab_result VALUES ('migration_blocked', '1');
  END;
END $$;
SELECT k || '=' || v FROM lab_result;
{STRANDED_SQL}
"""


def verify_sql(marker: str) -> str:
    return f"""{marker}
DO $$
DECLARE i int := 0;
BEGIN
  WHILE i < 25 AND EXISTS (
    SELECT 1 FROM pg_stat_activity WHERE application_name LIKE 'lab\\_%' AND pid <> pg_backend_pid()
  ) LOOP
    PERFORM pg_sleep(0.2);
    i := i + 1;
  END LOOP;
END $$;
{report_block()}SELECT 'migration_applied=' || count(*) FROM information_schema.columns
  WHERE table_schema = 'lab' AND table_name = 'orders' AND column_name = 'discount_cents';
SELECT 'index_present=' || count(*) FROM pg_indexes WHERE schemaname = 'lab' AND indexname = '{INDEX_NAME}';
{STRANDED_SQL}
SELECT 'waiting_locks=' || count(*) FROM pg_locks WHERE NOT granted;
"""


def analyse_plan(plan_text: str) -> dict[str, Any]:
    """Summarise an EXPLAIN (ANALYZE, FORMAT JSON) document."""
    try:
        doc = json.loads(plan_text)
    except (TypeError, json.JSONDecodeError):
        return {"plan_node": "unparsed", "indexed": False, "rows_examined": -1, "execution_ms": -1.0}
    root = doc[0] if isinstance(doc, list) and doc else doc
    nodes: list[dict[str, Any]] = []

    def walk(node: dict[str, Any]) -> None:
        nodes.append(node)
        for child in node.get("Plans", []) or []:
            walk(child)

    walk(root.get("Plan", {}))
    scan_types: list[str] = []
    examined = 0
    indexed = False
    for node in nodes:
        node_type = node.get("Node Type", "")
        if node.get("Index Name") == INDEX_NAME or node_type in INDEXED_NODE_TYPES:
            indexed = indexed or node_type in INDEXED_NODE_TYPES
        if node.get("Relation Name") == "orders":
            scan_types.append(node_type)
            loops = int(node.get("Actual Loops", 1) or 1)
            examined += int(round((node.get("Actual Rows", 0) + node.get("Rows Removed by Filter", 0)
                                   + node.get("Rows Removed by Index Recheck", 0)) * loops))
    return {
        "plan_node": scan_types[0] if scan_types else "none",
        "indexed": indexed,
        "rows_examined": examined,
        "execution_ms": float(root.get("Execution Time", -1.0)),
    }


# --------------------------------------------------------------------------
# SQLite offline replay
# --------------------------------------------------------------------------

_SQLITE_REGION_CASE = "CASE (i * 7) % 5 " + " ".join(f"WHEN {n} THEN '{r}'" for n, r in enumerate(REGIONS)) + " END"
SQLITE_REPORT_SQL = REPORT_SQL.replace("lab.orders", "orders")


def fixture_db(ctx: Any) -> Path:
    return ctx.fixture_dir / "lab_orders.sqlite"


def sqlite_connect(path: Path, timeout: float = 0.0) -> sqlite3.Connection:
    conn = sqlite3.connect(str(path), timeout=timeout, isolation_level=None)
    conn.execute("PRAGMA journal_mode=DELETE")
    return conn


def sqlite_seed(path: Path, rows: int = ROWS) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        path.unlink()
    conn = sqlite_connect(path)
    try:
        conn.execute(
            "CREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL, "
            "region TEXT NOT NULL, created_at TEXT NOT NULL, amount_cents INTEGER NOT NULL)"
        )
        conn.execute(
            "WITH RECURSIVE g(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM g WHERE i < ?) "
            "INSERT INTO orders SELECT i, 1 + (i * 31) % 5000, " + _SQLITE_REGION_CASE + ", "
            "datetime('2026-01-01', '+' || ((i * 37) % 365) || ' days', '+' || ((i * 13) % 86400) || ' seconds'), "
            "500 + (i * 7919) % 99500 FROM g",
            (rows,),
        )
        conn.execute("ANALYZE")
        return int(conn.execute("SELECT count(*) FROM orders").fetchone()[0])
    finally:
        conn.close()


def sqlite_measure(path: Path) -> dict[str, Any]:
    conn = sqlite_connect(path)
    try:
        plan_rows = conn.execute("EXPLAIN QUERY PLAN " + SQLITE_REPORT_SQL).fetchall()
        detail = " | ".join(str(r[-1]) for r in plan_rows)
        steps = {"n": 0}

        def tick() -> int:
            steps["n"] += 1
            return 0

        conn.set_progress_handler(tick, 100)
        orders, total = conn.execute(SQLITE_REPORT_SQL).fetchone()
        conn.set_progress_handler(None, 0)
        indexed = "USING INDEX" in detail or "USING COVERING INDEX" in detail
        table_rows = int(conn.execute("SELECT count(*) FROM orders").fetchone()[0])
        columns = [r[1] for r in conn.execute("PRAGMA table_info(orders)").fetchall()]
    finally:
        conn.close()
    return {
        "plan_node": "Index Search" if indexed else "Seq Scan",
        "plan_detail": detail,
        "indexed": indexed,
        "rows_examined": int(orders) if indexed else table_rows,
        "vm_steps_x100": steps["n"],
        "report_orders": int(orders),
        "report_total_cents": int(total),
        "migration_applied": int("discount_cents" in columns),
    }


def sqlite_drop_fix(path: Path) -> None:
    conn = sqlite_connect(path)
    try:
        conn.execute(f"DROP INDEX IF EXISTS {INDEX_NAME}")
        columns = [r[1] for r in conn.execute("PRAGMA table_info(orders)").fetchall()]
        if "discount_cents" in columns:
            conn.execute("ALTER TABLE orders DROP COLUMN discount_cents")
        conn.execute("ANALYZE")
    finally:
        conn.close()


def open_blocker(path: Path) -> sqlite3.Connection:
    """Hold a SHARED lock (the SQLite analogue of ACCESS SHARE) in an open transaction."""
    conn = sqlite_connect(path)
    conn.execute("BEGIN")
    conn.execute("SELECT count(*) FROM orders").fetchone()
    return conn


def sqlite_try_migration(path: Path, lock_timeout_s: float) -> bool:
    """Return True when the migration committed, False when it was blocked."""
    conn = sqlite_connect(path, timeout=lock_timeout_s)
    try:
        columns = [r[1] for r in conn.execute("PRAGMA table_info(orders)").fetchall()]
        if "discount_cents" not in columns:
            conn.execute("ALTER TABLE orders ADD COLUMN discount_cents INTEGER NOT NULL DEFAULT 0")
        return True
    except sqlite3.OperationalError as exc:
        if "locked" in str(exc).lower() or "busy" in str(exc).lower():
            return False
        raise
    finally:
        conn.close()


# --------------------------------------------------------------------------
# Remediation interpreter for the offline replay
# --------------------------------------------------------------------------


def parse_remediation(sql: str) -> dict[str, Any]:
    body = "\n".join(line for line in sql.splitlines() if not line.strip().startswith("--"))
    statements = [s.strip() for s in body.split(";") if s.strip()]
    plan: dict[str, Any] = {"terminate_blockers": False, "lock_timeout_s": None, "migrate": False, "indexes": [], "analyze": False}
    for stmt in statements:
        low = " ".join(stmt.lower().split())
        if "pg_terminate_backend" in low and BLOCKER_APP in low:
            plan["terminate_blockers"] = True
        match = re.match(r"set\s+lock_timeout\s*(?:=|to)\s*'?(\d+)\s*(ms|s)?'?", low)
        if match:
            value = int(match.group(1))
            plan["lock_timeout_s"] = value / 1000.0 if match.group(2) == "ms" else float(value)
        if low.startswith("alter table") and "add column" in low and "discount_cents" in low:
            plan["migrate"] = True
        match = re.match(
            r"create\s+(?:unique\s+)?index\s+(?:concurrently\s+)?(?:if\s+not\s+exists\s+)?(\w+)\s+on\s+(?:lab\.)?orders\s*\(([^)]*)\)",
            low,
        )
        if match:
            cols = [c.strip().split()[0] for c in match.group(2).split(",") if c.strip()]
            plan["indexes"].append((match.group(1), cols))
        if low.startswith("analyze"):
            plan["analyze"] = True
    return plan


def apply_remediation_sqlite(path: Path, plan: dict[str, Any], blocker: Any) -> dict[str, Any]:
    terminated = 0
    if plan["terminate_blockers"] and blocker is not None:
        blocker.rollback() if blocker.in_transaction else None
        blocker.close()
        blocker = None
        terminated = 1
    migrated = None
    if plan["migrate"]:
        timeout = plan["lock_timeout_s"] if plan["lock_timeout_s"] is not None else 5.0
        migrated = sqlite_try_migration(path, min(timeout, 5.0))
    conn = sqlite_connect(path, timeout=1.0)
    try:
        for name, cols in plan["indexes"]:
            safe_cols = [c for c in cols if re.fullmatch(r"[a-z_]+", c)]
            if safe_cols and re.fullmatch(r"[a-z_0-9]+", name):
                conn.execute(f"CREATE INDEX IF NOT EXISTS {name} ON orders ({', '.join(safe_cols)})")
        if plan["analyze"]:
            conn.execute("ANALYZE")
    except sqlite3.OperationalError:
        pass
    finally:
        conn.close()
    return {"terminated": terminated, "migrated": migrated, "blocker": blocker}
