"""In-process Python PySpark API mock harness (no JVM / Spark execution engine).

Exercises PySpark DataFrame/Window API patterns offline; use local Spark or
Dataproc/Colab for real distributed JVM Catalyst execution.
"""

from __future__ import annotations

from collections.abc import Callable, Generator, Sequence
from dataclasses import dataclass
import hashlib
import importlib.util
import os
from pathlib import Path
import sys
from types import ModuleType
from typing import Any

import pytest


# ---------------------------------------------------------------------------
# Minimal offline FakeSparkSession / FakeDataFrame / FakeWindow mock harness
# ---------------------------------------------------------------------------
class _FakeExpr:
    def __init__(self, fn: Callable[[dict[str, Any]], Any]) -> None:
        self.fn = fn

    def __eq__(self, other: object) -> _FakeExpr:  # type: ignore[override]
        if isinstance(other, _FakeExpr):
            return _FakeExpr(lambda row: self.fn(row) == other.fn(row))
        return _FakeExpr(lambda row: self.fn(row) == other)

    def desc(self) -> tuple[_FakeExpr, bool]:
        return (self, True)


class _FakeWindowSpec:
    def __init__(self, partition_cols: tuple[str, ...], order_specs: tuple[tuple[_FakeExpr, bool], ...] = ()) -> None:
        self.partition_cols = partition_cols
        self.order_specs = order_specs

    def orderBy(self, *cols: Any) -> _FakeWindowSpec:
        parsed: list[tuple[_FakeExpr, bool]] = []
        for col in cols:
            if isinstance(col, tuple) and len(col) == 2:
                parsed.append(col)
            elif isinstance(col, _FakeExpr):
                parsed.append((col, False))
            else:
                raise TypeError(f"Unsupported orderBy spec: {col!r}")
        return _FakeWindowSpec(self.partition_cols, tuple(parsed))


class _FakeWindowExpr:
    def __init__(self, kind: str, window_spec: _FakeWindowSpec) -> None:
        self.kind = kind
        self.window_spec = window_spec


class _FakeRowNumberBuilder:
    def over(self, window_spec: _FakeWindowSpec) -> _FakeWindowExpr:
        return _FakeWindowExpr("row_number", window_spec)


class FakeWindow:
    @staticmethod
    def partitionBy(*cols: str) -> _FakeWindowSpec:
        return _FakeWindowSpec(tuple(cols))


class FakeFunctions:
    @staticmethod
    def broadcast(df: FakeDataFrame) -> FakeDataFrame:
        return FakeDataFrame(
            df._rows,
            broadcast_hinted=True,
            plan_ops=df._plan_ops,
            join_used_broadcast=df.join_used_broadcast,
            last_join_keys=df.last_join_keys,
            last_join_salt_values=df.last_join_salt_values,
        )

    @staticmethod
    def col(name: str) -> _FakeExpr:
        return _FakeExpr(lambda row: row[name])

    @staticmethod
    def lit(value: Any) -> _FakeExpr:
        return _FakeExpr(lambda _row: value)

    @staticmethod
    def xxhash64(expr: _FakeExpr) -> _FakeExpr:
        def _hash(row: dict[str, Any]) -> int:
            digest = hashlib.blake2b(str(expr.fn(row)).encode("utf-8"), digest_size=8).digest()
            return int.from_bytes(digest, "big", signed=True)

        return _FakeExpr(_hash)

    @staticmethod
    def pmod(dividend: _FakeExpr, divisor: _FakeExpr) -> _FakeExpr:
        return _FakeExpr(lambda row: int(dividend.fn(row)) % int(divisor.fn(row)))

    @staticmethod
    def sequence(start: _FakeExpr, stop: _FakeExpr) -> _FakeExpr:
        return _FakeExpr(lambda row: list(range(int(start.fn(row)), int(stop.fn(row)) + 1)))

    @staticmethod
    def explode(expr: _FakeExpr) -> _FakeExpr:
        return _FakeExpr(lambda row: ("__EXPLODE__", list(expr.fn(row))))

    @staticmethod
    def row_number() -> _FakeRowNumberBuilder:
        return _FakeRowNumberBuilder()


class FakeDataFrame:
    def __init__(
        self,
        rows: Sequence[dict[str, Any]],
        *,
        broadcast_hinted: bool = False,
        plan_ops: Sequence[str] = (),
        join_used_broadcast: bool = False,
        last_join_keys: list[str] | None = None,
        last_join_salt_values: list[Any] | None = None,
    ) -> None:
        self._rows: list[dict[str, Any]] = [dict(r) for r in rows]
        self.broadcast_hinted = broadcast_hinted
        self.explained_modes: list[str] = []
        self._plan_ops: list[str] = list(plan_ops)
        self.join_used_broadcast = join_used_broadcast
        self.last_join_keys = list(last_join_keys) if last_join_keys is not None else None
        self.last_join_salt_values = (
            list(last_join_salt_values) if last_join_salt_values is not None else None
        )

    def _spawn(self, rows: Sequence[dict[str, Any]], op: str) -> FakeDataFrame:
        return FakeDataFrame(
            rows,
            plan_ops=[*self._plan_ops, op],
            join_used_broadcast=self.join_used_broadcast,
            last_join_keys=self.last_join_keys,
            last_join_salt_values=self.last_join_salt_values,
        )

    def withColumn(self, name: str, expr: Any) -> FakeDataFrame:
        if isinstance(expr, _FakeWindowExpr) and expr.kind == "row_number":
            groups: dict[tuple[Any, ...], list[dict[str, Any]]] = {}
            for row in self._rows:
                key = tuple(row[col] for col in expr.window_spec.partition_cols)
                groups.setdefault(key, []).append(dict(row))

            out_rows: list[dict[str, Any]] = []
            for group_rows in groups.values():
                ordered = list(group_rows)
                # Multi-key stable sort from least significant to most significant key.
                for order_expr, is_desc in reversed(expr.window_spec.order_specs):
                    ordered.sort(key=lambda r, oe=order_expr: oe.fn(r), reverse=is_desc)
                for rank, row in enumerate(ordered, start=1):
                    row[name] = rank
                    out_rows.append(row)
            return self._spawn(
                out_rows,
                f"Window(row_number, partitionBy={list(expr.window_spec.partition_cols)})",
            )

        if isinstance(expr, _FakeExpr):
            out_rows = []
            for row in self._rows:
                val = expr.fn(row)
                if isinstance(val, tuple) and len(val) == 2 and val[0] == "__EXPLODE__":
                    for elem in val[1]:
                        cloned = dict(row)
                        cloned[name] = elem
                        out_rows.append(cloned)
                else:
                    cloned = dict(row)
                    cloned[name] = val
                    out_rows.append(cloned)
            return self._spawn(out_rows, f"WithColumn({name})")

        raise TypeError(f"Unsupported column expression: {expr!r}")

    def filter(self, predicate: _FakeExpr) -> FakeDataFrame:
        return self._spawn(
            [dict(r) for r in self._rows if predicate.fn(r)],
            "Filter",
        )

    def drop(self, *cols: str) -> FakeDataFrame:
        drop_set = set(cols)
        return self._spawn(
            [{k: v for k, v in r.items() if k not in drop_set} for r in self._rows],
            f"Project(drop={list(cols)})",
        )

    def join(
        self,
        other: FakeDataFrame,
        *,
        on: str | Sequence[str],
        how: str = "inner",
    ) -> FakeDataFrame:
        if how not in ("left", "inner"):
            raise ValueError(f"Mock harness implements left/inner joins; got {how!r}")
        join_cols = [on] if isinstance(on, str) else list(on)
        lookup: dict[tuple[Any, ...], list[dict[str, Any]]] = {}
        for r in other._rows:
            key = tuple(r[c] for c in join_cols)
            lookup.setdefault(key, []).append(r)

        other_non_key_cols = [
            c for r in other._rows for c in r.keys() if c not in join_cols
        ]
        other_non_key_cols = list(dict.fromkeys(other_non_key_cols))

        joined: list[dict[str, Any]] = []
        for left_row in self._rows:
            key = tuple(left_row[c] for c in join_cols)
            matches = lookup.get(key)
            if matches:
                for right_row in matches:
                    merged = dict(left_row)
                    for col_name in other_non_key_cols:
                        merged[col_name] = right_row.get(col_name)
                    joined.append(merged)
            elif how == "left":
                merged = dict(left_row)
                for col_name in other_non_key_cols:
                    merged.setdefault(col_name, None)
                joined.append(merged)

        salt_values = (
            sorted({r["salt"] for r in self._rows if "salt" in r})
            if "salt" in join_cols
            else []
        )
        join_alg = "BroadcastHashJoin" if other.broadcast_hinted else "SortMergeJoin"
        op_label = f"{join_alg}(on={join_cols}, how={how})"
        return FakeDataFrame(
            joined,
            plan_ops=[*self._plan_ops, *other._plan_ops, op_label],
            join_used_broadcast=other.broadcast_hinted,
            last_join_keys=join_cols,
            last_join_salt_values=salt_values,
        )

    def collect(self) -> list[dict[str, Any]]:
        return [dict(r) for r in self._rows]

    def explain(self, mode: str = "simple") -> None:
        self.explained_modes.append(mode)
        body = "\n".join(self._plan_ops) if self._plan_ops else "LocalTableScan"
        print(f"== Physical Plan ({mode}) ==\n{body}")


@dataclass
class _FakeConf:
    values: dict[str, str]

    def set(self, key: str, value: str) -> None:
        self.values[key] = str(value)


class FakeSparkSession:
    def __init__(self) -> None:
        self.conf = _FakeConf(values={})


@pytest.fixture()
def fake_pyspark() -> Generator[None, None, None]:
    saved = {name: sys.modules.get(name) for name in ("pyspark", "pyspark.sql", "pyspark.sql.functions")}

    pyspark_mod = ModuleType("pyspark")
    sql_mod = ModuleType("pyspark.sql")
    fn_mod = ModuleType("pyspark.sql.functions")

    sql_mod.DataFrame = FakeDataFrame  # type: ignore[attr-defined]
    sql_mod.SparkSession = FakeSparkSession  # type: ignore[attr-defined]
    sql_mod.Window = FakeWindow  # type: ignore[attr-defined]
    sql_mod.functions = fn_mod  # type: ignore[attr-defined]

    for attr in ("broadcast", "col", "lit", "xxhash64", "pmod", "sequence", "explode", "row_number"):
        setattr(fn_mod, attr, getattr(FakeFunctions, attr))

    pyspark_mod.sql = sql_mod  # type: ignore[attr-defined]

    sys.modules["pyspark"] = pyspark_mod
    sys.modules["pyspark.sql"] = sql_mod
    sys.modules["pyspark.sql.functions"] = fn_mod
    try:
        yield
    finally:
        for name, orig in saved.items():
            if orig is None:
                sys.modules.pop(name, None)
            else:
                sys.modules[name] = orig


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

starter_pyspark = _load_module("_beelzebub_pyspark_starter", _BASE_DIR / "starter" / "pyspark_katas.py")
if _TARGET == "practice":
    _target_path = _BASE_DIR / ".practice" / "pyspark_katas.py"
    if not _target_path.is_file():
        raise FileNotFoundError(
            f"Practice file missing at {_target_path}. Run: exercises/python/.venv/bin/python exercises/kata.py reset sql-de"
        )
    solutions = _load_module("_beelzebub_pyspark_practice", _target_path)
else:
    solutions = _load_module("_beelzebub_pyspark_solutions", _BASE_DIR / "pyspark_katas.py")


def test_pyspark_broadcast_join_mock(
    fake_pyspark: None, capsys: pytest.CaptureFixture[str]
) -> None:
    orders = FakeDataFrame([
        {"order_id": "o1", "merchant_id": "m1", "amount_cents": 1200},
        {"order_id": "o2", "merchant_id": "m2", "amount_cents": 2400},
    ])
    merchants = FakeDataFrame([
        {"merchant_id": "m1", "tier": "gold"},
        {"merchant_id": "m2", "tier": "silver"},
    ])
    enriched = solutions.enrich_orders_with_broadcast_join(orders, merchants)
    assert enriched.join_used_broadcast is True
    assert enriched.last_join_keys == ["merchant_id"]
    assert enriched.collect() == [
        {"order_id": "o1", "merchant_id": "m1", "amount_cents": 1200, "tier": "gold"},
        {"order_id": "o2", "merchant_id": "m2", "amount_cents": 2400, "tier": "silver"},
    ]

    solutions.inspect_catalyst_plan(enriched)
    assert "BroadcastHashJoin" in capsys.readouterr().out

    # Verify inner join and F.col(...) == F.lit(...) filtering work cleanly in the mock harness
    inner_df = orders.join(
        FakeDataFrame([{"merchant_id": "m1", "tier": "gold"}]),
        on="merchant_id",
        how="inner",
    )
    assert inner_df.collect() == [
        {"order_id": "o1", "merchant_id": "m1", "amount_cents": 1200, "tier": "gold"},
    ]
    from pyspark.sql import functions as F  # type: ignore[import-not-found]
    assert orders.filter(F.col("merchant_id") == F.lit("m2")).collect() == [
        {"order_id": "o2", "merchant_id": "m2", "amount_cents": 2400},
    ]


def test_pyspark_aqe_and_salted_skew_join_mock(fake_pyspark: None) -> None:
    spark = FakeSparkSession()
    skewed_orders = FakeDataFrame([
        {"order_id": f"o-{i}", "merchant_id": "hot-m1", "amount_cents": 100 * i}
        for i in range(1, 10)
    ] + [{"order_id": "o-cold", "merchant_id": "cold-m2", "amount_cents": 500}])
    merchants = FakeDataFrame([
        {"merchant_id": "hot-m1", "tier": "enterprise"},
        {"merchant_id": "cold-m2", "tier": "starter"},
    ])

    with pytest.raises(ValueError):
        solutions.configure_aqe_and_salted_skew_join(spark, skewed_orders, merchants, salt_buckets=1)

    res = solutions.configure_aqe_and_salted_skew_join(spark, skewed_orders, merchants, salt_buckets=4)
    assert spark.conf.values["spark.sql.adaptive.enabled"] == "true"
    assert spark.conf.values["spark.sql.adaptive.skewJoin.enabled"] == "true"
    assert spark.conf.values["spark.sql.adaptive.coalescePartitions.enabled"] == "true"
    assert res.last_join_keys == ["merchant_id", "salt"]
    assert res.last_join_salt_values is not None and len(res.last_join_salt_values) >= 2

    rows = sorted(res.collect(), key=lambda r: r["order_id"])
    assert len(rows) == 10
    assert all("salt" not in r for r in rows)
    assert next(r for r in rows if r["order_id"] == "o-cold")["tier"] == "starter"
    assert next(r for r in rows if r["order_id"] == "o-5")["tier"] == "enterprise"


def test_pyspark_cdc_window_dedup_and_explain_mock(fake_pyspark: None, capsys: pytest.CaptureFixture[str]) -> None:
    cdc = FakeDataFrame([
        {"order_id": "o1", "version": 1, "updated_at": "2025-03-01 09:00:00", "status": "pending"},
        {"order_id": "o1", "version": 2, "updated_at": "2025-03-01 09:05:00", "status": "paid"},
        {"order_id": "o2", "version": 3, "updated_at": "2025-03-01 10:15:00", "status": "refunded"},
        {"order_id": "o2", "version": 3, "updated_at": "2025-03-01 10:00:00", "status": "paid"},
    ])
    deduped = solutions.deduplicate_cdc_orders_window(cdc)
    rows = sorted(deduped.collect(), key=lambda r: r["order_id"])
    assert rows == [
        {"order_id": "o1", "version": 2, "updated_at": "2025-03-01 09:05:00", "status": "paid"},
        {"order_id": "o2", "version": 3, "updated_at": "2025-03-01 10:15:00", "status": "refunded"},
    ]

    solutions.inspect_catalyst_plan(deduped)
    assert deduped.explained_modes == ["formatted"]
    out = capsys.readouterr().out
    assert "Window(row_number" in out
    assert "Filter" in out
    assert "BroadcastHashJoin" not in out


@pytest.mark.skipif(_TARGET == "practice", reason="Starter stub check runs only against default solutions target")
def test_starter_pyspark_stubs_raise_not_implemented(fake_pyspark: None) -> None:
    df = FakeDataFrame([])
    spark = FakeSparkSession()
    with pytest.raises(NotImplementedError):
        starter_pyspark.enrich_orders_with_broadcast_join(df, df)
    with pytest.raises(NotImplementedError):
        starter_pyspark.configure_aqe_and_salted_skew_join(spark, df, df)
    with pytest.raises(NotImplementedError):
        starter_pyspark.deduplicate_cdc_orders_window(df)
    with pytest.raises(NotImplementedError):
        starter_pyspark.inspect_catalyst_plan(df)
