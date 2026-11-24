"""Hardened SQL query + atomic deduplicated SCD Type 2 loader."""

from __future__ import annotations

from datetime import date, timedelta
import sqlite3


def init_schema(conn: sqlite3.Connection) -> None:
    """Create warehouse tables and supporting composite indexes."""
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS orders (
            order_id TEXT PRIMARY KEY,
            merchant_id TEXT NOT NULL,
            amount_cents INTEGER NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_orders_merchant_created
            ON orders (merchant_id, created_at);

        CREATE TABLE IF NOT EXISTS dim_merchant_scd2 (
            sk INTEGER PRIMARY KEY AUTOINCREMENT,
            merchant_id TEXT NOT NULL,
            tier TEXT NOT NULL,
            effective_from TEXT NOT NULL,
            effective_to TEXT,
            is_current INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_dim_merchant_current
            ON dim_merchant_scd2 (merchant_id, is_current, effective_from);
        """
    )
    conn.commit()


def get_merchant_day_sql_and_params(merchant_id: str, day: str) -> tuple[str, tuple[object, ...]]:
    """Return a sargable half-open range query backed by idx_orders_merchant_created."""
    parsed_day = date.fromisoformat(day)
    day_start = f"{parsed_day.isoformat()}T00:00:00Z"
    day_end = f"{(parsed_day + timedelta(days=1)).isoformat()}T00:00:00Z"
    sql = (
        "SELECT order_id, amount_cents, created_at "
        "FROM orders "
        "WHERE merchant_id = ? AND created_at >= ? AND created_at < ? "
        "ORDER BY created_at"
    )
    return sql, (merchant_id, day_start, day_end)


def query_merchant_orders_for_day(
    conn: sqlite3.Connection,
    merchant_id: str,
    day: str,
) -> list[tuple[str, int, str]]:
    sql, params = get_merchant_day_sql_and_params(merchant_id, day)
    return conn.execute(sql, params).fetchall()


def apply_scd2_batch(conn: sqlite3.Connection, changes: list[dict[str, str]]) -> None:
    """Atomically deduplicate multi-change batches and maintain clean SCD Type 2 intervals."""
    if not changes:
        return

    started_own_tx = not conn.in_transaction
    if started_own_tx:
        conn.execute("BEGIN IMMEDIATE")
    else:
        conn.execute("SAVEPOINT scd2_batch")

    try:
        conn.execute(
            """
            CREATE TEMP TABLE IF NOT EXISTS _stg_merchant_changes (
                row_order INTEGER NOT NULL,
                merchant_id TEXT NOT NULL,
                tier TEXT NOT NULL,
                effective_from TEXT NOT NULL
            )
            """
        )
        conn.execute("DELETE FROM _stg_merchant_changes")
        conn.executemany(
            "INSERT INTO _stg_merchant_changes (row_order, merchant_id, tier, effective_from) "
            "VALUES (?, ?, ?, ?)",
            [
                (idx, row["merchant_id"], row["tier"], row["effective_from"])
                for idx, row in enumerate(changes)
            ],
        )

        # Deduplicate identical (merchant_id, effective_from) using last-write-wins,
        # then order strictly chronologically per merchant with ROW_NUMBER().
        ordered_rows = conn.execute(
            """
            WITH dedup_same_ts AS (
                SELECT
                    merchant_id,
                    tier,
                    effective_from,
                    ROW_NUMBER() OVER (
                        PARTITION BY merchant_id, effective_from
                        ORDER BY row_order DESC
                    ) AS ts_rn
                FROM _stg_merchant_changes
            ),
            ordered AS (
                SELECT
                    merchant_id,
                    tier,
                    effective_from,
                    ROW_NUMBER() OVER (
                        PARTITION BY merchant_id
                        ORDER BY effective_from ASC
                    ) AS seq_rn
                FROM dedup_same_ts
                WHERE ts_rn = 1
            )
            SELECT merchant_id, tier, effective_from
            FROM ordered
            ORDER BY merchant_id ASC, seq_rn ASC
            """
        ).fetchall()

        for merchant_id, tier, effective_from in ordered_rows:
            current = conn.execute(
                """
                SELECT sk, tier, effective_from
                FROM dim_merchant_scd2
                WHERE merchant_id = ? AND is_current = 1
                ORDER BY effective_from DESC
                LIMIT 1
                """,
                (merchant_id,),
            ).fetchone()

            if current is not None:
                cur_sk, cur_tier, cur_effective_from = current
                # Idempotent guard: ignore replays and stale timestamps at/before current version.
                if effective_from <= cur_effective_from:
                    continue
                if tier == cur_tier:
                    continue
                conn.execute(
                    "UPDATE dim_merchant_scd2 "
                    "SET effective_to = ?, is_current = 0 "
                    "WHERE sk = ?",
                    (effective_from, cur_sk),
                )

            conn.execute(
                "INSERT INTO dim_merchant_scd2 "
                "(merchant_id, tier, effective_from, effective_to, is_current) "
                "VALUES (?, ?, ?, NULL, 1)",
                (merchant_id, tier, effective_from),
            )

        conn.execute("DELETE FROM _stg_merchant_changes")
        if started_own_tx:
            conn.execute("COMMIT")
        else:
            conn.execute("RELEASE SAVEPOINT scd2_batch")
    except Exception:
        if started_own_tx:
            conn.execute("ROLLBACK")
        else:
            conn.execute("ROLLBACK TO SAVEPOINT scd2_batch")
            conn.execute("RELEASE SAVEPOINT scd2_batch")
        raise
