from __future__ import annotations

import asyncio
from decimal import Decimal
import importlib.util
import os
from pathlib import Path
import sys
from types import ModuleType

from pydantic import ValidationError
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

starter_katas = _load_module("_beelzebub_py_starter", _BASE_DIR / "starter" / "katas.py")
if _TARGET == "practice":
    _target_path = _BASE_DIR / ".practice" / "katas.py"
    if not _target_path.is_file():
        raise FileNotFoundError(
            f"Practice file missing at {_target_path}. Run: exercises/python/.venv/bin/python exercises/kata.py reset python"
        )
    solutions = _load_module("_beelzebub_py_practice", _target_path)
else:
    solutions = _load_module("_beelzebub_py_solutions", _BASE_DIR / "solutions" / "katas.py")


def test_kata_01_bounded_micro_batch_deduper() -> None:
    deduper = solutions.BoundedMicroBatchDeduper(max_seen=2)
    assert deduper.accept("a") is True
    assert deduper.accept("a") is False
    assert deduper.accept("b") is True
    assert deduper.flush() == ["a", "b"]
    assert deduper.seen_count == 2
    assert deduper.accept("a") is False  # promotes "a" to MRU
    assert deduper.accept("c") is True   # evicts "b"
    assert deduper.accept("b") is True
    assert deduper.flush() == ["c", "b"]


def test_kata_02_financial_event_and_parse() -> None:
    ev = solutions.parse_financial_event('{"event_id": " tx-1 ", "currency": "MYR", "amount": "125.50"}')
    assert ev.event_id == "tx-1"
    assert ev.amount == Decimal("125.50")

    with pytest.raises(TypeError):
        solutions.parse_financial_event('{"event_id": "tx-2", "currency": "USD", "amount": 12.5}')

    with pytest.raises(ValidationError):
        solutions.FinancialEvent(event_id="tx-3", currency="SGD", amount=Decimal("0"))


def test_kata_03_retry_with_deadline() -> None:
    attempts = 0
    sleeps: list[float] = []
    now = 0.0

    async def op() -> str:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            raise TimeoutError("slow")
        return "ok"

    async def fake_sleep(seconds: float) -> None:
        nonlocal now
        sleeps.append(seconds)
        now += seconds

    out = asyncio.run(
        solutions.retry_with_deadline(
            op,
            max_attempts=3,
            base_delay_s=0.4,
            deadline_s=2.0,
            sleep_fn=fake_sleep,
            clock_fn=lambda: now,
            jitter_fn=lambda d: d * 0.5,
        )
    )
    assert out == "ok"
    assert sleeps == [0.2]


def test_kata_04_stream_jsonl_with_quarantine() -> None:
    lines = [
        '{"event_id": "ok-1", "currency": "MYR", "amount": "10.00"}',
        "",
        "{not-json",
        '{"event_id": "bad-float", "currency": "USD", "amount": 9.99}',
        '{"event_id": "ok-2", "currency": "SGD", "amount": "42.1250"}',
        '{"event_id": "bad-prec", "currency": "MYR", "amount": "1.12345"}',
    ]
    batch = solutions.stream_jsonl_with_quarantine(lines)
    assert [ev.event_id for ev in batch.valid] == ["ok-1", "ok-2"]
    assert [rec.line_number for rec in batch.quarantined] == [3, 4, 6]
    assert batch.quarantined[0].error_type == "JSONDecodeError"
    assert batch.quarantined[1].error_type == "TypeError"
    assert batch.quarantined[2].error_type == "ValidationError"


def test_kata_05_order_service_hexagonal_ports() -> None:
    repo = solutions.InMemoryOrderRepository()
    assert isinstance(repo, solutions.OrderRepositoryPort)
    svc = solutions.OrderService(repo)
    order = solutions.Order(order_id="ord-1", merchant_id="m-1", amount_cents=2500)
    assert svc.place_order(order) is True
    assert svc.place_order(order) is False
    assert svc.get_order("ord-1") == order

    with pytest.raises(ValueError):
        svc.place_order(solutions.Order(order_id="ord-bad", merchant_id="m-1", amount_cents=0))


def test_kata_06_token_bucket_limiter() -> None:
    now = 0.0
    limiter = solutions.TokenBucketLimiter(capacity=3.0, refill_rate_per_s=2.0, clock_fn=lambda: now)
    assert limiter.allow(2.0) is True
    assert limiter.allow(1.5) is False
    now += 0.5  # refills 1.0 token -> total 2.0
    assert limiter.available_tokens() == pytest.approx(2.0)
    assert limiter.allow(2.0) is True
    now += 10.0  # capped at capacity=3.0
    assert limiter.available_tokens() == pytest.approx(3.0)


def test_kata_07_circuit_breaker_transitions() -> None:
    now = 0.0
    cb = solutions.CircuitBreaker(
        failure_threshold=2,
        recovery_timeout_s=5.0,
        half_open_max_calls=1,
        clock_fn=lambda: now,
    )
    assert cb.state == solutions.CircuitState.CLOSED

    def fail() -> None:
        raise RuntimeError("boom")

    with pytest.raises(RuntimeError):
        cb.call(fail)
    assert cb.state == solutions.CircuitState.CLOSED

    with pytest.raises(RuntimeError):
        cb.call(fail)
    assert cb.state == solutions.CircuitState.OPEN

    with pytest.raises(solutions.CircuitOpenError):
        cb.call(lambda: "blocked")

    now += 5.0
    assert cb.state == solutions.CircuitState.HALF_OPEN

    # Failure in HALF_OPEN trips back to OPEN
    with pytest.raises(RuntimeError):
        cb.call(fail)
    assert cb.state == solutions.CircuitState.OPEN

    now += 5.0
    assert cb.state == solutions.CircuitState.HALF_OPEN
    assert cb.call(lambda: "healthy") == "healthy"
    assert cb.state == solutions.CircuitState.CLOSED


def test_kata_08_version_guarded_upsert_store() -> None:
    store = solutions.VersionGuardedUpsertStore()
    r2 = solutions.VersionedRecord(key="ord-1", version=2, payload={"status": "paid"})
    r1 = solutions.VersionedRecord(key="ord-1", version=1, payload={"status": "pending"})
    r2_dup = solutions.VersionedRecord(key="ord-1", version=2, payload={"status": "dup"})
    r3 = solutions.VersionedRecord(key="ord-1", version=3, payload={"status": "settled"})

    assert store.upsert(r2) is True
    assert store.upsert(r1) is False
    assert store.upsert(r2_dup) is False
    assert store.upsert(r3) is True
    stored = store.get("ord-1")
    assert stored is not None and stored.version == 3
    assert stored.payload == {"status": "settled"}


def test_kata_09_scrub_pii() -> None:
    raw = (
        "Email alice.tan@example.com, MyKad 900101-14-5678 and 920202101234, "
        "Phone +60 12-345 6789 or 012-3456789, Card 4532 0151 1283 0366, "
        "BadCard 4532-0151-1283-0367, Date 2025-11-24, Order 99123"
    )
    cleaned = solutions.scrub_pii(raw)
    assert "[EMAIL]" in cleaned
    assert cleaned.count("[MYKAD]") == 2
    assert cleaned.count("[PHONE]") == 2
    assert "[PAN]" in cleaned
    assert "alice.tan@example.com" not in cleaned
    assert "900101-14-5678" not in cleaned
    assert "920202101234" not in cleaned
    assert "4532 0151 1283 0366" not in cleaned
    assert "4532-0151-1283-0367" in cleaned  # invalid Luhn preserved
    assert "2025-11-24" in cleaned           # ISO date preserved
    assert "99123" in cleaned                # non-PII short ID preserved


def test_kata_10_watermark_window_tracker() -> None:
    tracker = solutions.WatermarkWindowTracker(
        window_size_s=60,
        max_out_of_order_s=10,
        allowed_lateness_s=5,
    )
    assert tracker.process(solutions.StreamEvent("e1", "m1", 10, 100)) is True
    assert tracker.watermark == 0
    assert tracker.process(solutions.StreamEvent("e2", "m1", 55, 50)) is True
    assert tracker.watermark == 45
    # Advance event_ts=75 => watermark=65. Window [0, 60) ends at 60, +5 allowed lateness = 65 -> expired!
    assert tracker.process(solutions.StreamEvent("e3", "m2", 75, 200)) is True
    assert tracker.process(solutions.StreamEvent("e4", "m1", 20, 999)) is False
    assert [ev.event_id for ev in tracker.late_side_output] == ["e4"]
    assert tracker.window_totals == {("m1", 0): 150, ("m2", 60): 200}


def test_kata_11_consistent_hash_ring() -> None:
    ring = solutions.ConsistentHashRing(["node-a", "node-b", "node-c"], virtual_nodes=64)
    assignments = {f"k-{i}": ring.get_node(f"k-{i}") for i in range(50)}
    assert set(assignments.values()) <= {"node-a", "node-b", "node-c"}
    assert len(ring.get_nodes("k-7", 2)) == 2

    ring.remove_node("node-b")
    for k, prev in assignments.items():
        new_owner = ring.get_node(k)
        if prev != "node-b":
            assert new_owner == prev


def test_kata_12_compute_psi() -> None:
    baseline = [float(i) for i in range(100)]
    identical_psi = solutions.compute_psi(baseline, baseline, bins=10)
    assert identical_psi == pytest.approx(0.0, abs=1e-9)

    drifted = [float(i + 50) for i in range(100)]
    drifted_psi = solutions.compute_psi(baseline, drifted, bins=10)
    assert drifted_psi > 0.25


@pytest.mark.skipif(_TARGET == "practice", reason="Starter stub check runs only against default solutions target")
def test_starter_katas_raise_not_implemented() -> None:
    with pytest.raises(NotImplementedError):
        starter_katas.BoundedMicroBatchDeduper(2)
    with pytest.raises(NotImplementedError):
        starter_katas.FinancialEvent(event_id="e1", currency="MYR", amount=Decimal("10"))
    with pytest.raises(NotImplementedError):
        starter_katas.parse_financial_event("{}")
    with pytest.raises(NotImplementedError):
        asyncio.run(
            starter_katas.retry_with_deadline(
                lambda: asyncio.sleep(0),
                max_attempts=1,
                base_delay_s=0.1,
                deadline_s=1.0,
            )
        )
    with pytest.raises(NotImplementedError):
        starter_katas.stream_jsonl_with_quarantine(["{}"])
    with pytest.raises(NotImplementedError):
        starter_katas.OrderService(starter_katas.InMemoryOrderRepository()).place_order(
            starter_katas.Order("o1", "m1", 100)
        )
    with pytest.raises(NotImplementedError):
        starter_katas.TokenBucketLimiter(5.0, 1.0)
    with pytest.raises(NotImplementedError):
        starter_katas.CircuitBreaker(2, 1.0)
    with pytest.raises(NotImplementedError):
        starter_katas.VersionGuardedUpsertStore().upsert(
            starter_katas.VersionedRecord("k", 1, {})
        )
    with pytest.raises(NotImplementedError):
        starter_katas.scrub_pii("alice@example.com")
    with pytest.raises(NotImplementedError):
        starter_katas.WatermarkWindowTracker(60, 10)
    with pytest.raises(NotImplementedError):
        starter_katas.ConsistentHashRing(["n1"])
    with pytest.raises(NotImplementedError):
        starter_katas.compute_psi([1.0, 2.0], [1.0, 2.0])
