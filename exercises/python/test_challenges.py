from __future__ import annotations

import asyncio
from decimal import Decimal

import pytest
from pydantic import ValidationError

from challenges import (
    BoundedMicroBatchDeduper,
    FinancialEvent,
    parse_financial_event,
    retry_with_deadline,
)


def test_bounded_micro_batch_deduper_evicts_oldest() -> None:
    deduper = BoundedMicroBatchDeduper(max_seen=2)

    assert deduper.accept("e1") is True
    assert deduper.accept("e1") is False  # duplicate dropped
    assert deduper.accept("e2") is True
    assert deduper.flush() == ["e1", "e2"]

    # e1 still cached while capacity=2 holds {e1, e2}
    assert deduper.accept("e1") is False

    # Touching e1 moved it to MRU, so inserting e3 evicts e2
    assert deduper.accept("e3") is True
    assert deduper.accept("e2") is True  # evicted earlier, accepted again
    assert deduper.flush() == ["e3", "e2"]


def test_financial_event_strict_decimal_and_float_rejection() -> None:
    ev = FinancialEvent(event_id="tx-1", currency="MYR", amount=Decimal("19.95"))
    assert ev.amount == Decimal("19.95")

    with pytest.raises(ValidationError):
        FinancialEvent(event_id="tx-float", currency="MYR", amount=19.95)  # type: ignore[arg-type]

    with pytest.raises(ValidationError):
        FinancialEvent(event_id="tx-neg", currency="USD", amount=Decimal("-1.00"))

    with pytest.raises(ValidationError):
        FinancialEvent(event_id="tx-prec", currency="SGD", amount=Decimal("1.12345"))


def test_parse_financial_event_from_json_rejects_json_numbers() -> None:
    parsed = parse_financial_event('{"event_id": "tx-9", "currency": "USD", "amount": "42.50"}')
    assert parsed.amount == Decimal("42.50")

    with pytest.raises(TypeError):
        parse_financial_event('{"event_id": "tx-bad", "currency": "USD", "amount": 42.5}')


def test_retry_with_deadline_succeeds_before_timeout() -> None:
    attempts = 0
    sleeps: list[float] = []
    now = 0.0

    async def flaky_op() -> str:
        nonlocal attempts
        attempts += 1
        if attempts < 3:
            raise RuntimeError("transient glitch")
        return "ok"

    async def fake_sleep(seconds: float) -> None:
        nonlocal now
        sleeps.append(seconds)
        now += seconds

    result = asyncio.run(
        retry_with_deadline(
            flaky_op,
            max_attempts=4,
            base_delay_s=0.5,
            deadline_s=5.0,
            sleep_fn=fake_sleep,
            clock_fn=lambda: now,
        )
    )

    assert result == "ok"
    assert attempts == 3
    assert sleeps == [0.5, 1.0]


def test_retry_with_deadline_stops_at_deadline_budget() -> None:
    attempts = 0
    sleeps: list[float] = []
    now = 0.0

    async def always_fail() -> str:
        nonlocal attempts
        attempts += 1
        raise TimeoutError("down")

    async def fake_sleep(seconds: float) -> None:
        nonlocal now
        sleeps.append(seconds)
        now += seconds

    with pytest.raises(TimeoutError):
        asyncio.run(
            retry_with_deadline(
                always_fail,
                max_attempts=5,
                base_delay_s=0.6,
                deadline_s=1.0,
                sleep_fn=fake_sleep,
                clock_fn=lambda: now,
            )
        )

    assert attempts == 2
    assert sleeps == [0.6]


def test_retry_with_deadline_pre_call_guard_blocks_overslept_attempt() -> None:
    attempts = 0
    now = 0.0

    async def flaky_op() -> str:
        nonlocal attempts
        attempts += 1
        raise ConnectionError("transient")

    async def oversleep(_seconds: float) -> None:
        nonlocal now
        now = 1.5

    with pytest.raises(ConnectionError):
        asyncio.run(
            retry_with_deadline(
                flaky_op,
                max_attempts=3,
                base_delay_s=0.2,
                deadline_s=1.0,
                sleep_fn=oversleep,
                clock_fn=lambda: now,
            )
        )

    assert attempts == 1


def test_retry_with_deadline_does_not_retry_non_retryable_exception() -> None:
    attempts = 0
    sleeps: list[float] = []

    async def buggy_op() -> str:
        nonlocal attempts
        attempts += 1
        raise ValueError("programming bug")

    async def fake_sleep(seconds: float) -> None:
        sleeps.append(seconds)

    with pytest.raises(ValueError, match="programming bug"):
        asyncio.run(
            retry_with_deadline(
                buggy_op,
                max_attempts=4,
                base_delay_s=0.1,
                deadline_s=5.0,
                sleep_fn=fake_sleep,
                clock_fn=lambda: 0.0,
            )
        )

    assert attempts == 1
    assert sleeps == []


def test_retry_with_deadline_deterministic_jitter_fn() -> None:
    attempts = 0
    sleeps: list[float] = []
    now = 0.0

    async def flaky_op() -> str:
        nonlocal attempts
        attempts += 1
        if attempts < 3:
            raise TimeoutError("retry me")
        return "recovered"

    async def fake_sleep(seconds: float) -> None:
        nonlocal now
        sleeps.append(seconds)
        now += seconds

    result = asyncio.run(
        retry_with_deadline(
            flaky_op,
            max_attempts=4,
            base_delay_s=0.5,
            deadline_s=5.0,
            sleep_fn=fake_sleep,
            clock_fn=lambda: now,
            jitter_fn=lambda delay: delay * 0.5,
        )
    )

    assert result == "recovered"
    assert attempts == 3
    assert sleeps == [0.25, 0.5]
