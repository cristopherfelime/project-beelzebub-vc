"""Shared scenario and deterministic offline replay for the dbt-core local lab."""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

ORDERS_COUNT = 500
DUPLICATE_RAW_COUNT = 15
CUSTOMERS_COUNT = 50
LATE_ORDER_ID = 42
LATE_DELTA_CENTS = 2500
DUP_ORDER_ID = 100
CHANGED_CUSTOMER_ID = 7
REGIONS = ("amer", "emea", "apac", "latam", "anz")
TIERS = ("starter", "standard", "growth")
PSQL = ["psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-At", "-U", "lab_user", "-d", "lab"]
DBT_BUILD = ["dbt", "build", "--project-dir", "/workspace/dbt", "--profiles-dir", "/workspace/dbt"]


def initial_customers() -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for cid in range(1, CUSTOMERS_COUNT + 1):
        tier = "standard" if cid == CHANGED_CUSTOMER_ID else TIERS[cid % len(TIERS)]
        rows.append(
            {
                "customer_id": cid,
                "tier": tier,
                "region": REGIONS[cid % len(REGIONS)],
                "updated_at": "2026-10-01 00:00:00",
            }
        )
    return rows


def initial_orders() -> list[dict[str, Any]]:
    base = datetime(2026, 10, 1, 8, 0, 0)
    rows: list[dict[str, Any]] = []
    seq = 1
    for oid in range(1, ORDERS_COUNT + 1):
        order_dt = base + timedelta(hours=(oid * 3) % 240)
        amount = 1000 + ((oid * 137) % 15000)
        rows.append(
            {
                "ingestion_seq": seq,
                "order_id": oid,
                "customer_id": 1 + ((oid - 1) % CUSTOMERS_COUNT),
                "order_date": order_dt.strftime("%Y-%m-%d"),
                "status": "settled",
                "amount_cents": amount,
                "updated_at": order_dt.strftime("%Y-%m-%d %H:%M:%S"),
            }
        )
        seq += 1
    # Deterministic older duplicates in raw.orders_raw that staging must deduplicate
    for idx in range(1, DUPLICATE_RAW_COUNT + 1):
        orig = rows[idx - 1]
        older = datetime.strptime(orig["updated_at"], "%Y-%m-%d %H:%M:%S") - timedelta(minutes=30)
        rows.append(
            {
                "ingestion_seq": seq,
                "order_id": orig["order_id"],
                "customer_id": orig["customer_id"],
                "order_date": orig["order_date"],
                "status": "pending",
                "amount_cents": orig["amount_cents"] - 100,
                "updated_at": older.strftime("%Y-%m-%d %H:%M:%S"),
            }
        )
        seq += 1
    return rows


def expected_truth(after_fault: bool) -> dict[str, Any]:
    raw = initial_orders()
    if after_fault:
        raw.extend(fault_order_events(raw))
    deduped = stage_dedupe(raw)
    total_revenue = sum(r["amount_cents"] for r in deduped.values())
    return {
        "row_count": len(deduped),
        "revenue_cents": total_revenue,
        "checksum": table_checksum(list(deduped.values())),
        "customer_versions": 2 if after_fault else 1,
    }


def fault_order_events(existing_raw: list[dict[str, Any]]) -> list[dict[str, Any]]:
    max_seq = max(r["ingestion_seq"] for r in existing_raw)
    max_updated = max(r["updated_at"] for r in existing_raw)
    max_dt = datetime.strptime(max_updated, "%Y-%m-%d %H:%M:%S")
    by_id = stage_dedupe(existing_raw)
    target = by_id[LATE_ORDER_ID]
    dup_target = by_id[DUP_ORDER_ID]
    late_updated = (max_dt + timedelta(hours=2)).strftime("%Y-%m-%d %H:%M:%S")
    stale_dup_ts = (datetime.strptime(dup_target["updated_at"], "%Y-%m-%d %H:%M:%S") - timedelta(hours=4)).strftime(
        "%Y-%m-%d %H:%M:%S"
    )
    return [
        {
            "ingestion_seq": max_seq + 1,
            "order_id": target["order_id"],
            "customer_id": target["customer_id"],
            "order_date": target["order_date"],
            "status": "adjusted",
            "amount_cents": target["amount_cents"] + LATE_DELTA_CENTS,
            "updated_at": late_updated,
        },
        {
            "ingestion_seq": max_seq + 2,
            "order_id": dup_target["order_id"],
            "customer_id": dup_target["customer_id"],
            "order_date": dup_target["order_date"],
            "status": "stale_duplicate",
            "amount_cents": dup_target["amount_cents"] - 500,
            "updated_at": stale_dup_ts,
        },
    ]


def stage_dedupe(raw_orders: list[dict[str, Any]]) -> dict[int, dict[str, Any]]:
    best: dict[int, dict[str, Any]] = {}
    for row in raw_orders:
        oid = int(row["order_id"])
        cur = best.get(oid)
        key = (row["updated_at"], int(row["ingestion_seq"]))
        if cur is None or key > (cur["updated_at"], int(cur["ingestion_seq"])):
            best[oid] = dict(row)
    return best


def table_checksum(rows: list[dict[str, Any]]) -> str:
    ordered = sorted(rows, key=lambda r: int(r["order_id"]))
    payload = [
        [int(r["order_id"]), int(r["customer_id"]), r["order_date"], r["status"], int(r["amount_cents"]), r["updated_at"]]
        for r in ordered
    ]
    return hashlib.sha256(json.dumps(payload, separators=(",", ":")).encode("utf-8")).hexdigest()[:16]


# --------------------------------------------------------------------------
# Offline fixture replay engine (pure Python)
# --------------------------------------------------------------------------


def fixture_store_path(ctx: Any) -> Path:
    return ctx.fixture_dir / "warehouse.json"


def run_dbt_build_offline(store: dict[str, Any]) -> dict[str, Any]:
    """Deterministic replay of stg_orders -> fct_orders (delete+insert) -> snap_customers -> schema tests."""
    stg = stage_dedupe(store["raw_orders"])
    fct: dict[int, dict[str, Any]] = {int(r["order_id"]): dict(r) for r in store.get("fct_orders", [])}

    if not fct:
        fct = {oid: dict(r) for oid, r in stg.items()}
    else:
        max_ts = max(datetime.strptime(r["updated_at"], "%Y-%m-%d %H:%M:%S") for r in fct.values())
        cutoff = (max_ts - timedelta(days=3)).strftime("%Y-%m-%d %H:%M:%S")
        for oid, row in stg.items():
            if row["updated_at"] >= cutoff:
                fct[oid] = dict(row)

    store["fct_orders"] = [fct[k] for k in sorted(fct)]

    # SCD Type 2 timestamp snapshot on customers_raw
    snaps: list[dict[str, Any]] = list(store.get("snap_customers", []))
    current_by_cid = {int(s["customer_id"]): s for s in snaps if s["dbt_valid_to"] is None}
    for cust in store["raw_customers"]:
        cid = int(cust["customer_id"])
        existing = current_by_cid.get(cid)
        if existing is None:
            snaps.append(
                {
                    "customer_id": cid,
                    "tier": cust["tier"],
                    "region": cust["region"],
                    "updated_at": cust["updated_at"],
                    "dbt_valid_from": cust["updated_at"],
                    "dbt_valid_to": None,
                }
            )
        elif cust["updated_at"] > existing["updated_at"]:
            existing["dbt_valid_to"] = cust["updated_at"]
            snaps.append(
                {
                    "customer_id": cid,
                    "tier": cust["tier"],
                    "region": cust["region"],
                    "updated_at": cust["updated_at"],
                    "dbt_valid_from": cust["updated_at"],
                    "dbt_valid_to": None,
                }
            )
    store["snap_customers"] = snaps

    # Schema tests: unique order_id, not_null order_id/customer_id/amount_cents/status
    fct_rows = store["fct_orders"]
    ids = [r["order_id"] for r in fct_rows]
    tests_passed = (
        len(ids) == len(set(ids))
        and all(
            r.get("order_id") is not None
            and r.get("customer_id") is not None
            and r.get("amount_cents") is not None
            and r.get("status") is not None
            for r in fct_rows
        )
    )
    return measure_offline(store, tests_passed=tests_passed)


def measure_offline(store: dict[str, Any], tests_passed: bool = True) -> dict[str, Any]:
    fct_rows = store.get("fct_orders", [])
    stg = stage_dedupe(store["raw_orders"])
    source_rev = sum(int(r["amount_cents"]) for r in stg.values())
    fct_rev = sum(int(r["amount_cents"]) for r in fct_rows)
    cust_versions = sum(1 for s in store.get("snap_customers", []) if int(s["customer_id"]) == CHANGED_CUSTOMER_ID)
    return {
        "fct_row_count": len(fct_rows),
        "fct_revenue_cents": fct_rev,
        "source_revenue_cents": source_rev,
        "revenue_delta_cents": fct_rev - source_rev,
        "checksum": table_checksum(fct_rows),
        "customer_7_versions": cust_versions,
        "schema_tests_passed": bool(tests_passed),
    }


# --------------------------------------------------------------------------
# PostgreSQL SQL for local-service mode
# --------------------------------------------------------------------------


def seed_sql(marker: str) -> str:
    cust_vals = ",\n".join(
        f"({c['customer_id']}, '{c['tier']}', '{c['region']}', timestamp '{c['updated_at']}')"
        for c in initial_customers()
    )
    order_vals = ",\n".join(
        f"({o['ingestion_seq']}, {o['order_id']}, {o['customer_id']}, date '{o['order_date']}', "
        f"'{o['status']}', {o['amount_cents']}, timestamp '{o['updated_at']}')"
        for o in initial_orders()
    )
    return f"""{marker}
DROP SCHEMA IF EXISTS raw CASCADE;
DROP SCHEMA IF EXISTS analytics CASCADE;
DROP SCHEMA IF EXISTS snapshots CASCADE;
CREATE SCHEMA raw;
CREATE TABLE raw.customers_raw (
  customer_id integer PRIMARY KEY,
  tier text NOT NULL,
  region text NOT NULL,
  updated_at timestamp NOT NULL
);
CREATE TABLE raw.orders_raw (
  ingestion_seq integer PRIMARY KEY,
  order_id integer NOT NULL,
  customer_id integer NOT NULL,
  order_date date NOT NULL,
  status text NOT NULL,
  amount_cents integer NOT NULL,
  updated_at timestamp NOT NULL
);
INSERT INTO raw.customers_raw VALUES
{cust_vals};
INSERT INTO raw.orders_raw VALUES
{order_vals};
SELECT 'raw_orders_loaded=' || count(*) FROM raw.orders_raw;
SELECT 'raw_customers_loaded=' || count(*) FROM raw.customers_raw;
"""


def fault_sql(marker: str) -> str:
    events = fault_order_events(initial_orders())
    vals = ",\n".join(
        f"({e['ingestion_seq']}, {e['order_id']}, {e['customer_id']}, date '{e['order_date']}', "
        f"'{e['status']}', {e['amount_cents']}, timestamp '{e['updated_at']}')"
        for e in events
    )
    return f"""{marker}
INSERT INTO raw.orders_raw VALUES
{vals};
UPDATE raw.customers_raw
SET tier = 'enterprise', updated_at = timestamp '2026-10-12 00:00:00'
WHERE customer_id = {CHANGED_CUSTOMER_ID};
{inspect_sql()}"""


def inspect_sql() -> str:
    return f"""
WITH dedup AS (
  SELECT DISTINCT ON (order_id) order_id, amount_cents
  FROM raw.orders_raw
  ORDER BY order_id, updated_at DESC, ingestion_seq DESC
)
SELECT 'source_revenue_cents=' || coalesce(sum(amount_cents), 0) FROM dedup;
SELECT 'fct_row_count=' || count(*) FROM analytics.fct_orders;
SELECT 'fct_revenue_cents=' || coalesce(sum(amount_cents), 0) FROM analytics.fct_orders;
SELECT 'checksum=' || md5(coalesce(string_agg(
  order_id::text || ':' || amount_cents::text || ':' || status, ',' ORDER BY order_id
), '')) FROM analytics.fct_orders;
SELECT 'customer_7_versions=' || count(*) FROM snapshots.snap_customers WHERE customer_id = {CHANGED_CUSTOMER_ID};
"""
