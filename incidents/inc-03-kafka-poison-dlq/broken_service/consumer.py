"""Payments ledger Kafka batch consumer."""

from __future__ import annotations

import json
from typing import Any


class LedgerConsumer:
    """Consumes payment ledger batches and maintains order state and account balances."""

    def __init__(self) -> None:
        self.balances: dict[str, float] = {}
        self.order_state: dict[str, dict[str, Any]] = {}
        self.dlq: list[dict[str, Any]] = []
        self.last_committed_offset: int | None = None

    def consume_batch(self, records: list[dict[str, Any]]) -> dict[str, int]:
        processed = 0
        dlq_added = 0
        stale_ignored = 0

        for record in records:
            offset = int(record["offset"])
            payload = json.loads(record["raw_payload"])
            order_id = str(payload["order_id"])
            account_id = str(payload["account_id"])
            amount = float(payload["amount"])
            version = int(payload["version"])
            status = str(payload["status"])

            self.order_state[order_id] = {
                "account_id": account_id,
                "amount": amount,
                "version": version,
                "status": status,
            }
            self.balances[account_id] = self.balances.get(account_id, 0.0) + amount
            self.last_committed_offset = offset
            processed += 1

        return {
            "processed": processed,
            "dlq": dlq_added,
            "stale_ignored": stale_ignored,
        }

    def get_balance(self, account_id: str) -> float:
        return self.balances.get(account_id, 0.0)

    def get_balance_cents(self, account_id: str) -> int:
        return round(self.get_balance(account_id) * 100)
