from __future__ import annotations

import base64
from bisect import bisect_left
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import date, timedelta
import hashlib
import hmac
import json
import math
from pathlib import Path
import re
import time
from typing import Any, Literal


# 1. ch-1-1: MiniColumnarRowGroupStore (zone-map min/max + projection pruning)
@dataclass(frozen=True)
class ColumnFilter:
    column: str
    op: Literal["eq", "gte", "lte", "gt", "lt"]
    value: Any


@dataclass(frozen=True)
class ColumnarQueryResult:
    rows: list[dict[str, Any]]
    row_groups_total: int
    row_groups_scanned: int
    row_groups_pruned: int
    columns_read: list[str]
    cells_scanned: int


@dataclass(frozen=True)
class _RowGroup:
    row_count: int
    columns: dict[str, list[Any]]
    zone_maps: dict[str, tuple[Any, Any, int]]


def _zone_may_match(zone: tuple[Any, Any, int] | None, flt: ColumnFilter) -> bool:
    if zone is None:
        return False
    min_val, max_val, _null_count = zone
    if min_val is None or max_val is None:
        return False
    if flt.op == "eq":
        return bool(min_val <= flt.value <= max_val)
    if flt.op == "gte":
        return bool(max_val >= flt.value)
    if flt.op == "gt":
        return bool(max_val > flt.value)
    if flt.op == "lte":
        return bool(min_val <= flt.value)
    if flt.op == "lt":
        return bool(min_val < flt.value)
    raise ValueError(f"Unsupported filter operator: {flt.op!r}")


def _value_matches(val: Any, flt: ColumnFilter) -> bool:
    if val is None:
        return False
    if flt.op == "eq":
        return bool(val == flt.value)
    if flt.op == "gte":
        return bool(val >= flt.value)
    if flt.op == "gt":
        return bool(val > flt.value)
    if flt.op == "lte":
        return bool(val <= flt.value)
    if flt.op == "lt":
        return bool(val < flt.value)
    raise ValueError(f"Unsupported filter operator: {flt.op!r}")


class MiniColumnarRowGroupStore:
    """In-memory Parquet-like columnar row-group store with min/max zone-map pruning."""

    def __init__(self) -> None:
        self._row_groups: list[_RowGroup] = []

    def write_row_group(self, rows: Sequence[dict[str, Any]]) -> None:
        """Persist a batch of rows as a columnar row group with per-column zone-map stats."""
        if not rows:
            return
        all_cols = list(dict.fromkeys(col for row in rows for col in row.keys()))
        col_data: dict[str, list[Any]] = {col: [row.get(col) for row in rows] for col in all_cols}
        zone_maps: dict[str, tuple[Any, Any, int]] = {}
        for col, vals in col_data.items():
            non_null = [v for v in vals if v is not None]
            null_count = len(vals) - len(non_null)
            if non_null:
                zone_maps[col] = (min(non_null), max(non_null), null_count)
            else:
                zone_maps[col] = (None, None, null_count)
        self._row_groups.append(
            _RowGroup(row_count=len(rows), columns=col_data, zone_maps=zone_maps)
        )

    def query(
        self,
        columns: Sequence[str],
        filters: Sequence[ColumnFilter] = (),
    ) -> ColumnarQueryResult:
        """Prune impossible row groups via zone maps and read only projected + filter columns."""
        if not columns:
            raise ValueError("columns must be non-empty")

        proj_cols = list(dict.fromkeys(columns))
        columns_read = list(dict.fromkeys([*proj_cols, *(f.column for f in filters)]))
        matched_rows: list[dict[str, Any]] = []
        row_groups_scanned = 0
        row_groups_pruned = 0
        cells_scanned = 0

        for rg in self._row_groups:
            if any(not _zone_may_match(rg.zone_maps.get(flt.column), flt) for flt in filters):
                row_groups_pruned += 1
                continue

            row_groups_scanned += 1
            cells_scanned += rg.row_count * len(columns_read)
            # Materialize only the needed columns for matching rows
            for idx in range(rg.row_count):
                if all(
                    _value_matches(rg.columns.get(flt.column, [None] * rg.row_count)[idx], flt)
                    for flt in filters
                ):
                    matched_rows.append(
                        {
                            col: rg.columns[col][idx] if col in rg.columns else None
                            for col in proj_cols
                        }
                    )

        return ColumnarQueryResult(
            rows=matched_rows,
            row_groups_total=len(self._row_groups),
            row_groups_scanned=row_groups_scanned,
            row_groups_pruned=row_groups_pruned,
            columns_read=columns_read,
            cells_scanned=cells_scanned,
        )


# 2. ch-1-1: MiniLsmTree (MemTable + WAL + sorted SSTable + tombstones + compaction)
_TOMBSTONE = object()


class MiniLsmTree:
    """Minimal LSM-Tree engine with WAL recovery, sorted SSTable binary search, and compaction."""

    def __init__(self, memtable_limit: int = 4, wal_path: Path | None = None) -> None:
        if memtable_limit <= 0:
            raise ValueError("memtable_limit must be positive")
        self.memtable_limit = memtable_limit
        self.wal_path = wal_path
        self._memtable: dict[str, Any] = {}
        # Newest SSTable at index 0; each SSTable stores (sorted_keys, sorted_values_or_tombstone).
        self._sstables: list[tuple[list[str], list[Any]]] = []

    def _append_wal(self, op: str, key: str, value: str | None) -> None:
        if self.wal_path is None:
            return
        self.wal_path.parent.mkdir(parents=True, exist_ok=True)
        entry = {"op": op, "key": key, "value": value}
        with self.wal_path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(entry) + "\n")

    def _flush_if_full(self) -> None:
        if len(self._memtable) < self.memtable_limit:
            return
        items = sorted(self._memtable.items(), key=lambda kv: kv[0])
        keys = [k for k, _ in items]
        vals = [v for _, v in items]
        self._sstables.insert(0, (keys, vals))
        self._memtable.clear()

    def put(self, key: str, value: str) -> None:
        """Append PUT to WAL/MemTable and flush sorted SSTable when memtable reaches limit."""
        if not key:
            raise ValueError("key must be non-empty")
        self._append_wal("put", key, value)
        self._memtable[key] = value
        self._flush_if_full()

    def delete(self, key: str) -> None:
        """Append tombstone marker preventing older SSTable values from resurrecting."""
        if not key:
            raise ValueError("key must be non-empty")
        self._append_wal("del", key, None)
        self._memtable[key] = _TOMBSTONE
        self._flush_if_full()

    def get(self, key: str) -> str | None:
        """Read latest key state across MemTable and newest-to-oldest SSTables."""
        if key in self._memtable:
            val = self._memtable[key]
            return None if val is _TOMBSTONE else str(val)

        for keys, vals in self._sstables:
            pos = bisect_left(keys, key)
            if pos < len(keys) and keys[pos] == key:
                val = vals[pos]
                return None if val is _TOMBSTONE else str(val)
        return None

    def compact(self) -> int:
        """Merge all SSTables into one sorted SSTable, dropping stale keys and tombstones."""
        if not self._sstables:
            return 0
        total_before = sum(len(keys) for keys, _ in self._sstables)
        latest: dict[str, Any] = {}
        # Iterate oldest-to-newest so newest overwrites older versions/tombstones.
        for keys, vals in reversed(self._sstables):
            for k, v in zip(keys, vals):
                latest[k] = v

        live_items = sorted(
            ((k, v) for k, v in latest.items() if v is not _TOMBSTONE),
            key=lambda kv: kv[0],
        )
        if live_items:
            self._sstables = [([k for k, _ in live_items], [v for _, v in live_items])]
        else:
            self._sstables = []
        return total_before - len(live_items)

    @property
    def sstable_count(self) -> int:
        return len(self._sstables)

    @classmethod
    def recover_from_wal(cls, wal_path: Path, memtable_limit: int = 4) -> MiniLsmTree:
        """Rebuild MemTable and SSTables deterministically from an existing WAL file."""
        tree = cls(memtable_limit=memtable_limit, wal_path=None)
        if wal_path.is_file():
            for line in wal_path.read_text(encoding="utf-8").splitlines():
                stripped = line.strip()
                if not stripped:
                    continue
                rec = json.loads(stripped)
                if rec["op"] == "put":
                    tree.put(str(rec["key"]), str(rec["value"]))
                elif rec["op"] == "del":
                    tree.delete(str(rec["key"]))
                else:
                    raise ValueError(f"Unknown WAL op: {rec['op']!r}")
        tree.wal_path = wal_path
        return tree


# 3. ch-1-4: IdempotentBackfillScheduler
@dataclass(frozen=True)
class BackfillReport:
    dates_processed: list[str]
    peak_concurrency: int
    partitions_written: int


class IdempotentBackfillScheduler:
    """Deterministic `logical_date` backfill orchestrator with atomic partition swaps."""

    def __init__(self, max_concurrency: int = 2) -> None:
        if max_concurrency <= 0:
            raise ValueError("max_concurrency must be positive")
        self.max_concurrency = max_concurrency
        self._partitions: dict[str, list[dict[str, Any]]] = {}

    def run_partition(
        self,
        logical_date: str,
        extract_fn: Callable[[str], Sequence[dict[str, Any]]],
    ) -> list[dict[str, Any]]:
        """Stage rows for `logical_date` and swap partition atomically only on success."""
        date.fromisoformat(logical_date)
        staged = [
            {**dict(row), "logical_date": logical_date}
            for row in extract_fn(logical_date)
        ]
        # Atomic partition swap: prior partition stays intact if extract_fn raises.
        self._partitions[logical_date] = staged
        return [dict(r) for r in staged]

    def backfill_range(
        self,
        start_date: str,
        end_date: str,
        extract_fn: Callable[[str], Sequence[dict[str, Any]]],
    ) -> BackfillReport:
        """Backfill inclusive date range [start_date, end_date] bounded by `max_concurrency`."""
        start_d = date.fromisoformat(start_date)
        end_d = date.fromisoformat(end_date)
        if start_d > end_d:
            raise ValueError("start_date must be <= end_date")

        dates: list[str] = []
        cursor = start_d
        while cursor <= end_d:
            dates.append(cursor.isoformat())
            cursor += timedelta(days=1)

        peak = 0
        for idx in range(0, len(dates), self.max_concurrency):
            batch = dates[idx : idx + self.max_concurrency]
            peak = max(peak, len(batch))
            for day_str in batch:
                self.run_partition(day_str, extract_fn)

        return BackfillReport(
            dates_processed=dates,
            peak_concurrency=peak,
            partitions_written=len(dates),
        )

    def read_partition(self, logical_date: str) -> list[dict[str, Any]]:
        date.fromisoformat(logical_date)
        return [dict(r) for r in self._partitions.get(logical_date, [])]


# 4. ch-1-4: DeferrableVsPokeSensorSimulator
@dataclass(frozen=True)
class SensorTask:
    task_id: str
    upstream_ticks: int = 1


@dataclass(frozen=True)
class SensorSimReport:
    mode: Literal["poke", "reschedule", "deferrable"]
    deadlocked: bool
    ticks_elapsed: int
    sensors_completed: int
    upstream_completed: int
    sensor_worker_slot_ticks: int


class DeferrableVsPokeSensorSimulator:
    """Models worker-pool starvation under `poke` vs slot release under `reschedule` / `deferrable`."""

    @staticmethod
    def simulate(
        *,
        total_worker_slots: int,
        sensors: Sequence[SensorTask],
        mode: Literal["poke", "reschedule", "deferrable"],
        poke_interval_ticks: int = 3,
        max_ticks: int = 100,
    ) -> SensorSimReport:
        if total_worker_slots <= 0 or poke_interval_ticks <= 0 or max_ticks <= 0:
            raise ValueError("total_worker_slots, poke_interval_ticks, and max_ticks must be positive")
        if mode not in ("poke", "reschedule", "deferrable"):
            raise ValueError(f"Unsupported sensor mode: {mode!r}")

        n = len(sensors)
        upstream_rem = [max(0, s.upstream_ticks) for s in sensors]
        sensor_done = [False] * n
        upstream_done = [rem == 0 for rem in upstream_rem]
        sensor_slot_ticks = 0

        for tick in range(max_ticks):
            pending_sensors = [i for i in range(n) if not sensor_done[i]]
            pending_upstream = [i for i in range(n) if not upstream_done[i]]
            if not pending_sensors and not pending_upstream:
                return SensorSimReport(
                    mode=mode,
                    deadlocked=False,
                    ticks_elapsed=tick,
                    sensors_completed=n,
                    upstream_completed=n,
                    sensor_worker_slot_ticks=sensor_slot_ticks,
                )

            free_slots = total_worker_slots
            if mode == "poke":
                # Waiting poke sensors hold worker slots continuously!
                pinned = pending_sensors[:free_slots]
                sensor_slot_ticks += len(pinned)
                free_slots -= len(pinned)
                # Detect deadlock: all worker slots pinned by still-waiting sensors while upstream still needs slots.
                if free_slots == 0 and all(not upstream_done[i] for i in pinned) and pending_upstream:
                    return SensorSimReport(
                        mode=mode,
                        deadlocked=True,
                        ticks_elapsed=tick + 1,
                        sensors_completed=sum(sensor_done),
                        upstream_completed=sum(upstream_done),
                        sensor_worker_slot_ticks=sensor_slot_ticks,
                    )
                for idx in pinned:
                    if upstream_done[idx]:
                        sensor_done[idx] = True

            elif mode == "reschedule":
                # Only checks on poke interval ticks, occupying 1 slot per check tick.
                checking = [
                    idx
                    for idx in pending_sensors
                    if tick % poke_interval_ticks == 0
                ][:free_slots]
                sensor_slot_ticks += len(checking)
                free_slots -= len(checking)
                for idx in checking:
                    if upstream_done[idx]:
                        sensor_done[idx] = True

            else:  # deferrable
                # Async Triggerer holds 0 worker slots while waiting; frees 100% of worker pool for upstream!
                for idx in pending_sensors:
                    if upstream_done[idx]:
                        sensor_done[idx] = True

            # Remaining worker slots execute upstream producer tasks.
            running_up = [idx for idx in range(n) if not upstream_done[idx]][:free_slots]
            for idx in running_up:
                upstream_rem[idx] -= 1
                if upstream_rem[idx] <= 0:
                    upstream_done[idx] = True

        done_sensors = sum(sensor_done)
        done_upstream = sum(upstream_done)
        return SensorSimReport(
            mode=mode,
            deadlocked=(done_sensors < n),
            ticks_elapsed=max_ticks,
            sensors_completed=done_sensors,
            upstream_completed=done_upstream,
            sensor_worker_slot_ticks=sensor_slot_ticks,
        )


# 5. ch-1-5: MiniIcebergCatalog
class CatalogCommitConflictError(RuntimeError):
    """Raised when optimistic CAS snapshot commit fails due to stale `expected_snapshot_id`."""


@dataclass(frozen=True)
class DataFileEntry:
    file_id: str
    rows: tuple[dict[str, Any], ...]
    size_bytes: int


@dataclass(frozen=True)
class IcebergSnapshot:
    snapshot_id: int
    parent_snapshot_id: int | None
    files: tuple[DataFileEntry, ...]
    operation: str


class MiniIcebergCatalog:
    """Immutable snapshot catalog with CAS swaps, time-travel reads, and small-file compaction."""

    def __init__(self) -> None:
        self._snapshots: dict[int, IcebergSnapshot] = {}
        self._current_snapshot_id: int | None = None
        self._next_snapshot_id = 1

    @property
    def current_snapshot_id(self) -> int | None:
        return self._current_snapshot_id

    def commit_append(
        self,
        new_files: Sequence[DataFileEntry],
        *,
        expected_snapshot_id: int | None,
    ) -> IcebergSnapshot:
        """Atomically append immutable files iff `expected_snapshot_id` matches current pointer."""
        if expected_snapshot_id != self._current_snapshot_id:
            raise CatalogCommitConflictError(
                f"CAS conflict: expected snapshot {expected_snapshot_id}, current is {self._current_snapshot_id}"
            )
        prev_files: tuple[DataFileEntry, ...] = (
            self._snapshots[self._current_snapshot_id].files
            if self._current_snapshot_id is not None
            else ()
        )
        snap_id = self._next_snapshot_id
        self._next_snapshot_id += 1
        snap = IcebergSnapshot(
            snapshot_id=snap_id,
            parent_snapshot_id=self._current_snapshot_id,
            files=prev_files + tuple(new_files),
            operation="append",
        )
        self._snapshots[snap_id] = snap
        self._current_snapshot_id = snap_id
        return snap

    def read_table(self, *, as_of_snapshot_id: int | None = None) -> list[dict[str, Any]]:
        """Read all rows from the current snapshot or a historical time-travel snapshot."""
        target_id = self._current_snapshot_id if as_of_snapshot_id is None else as_of_snapshot_id
        if target_id is None:
            return []
        snap = self._snapshots.get(target_id)
        if snap is None:
            raise KeyError(f"Unknown snapshot_id: {target_id}")
        rows: list[dict[str, Any]] = []
        for fentry in snap.files:
            rows.extend(dict(r) for r in fentry.rows)
        return rows

    def compact_small_files(
        self,
        target_min_bytes: int,
        *,
        expected_snapshot_id: int,
    ) -> IcebergSnapshot:
        """Rewrite files smaller than `target_min_bytes` into one compacted file via new snapshot."""
        if target_min_bytes <= 0:
            raise ValueError("target_min_bytes must be positive")
        if expected_snapshot_id != self._current_snapshot_id or self._current_snapshot_id is None:
            raise CatalogCommitConflictError(
                f"CAS conflict: expected snapshot {expected_snapshot_id}, current is {self._current_snapshot_id}"
            )
        current = self._snapshots[self._current_snapshot_id]
        large_files = [f for f in current.files if f.size_bytes >= target_min_bytes]
        small_files = [f for f in current.files if f.size_bytes < target_min_bytes]

        if len(small_files) <= 1:
            next_files = current.files
        else:
            merged_rows = tuple(r for sf in small_files for r in sf.rows)
            merged_bytes = sum(sf.size_bytes for sf in small_files)
            compacted = DataFileEntry(
                file_id=f"compacted-s{self._next_snapshot_id}",
                rows=merged_rows,
                size_bytes=merged_bytes,
            )
            next_files = tuple(large_files) + (compacted,)

        snap_id = self._next_snapshot_id
        self._next_snapshot_id += 1
        snap = IcebergSnapshot(
            snapshot_id=snap_id,
            parent_snapshot_id=self._current_snapshot_id,
            files=next_files,
            operation="replace",
        )
        self._snapshots[snap_id] = snap
        self._current_snapshot_id = snap_id
        return snap


# 6. ch-1-5: BigQueryCostGuardrailLinter
@dataclass(frozen=True)
class BigQueryLintReport:
    passed: bool
    violations: list[str]
    estimated_bytes: int
    estimated_cost_usd: float


def _strip_sql_comments(sql: str) -> str:
    """Strip `--` and `/* ... */` comments while preserving single/double/backtick SQL literals."""
    out: list[str] = []
    i = 0
    n = len(sql)
    while i < n:
        ch = sql[i]
        nxt = sql[i + 1] if i + 1 < n else ""
        if ch in ("'", '"', "`"):
            quote = ch
            out.append(ch)
            i += 1
            while i < n:
                inner = sql[i]
                out.append(inner)
                i += 1
                if inner == "\\" and quote != "`" and i < n:
                    out.append(sql[i])
                    i += 1
                    continue
                if inner == quote:
                    if i < n and sql[i] == quote:
                        out.append(sql[i])
                        i += 1
                    else:
                        break
            continue
        if ch == "-" and nxt == "-":
            i += 2
            while i < n and sql[i] != "\n":
                i += 1
            out.append(" ")
            continue
        if ch == "/" and nxt == "*":
            i += 2
            while i < n:
                if sql[i] == "*" and i + 1 < n and sql[i + 1] == "/":
                    i += 2
                    break
                i += 1
            out.append(" ")
            continue
        out.append(ch)
        i += 1
    return "".join(out)


class BigQueryCostGuardrailLinter:
    """Pre-flight SQL + DDL cost guardrail rejecting SELECT *, non-sargable filters, and byte blowups."""

    @staticmethod
    def lint(
        sql: str,
        *,
        table_bytes: int,
        projected_ratio: float,
        partition_ratio: float,
        maximum_bytes_billed: int,
        partition_column: str = "dt",
        ddl: str | None = None,
    ) -> BigQueryLintReport:
        if table_bytes < 0 or maximum_bytes_billed <= 0:
            raise ValueError("table_bytes must be >= 0 and maximum_bytes_billed > 0")
        if not (0.0 < projected_ratio <= 1.0) or not (0.0 < partition_ratio <= 1.0):
            raise ValueError("projected_ratio and partition_ratio must be in (0, 1]")

        cleaned = _strip_sql_comments(sql)
        violations: list[str] = []

        if re.search(
            r"\bSELECT\s+(?:(?:DISTINCT|ALL)\s+)?(?:[a-zA-Z_]\w*\.)?\*",
            cleaned,
            re.IGNORECASE,
        ):
            violations.append("DISALLOWED_SELECT_STAR")

        if ddl is not None:
            cleaned_ddl = _strip_sql_comments(ddl)
            if not re.search(
                r"\brequire_partition_filter\s*=\s*true\b", cleaned_ddl, re.IGNORECASE
            ):
                violations.append("MISSING_REQUIRE_PARTITION_FILTER")

        col_esc = re.escape(partition_column)
        where_match = re.search(r"\bWHERE\b([\s\S]*)$", cleaned, re.IGNORECASE)
        where_clause = where_match.group(1) if where_match else ""

        non_sargable_pat = re.compile(
            rf"\b(?:FORMAT_DATE|FORMAT_TIMESTAMP|DATE|TIMESTAMP|DATE_TRUNC|TIMESTAMP_TRUNC|DATETIME_TRUNC|EXTRACT|CAST|SAFE_CAST|SUBSTR|SUBSTRING|STRING)\s*\([^)]*\b{col_esc}\b",
            re.IGNORECASE,
        )
        sargable_pat = re.compile(
            rf"\b{col_esc}\b\s*(?:=|>=|>|<=|<|\bBETWEEN\b|\bIN\b)",
            re.IGNORECASE,
        )

        if non_sargable_pat.search(where_clause):
            violations.append("NON_SARGABLE_PARTITION_PREDICATE")
        elif not sargable_pat.search(where_clause):
            violations.append("MISSING_PARTITION_FILTER")

        eff_col_ratio = 1.0 if "DISALLOWED_SELECT_STAR" in violations else projected_ratio
        eff_part_ratio = (
            1.0
            if (
                "NON_SARGABLE_PARTITION_PREDICATE" in violations
                or "MISSING_PARTITION_FILTER" in violations
            )
            else partition_ratio
        )
        estimated_bytes = int(round(table_bytes * eff_col_ratio * eff_part_ratio))
        if estimated_bytes > maximum_bytes_billed:
            violations.append("EXCEEDS_MAXIMUM_BYTES_BILLED")

        tib = float(1024 ** 4)
        estimated_cost_usd = (estimated_bytes / tib) * 6.25

        return BigQueryLintReport(
            passed=len(violations) == 0,
            violations=violations,
            estimated_bytes=estimated_bytes,
            estimated_cost_usd=estimated_cost_usd,
        )


# 7. ch-1-6: StorageArchitectureAdvisor & OutboxCdcRelay
@dataclass(frozen=True)
class WorkloadSpec:
    pattern: Literal[
        "subms_cache",
        "acid_oltp",
        "high_write_partitioned",
        "local_parquet_analytics",
        "shared_tb_warehouse",
    ]
    dataset_gb: float
    needs_multi_table_acid: bool = False


@dataclass(frozen=True)
class StorageRecommendation:
    engine: str
    guardrails: list[str]
    anti_patterns_to_avoid: list[str]


class StorageArchitectureAdvisor:
    """Deterministic workload-to-engine advisor across Redis, Postgres, Cassandra, DuckDB, and BigQuery."""

    @staticmethod
    def recommend(spec: WorkloadSpec) -> StorageRecommendation:
        if spec.dataset_gb <= 0:
            raise ValueError("dataset_gb must be positive")
        if spec.needs_multi_table_acid or spec.pattern == "acid_oltp":
            return StorageRecommendation(
                engine="postgresql",
                guardrails=["pgbouncer_pool", "mvcc_composite_indexes", "read_replica_offload"],
                anti_patterns_to_avoid=["olap_full_scans_on_primary", "unbounded_idle_in_tx"],
            )
        if spec.pattern == "subms_cache":
            return StorageRecommendation(
                engine="redis",
                guardrails=["ttl_jitter", "single_flight_lua_lock", "db_fallback"],
                anti_patterns_to_avoid=["identical_fixed_ttls", "using_cache_as_primary_truth"],
            )
        if spec.pattern == "high_write_partitioned":
            return StorageRecommendation(
                engine="cassandra",
                guardrails=["composite_partition_key", "time_bucketed_partitions", "quorum_w_plus_r_gt_n"],
                anti_patterns_to_avoid=["allow_filtering_scatter_gather", "unbounded_wide_partitions"],
            )
        if spec.pattern == "local_parquet_analytics" and spec.dataset_gb <= 200.0:
            return StorageRecommendation(
                engine="duckdb_polars_parquet",
                guardrails=["streaming_out_of_core", "hive_partition_pruning", "column_projection"],
                anti_patterns_to_avoid=["eager_pandas_read_csv", "spark_jvm_overhead_for_small_gb"],
            )
        return StorageRecommendation(
            engine="bigquery",
            guardrails=["partition_by_date", "cluster_by_keys", "require_partition_filter", "dry_run_byte_cap"],
            anti_patterns_to_avoid=["select_star", "non_sargable_partition_wrappers"],
        )


@dataclass(frozen=True)
class OutboxEvent:
    event_id: str
    aggregate_id: str
    payload: dict[str, Any]
    published: bool = False


class IdempotentOutboxConsumer:
    """Deduplicating CDC consumer guaranteeing exactly-once effect across at-least-once relays."""

    def __init__(self) -> None:
        self._seen_ids: set[str] = set()
        self._processed: list[OutboxEvent] = []

    def handle(self, event: OutboxEvent) -> bool:
        """Process event iff unseen; return True when applied, False when deduplicated."""
        if event.event_id in self._seen_ids:
            return False
        self._seen_ids.add(event.event_id)
        self._processed.append(event)
        return True

    @property
    def processed_events(self) -> list[OutboxEvent]:
        return list(self._processed)


class OutboxCdcRelay:
    """Transactional outbox committing domain writes alongside outbox rows before CDC relay."""

    def __init__(self) -> None:
        self.orders: dict[str, dict[str, Any]] = {}
        self._outbox: list[OutboxEvent] = []

    def write_order_with_outbox(
        self,
        order_id: str,
        payload: dict[str, Any],
        *,
        event_id: str,
        fail_before_commit: bool = False,
    ) -> None:
        """Atomically persist order row and outbox event (or roll back both on failure)."""
        if not order_id or not event_id:
            raise ValueError("order_id and event_id must be non-empty")
        staged_order = dict(payload)
        staged_event = OutboxEvent(
            event_id=event_id,
            aggregate_id=order_id,
            payload=dict(payload),
            published=False,
        )
        if fail_before_commit:
            raise RuntimeError("Simulated DB transaction rollback before commit")
        self.orders[order_id] = staged_order
        self._outbox.append(staged_event)

    def relay_pending(
        self,
        consumer: IdempotentOutboxConsumer,
        *,
        crash_before_mark: bool = False,
    ) -> int:
        """Relay unpublished outbox events to consumer and mark published atomically afterward."""
        delivered = 0
        for idx, evt in enumerate(self._outbox):
            if evt.published:
                continue
            consumer.handle(evt)
            delivered += 1
            if crash_before_mark:
                raise ConnectionError("Relay crashed after consumer delivery before marking published")
            self._outbox[idx] = OutboxEvent(
                event_id=evt.event_id,
                aggregate_id=evt.aggregate_id,
                payload=evt.payload,
                published=True,
            )
        return delivered

    def pending_count(self) -> int:
        return sum(1 for evt in self._outbox if not evt.published)


# 8. ch-0-6: JwtAuthAndIdempotencyMiddleware
class AuthError(PermissionError):
    """Raised on invalid JWT signature, disallowed algorithm, expired token, or bad claims."""


class IdempotencyConflictError(ValueError):
    """Raised when an `Idempotency-Key` is reused with a different request payload."""


@dataclass(frozen=True)
class MiddlewareResponse:
    status_code: int
    body: dict[str, Any]
    replayed: bool


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


_HMAC_ALGORITHMS: dict[str, Any] = {
    "HS256": hashlib.sha256,
    "HS384": hashlib.sha384,
    "HS512": hashlib.sha512,
}


def sign_jwt_hs256(claims: dict[str, Any], secret: str, *, alg: str = "HS256") -> str:
    """Create a deterministic HMAC-SHA (or custom-alg test) JWT string using stdlib only."""
    header_b64 = _b64url_encode(json.dumps({"alg": alg, "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(claims, separators=(",", ":"), sort_keys=True).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    if alg.lower() == "none":
        return f"{header_b64}.{payload_b64}."
    digest_fn = _HMAC_ALGORITHMS.get(alg, hashlib.sha256)
    sig = hmac.new(secret.encode("utf-8"), signing_input, digest_fn).digest()
    return f"{header_b64}.{payload_b64}.{_b64url_encode(sig)}"


class JwtAuthAndIdempotencyMiddleware:
    """Verifies JWT alg allowlists/claims + clock skew and replays Idempotency-Key responses."""

    def __init__(
        self,
        *,
        secret: str,
        issuer: str,
        audience: str,
        allowed_algorithms: tuple[str, ...] = ("HS256",),
        clock_skew_s: int = 30,
        clock_fn: Callable[[], float] | None = None,
    ) -> None:
        if not secret or clock_skew_s < 0:
            raise ValueError("secret must be non-empty and clock_skew_s >= 0")
        self._secret = secret.encode("utf-8")
        self._issuer = issuer
        self._audience = audience
        self._allowed_algorithms = tuple(allowed_algorithms)
        self._clock_skew_s = clock_skew_s
        self._clock_fn = clock_fn or time.time
        self._idempotency_store: dict[tuple[str, str], tuple[str, dict[str, Any]]] = {}

    def verify_jwt(self, token: str) -> dict[str, Any]:
        """Strictly validate header `alg` allowlist, HMAC signature, iss, aud, exp, and nbf."""
        if not isinstance(token, str) or not token.isascii():
            raise AuthError("JWT must be an ASCII string")
        parts = token.split(".")
        if len(parts) != 3:
            raise AuthError("Malformed JWT structure")
        header_b64, payload_b64, sig_b64 = parts

        try:
            header = json.loads(_b64url_decode(header_b64).decode("utf-8"))
            claims = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        except Exception as exc:
            raise AuthError("Corrupted JWT encoding") from exc

        if not isinstance(header, dict) or not isinstance(claims, dict):
            raise AuthError("JWT header and claims must be JSON objects")

        alg = header.get("alg")
        if (
            not isinstance(alg, str)
            or alg.lower() == "none"
            or alg not in self._allowed_algorithms
            or alg not in _HMAC_ALGORITHMS
        ):
            raise AuthError(f"Disallowed JWT algorithm: {alg!r}")

        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        expected_sig = hmac.new(self._secret, signing_input, _HMAC_ALGORITHMS[alg]).digest()
        try:
            provided_sig = _b64url_decode(sig_b64)
        except Exception as exc:
            raise AuthError("Invalid JWT signature encoding") from exc

        if not hmac.compare_digest(expected_sig, provided_sig):
            raise AuthError("Invalid JWT signature")

        if claims.get("iss") != self._issuer:
            raise AuthError("Invalid JWT issuer")

        aud = claims.get("aud")
        aud_valid = aud == self._audience or (isinstance(aud, list) and self._audience in aud)
        if not aud_valid:
            raise AuthError("Invalid JWT audience")

        now = float(self._clock_fn())
        exp = claims.get("exp")
        if not isinstance(exp, (int, float)) or isinstance(exp, bool) or not math.isfinite(float(exp)):
            raise AuthError("Missing numeric exp claim")
        if now >= float(exp) + self._clock_skew_s:
            raise AuthError("JWT token expired")

        nbf = claims.get("nbf")
        if nbf is not None:
            if not isinstance(nbf, (int, float)) or isinstance(nbf, bool) or not math.isfinite(float(nbf)):
                raise AuthError("Invalid nbf claim")
            if now + self._clock_skew_s < float(nbf):
                raise AuthError("JWT token not active yet")

        return claims

    def handle_request(
        self,
        *,
        token: str,
        idempotency_key: str,
        payload: dict[str, Any],
        handler: Callable[[dict[str, Any], dict[str, Any]], dict[str, Any]],
    ) -> MiddlewareResponse:
        """Authenticate request and enforce Idempotency-Key replay or payload-mismatch 409."""
        claims = self.verify_jwt(token)
        if not idempotency_key.strip():
            raise ValueError("idempotency_key must be non-empty")

        subject = str(claims.get("sub") or claims.get("client_id") or "_anon")
        payload_hash = hashlib.sha256(
            json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
        ).hexdigest()

        cache_key = (subject, idempotency_key)
        if cache_key in self._idempotency_store:
            prev_hash, prev_body = self._idempotency_store[cache_key]
            if prev_hash != payload_hash:
                raise IdempotencyConflictError("Idempotency-Key reused with different payload")
            return MiddlewareResponse(status_code=200, body=dict(prev_body), replayed=True)

        body = dict(handler(claims, dict(payload)))
        self._idempotency_store[cache_key] = (payload_hash, dict(body))
        return MiddlewareResponse(status_code=200, body=body, replayed=False)


# 9. ch-4-6: OnlineAbExperimentAnalyzer (SRM, power sizing, CUPED)
@dataclass(frozen=True)
class SrmReport:
    chi2_stat: float
    p_value: float
    srm_detected: bool


@dataclass(frozen=True)
class CupedResult:
    theta: float
    raw_ate: float
    cuped_ate: float
    variance_reduction_pct: float
    adjusted_outcomes: list[float]


def _gamma_q(a: float, x: float) -> float:
    """Regularized upper incomplete gamma function Q(a, x) = 1 - P(a, x) for chi-square survival."""
    if x <= 0.0:
        return 1.0
    if a == 0.5:
        return math.erfc(math.sqrt(x))
    gln = math.lgamma(a)
    if x < a + 1.0:
        ap = a
        term = 1.0 / a
        total = term
        for _ in range(200):
            ap += 1.0
            term *= x / ap
            total += term
            if abs(term) < abs(total) * 1e-12:
                break
        p_val = total * math.exp(-x + a * math.log(x) - gln)
        return max(0.0, min(1.0, 1.0 - p_val))
    b = x + 1.0 - a
    c = 1.0 / 1e-30
    d = 1.0 / b
    h = d
    for i in range(1, 200):
        an = -i * (i - a)
        b += 2.0
        d = an * d + b
        if abs(d) < 1e-30:
            d = 1e-30
        c = b + an / c
        if abs(c) < 1e-30:
            c = 1e-30
        d = 1.0 / d
        delta = d * c
        h *= delta
        if abs(delta - 1.0) < 1e-12:
            break
    q_val = math.exp(-x + a * math.log(x) - gln) * h
    return max(0.0, min(1.0, q_val))


def _norm_ppf(p: float) -> float:
    """Acklam rational approximation to standard normal inverse CDF (error < 1.15e-9)."""
    if not (0.0 < p < 1.0):
        raise ValueError("p must lie strictly inside (0, 1)")
    a = (-3.969683028665376e01, 2.209460984245205e02, -2.759285104469687e02,
         1.383577518672690e02, -3.066479806614716e01, 2.506628277459239e00)
    b = (-5.447609879822406e01, 1.615858368580409e02, -1.556989798598866e02,
         6.680131188771972e01, -1.328068155288572e01)
    c = (-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e00,
         -2.549732539343734e00, 4.374664141464968e00, 2.938163982698783e00)
    d = (7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e00,
         3.754408661907416e00)
    p_low = 0.02425
    p_high = 1.0 - p_low
    if p < p_low:
        q = math.sqrt(-2.0 * math.log(p))
        return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / (
            (((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1.0
        )
    if p <= p_high:
        q = p - 0.5
        r = q * q
        return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (
            ((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1.0
        )
    q = math.sqrt(-2.0 * math.log(1.0 - p))
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / (
        ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1.0)
    )


class OnlineAbExperimentAnalyzer:
    """Pure-stdlib chi-square SRM detector, MDE sample-size calculator, and CUPED variance reducer."""

    @staticmethod
    def detect_srm(
        observed_counts: Sequence[int],
        expected_ratios: Sequence[float],
        *,
        alpha: float = 0.001,
    ) -> SrmReport:
        if len(observed_counts) < 2 or len(observed_counts) != len(expected_ratios):
            raise ValueError("observed_counts and expected_ratios must have matching length >= 2")
        if any(c < 0 for c in observed_counts) or any(r <= 0 for r in expected_ratios):
            raise ValueError("counts must be >= 0 and expected ratios > 0")
        total = sum(observed_counts)
        if total <= 0:
            raise ValueError("total observed count must be positive")
        ratio_sum = sum(expected_ratios)
        if not math.isclose(ratio_sum, 1.0, rel_tol=1e-6, abs_tol=1e-6):
            raise ValueError("expected_ratios must sum to 1.0")

        chi2_stat = sum(
            ((obs - total * r) ** 2) / (total * r)
            for obs, r in zip(observed_counts, expected_ratios)
        )
        df = len(observed_counts) - 1
        p_value = _gamma_q(df / 2.0, chi2_stat / 2.0)
        return SrmReport(
            chi2_stat=chi2_stat,
            p_value=p_value,
            srm_detected=p_value < alpha,
        )

    @staticmethod
    def required_sample_size_per_arm(
        *,
        baseline_std: float,
        mde: float,
        alpha: float = 0.05,
        power: float = 0.80,
    ) -> int:
        if baseline_std <= 0 or mde <= 0:
            raise ValueError("baseline_std and mde must be positive")
        z_alpha = _norm_ppf(1.0 - alpha / 2.0)
        z_beta = _norm_ppf(power)
        return int(math.ceil(2.0 * (((z_alpha + z_beta) * baseline_std) / mde) ** 2))

    @staticmethod
    def apply_cuped(
        *,
        treatment_flags: Sequence[int],
        outcomes_y: Sequence[float],
        pre_covariates_x: Sequence[float],
    ) -> CupedResult:
        n = len(outcomes_y)
        if n < 2 or len(treatment_flags) != n or len(pre_covariates_x) != n:
            raise ValueError("Sequences must match in length and contain at least 2 observations")
        if any(flag not in (0, 1) for flag in treatment_flags):
            raise ValueError("treatment_flags must contain strictly 0 (control) or 1 (treatment)")

        ctrl_indices = [i for i, f in enumerate(treatment_flags) if f == 0]
        treat_indices = [i for i, f in enumerate(treatment_flags) if f == 1]
        if not ctrl_indices or not treat_indices:
            raise ValueError("Both control (0) and treatment (1) arms must be non-empty")

        ys = [float(v) for v in outcomes_y]
        xs = [float(v) for v in pre_covariates_x]
        mean_y0 = sum(ys[i] for i in ctrl_indices) / len(ctrl_indices)
        mean_y1 = sum(ys[i] for i in treat_indices) / len(treat_indices)
        mean_x0 = sum(xs[i] for i in ctrl_indices) / len(ctrl_indices)
        mean_x1 = sum(xs[i] for i in treat_indices) / len(treat_indices)
        mean_x = sum(xs) / n

        # Within-arm centering prevents large treatment effects from distorting pooled theta
        dy = [ys[i] - (mean_y1 if treatment_flags[i] == 1 else mean_y0) for i in range(n)]
        dx = [xs[i] - (mean_x1 if treatment_flags[i] == 1 else mean_x0) for i in range(n)]

        dof = n - 2
        if dof <= 0:
            theta = 0.0
        else:
            var_x = sum(d * d for d in dx) / dof
            cov_yx = sum(y_d * x_d for y_d, x_d in zip(dy, dx)) / dof
            theta = (cov_yx / var_x) if var_x > 0.0 else 0.0

        adjusted = [y - theta * (x - mean_x) for y, x in zip(ys, xs)]
        raw_ate = mean_y1 - mean_y0
        cuped_ate = (sum(adjusted[i] for i in treat_indices) / len(treat_indices)) - (
            sum(adjusted[i] for i in ctrl_indices) / len(ctrl_indices)
        )

        if dof <= 0:
            variance_reduction_pct = 0.0
        else:
            mean_a0 = sum(adjusted[i] for i in ctrl_indices) / len(ctrl_indices)
            mean_a1 = sum(adjusted[i] for i in treat_indices) / len(treat_indices)
            var_raw = sum(d * d for d in dy) / dof
            var_adj = (
                sum(
                    (adjusted[i] - (mean_a1 if treatment_flags[i] == 1 else mean_a0)) ** 2
                    for i in range(n)
                )
                / dof
            )
            variance_reduction_pct = (
                max(0.0, (1.0 - (var_adj / var_raw)) * 100.0) if var_raw > 0.0 else 0.0
            )

        return CupedResult(
            theta=theta,
            raw_ate=raw_ate,
            cuped_ate=cuped_ate,
            variance_reduction_pct=variance_reduction_pct,
            adjusted_outcomes=adjusted,
        )
