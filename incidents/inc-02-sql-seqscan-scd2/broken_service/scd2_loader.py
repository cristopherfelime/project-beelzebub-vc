"""Warehouse SQL query builder and SCD Type 2 batch loader."""

from __future__ import annotations

import sqlite3


def init_schema(conn: sqlite3.Connection) -> None:
    """Create warehouse tables for orders and merchant dimension history."""
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS orders (
            order_id TEXT PRIMARY KEY,
            merchant_id TEXT NOT NULL,
            amount_cents INTEGER NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS dim_merchant_scd2 (
            sk INTEGER PRIMARY KEY AUTOINCREMENT,
            merchant_id TEXT NOT NULL,
            tier TEXT NOT NULL,
            effective_from TEXT NOT NULL,
            effective_to TEXT,
            is_current INTEGER NOT NULL
        );
        """
    )
    conn.commit()


def get_merchant_day_sql_and_params(merchant_id: str, day: str) -> tuple[str, tuple[object, ...]]:
    """Return SQL query and parameters for daily merchant orders."""
    sql = (
        "SELECT order_id, amount_cents, created_at "
        "FROM orders "
        "WHERE merchant_id = ? AND substr(created_at, 1, 10) = ? "
        "ORDER BY created_at"
    )
    return sql, (merchant_id, day)


def query_merchant_orders_for_day(
    conn: sqlite3.Connection,
    merchant_id: str,
    day: str,
) -> list[tuple[str, int, str]]:
    sql, params = get_merchant_day_sql_and_params(merchant_id, day)
    return conn.execute(sql, params).fetchall()


def apply_scd2_batch(conn: sqlite3.Connection, changes: list[dict[str, str]]) -> None:
    """Apply a batch of merchant tier changes to dim_merchant_scd2."""
    merchant_ids = {row["merchant_id"] for row in changes}
    for merchant_id in merchant_ids:
        conn.execute(
            "UPDATE dim_merchant_scd2 SET is_current = 0 WHERE merchant_id = ? AND is_current = 1",
            (merchant_id,),
        )

    for row in changes:
        conn.execute(
            "INSERT INTO dim_merchant_scd2 "
            "(merchant_id, tier, effective_from, effective_to, is_current) "
            "VALUES (?, ?, ?, NULL, 1)",
            (row["merchant_id"], row["tier"], row["effective_from"]),
        )
    conn.commit()
