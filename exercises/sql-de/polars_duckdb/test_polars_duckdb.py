from __future__ import annotations

import importlib.util
import os
from pathlib import Path
import sys
from types import ModuleType

import polars as pl
import pytest


def _load_module(unique_name: str, file_path: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location(unique_name, file_path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[unique_name] = module
    spec.loader.exec_module(module)
    return module


_BASE_DIR = Path(__file__).resolve().parent
_TARGET = os.environ.get("BEELZEBUB_TARGET", "solutions").strip().lower()
if _TARGET not in {"solutions", "practice"}:
    raise ValueError(f"Unsupported BEELZEBUB_TARGET={_TARGET!r}; expected 'solutions' or 'practice'.")

starter_katas = _load_module("_beelzebub_pd_starter", _BASE_DIR / "starter" / "katas.py")
if _TARGET == "practice":
    _target_path = _BASE_DIR / ".practice" / "katas.py"
    if not _target_path.is_file():
        raise FileNotFoundError(
            f"Practice file missing at {_target_path}. Run: exercises/python/.venv/bin/python exercises/kata.py reset polars-duckdb"
        )
    solutions = _load_module("_beelzebub_pd_practice", _target_path)
else:
    solutions = _load_module("_beelzebub_pd_solutions", _BASE_DIR / "solutions" / "katas.py")


def test_polars_lazy_pushdown_and_streaming_parity(tmp_path: Path) -> None:
    parquet_path = tmp_path / "orders.parquet"
    pl.DataFrame({
        "order_id": ["o1", "o2", "o3", "o4"],
        "merchant_id": ["m1", "m1", "m2", "m1"],
        "amount_cents": [500, 1500, 3000, 2200],
        "status": ["paid", "paid", "paid", "refunded"],
        "notes": ["a", "b", "c", "d"],
    }).write_parquet(parquet_path)

    plan, filtered_df = solutions.polars_lazy_parquet_pushdown(
        parquet_path,
        merchant_id="m1",
        min_amount_cents=1000,
    )
    assert "PROJECT 3/" in plan
    assert "SELECTION:" in plan
    assert filtered_df.columns == ["order_id", "merchant_id", "amount_cents"]
    assert filtered_df.to_dicts() == [
        {"order_id": "o2", "merchant_id": "m1", "amount_cents": 1500},
        {"order_id": "o4", "merchant_id": "m1", "amount_cents": 2200},
    ]

    streaming_df, eager_df = solutions.polars_streaming_vs_eager_aggregation(parquet_path)
    assert streaming_df.to_dicts() == eager_df.to_dicts()
    assert streaming_df.to_dicts() == [
        {"merchant_id": "m1", "total_amount_cents": 4200, "order_count": 3},
        {"merchant_id": "m2", "total_amount_cents": 3000, "order_count": 1},
    ]


def test_polars_safe_microsecond_timestamps() -> None:
    df = solutions.polars_safe_microsecond_timestamps([
        "2025-03-10T10:00:00",
        "1677-09-21T00:12:43.145224",
        "1677-09-21T00:12:43.145225",
        "2262-04-11T23:47:16.854775",
        "2262-04-11T23:47:16.854776",
        "2300-01-01T12:00:00",
    ])
    assert df.schema["event_ts"] == pl.Datetime("us")
    assert df["exceeds_ns_limit"].to_list() == [False, True, False, False, True, True]

    # Valid boundary values cast cleanly to Datetime('ns') while out-of-range overflows
    in_bounds = df.filter(~pl.col("exceeds_ns_limit")).with_columns(
        pl.col("event_ts").cast(pl.Datetime("ns"))
    )
    assert len(in_bounds) == 3

    # Confirm Polars Datetime('ns') actually fails on overflow rows
    with pytest.raises(pl.exceptions.InvalidOperationError):
        df.with_columns(pl.col("event_ts").cast(pl.Datetime("ns")))


def test_duckdb_hive_pruning_and_asof_ttl(tmp_path: Path) -> None:
    for day in ("2025-01-01", "2025-01-02", "2025-01-03"):
        part_dir = tmp_path / f"dt={day}"
        part_dir.mkdir(parents=True)
        pl.DataFrame({
            "order_id": [f"ord-{day}-a", f"ord-{day}-b"],
            "amount_cents": [1000, 2000],
        }).write_parquet(part_dir / "orders.parquet")

    events = [
        ("ev1", "u1", "2025-03-10 10:00:00"),  # matches 09:00 (within 24h), excludes future 11:00
        ("ev2", "u2", "2025-03-10 10:00:00"),  # feature at 2025-03-08 08:00 is >24h -> NULL
        ("ev3", "u3", "2025-03-10 10:00:00"),  # cold-start user -> preserved with NULL
    ]
    features = [
        ("u1", "2025-03-10 09:00:00", 0.42),
        ("u1", "2025-03-10 11:00:00", 0.99),
        ("u2", "2025-03-08 08:00:00", 0.77),
    ]

    plan_text, pruned_rows, asof_rows = solutions.duckdb_hive_pruning_and_asof_ttl(
        tmp_path,
        target_dt="2025-01-02",
        events=events,
        features=features,
        ttl_hours=24,
    )
    assert "Scanning Files: 1/3" in plan_text
    assert pruned_rows == [
        ("ord-2025-01-02-a", "2025-01-02"),
        ("ord-2025-01-02-b", "2025-01-02"),
    ]
    assert asof_rows == [
        ("ev1", "u1", pytest.approx(0.42)),
        ("ev2", "u2", None),
        ("ev3", "u3", None),
    ]


@pytest.mark.skipif(_TARGET == "practice", reason="Starter stub check runs only against default solutions target")
def test_starter_polars_duckdb_stubs_raise_not_implemented() -> None:
    with pytest.raises(NotImplementedError):
        starter_katas.polars_lazy_parquet_pushdown("*.parquet", merchant_id="m1", min_amount_cents=1)
    with pytest.raises(NotImplementedError):
        starter_katas.polars_streaming_vs_eager_aggregation("*.parquet")
    with pytest.raises(NotImplementedError):
        starter_katas.polars_safe_microsecond_timestamps(["2025-01-01T00:00:00"])
    with pytest.raises(NotImplementedError):
        starter_katas.duckdb_hive_pruning_and_asof_ttl(".", target_dt="2025-01-01", events=[], features=[])
