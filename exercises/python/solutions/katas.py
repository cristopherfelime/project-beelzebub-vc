from __future__ import annotations

import asyncio
from bisect import bisect_left
from collections import OrderedDict
from collections.abc import Awaitable, Callable, Iterable, Sequence
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation
from enum import Enum
import hashlib
import json
import math
import re
import time
from typing import Any, Literal, Protocol, runtime_checkable

from pydantic import BaseModel, ConfigDict, ValidationError, field_validator


# 1. BoundedMicroBatchDeduper
class BoundedMicroBatchDeduper:
    """Bounded LRU micro-batch deduplicator keeping memory strictly O(max_seen)."""

    def __init__(self, max_seen: int) -> None:
        if max_seen <= 0:
            raise ValueError("max_seen must be > 0")
        self._max_seen = max_seen
        self._seen: OrderedDict[str, None] = OrderedDict()
        self._pending: list[str] = []

    def accept(self, event_id: str) -> bool:
        """Accept an unseen event_id into the current micro-batch; drop duplicates."""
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
        batch = list(self._pending)
        self._pending.clear()
        return batch

    @property
    def seen_count(self) -> int:
        return len(self._seen)


# 2. FinancialEvent + parse_financial_event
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
        if not value.is_finite() or value <= Decimal("0"):
            raise ValueError("amount must be finite and > 0")
        exponent = value.as_tuple().exponent
        if isinstance(exponent, int) and exponent < -4:
            raise ValueError("amount supports at most 4 decimal places")
        return value


def parse_financial_event(raw_json: str) -> FinancialEvent:
    """Parse JSON safely by requiring string/Decimal monetary fields (never float)."""
    payload = json.loads(raw_json)
    if not isinstance(payload, dict):
        raise ValueError("payload must be a JSON object")

    raw_amount = payload.get("amount")
    if isinstance(raw_amount, bool) or not isinstance(raw_amount, str):
        raise TypeError("amount in JSON must be encoded as a decimal string, never float/int")

    return FinancialEvent(
        event_id=payload.get("event_id"),  # type: ignore[arg-type]
        currency=payload.get("currency"),  # type: ignore[arg-type]
        amount=Decimal(raw_amount),
    )


# 3. retry_with_deadline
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
    """Retry async operations with jittered backoff, retryable filter, and strict deadline."""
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


# 4. stream_jsonl_with_quarantine
@dataclass(frozen=True)
class QuarantineRecord:
    line_number: int
    raw_line: str
    error_type: str
    reason: str


@dataclass(frozen=True)
class QuarantineBatch[T]:
    valid: list[T]
    quarantined: list[QuarantineRecord]


def stream_jsonl_with_quarantine[T](
    lines: Iterable[str],
    parser: Callable[[str], T] = parse_financial_event,  # type: ignore[assignment]
) -> QuarantineBatch[T]:
    """Ingest JSONL line-by-line, routing malformed/invalid rows to quarantine."""
    valid: list[T] = []
    quarantined: list[QuarantineRecord] = []

    for line_number, raw_line in enumerate(lines, start=1):
        stripped = raw_line.strip()
        if not stripped:
            continue
        try:
            valid.append(parser(stripped))
        except (
            json.JSONDecodeError,
            ValidationError,
            TypeError,
            ValueError,
            InvalidOperation,
        ) as exc:
            quarantined.append(
                QuarantineRecord(
                    line_number=line_number,
                    raw_line=raw_line.rstrip("\r\n"),
                    error_type=type(exc).__name__,
                    reason=str(exc),
                )
            )

    return QuarantineBatch(valid=valid, quarantined=quarantined)


# 5. OrderService + OrderRepositoryPort (Hexagonal Ports/Adapters DI)
@dataclass(frozen=True)
class Order:
    order_id: str
    merchant_id: str
    amount_cents: int


@runtime_checkable
class OrderRepositoryPort(Protocol):
    def get(self, order_id: str) -> Order | None: ...
    def save(self, order: Order) -> None: ...


class InMemoryOrderRepository:
    def __init__(self) -> None:
        self._store: dict[str, Order] = {}

    def get(self, order_id: str) -> Order | None:
        return self._store.get(order_id)

    def save(self, order: Order) -> None:
        self._store[order.order_id] = order


class OrderService:
    """Application service depending strictly on OrderRepositoryPort."""

    def __init__(self, repo: OrderRepositoryPort) -> None:
        self._repo = repo

    def place_order(self, order: Order) -> bool:
        """Validate and persist order idempotently; return False if already stored."""
        if not order.order_id.strip():
            raise ValueError("order_id must be non-empty")
        if not order.merchant_id.strip():
            raise ValueError("merchant_id must be non-empty")
        if order.amount_cents <= 0:
            raise ValueError("amount_cents must be > 0")

        existing = self._repo.get(order.order_id)
        if existing is not None:
            return False

        self._repo.save(order)
        return True

    def get_order(self, order_id: str) -> Order | None:
        return self._repo.get(order_id)


# 6. TokenBucketLimiter
class TokenBucketLimiter:
    """Deterministic clock-injected token bucket rate limiter."""

    def __init__(
        self,
        capacity: float,
        refill_rate_per_s: float,
        clock_fn: Callable[[], float] = time.monotonic,
    ) -> None:
        if capacity <= 0:
            raise ValueError("capacity must be > 0")
        if refill_rate_per_s < 0:
            raise ValueError("refill_rate_per_s must be >= 0")
        self._capacity = float(capacity)
        self._refill_rate = float(refill_rate_per_s)
        self._clock = clock_fn
        self._tokens = float(capacity)
        self._last_refill = clock_fn()

    def _refill(self) -> None:
        now = self._clock()
        elapsed = max(0.0, now - self._last_refill)
        if elapsed > 0 and self._refill_rate > 0:
            self._tokens = min(self._capacity, self._tokens + elapsed * self._refill_rate)
        self._last_refill = max(self._last_refill, now)

    def allow(self, cost: float = 1.0) -> bool:
        if cost <= 0:
            raise ValueError("cost must be > 0")
        self._refill()
        if self._tokens + 1e-12 < cost:
            return False
        self._tokens = max(0.0, self._tokens - cost)
        return True

    def available_tokens(self) -> float:
        self._refill()
        return self._tokens


# 7. CircuitBreaker
class CircuitState(str, Enum):
    CLOSED = "closed"
    OPEN = "open"
    HALF_OPEN = "half_open"


class CircuitOpenError(RuntimeError):
    """Raised when CircuitBreaker refuses calls in OPEN state or half-open saturation."""


class CircuitBreaker:
    """Closed / Open / Half-Open resilience state machine."""

    def __init__(
        self,
        failure_threshold: int,
        recovery_timeout_s: float,
        half_open_max_calls: int = 1,
        clock_fn: Callable[[], float] = time.monotonic,
    ) -> None:
        if failure_threshold <= 0:
            raise ValueError("failure_threshold must be > 0")
        if recovery_timeout_s <= 0:
            raise ValueError("recovery_timeout_s must be > 0")
        if half_open_max_calls <= 0:
            raise ValueError("half_open_max_calls must be > 0")

        self._failure_threshold = failure_threshold
        self._recovery_timeout_s = recovery_timeout_s
        self._half_open_max_calls = half_open_max_calls
        self._clock = clock_fn
        self._state = CircuitState.CLOSED
        self._consecutive_failures = 0
        self._opened_at = 0.0
        self._half_open_calls = 0

    def _refresh_state(self) -> CircuitState:
        if (
            self._state == CircuitState.OPEN
            and (self._clock() - self._opened_at) >= self._recovery_timeout_s
        ):
            self._state = CircuitState.HALF_OPEN
            self._half_open_calls = 0
        return self._state

    @property
    def state(self) -> CircuitState:
        return self._refresh_state()

    def call[T](self, fn: Callable[[], T]) -> T:
        current = self._refresh_state()
        if current == CircuitState.OPEN:
            raise CircuitOpenError("circuit breaker is OPEN")

        if current == CircuitState.HALF_OPEN:
            if self._half_open_calls >= self._half_open_max_calls:
                raise CircuitOpenError("circuit breaker HALF_OPEN probe limit reached")
            self._half_open_calls += 1

        try:
            result = fn()
        except Exception:
            if current == CircuitState.HALF_OPEN:
                self._trip_open()
            else:
                self._consecutive_failures += 1
                if self._consecutive_failures >= self._failure_threshold:
                    self._trip_open()
            raise

        self._consecutive_failures = 0
        self._half_open_calls = 0
        self._state = CircuitState.CLOSED
        return result

    def _trip_open(self) -> None:
        self._state = CircuitState.OPEN
        self._opened_at = self._clock()
        self._half_open_calls = 0


# 8. VersionGuardedUpsertStore
@dataclass(frozen=True)
class VersionedRecord:
    key: str
    version: int
    payload: dict[str, Any] = field(default_factory=dict)


class VersionGuardedUpsertStore:
    """Idempotent sink accepting only strictly newer versions (version > stored.version)."""

    def __init__(self) -> None:
        self._records: dict[str, VersionedRecord] = {}

    def upsert(self, record: VersionedRecord) -> bool:
        if not record.key.strip():
            raise ValueError("record.key must be non-empty")
        existing = self._records.get(record.key)
        if existing is not None and record.version <= existing.version:
            return False
        self._records[record.key] = VersionedRecord(
            key=record.key,
            version=record.version,
            payload=dict(record.payload),
        )
        return True

    def get(self, key: str) -> VersionedRecord | None:
        return self._records.get(key)

    def snapshot(self) -> dict[str, VersionedRecord]:
        return dict(self._records)


# 9. scrub_pii
_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_PAN_CANDIDATE_RE = re.compile(r"(?<![\d+])(?:\d[ -]?){12,18}\d(?!\d)")
_MYKAD_RE = re.compile(r"(?<![\d+])\d{6}-?\d{2}-?\d{4}(?!\d)")
_PHONE_RE = re.compile(
    r"(?<![\w-])(?:"
    r"\+\d{1,3}(?:[ .-]*\(?\d{1,4}\)?){2,5}"
    r"|"
    r"\(\d{2,4}\)[ .-]?\d{3,4}[ .-]?\d{3,4}"
    r"|"
    r"0\d{1,3}[ .-]?\d{3,4}[ .-]?\d{3,4}"
    r"|"
    r"\d{3}[ .-]\d{3}[ .-]\d{4}"
    r")(?![\w-])"
)
_ISO_DATE_RE = re.compile(r"^\d{4}[-/]\d{2}[-/]\d{2}$")


def _luhn_valid(digits: str) -> bool:
    if not digits.isdigit() or not (13 <= len(digits) <= 19):
        return False
    total = 0
    reverse_digits = digits[::-1]
    for idx, ch in enumerate(reverse_digits):
        n = int(ch)
        if idx % 2 == 1:
            n *= 2
            if n > 9:
                n -= 9
        total += n
    return total % 10 == 0


def scrub_pii(text: str) -> str:
    """Redact emails, MyKad (with/without hyphens), phones, and Luhn-valid PANs."""
    redacted = _EMAIL_RE.sub("[EMAIL]", text)

    def _replace_pan(match: re.Match[str]) -> str:
        raw = match.group(0)
        digits = re.sub(r"\D", "", raw)
        if _luhn_valid(digits):
            return "[PAN]"
        return raw

    redacted = _PAN_CANDIDATE_RE.sub(_replace_pan, redacted)
    redacted = _MYKAD_RE.sub("[MYKAD]", redacted)

    def _replace_phone(match: re.Match[str]) -> str:
        raw = match.group(0)
        if _ISO_DATE_RE.match(raw):
            return raw
        digits = re.sub(r"\D", "", raw)
        if 9 <= len(digits) <= 15:
            return "[PHONE]"
        return raw

    return _PHONE_RE.sub(_replace_phone, redacted)


# 10. WatermarkWindowTracker
@dataclass(frozen=True)
class StreamEvent:
    event_id: str
    key: str
    event_ts: int
    value: int


class WatermarkWindowTracker:
    """Event-time tumbling window aggregator with watermark & late-event side output."""

    def __init__(
        self,
        window_size_s: int,
        max_out_of_order_s: int,
        allowed_lateness_s: int = 0,
    ) -> None:
        if window_size_s <= 0:
            raise ValueError("window_size_s must be > 0")
        if max_out_of_order_s < 0:
            raise ValueError("max_out_of_order_s must be >= 0")
        if allowed_lateness_s < 0:
            raise ValueError("allowed_lateness_s must be >= 0")

        self._window_size_s = window_size_s
        self._max_out_of_order_s = max_out_of_order_s
        self._allowed_lateness_s = allowed_lateness_s
        self._max_event_ts: int | None = None
        self._totals: dict[tuple[str, int], int] = {}
        self._late_events: list[StreamEvent] = []

    @property
    def watermark(self) -> int:
        if self._max_event_ts is None:
            return 0
        return self._max_event_ts - self._max_out_of_order_s

    @property
    def window_totals(self) -> dict[tuple[str, int], int]:
        return dict(self._totals)

    @property
    def late_side_output(self) -> list[StreamEvent]:
        return list(self._late_events)

    def process(self, event: StreamEvent) -> bool:
        if self._max_event_ts is None or event.event_ts > self._max_event_ts:
            self._max_event_ts = event.event_ts

        window_start = (event.event_ts // self._window_size_s) * self._window_size_s
        window_end = window_start + self._window_size_s

        if self.watermark >= window_end + self._allowed_lateness_s:
            self._late_events.append(event)
            return False

        bucket_key = (event.key, window_start)
        self._totals[bucket_key] = self._totals.get(bucket_key, 0) + event.value
        return True


# 11. ConsistentHashRing
class ConsistentHashRing:
    """Virtual-node SHA256/BLAKE2b ring for deterministic shard routing."""

    def __init__(self, nodes: Iterable[str] = (), virtual_nodes: int = 100) -> None:
        if virtual_nodes <= 0:
            raise ValueError("virtual_nodes must be > 0")
        self._virtual_nodes = virtual_nodes
        self._ring_hashes: list[int] = []
        self._ring_nodes: dict[int, str] = {}
        self._physical_nodes: set[str] = set()
        for node in nodes:
            self.add_node(node)

    @staticmethod
    def _hash(value: str) -> int:
        digest = hashlib.blake2b(value.encode("utf-8"), digest_size=8).digest()
        return int.from_bytes(digest, "big")

    def add_node(self, node: str) -> None:
        if node in self._physical_nodes:
            return
        self._physical_nodes.add(node)
        for vnode_idx in range(self._virtual_nodes):
            token = self._hash(f"{node}#vn{vnode_idx}")
            while token in self._ring_nodes:
                token = (token + 1) & 0xFFFFFFFFFFFFFFFF
            self._ring_nodes[token] = node
        self._ring_hashes = sorted(self._ring_nodes.keys())

    def remove_node(self, node: str) -> None:
        if node not in self._physical_nodes:
            return
        self._physical_nodes.remove(node)
        to_delete = [h for h, owner in self._ring_nodes.items() if owner == node]
        for h in to_delete:
            del self._ring_nodes[h]
        self._ring_hashes = sorted(self._ring_nodes.keys())

    def get_node(self, key: str) -> str:
        if not self._ring_hashes:
            raise LookupError("consistent hash ring has no nodes")
        key_hash = self._hash(key)
        idx = bisect_left(self._ring_hashes, key_hash)
        if idx == len(self._ring_hashes):
            idx = 0
        return self._ring_nodes[self._ring_hashes[idx]]

    def get_nodes(self, key: str, count: int) -> list[str]:
        if count <= 0 or not self._ring_hashes:
            return []
        target = min(count, len(self._physical_nodes))
        start_idx = bisect_left(self._ring_hashes, self._hash(key))
        chosen: list[str] = []
        seen: set[str] = set()
        ring_len = len(self._ring_hashes)
        for offset in range(ring_len):
            node = self._ring_nodes[self._ring_hashes[(start_idx + offset) % ring_len]]
            if node not in seen:
                seen.add(node)
                chosen.append(node)
                if len(chosen) == target:
                    break
        return chosen


# 12. compute_psi
def _quantile(sorted_vals: Sequence[float], q: float) -> float:
    pos = q * (len(sorted_vals) - 1)
    lo = math.floor(pos)
    hi = math.ceil(pos)
    if lo == hi:
        return float(sorted_vals[lo])
    frac = pos - lo
    return float(sorted_vals[lo] * (1.0 - frac) + sorted_vals[hi] * frac)


def compute_psi(
    expected: Sequence[float],
    actual: Sequence[float],
    *,
    bins: int = 10,
    eps: float = 1e-6,
) -> float:
    """Compute Population Stability Index (PSI) between baseline and current samples."""
    if not expected or not actual:
        raise ValueError("expected and actual must both be non-empty")
    if bins <= 0:
        raise ValueError("bins must be > 0")
    if eps <= 0:
        raise ValueError("eps must be > 0")

    sorted_expected = sorted(expected)
    interior_edges: list[float] = []
    for i in range(1, bins):
        edge = _quantile(sorted_expected, i / bins)
        if not interior_edges or edge > interior_edges[-1]:
            interior_edges.append(edge)

    edges = [-math.inf, *interior_edges, math.inf]
    bucket_count = len(edges) - 1

    def _proportions(samples: Sequence[float]) -> list[float]:
        counts = [0] * bucket_count
        total = len(samples)
        for val in samples:
            if val <= edges[1]:
                counts[0] += 1
            elif val > edges[-2]:
                counts[-1] += 1
            else:
                idx = bisect_left(edges, val) - 1
                counts[max(0, min(bucket_count - 1, idx))] += 1
        return [max(c / total, eps) for c in counts]

    exp_props = _proportions(expected)
    act_props = _proportions(actual)
    return sum((a - e) * math.log(a / e) for e, a in zip(exp_props, act_props))
