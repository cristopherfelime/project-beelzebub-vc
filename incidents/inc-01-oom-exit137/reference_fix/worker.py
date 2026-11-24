"""Hardened ingestion worker using a bounded LRU OrderedDict deduplication cache."""

from __future__ import annotations

from collections import OrderedDict


class EventWorker:
    """Processes ingestion events with O(K) bounded LRU deduplication state."""

    def __init__(self, max_cache_size: int = 500) -> None:
        if max_cache_size <= 0:
            raise ValueError("max_cache_size must be positive")
        self.max_cache_size = max_cache_size
        self.seen_events: OrderedDict[str, dict[str, object]] = OrderedDict()

    def process_event(self, event_id: str, payload: dict[str, object]) -> dict[str, object]:
        if event_id in self.seen_events:
            self.seen_events.move_to_end(event_id)
            return {
                "status": "duplicate",
                "event_id": event_id,
                "cache_size": len(self.seen_events),
            }

        self.seen_events[event_id] = dict(payload)
        if len(self.seen_events) > self.max_cache_size:
            self.seen_events.popitem(last=False)

        return {
            "status": "processed",
            "event_id": event_id,
            "cache_size": len(self.seen_events),
        }

    def cache_size(self) -> int:
        return len(self.seen_events)
