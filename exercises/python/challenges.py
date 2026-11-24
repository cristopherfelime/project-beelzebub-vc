from __future__ import annotations

import asyncio
from collections import OrderedDict
from collections.abc import Awaitable, Callable
from decimal import Decimal
import json
from typing import Literal

from pydantic import BaseModel, ConfigDict, field_validator


class BoundedMicroBatchDeduper:
    """Bounded FIFO/LRU micro-batch deduplicator keeping memory strictly O(max_seen)."""

    def __init__(self, max_seen: int) -> None:
        if max_seen <= 0:
            raise ValueError("max_seen must be > 0")
        self._max_seen = max_seen
        self._seen: OrderedDict[str, None] = OrderedDict()
        self._pending: list[str] = []

    def accept(self, event_id: str) -> bool:
        """Accept an unseen event_id into the current micro-batch; drop duplicates."""
        # STUDY CHALLENGE: clear this method and re-implement bounded LRU dedup.
        if event_id in self._seen:
            self._seen.move_to_end(event_id)
            return False

        if len(self._seen) >= self._max_seen:
            self._seen.popitem(last=False)

        self._seen[event_id] = None
        self._pending.append(event_id)
        return True

    def flush(self) -> list[str]:
        """Return and clear pending unseen event IDs while preserving seen-window cache."""
        # STUDY CHALLENGE: return pending batch and clear buffer without wiping _seen.
        batch = list(self._pending)
        self._pending.clear()
        return batch


class FinancialEvent(BaseModel):
    """Strict Pydantic v2 monetary event forbidding implicit float coercion."""

    model_config = ConfigDict(strict=True, frozen=True)

    event_id: str
    currency: Literal["MYR", "USD", "SGD"]
    amount: Decimal

    @field_validator("event_id")
    @classmethod
    def _validate_event_id(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("event_id must be non-empty")
        return cleaned

    @field_validator("amount")
    @classmethod
    def _validate_amount(cls, value: Decimal) -> Decimal:
        # STUDY CHALLENGE: enforce finite positive Decimal with <= 4 decimal places.
        if not value.is_finite() or value <= Decimal("0"):
            raise ValueError("amount must be finite and > 0")
        exponent = value.as_tuple().exponent
        if isinstance(exponent, int) and exponent < -4:
            raise ValueError("amount supports at most 4 decimal places")
        return value


def parse_financial_event(raw_json: str) -> FinancialEvent:
    """Parse JSON safely by requiring string/Decimal monetary fields (never float)."""
    # STUDY CHALLENGE: parse raw_json, reject float/int amounts, validate via FinancialEvent.
    payload = json.loads(raw_json)
    if not isinstance(payload, dict):
        raise ValueError("payload must be a JSON object")

    raw_amount = payload.get("amount")
    if isinstance(raw_amount, bool) or not isinstance(raw_amount, str):
        raise TypeError("amount in JSON must be encoded as a decimal string, never float/int")

    return FinancialEvent(
        event_id=payload.get("event_id"),
        currency=payload.get("currency"),
        amount=Decimal(raw_amount),
    )


async def retry_with_deadline[T](
    op: Callable[[], Awaitable[T]],
    *,
    max_attempts: int,
    base_delay_s: float,
    deadline_s: float,
    sleep_fn: Callable[[float], Awaitable[None]] = asyncio.sleep,
    clock_fn: Callable[[], float] | None = None,
    jitter_fn: Callable[[float], float] | None = None,
    retryable_exceptions: tuple[type[BaseException], ...] = (
        TimeoutError,
        ConnectionError,
        RuntimeError,
    ),
) -> T:
    """Retry async operations with deterministic/jittered exponential backoff and strict deadline guard."""
    # STUDY CHALLENGE: implement retry loop with pre-call deadline guard, retryable filter, and jitter_fn.
    if max_attempts <= 0:
        raise ValueError("max_attempts must be > 0")
    if base_delay_s < 0:
        raise ValueError("base_delay_s must be >= 0")
    if deadline_s <= 0:
        raise ValueError("deadline_s must be > 0")
    if not retryable_exceptions:
        raise ValueError("retryable_exceptions must not be empty")

    get_clock = clock_fn if clock_fn is not None else asyncio.get_running_loop().time
    start_time = get_clock()
    last_exc: BaseException | None = None

    for attempt in range(1, max_attempts + 1):
        elapsed = get_clock() - start_time
        if elapsed >= deadline_s:
            if last_exc is not None:
                raise last_exc
            raise TimeoutError(f"deadline {deadline_s}s exceeded before attempt {attempt}")

        try:
            return await op()
        except retryable_exceptions as exc:
            last_exc = exc
            elapsed = get_clock() - start_time
            remaining = deadline_s - elapsed
            if attempt >= max_attempts or remaining <= 0:
                break

            raw_delay = base_delay_s * (2 ** (attempt - 1))
            delay = max(0.0, jitter_fn(raw_delay)) if jitter_fn is not None else raw_delay
            if delay >= remaining:
                break
            if delay > 0:
                await sleep_fn(delay)

    assert last_exc is not None
    raise last_exc
