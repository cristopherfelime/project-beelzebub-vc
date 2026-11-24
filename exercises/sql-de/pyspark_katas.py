from __future__ import annotations

"""Offline-readable PySpark DataFrame & Catalyst optimization reference katas.

This module uses lazy imports inside function bodies so it stays 100% syntax-checked
and importable in environments without JVM/Spark installed.
"""

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from pyspark.sql import DataFrame, SparkSession


def enrich_orders_with_broadcast_join(
    orders_df: DataFrame,
    merchants_df: DataFrame,
) -> DataFrame:
    """Join high-volume fact orders with small dimension merchants using a broadcast hint."""
    from pyspark.sql import functions as F

    return orders_df.join(
        F.broadcast(merchants_df),
        on="merchant_id",
        how="left",
    )


def configure_aqe_and_salted_skew_join(
    spark: SparkSession,
    skewed_orders_df: DataFrame,
    merchants_df: DataFrame,
    *,
    salt_buckets: int = 8,
) -> DataFrame:
    """Enable Spark AQE skew handling and perform a deterministic salted join for hot keys."""
    from pyspark.sql import functions as F

    if salt_buckets <= 1:
        raise ValueError("salt_buckets must be > 1")

    spark.conf.set("spark.sql.adaptive.enabled", "true")
    spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")
    spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")

    salted_orders = skewed_orders_df.withColumn(
        "salt",
        F.pmod(F.xxhash64(F.col("order_id")), F.lit(salt_buckets)),
    )
    exploded_merchants = merchants_df.withColumn(
        "salt",
        F.explode(F.sequence(F.lit(0), F.lit(salt_buckets - 1))),
    )

    return (
        salted_orders.join(exploded_merchants, on=["merchant_id", "salt"], how="left")
        .drop("salt")
    )


def deduplicate_cdc_orders_window(cdc_orders_df: DataFrame) -> DataFrame:
    """Keep strictly the latest CDC version per order_id using Window.partitionBy."""
    from pyspark.sql import Window
    from pyspark.sql import functions as F

    order_window = Window.partitionBy("order_id").orderBy(
        F.col("version").desc(),
        F.col("updated_at").desc(),
    )
    return (
        cdc_orders_df.withColumn("_rn", F.row_number().over(order_window))
        .filter(F.col("_rn") == 1)
        .drop("_rn")
    )


def inspect_catalyst_plan(df: DataFrame) -> None:
    """Print the formatted Catalyst physical & logical plan for bottleneck inspection.

    Checklist when reviewing `explain("formatted")`:
    - PartitionFilters & PushedFilters pushed down to Parquet/Iceberg scan.
    - BroadcastHashJoin chosen instead of SortMergeJoin for small dimension tables.
    - Exchange / Shuffle count minimized (avoid unnecessary repartitions).
    - WholeStageCodegen / AdaptiveSparkPlan active without unexpected fallback.
    """
    df.explain("formatted")
