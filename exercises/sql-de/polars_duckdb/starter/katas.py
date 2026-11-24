from __future__ import annotations

from collections.abc import Sequence
from pathlib import Path
from typing import Any

import polars as pl


def polars_lazy_parquet_pushdown(
    parquet_glob: str | Path,
    *,
    merchant_id: str,
    min_amount_cents: int,
) -> tuple[str, pl.DataFrame]:
    """Scan Parquet lazily with predicate + projection pushdown and return `(explain_plan, df)`."""
    raise NotImplementedError("TODO: implement polars_lazy_parquet_pushdown")


def polars_streaming_vs_eager_aggregation(
    parquet_glob: str | Path,
) -> tuple[pl.DataFrame, pl.DataFrame]:
    """Execute grouped merchant aggregation with `collect(engine='streaming')` and eager `collect()`."""
    raise NotImplementedError("TODO: implement polars_streaming_vs_eager_aggregation")


def polars_safe_microsecond_timestamps(iso_timestamps: Sequence[str]) -> pl.DataFrame:
    """Parse ISO timestamps as `Datetime('us')` avoiding year-2262 `ns` overflow."""
    raise NotImplementedError("TODO: implement polars_safe_microsecond_timestamps")


def duckdb_hive_pruning_and_asof_ttl(
    hive_root: str | Path,
    *,
    target_dt: str,
    events: Sequence[tuple[str, str, str]],
    features: Sequence[tuple[str, str, float]],
    ttl_hours: int = 24,
) -> tuple[str, list[tuple[Any, ...]], list[tuple[Any, ...]]]:
    """Verify DuckDB Hive partition pruning (`EXPLAIN`) and `ASOF LEFT JOIN` with 24h TTL."""
    raise NotImplementedError("TODO: implement duckdb_hive_pruning_and_asof_ttl")
