"""Deterministic skewed-key aggregation job (PySpark + pure-Python fallback).

Run inside the Spark container via:
    spark-submit --master local[2] /opt/lab/jobs/skew_job.py --plan plain
    spark-submit --master local[2] /opt/lab/jobs/skew_job.py --plan salted

Or offline without Spark via ``--offline-sim``.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import statistics
import zlib
from collections import defaultdict
from typing import Any

TOTAL_ROWS = 50_000
MERCHANTS = 100
SHUFFLE_PARTITIONS = 8
HOT_PERCENT = 70


def generate_rows(total_rows: int = TOTAL_ROWS) -> list[tuple[int, str, int]]:
    rows: list[tuple[int, str, int]] = []
    for idx in range(1, total_rows + 1):
        if (idx % 100) < HOT_PERCENT:
            merchant = "merchant_000"
        else:
            merchant = f"merchant_{1 + (idx % (MERCHANTS - 1)):03d}"
        amount = 100 + ((idx * 37) % 9900)
        rows.append((idx, merchant, amount))
    return rows


def _partition_id(key: str, partitions: int = SHUFFLE_PARTITIONS) -> int:
    return zlib.crc32(key.encode("utf-8")) % partitions


def simulate_plan(plan: str, total_rows: int = TOTAL_ROWS) -> dict[str, Any]:
    rows = generate_rows(total_rows)
    part_counts = [0] * SHUFFLE_PARTITIONS
    if plan == "plain":
        totals: dict[str, list[int]] = defaultdict(lambda: [0, 0])
        for _, merchant, amount in rows:
            part_counts[_partition_id(merchant)] += 1
            totals[merchant][0] += amount
            totals[merchant][1] += 1
        agg = {k: (v[0], v[1]) for k, v in totals.items()}
    elif plan == "salted":
        stage1: dict[tuple[str, int], list[int]] = defaultdict(lambda: [0, 0])
        for row_id, merchant, amount in rows:
            salt = row_id % SHUFFLE_PARTITIONS
            part_counts[_partition_id(f"{merchant}#{salt}")] += 1
            stage1[(merchant, salt)][0] += amount
            stage1[(merchant, salt)][1] += 1
        stage2: dict[str, list[int]] = defaultdict(lambda: [0, 0])
        for (merchant, _), (amt, cnt) in stage1.items():
            stage2[merchant][0] += amt
            stage2[merchant][1] += cnt
        agg = {k: (v[0], v[1]) for k, v in stage2.items()}
    else:
        raise ValueError(f"unsupported plan {plan!r}")

    median_rows = float(statistics.median(part_counts))
    max_rows = max(part_counts)
    ratio = round(max_rows / max(1.0, median_rows), 3)
    ordered = sorted((k, v[0], v[1]) for k, v in agg.items())
    checksum = hashlib.sha256(json.dumps(ordered, separators=(",", ":")).encode("utf-8")).hexdigest()[:16]
    return {
        "plan": plan,
        "total_rows": total_rows,
        "merchants": len(agg),
        "max_partition_rows": max_rows,
        "median_partition_rows": int(round(median_rows)),
        "imbalance_ratio": ratio,
        "aggregate_checksum": checksum,
    }


def run_pyspark_plan(plan: str) -> dict[str, Any]:  # pragma: no cover - requires pyspark inside container
    from pyspark.sql import SparkSession, functions as F

    spark = (
        SparkSession.builder.appName(f"beelzebub-skew-{plan}")
        .master("local[2]")
        .config("spark.sql.shuffle.partitions", str(SHUFFLE_PARTITIONS))
        .config("spark.sql.adaptive.enabled", "false")
        .getOrCreate()
    )
    try:
        df = spark.createDataFrame(generate_rows(), ["row_id", "merchant_id", "amount_cents"])
        if plan == "plain":
            shuffled = df.repartition(SHUFFLE_PARTITIONS, "merchant_id")
            part_counts = shuffled.rdd.mapPartitions(lambda it: [sum(1 for _ in it)]).collect()
            res = shuffled.groupBy("merchant_id").agg(
                F.sum("amount_cents").alias("total_cents"),
                F.count("*").alias("row_count"),
            )
        else:
            salted = df.withColumn("salt", (F.col("row_id") % SHUFFLE_PARTITIONS).cast("int"))
            shuffled = salted.repartition(SHUFFLE_PARTITIONS, "merchant_id", "salt")
            part_counts = shuffled.rdd.mapPartitions(lambda it: [sum(1 for _ in it)]).collect()
            stage1 = shuffled.groupBy("merchant_id", "salt").agg(
                F.sum("amount_cents").alias("partial_cents"),
                F.count("*").alias("partial_count"),
            )
            res = stage1.groupBy("merchant_id").agg(
                F.sum("partial_cents").alias("total_cents"),
                F.sum("partial_count").alias("row_count"),
            )
        ordered = sorted((r["merchant_id"], int(r["total_cents"]), int(r["row_count"])) for r in res.collect())
        median_rows = float(statistics.median(part_counts))
        max_rows = max(part_counts)
        checksum = hashlib.sha256(json.dumps(ordered, separators=(",", ":")).encode("utf-8")).hexdigest()[:16]
        return {
            "plan": plan,
            "total_rows": TOTAL_ROWS,
            "merchants": len(ordered),
            "max_partition_rows": max_rows,
            "median_partition_rows": int(round(median_rows)),
            "imbalance_ratio": round(max_rows / max(1.0, median_rows), 3),
            "aggregate_checksum": checksum,
        }
    finally:
        spark.stop()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--plan", choices=("plain", "salted"), required=True)
    parser.add_argument("--offline-sim", action="store_true")
    args = parser.parse_args()
    result = simulate_plan(args.plan) if args.offline_sim else run_pyspark_plan(args.plan)
    for key, val in sorted(result.items()):
        print(f"{key}={val}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
