"""Fraud training dataset feature-join pipeline."""

from __future__ import annotations

import sqlite3


def init_schema(conn: sqlite3.Connection) -> None:
    """Create fraud labels and user feature snapshot tables."""
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS fraud_labels (
            event_id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            event_ts INTEGER NOT NULL,
            is_fraud INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS user_features (
            user_id TEXT NOT NULL,
            feature_ts INTEGER NOT NULL,
            chargeback_count_24h INTEGER NOT NULL,
            failed_txn_24h INTEGER NOT NULL
        );
        """
    )
    conn.commit()


def build_training_dataset(
    conn: sqlite3.Connection,
    ttl_seconds: int = 86400,
) -> list[dict[str, object]]:
    """Join fraud labels with user feature snapshots within the configured TTL window."""
    rows = conn.execute(
        """
        WITH latest_any_time AS (
            SELECT user_id, MAX(feature_ts) AS max_ts
            FROM user_features
            GROUP BY user_id
        )
        SELECT
            l.event_id,
            l.user_id,
            l.event_ts,
            l.is_fraud,
            f.feature_ts,
            f.chargeback_count_24h,
            f.failed_txn_24h
        FROM fraud_labels l
        JOIN latest_any_time lat
          ON lat.user_id = l.user_id
        JOIN user_features f
          ON f.user_id = lat.user_id AND f.feature_ts = lat.max_ts
        WHERE (l.event_ts - f.feature_ts) <= ?
        ORDER BY l.event_id ASC
        """,
        (ttl_seconds,),
    ).fetchall()

    return [
        {
            "event_id": r[0],
            "user_id": r[1],
            "event_ts": r[2],
            "is_fraud": r[3],
            "feature_ts": r[4],
            "chargeback_count_24h": r[5],
            "failed_txn_24h": r[6],
        }
        for r in rows
    ]
