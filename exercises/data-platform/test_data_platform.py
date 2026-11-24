from __future__ import annotations

import importlib.util
import os
from pathlib import Path
import random
import sys
from types import ModuleType
from typing import Any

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

starter_katas = _load_module("_beelzebub_dp_starter", _BASE_DIR / "starter" / "katas.py")
if _TARGET == "practice":
    _target_path = _BASE_DIR / ".practice" / "katas.py"
    if not _target_path.is_file():
        raise FileNotFoundError(
            f"Practice file missing at {_target_path}. Run: exercises/python/.venv/bin/python exercises/kata.py reset data-platform"
        )
    solutions = _load_module("_beelzebub_dp_practice", _target_path)
else:
    solutions = _load_module("_beelzebub_dp_solutions", _BASE_DIR / "solutions" / "katas.py")


def test_kata_01_mini_columnar_row_group_store() -> None:
    store = solutions.MiniColumnarRowGroupStore()
    store.write_row_group([
        {"dt": "2026-01-01", "merchant_id": "m1", "amount_cents": 1200, "notes": "a"},
        {"dt": "2026-01-02", "merchant_id": "m2", "amount_cents": 1500, "notes": "b"},
    ])
    store.write_row_group([
        {"dt": "2026-02-01", "merchant_id": "m1", "amount_cents": 4000, "notes": "c"},
        {"dt": "2026-02-03", "merchant_id": "m3", "amount_cents": 8000, "notes": "d"},
    ])

    res = store.query(
        ["merchant_id", "amount_cents"],
        [solutions.ColumnFilter("dt", "gte", "2026-02-01")],
    )
    assert res.row_groups_total == 2
    assert res.row_groups_pruned == 1
    assert res.row_groups_scanned == 1
    assert res.columns_read == ["merchant_id", "amount_cents", "dt"]
    assert res.cells_scanned == 2 * 3
    assert res.rows == [
        {"merchant_id": "m1", "amount_cents": 4000},
        {"merchant_id": "m3", "amount_cents": 8000},
    ]


def test_kata_02_mini_lsm_tree_wal_tombstone_and_compaction(tmp_path: Path) -> None:
    wal = tmp_path / "lsm.wal"
    tree = solutions.MiniLsmTree(memtable_limit=2, wal_path=wal)
    tree.put("k1", "v1")
    tree.put("k2", "v2")     # flushes SSTable 1 (k1=v1, k2=v2)
    tree.put("k1", "v1-new")
    tree.put("k4", "v4")     # flushes SSTable 2 (k1=v1-new, k4=v4)
    tree.delete("k1")
    tree.put("k3", "v3")     # flushes SSTable 3 (k1=tombstone, k3=v3)

    assert tree.get("k1") is None
    assert tree.get("k2") == "v2"
    assert tree.get("k3") == "v3"
    assert tree.get("k4") == "v4"
    assert tree.sstable_count == 3

    # Recover cleanly from WAL after simulated crash
    recovered = solutions.MiniLsmTree.recover_from_wal(wal, memtable_limit=2)
    assert recovered.get("k1") is None
    assert recovered.get("k2") == "v2"
    assert recovered.get("k3") == "v3"
    assert recovered.get("k4") == "v4"

    # Compaction collapses all 3 SSTables and drops stale k1 versions + tombstone without resurrecting k1
    dropped = recovered.compact()
    assert dropped == 3
    assert recovered.sstable_count == 1
    assert recovered.get("k1") is None
    assert recovered.get("k2") == "v2"
    assert recovered.get("k3") == "v3"
    assert recovered.get("k4") == "v4"


def test_kata_03_idempotent_backfill_scheduler() -> None:
    sched = solutions.IdempotentBackfillScheduler(max_concurrency=2)
    source = {
        "2026-03-01": [{"order_id": "o1", "cents": 100}],
        "2026-03-02": [{"order_id": "o2", "cents": 200}],
        "2026-03-03": [{"order_id": "o3", "cents": 300}],
    }
    report = sched.backfill_range("2026-03-01", "2026-03-03", lambda d: source[d])
    assert report.dates_processed == ["2026-03-01", "2026-03-02", "2026-03-03"]
    assert report.peak_concurrency == 2

    # Idempotent rerun replaces partition cleanly with zero duplication
    sched.run_partition("2026-03-02", lambda d: [{"order_id": "o2-fixed", "cents": 250}])
    assert sched.read_partition("2026-03-02") == [
        {"order_id": "o2-fixed", "cents": 250, "logical_date": "2026-03-02"}
    ]

    # Failed rerun leaves prior valid partition intact
    def failing_extract(_d: str) -> list[dict[str, Any]]:
        raise OSError("GCS read timeout")

    with pytest.raises(OSError):
        sched.run_partition("2026-03-02", failing_extract)
    assert sched.read_partition("2026-03-02")[0]["order_id"] == "o2-fixed"


def test_kata_04_deferrable_vs_poke_sensor_simulator() -> None:
    sensors = [solutions.SensorTask(f"s-{i}", upstream_ticks=2) for i in range(4)]

    poke = solutions.DeferrableVsPokeSensorSimulator.simulate(
        total_worker_slots=4,
        sensors=sensors,
        mode="poke",
    )
    resched = solutions.DeferrableVsPokeSensorSimulator.simulate(
        total_worker_slots=4,
        sensors=sensors,
        mode="reschedule",
        poke_interval_ticks=3,
    )
    defer = solutions.DeferrableVsPokeSensorSimulator.simulate(
        total_worker_slots=4,
        sensors=sensors,
        mode="deferrable",
    )

    assert poke.deadlocked is True
    assert poke.upstream_completed == 0
    assert resched.deadlocked is False and resched.sensors_completed == 4
    assert defer.deadlocked is False and defer.sensors_completed == 4
    assert defer.sensor_worker_slot_ticks == 0
    assert defer.ticks_elapsed < resched.ticks_elapsed

    # Ready sensors (upstream_ticks=0) do not deadlock poke mode even with 1 slot
    ready_poke = solutions.DeferrableVsPokeSensorSimulator.simulate(
        total_worker_slots=2,
        sensors=[
            solutions.SensorTask("ready-0", upstream_ticks=0),
            solutions.SensorTask("pending-1", upstream_ticks=1),
        ],
        mode="poke",
    )
    assert ready_poke.deadlocked is False
    assert ready_poke.sensors_completed == 2


def test_kata_05_mini_iceberg_catalog() -> None:
    cat = solutions.MiniIcebergCatalog()
    s1 = cat.commit_append(
        [
            solutions.DataFileEntry("f1", ({"id": 1, "amt": 10},), 64),
            solutions.DataFileEntry("f2", ({"id": 2, "amt": 20},), 64),
        ],
        expected_snapshot_id=None,
    )
    assert cat.current_snapshot_id == s1.snapshot_id

    # Stale CAS writer fails cleanly
    with pytest.raises(solutions.CatalogCommitConflictError):
        cat.commit_append(
            [solutions.DataFileEntry("f3", ({"id": 3, "amt": 30},), 200)],
            expected_snapshot_id=None,
        )

    s2 = cat.commit_append(
        [solutions.DataFileEntry("f3", ({"id": 3, "amt": 30},), 256)],
        expected_snapshot_id=s1.snapshot_id,
    )
    assert len(s2.files) == 3

    # Compaction merges f1 + f2 (< 128 bytes) while keeping time-travel snapshot s1 intact
    s3 = cat.compact_small_files(128, expected_snapshot_id=s2.snapshot_id)
    assert len(s3.files) == 2
    assert sorted(cat.read_table(), key=lambda r: r["id"]) == [
        {"id": 1, "amt": 10},
        {"id": 2, "amt": 20},
        {"id": 3, "amt": 30},
    ]
    assert cat.read_table(as_of_snapshot_id=s1.snapshot_id) == [
        {"id": 1, "amt": 10},
        {"id": 2, "amt": 20},
    ]


def test_kata_06_bigquery_cost_guardrail_linter() -> None:
    good_ddl = """
    CREATE TABLE prod.events (dt DATE, merchant_id STRING, cents INT64)
    PARTITION BY dt
    CLUSTER BY merchant_id
    OPTIONS (require_partition_filter = true);
    """
    good_sql = """
    SELECT merchant_id, SUM(cents)
    FROM prod.events
    WHERE dt = DATE '2026-11-20'
    GROUP BY merchant_id
    """
    good_res = solutions.BigQueryCostGuardrailLinter.lint(
        good_sql,
        table_bytes=10 * 1024 ** 4,
        projected_ratio=0.05,
        partition_ratio=0.005,
        maximum_bytes_billed=100 * 1024 ** 3,
        ddl=good_ddl,
    )
    assert good_res.passed is True
    assert good_res.violations == []

    bad_sql = """
    -- SELECT merchant_id FROM safe_comment
    SELECT * FROM prod.events
    WHERE FORMAT_DATE('%Y-%m-%d', dt) = '2026-11-20'
    """
    bad_res = solutions.BigQueryCostGuardrailLinter.lint(
        bad_sql,
        table_bytes=10 * 1024 ** 4,
        projected_ratio=0.05,
        partition_ratio=0.005,
        maximum_bytes_billed=100 * 1024 ** 3,
        ddl="CREATE TABLE prod.events (dt DATE);",
    )
    assert bad_res.passed is False
    assert set(bad_res.violations) == {
        "DISALLOWED_SELECT_STAR",
        "MISSING_REQUIRE_PARTITION_FILTER",
        "NON_SARGABLE_PARTITION_PREDICATE",
        "EXCEEDS_MAXIMUM_BYTES_BILLED",
    }
    assert bad_res.estimated_cost_usd == pytest.approx(62.5)

    # Quote-aware comment stripping, SELECT DISTINCT *, and DATE_TRUNC/SUBSTR wrappers
    tricky_good_sql = """
    SELECT merchant_id, '-- not a comment' AS tag
    FROM prod.events
    WHERE dt >= DATE '2026-11-01'
    """
    assert solutions.BigQueryCostGuardrailLinter.lint(
        tricky_good_sql,
        table_bytes=10 * 1024 ** 4,
        projected_ratio=0.05,
        partition_ratio=0.005,
        maximum_bytes_billed=100 * 1024 ** 3,
    ).passed is True

    tricky_bad_sql = """
    SELECT DISTINCT * FROM prod.events
    WHERE DATE_TRUNC(dt, MONTH) = DATE '2026-11-01'
    """
    tricky_bad_res = solutions.BigQueryCostGuardrailLinter.lint(
        tricky_bad_sql,
        table_bytes=10 * 1024 ** 4,
        projected_ratio=0.05,
        partition_ratio=0.005,
        maximum_bytes_billed=100 * 1024 ** 3,
    )
    assert set(tricky_bad_res.violations) >= {
        "DISALLOWED_SELECT_STAR",
        "NON_SARGABLE_PARTITION_PREDICATE",
    }


def test_kata_07_storage_advisor_and_outbox_cdc_relay() -> None:
    rec_cache = solutions.StorageArchitectureAdvisor.recommend(
        solutions.WorkloadSpec(pattern="subms_cache", dataset_gb=2.0)
    )
    rec_duck = solutions.StorageArchitectureAdvisor.recommend(
        solutions.WorkloadSpec(pattern="local_parquet_analytics", dataset_gb=25.0)
    )
    rec_bq = solutions.StorageArchitectureAdvisor.recommend(
        solutions.WorkloadSpec(pattern="shared_tb_warehouse", dataset_gb=5000.0)
    )
    assert rec_cache.engine == "redis" and "single_flight_lua_lock" in rec_cache.guardrails
    assert rec_duck.engine == "duckdb_polars_parquet"
    assert rec_bq.engine == "bigquery"

    relay = solutions.OutboxCdcRelay()
    consumer = solutions.IdempotentOutboxConsumer()

    with pytest.raises(RuntimeError):
        relay.write_order_with_outbox("ord-fail", {"cents": 500}, event_id="evt-fail", fail_before_commit=True)
    assert "ord-fail" not in relay.orders
    assert relay.pending_count() == 0

    relay.write_order_with_outbox("ord-1", {"cents": 1200}, event_id="evt-1")
    with pytest.raises(ConnectionError):
        relay.relay_pending(consumer, crash_before_mark=True)
    # Re-delivery happens after crash, but IdempotentOutboxConsumer applies evt-1 strictly once!
    relayed = relay.relay_pending(consumer, crash_before_mark=False)
    assert relayed == 1
    assert relay.pending_count() == 0
    assert len(consumer.processed_events) == 1
    assert consumer.processed_events[0].event_id == "evt-1"


def test_kata_08_jwt_auth_and_idempotency_middleware() -> None:
    now = 1_700_000_000.0
    secret = "offline-test-secret"
    mw = solutions.JwtAuthAndIdempotencyMiddleware(
        secret=secret,
        issuer="https://auth.internal",
        audience="beelzebub-api",
        allowed_algorithms=("HS256",),
        clock_skew_s=30,
        clock_fn=lambda: now,
    )

    valid_tok = solutions.sign_jwt_hs256(
        {"sub": "u-1", "iss": "https://auth.internal", "aud": "beelzebub-api", "exp": int(now + 60)},
        secret,
    )
    alg_none = solutions.sign_jwt_hs256(
        {"sub": "u-1", "iss": "https://auth.internal", "aud": "beelzebub-api", "exp": int(now + 60)},
        secret,
        alg="none",
    )
    expired = solutions.sign_jwt_hs256(
        {"sub": "u-1", "iss": "https://auth.internal", "aud": "beelzebub-api", "exp": int(now - 31)},
        secret,
    )

    with pytest.raises(solutions.AuthError):
        mw.verify_jwt(alg_none)
    with pytest.raises(solutions.AuthError):
        mw.verify_jwt(expired)

    # Exact exp boundary (now == exp + skew) expires per RFC 7519, and non-ASCII/unsupported alg fails cleanly
    boundary_expired = solutions.sign_jwt_hs256(
        {"sub": "u-1", "iss": "https://auth.internal", "aud": "beelzebub-api", "exp": int(now - 30)},
        secret,
    )
    with pytest.raises(solutions.AuthError):
        mw.verify_jwt(boundary_expired)
    with pytest.raises(solutions.AuthError):
        mw.verify_jwt("not.ascii.\u2603")
    hs384_mw = solutions.JwtAuthAndIdempotencyMiddleware(
        secret=secret,
        issuer="https://auth.internal",
        audience="beelzebub-api",
        allowed_algorithms=("HS384",),
        clock_fn=lambda: now,
    )
    hs384_tok = solutions.sign_jwt_hs256(
        {"sub": "u-1", "iss": "https://auth.internal", "aud": "beelzebub-api", "exp": int(now + 60)},
        secret,
        alg="HS384",
    )
    assert hs384_mw.verify_jwt(hs384_tok)["sub"] == "u-1"
    with pytest.raises(solutions.AuthError):
        mw.verify_jwt(hs384_tok)

    calls = 0

    def charge(claims: dict[str, Any], payload: dict[str, Any]) -> dict[str, Any]:
        nonlocal calls
        calls += 1
        return {"user": claims["sub"], "charged_cents": payload["cents"]}

    r1 = mw.handle_request(token=valid_tok, idempotency_key="req-1", payload={"cents": 500}, handler=charge)
    r2 = mw.handle_request(token=valid_tok, idempotency_key="req-1", payload={"cents": 500}, handler=charge)
    assert r1.replayed is False and r2.replayed is True and r2.body == r1.body
    assert calls == 1

    with pytest.raises(solutions.IdempotencyConflictError):
        mw.handle_request(token=valid_tok, idempotency_key="req-1", payload={"cents": 999}, handler=charge)


def test_kata_09_online_ab_experiment_analyzer() -> None:
    srm_bad = solutions.OnlineAbExperimentAnalyzer.detect_srm([51200, 48800], [0.5, 0.5], alpha=0.001)
    assert srm_bad.srm_detected is True
    assert srm_bad.p_value < 1e-10

    srm_ok = solutions.OnlineAbExperimentAnalyzer.detect_srm([50050, 49950], [0.5, 0.5], alpha=0.001)
    assert srm_ok.srm_detected is False

    n_arm = solutions.OnlineAbExperimentAnalyzer.required_sample_size_per_arm(
        baseline_std=10.0, mde=2.0, alpha=0.05, power=0.80
    )
    assert 385 <= n_arm <= 400

    # Synthetic pre-experiment covariate strongly correlated with Y (rho ~ 0.9)
    rng = random.Random(42)
    flags: list[int] = []
    xs: list[float] = []
    ys: list[float] = []
    for i in range(400):
        t = i % 2
        x = rng.gauss(50.0, 15.0)
        y = x + (3.0 if t == 1 else 0.0) + rng.gauss(0.0, 3.0)
        flags.append(t)
        xs.append(x)
        ys.append(y)

    cuped = solutions.OnlineAbExperimentAnalyzer.apply_cuped(
        treatment_flags=flags, outcomes_y=ys, pre_covariates_x=xs
    )
    assert cuped.theta == pytest.approx(1.0, abs=0.1)
    assert cuped.cuped_ate == pytest.approx(3.0, abs=0.5)
    assert cuped.variance_reduction_pct > 80.0

    # Large treatment effect must not bias within-arm CUPED theta
    big_effect = solutions.OnlineAbExperimentAnalyzer.apply_cuped(
        treatment_flags=[0, 0, 0, 1, 1, 1],
        outcomes_y=[10.0, 20.0, 30.0, 1010.0, 1020.0, 1030.0],
        pre_covariates_x=[10.0, 20.0, 30.0, 10.0, 20.0, 30.0],
    )
    assert big_effect.theta == pytest.approx(1.0, abs=1e-6)
    assert big_effect.cuped_ate == pytest.approx(1000.0, abs=1e-6)
    assert big_effect.variance_reduction_pct > 99.0


@pytest.mark.skipif(_TARGET == "practice", reason="Starter stub check runs only against default solutions target")
def test_all_9_starter_katas_raise_not_implemented() -> None:
    with pytest.raises(NotImplementedError):
        starter_katas.MiniColumnarRowGroupStore()
    with pytest.raises(NotImplementedError):
        starter_katas.MiniLsmTree()
    with pytest.raises(NotImplementedError):
        starter_katas.IdempotentBackfillScheduler()
    with pytest.raises(NotImplementedError):
        starter_katas.DeferrableVsPokeSensorSimulator.simulate(
            total_worker_slots=2, sensors=[], mode="deferrable"
        )
    with pytest.raises(NotImplementedError):
        starter_katas.MiniIcebergCatalog()
    with pytest.raises(NotImplementedError):
        starter_katas.BigQueryCostGuardrailLinter.lint(
            "SELECT 1", table_bytes=100, projected_ratio=0.5, partition_ratio=0.5, maximum_bytes_billed=100
        )
    with pytest.raises(NotImplementedError):
        starter_katas.StorageArchitectureAdvisor.recommend(
            solutions.WorkloadSpec(pattern="acid_oltp", dataset_gb=10.0)
        )
    with pytest.raises(NotImplementedError):
        starter_katas.OutboxCdcRelay()
    with pytest.raises(NotImplementedError):
        starter_katas.IdempotentOutboxConsumer()
    with pytest.raises(NotImplementedError):
        starter_katas.sign_jwt_hs256({"sub": "1"}, "sec")
    with pytest.raises(NotImplementedError):
        starter_katas.JwtAuthAndIdempotencyMiddleware(secret="s", issuer="i", audience="a")
    with pytest.raises(NotImplementedError):
        starter_katas.OnlineAbExperimentAnalyzer.detect_srm([10, 10], [0.5, 0.5])
