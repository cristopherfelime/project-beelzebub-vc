"""Idempotent Airflow backfill partition loader and deadlock-free DAG definition."""

from __future__ import annotations

from datetime import date
import sqlite3


def init_warehouse(conn: sqlite3.Connection) -> None:
    """Create raw event source table and uniquely keyed daily revenue mart table."""
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS raw_events (
            event_id TEXT PRIMARY KEY,
            event_date TEXT NOT NULL,
            merchant_id TEXT NOT NULL,
            amount_cents INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS daily_merchant_revenue (
            partition_date TEXT NOT NULL,
            merchant_id TEXT NOT NULL,
            total_cents INTEGER NOT NULL,
            event_count INTEGER NOT NULL,
            PRIMARY KEY (partition_date, merchant_id)
        );
        """
    )
    conn.commit()


def extract_and_load_partition(
    conn: sqlite3.Connection,
    logical_date: str,
    fail_after_write: bool = False,
) -> dict[str, object]:
    """Atomically overwrite one logical_date partition in daily_merchant_revenue."""
    partition_date = date.fromisoformat(logical_date[:10]).isoformat()

    agg_rows = conn.execute(
        """
        SELECT merchant_id, SUM(amount_cents) AS total_cents, COUNT(*) AS event_count
        FROM raw_events
        WHERE event_date = ?
        GROUP BY merchant_id
        ORDER BY merchant_id ASC
        """,
        (partition_date,),
    ).fetchall()

    started_own_tx = not conn.in_transaction
    if started_own_tx:
        conn.execute("BEGIN IMMEDIATE")
    else:
        conn.execute("SAVEPOINT partition_overwrite")

    try:
        conn.execute(
            "DELETE FROM daily_merchant_revenue WHERE partition_date = ?",
            (partition_date,),
        )
        conn.executemany(
            "INSERT INTO daily_merchant_revenue (partition_date, merchant_id, total_cents, event_count) "
            "VALUES (?, ?, ?, ?)",
            [(partition_date, m_id, total_c, cnt) for m_id, total_c, cnt in agg_rows],
        )
        if fail_after_write:
            raise RuntimeError(f"Simulated downstream post-write failure for {logical_date}")

        if started_own_tx:
            conn.execute("COMMIT")
        else:
            conn.execute("RELEASE SAVEPOINT partition_overwrite")
    except Exception:
        if started_own_tx:
            conn.execute("ROLLBACK")
        else:
            conn.execute("ROLLBACK TO SAVEPOINT partition_overwrite")
            conn.execute("RELEASE SAVEPOINT partition_overwrite")
        raise

    return {
        "logical_date": logical_date,
        "partition_date": partition_date,
        "rows_written": len(agg_rows),
    }


def run_backfill_range(
    conn: sqlite3.Connection,
    logical_dates: list[str],
) -> list[dict[str, object]]:
    """Execute idempotent partition overwrite across an ordered list of logical dates."""
    return [extract_and_load_partition(conn, ld) for ld in logical_dates]


def get_dag_definition() -> list[dict[str, object]]:
    """Return deadlock-free DAG definition using reschedule sensors."""
    sensors = [
        {
            "task_id": f"wait_orders_p{idx}",
            "type": "sensor",
            "mode": "reschedule",
            "poke_interval": 2,
            "pool": "default_pool",
        }
        for idx in range(4)
    ]
    return [
        *sensors,
        {
            "task_id": "stage_upstream_partitions",
            "type": "worker",
            "duration_ticks": 2,
            "sets_ready": True,
            "pool": "default_pool",
        },
        {
            "task_id": "build_revenue_mart",
            "type": "worker",
            "duration_ticks": 1,
            "depends_on": [f"wait_orders_p{idx}" for idx in range(4)],
            "pool": "default_pool",
        },
    ]
