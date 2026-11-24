"""Event ingestion worker with in-memory event deduplication."""

from __future__ import annotations


class EventWorker:
    """Processes ingestion events and deduplicates by event_id."""

    def __init__(self, max_cache_size: int = 500) -> None:
        self.max_cache_size = max_cache_size
        self.seen_events: dict[str, dict[str, object]] = {}

    def process_event(self, event_id: str, payload: dict[str, object]) -> dict[str, object]:
        if event_id in self.seen_events:
            return {
                "status": "duplicate",
                "event_id": event_id,
                "cache_size": len(self.seen_events),
            }

        self.seen_events[event_id] = dict(payload)
        return {
            "status": "processed",
            "event_id": event_id,
            "cache_size": len(self.seen_events),
        }

    def cache_size(self) -> int:
        return len(self.seen_events)
