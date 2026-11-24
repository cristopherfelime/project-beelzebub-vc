from __future__ import annotations

"""Starter stubs for offline-readable PySpark DataFrame & Catalyst optimization katas."""

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from pyspark.sql import DataFrame, SparkSession


def enrich_orders_with_broadcast_join(
    orders_df: DataFrame,
    merchants_df: DataFrame,
) -> DataFrame:
    """Join high-volume fact orders with small dimension merchants using a broadcast hint."""
    raise NotImplementedError("TODO: implement enrich_orders_with_broadcast_join")


def configure_aqe_and_salted_skew_join(
    spark: SparkSession,
    skewed_orders_df: DataFrame,
    merchants_df: DataFrame,
    *,
    salt_buckets: int = 8,
) -> DataFrame:
    """Enable Spark AQE skew handling and perform a deterministic salted join for hot keys."""
    raise NotImplementedError("TODO: implement configure_aqe_and_salted_skew_join")


def deduplicate_cdc_orders_window(cdc_orders_df: DataFrame) -> DataFrame:
    """Keep strictly the latest CDC version per order_id using Window.partitionBy."""
    raise NotImplementedError("TODO: implement deduplicate_cdc_orders_window")


def inspect_catalyst_plan(df: DataFrame) -> None:
    """Print the formatted Catalyst physical & logical plan for bottleneck inspection."""
    raise NotImplementedError("TODO: implement inspect_catalyst_plan")
