from __future__ import annotations

from collections.abc import Sequence
from datetime import datetime
from pathlib import Path
from typing import Any

import duckdb
import polars as pl

_NS_MIN_US = datetime(1677, 9, 21, 0, 12, 43, 145225)
_NS_MAX_US = datetime(2262, 4, 11, 23, 47, 16, 854775)


def polars_lazy_parquet_pushdown(
    parquet_glob: str | Path,
    *,
    merchant_id: str,
    min_amount_cents: int,
) -> tuple[str, pl.DataFrame]:
    """Scan Parquet lazily with predicate + projection pushdown and return `(explain_plan, df)`."""
    lf = (
        pl.scan_parquet(str(parquet_glob))
        .filter(
            (pl.col("merchant_id") == merchant_id)
            & (pl.col("amount_cents") >= min_amount_cents)
        )
        .select(["order_id", "merchant_id", "amount_cents"])
    )
    plan = lf.explain()
    df = lf.collect()
    return plan, df


def polars_streaming_vs_eager_aggregation(
    parquet_glob: str | Path,
) -> tuple[pl.DataFrame, pl.DataFrame]:
    """Execute grouped merchant aggregation with `collect(engine='streaming')` and eager `collect()`."""
    lf = (
        pl.scan_parquet(str(parquet_glob))
        .group_by("merchant_id")
        .agg(
            pl.col("amount_cents").sum().alias("total_amount_cents"),
            pl.len().alias("order_count"),
        )
        .sort("merchant_id")
    )
    streaming_df = lf.collect(engine="streaming")
    eager_df = lf.collect()
    return streaming_df, eager_df


def polars_safe_microsecond_timestamps(iso_timestamps: Sequence[str]) -> pl.DataFrame:
    """Parse ISO timestamps as `Datetime('us')` avoiding signed 64-bit `ns` overflow."""
    df = pl.DataFrame({"raw_ts": list(iso_timestamps)})
    return (
        df.with_columns(
            pl.col("raw_ts")
            .str.strptime(pl.Datetime("us"), format="%Y-%m-%dT%H:%M:%S%.f")
            .alias("event_ts")
        )
        .with_columns(
            (
                (pl.col("event_ts") < pl.lit(_NS_MIN_US, dtype=pl.Datetime("us")))
                | (pl.col("event_ts") > pl.lit(_NS_MAX_US, dtype=pl.Datetime("us")))
            ).alias("exceeds_ns_limit")
        )
        .select(["event_ts", "exceeds_ns_limit"])
    )


def duckdb_hive_pruning_and_asof_ttl(
    hive_root: str | Path,
    *,
    target_dt: str,
    events: Sequence[tuple[str, str, str]],
    features: Sequence[tuple[str, str, float]],
    ttl_hours: int = 24,
) -> tuple[str, list[tuple[Any, ...]], list[tuple[Any, ...]]]:
    """Verify DuckDB Hive partition pruning (`EXPLAIN`) and `ASOF LEFT JOIN` with 24h TTL."""
    if ttl_hours <= 0:
        raise ValueError("ttl_hours must be positive")
    escaped_root = str(Path(hive_root)).replace("'", "''")
    escaped_dt = target_dt.replace("'", "''")
    parquet_expr = f"read_parquet('{escaped_root}/dt=*/orders.parquet', hive_partitioning=true)"

    con = duckdb.connect(":memory:")
    try:
        explain_rows = con.execute(
            f"EXPLAIN SELECT order_id, dt FROM {parquet_expr} WHERE dt = '{escaped_dt}'"
        ).fetchall()
        plan_text = "\n".join(str(row[1]) for row in explain_rows)
        pruned_rows = con.execute(
            f"SELECT order_id, CAST(dt AS VARCHAR) AS dt FROM {parquet_expr} WHERE dt = '{escaped_dt}' ORDER BY order_id"
        ).fetchall()

        con.execute("CREATE TABLE events (event_id VARCHAR, user_id VARCHAR, event_ts TIMESTAMP)")
        con.execute("CREATE TABLE features (user_id VARCHAR, feature_ts TIMESTAMP, risk_score DOUBLE)")
        con.executemany("INSERT INTO events VALUES (?, ?, CAST(? AS TIMESTAMP))", list(events))
        con.executemany("INSERT INTO features VALUES (?, CAST(? AS TIMESTAMP), ?)", list(features))

        asof_rows = con.execute(
            f"""
            SELECT
                e.event_id,
                e.user_id,
                CASE
                    WHEN f.feature_ts IS NOT NULL
                     AND f.feature_ts >= e.event_ts - INTERVAL '{int(ttl_hours)} hours'
                    THEN f.risk_score
                    ELSE NULL
                END AS risk_score
            FROM events e
            ASOF LEFT JOIN features f
              ON e.user_id = f.user_id
             AND e.event_ts >= f.feature_ts
            ORDER BY e.event_id
            """
        ).fetchall()
        return plan_text, pruned_rows, asof_rows
    finally:
        con.close()
