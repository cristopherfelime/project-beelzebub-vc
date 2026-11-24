"""Hardened point-in-time feature join with strict causal cutoff and LEFT JOIN TTL defaults."""

from __future__ import annotations

import sqlite3


def init_schema(conn: sqlite3.Connection) -> None:
    """Create fraud labels, user feature snapshot tables, and PIT lookup index."""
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

        CREATE INDEX IF NOT EXISTS idx_user_features_pit
            ON user_features (user_id, feature_ts);
        """
    )
    conn.commit()


def build_training_dataset(
    conn: sqlite3.Connection,
    ttl_seconds: int = 86400,
) -> list[dict[str, object]]:
    """Join strictly historical (feature_ts <= event_ts) features while preserving 100% of labels."""
    rows = conn.execute(
        """
        WITH ranked_pit AS (
            SELECT
                l.event_id,
                l.user_id,
                l.event_ts,
                l.is_fraud,
                f.feature_ts,
                f.chargeback_count_24h,
                f.failed_txn_24h,
                ROW_NUMBER() OVER (
                    PARTITION BY l.event_id
                    ORDER BY f.feature_ts DESC, f.rowid DESC
                ) AS rn
            FROM fraud_labels l
            LEFT JOIN user_features f
              ON f.user_id = l.user_id
             AND f.feature_ts <= l.event_ts
        )
        SELECT
            event_id,
            user_id,
            event_ts,
            is_fraud,
            CASE
                WHEN feature_ts IS NOT NULL AND (event_ts - feature_ts) <= ? THEN feature_ts
                ELSE NULL
            END AS effective_feature_ts,
            CASE
                WHEN feature_ts IS NOT NULL AND (event_ts - feature_ts) <= ? THEN chargeback_count_24h
                ELSE 0
            END AS chargeback_count_24h,
            CASE
                WHEN feature_ts IS NOT NULL AND (event_ts - feature_ts) <= ? THEN failed_txn_24h
                ELSE 0
            END AS failed_txn_24h
        FROM ranked_pit
        WHERE rn = 1
        ORDER BY event_id ASC
        """,
        (ttl_seconds, ttl_seconds, ttl_seconds),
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
