"""Shared deterministic stream scenario for the redpanda local lab."""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import Any

TOPIC = "lab.payments"
DLQ_TOPIC = "lab.payments.dlq"
VALID_COUNT = 40
DUPLICATE_COUNT = 5
MALFORMED_OFFSET = 22
REPLAY_START_OFFSET = 15


def build_records() -> list[str]:
    """Build 46 deterministic payloads: 40 valid, 5 duplicate event_ids, 1 malformed."""
    valid = [
        json.dumps(
            {
                "event_id": f"evt-{idx:04d}",
                "account_id": f"acct-{(idx % 10) + 1:02d}",
                "amount_cents": 1000 + (idx * 73) % 9000,
            },
            sort_keys=True,
        )
        for idx in range(1, VALID_COUNT + 1)
    ]
    records: list[str] = []
    records.extend(valid[:MALFORMED_OFFSET])
    records.append("{corrupt-json-poison-pill")
    records.extend(valid[MALFORMED_OFFSET:])
    # Append 5 redelivered duplicates of earlier valid events
    for dup_idx in range(DUPLICATE_COUNT):
        records.append(valid[dup_idx * 4])
    return records


def expected_high_watermark() -> int:
    return VALID_COUNT + DUPLICATE_COUNT + 1


def replay_idempotent_sqlite(records: list[str], db_path: Path) -> dict[str, Any]:
    """Consume the full log with restart replay into an idempotent SQLite sink + DLQ."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    if db_path.exists():
        db_path.unlink()
    conn = sqlite3.connect(str(db_path))
    try:
        conn.execute(
            "CREATE TABLE payments (event_id TEXT PRIMARY KEY, account_id TEXT NOT NULL, amount_cents INTEGER NOT NULL)"
        )
        conn.execute("CREATE TABLE dlq (offset_id INTEGER PRIMARY KEY, raw_payload TEXT NOT NULL, reason TEXT NOT NULL)")
        conn.execute("CREATE TABLE consumer_offsets (topic TEXT PRIMARY KEY, committed_offset INTEGER NOT NULL)")

        # Simulate consumer restart: process 0..21, then replay 15..end cleanly
        visit_order = list(range(0, MALFORMED_OFFSET)) + list(range(REPLAY_START_OFFSET, len(records)))
        committed = 0
        for offset in visit_order:
            raw = records[offset]
            try:
                parsed = json.loads(raw)
                if not isinstance(parsed, dict) or "event_id" not in parsed:
                    raise ValueError("missing event_id")
                conn.execute(
                    "INSERT OR IGNORE INTO payments (event_id, account_id, amount_cents) VALUES (?, ?, ?)",
                    (str(parsed["event_id"]), str(parsed["account_id"]), int(parsed["amount_cents"])),
                )
            except (json.JSONDecodeError, ValueError, TypeError) as exc:
                conn.execute(
                    "INSERT OR IGNORE INTO dlq (offset_id, raw_payload, reason) VALUES (?, ?, ?)",
                    (offset, raw, type(exc).__name__),
                )
            if offset + 1 > committed:
                committed = offset + 1
            conn.execute(
                "INSERT INTO consumer_offsets (topic, committed_offset) VALUES (?, ?) "
                "ON CONFLICT(topic) DO UPDATE SET committed_offset = excluded.committed_offset",
                (TOPIC, committed),
            )
        conn.commit()
        unique_rows = int(conn.execute("SELECT count(*) FROM payments").fetchone()[0])
        dlq_count = int(conn.execute("SELECT count(*) FROM dlq").fetchone()[0])
        final_offset = int(conn.execute("SELECT committed_offset FROM consumer_offsets WHERE topic = ?", (TOPIC,)).fetchone()[0])
    finally:
        conn.close()
    high_watermark = len(records)
    return {
        "high_watermark": high_watermark,
        "committed_offset": final_offset,
        "lag": high_watermark - final_offset,
        "unique_valid_rows": unique_rows,
        "duplicate_rows": 0,
        "dlq_quarantined": dlq_count,
    }
