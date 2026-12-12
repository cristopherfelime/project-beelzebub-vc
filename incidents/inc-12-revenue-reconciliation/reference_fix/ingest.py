"""Event ingestion module for merchant-revenue-recon (reference fix)."""

from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any, Sequence

VALID_EVENT_TYPES: frozenset[str] = frozenset(
    {"settled", "cancelled", "refund", "late_adjustment"}
)


def load_events_from_jsonl(path: Path | str) -> list[dict[str, Any]]:
    """Read raw JSONL payment event records from disk."""
    events: list[dict[str, Any]] = []
    with Path(path).open("r", encoding="utf-8") as handle:
        for line in handle:
            stripped = line.strip()
            if not stripped:
                continue
            events.append(json.loads(stripped))
    return events


def _strict_int(value: object, field_name: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(
            f"{field_name} must be an exact integer minor unit, got {type(value).__name__}"
        )
    return value


def _normalize_iso_utc(raw_ts: str) -> str:
    if not isinstance(raw_ts, str) or not raw_ts.strip():
        raise ValueError("event_ts must be a non-empty ISO-8601 string")
    text = raw_ts.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    dt = datetime.fromisoformat(text)
    if dt.tzinfo is None:
        raise ValueError(f"event_ts must be timezone-aware, got {raw_ts!r}")
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def normalize_events(raw_events: Sequence[dict[str, Any]]) -> list[dict[str, Any]]:
    """Validate integer minor units, normalize timestamps, and drop exact event_id replays."""
    normalized: list[dict[str, Any]] = []
    seen_event_ids: set[str] = set()
    for raw in raw_events:
        event_id = str(raw["event_id"]).strip()
        if not event_id:
            raise ValueError("event_id must be non-empty")
        if event_id in seen_event_ids:
            continue
        seen_event_ids.add(event_id)

        order_id = str(raw["order_id"]).strip()
        merchant_id = str(raw["merchant_id"]).strip()
        currency = str(raw["currency"]).strip().upper()
        event_type = str(raw["event_type"]).strip().lower()
        if not order_id or not merchant_id:
            raise ValueError("order_id and merchant_id must be non-empty")
        if len(currency) != 3 or not currency.isalpha():
            raise ValueError(f"Invalid currency code: {currency!r}")
        if event_type not in VALID_EVENT_TYPES:
            raise ValueError(f"Unsupported event_type: {event_type!r}")

        amount_minor = _strict_int(raw["amount_minor"], "amount_minor")
        if event_type in {"settled", "cancelled", "refund"} and amount_minor < 0:
            raise ValueError(f"{event_type} amount_minor must be non-negative")

        normalized.append(
            {
                "event_id": event_id,
                "order_id": order_id,
                "merchant_id": merchant_id,
                "currency": currency,
                "event_type": event_type,
                "amount_minor": amount_minor,
                "event_ts": _normalize_iso_utc(raw["event_ts"]),
            }
        )
    return normalized
