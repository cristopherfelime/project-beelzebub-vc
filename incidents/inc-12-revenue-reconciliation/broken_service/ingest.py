"""Event ingestion module for merchant-revenue-recon."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Sequence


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


def normalize_events(raw_events: Sequence[dict[str, Any]]) -> list[dict[str, Any]]:
    """Normalize event fields and filter exact duplicate event_id replays."""
    normalized: list[dict[str, Any]] = []
    seen_event_ids: set[str] = set()
    for raw in raw_events:
        event_id = str(raw["event_id"]).strip()
        if event_id in seen_event_ids:
            continue
        seen_event_ids.add(event_id)
        normalized.append(
            {
                "event_id": event_id,
                "order_id": str(raw["order_id"]).strip(),
                "merchant_id": str(raw["merchant_id"]).strip(),
                "currency": str(raw["currency"]).strip().upper(),
                "event_type": str(raw["event_type"]).strip().lower(),
                "amount_minor": int(raw["amount_minor"]),
                "event_ts": str(raw["event_ts"]).strip(),
            }
        )
    return normalized
