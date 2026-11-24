"""Hardened Kafka ledger consumer with per-record DLQ, Decimal money, and version guard."""

from decimal import Decimal, InvalidOperation, ROUND_HALF_EVEN
import json
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator

CENT = Decimal("0.01")


class LedgerEvent(BaseModel):
    """Strict schema for ledger settlement events parsed without float coercion."""

    model_config = ConfigDict(extra="forbid")

    order_id: str = Field(min_length=1)
    account_id: str = Field(min_length=1)
    amount: Decimal
    version: int = Field(ge=1)
    status: str = Field(min_length=1)

    @field_validator("amount", mode="before")
    @classmethod
    def _parse_exact_decimal(cls, value: Any) -> Decimal:
        if isinstance(value, float) or isinstance(value, bool):
            raise ValueError("Monetary amount must not be float or bool")
        try:
            dec = value if isinstance(value, Decimal) else Decimal(str(value))
        except (InvalidOperation, ValueError) as exc:
            raise ValueError(f"Invalid monetary amount: {value!r}") from exc
        if not dec.is_finite() or dec < Decimal("0"):
            raise ValueError(f"Monetary amount must be finite and non-negative: {dec!r}")
        return dec.quantize(CENT, rounding=ROUND_HALF_EVEN)


class LedgerConsumer:
    """Fault-tolerant Kafka consumer with DLQ isolation, Decimal math, and monotonic versioning."""

    def __init__(self) -> None:
        self.balances: dict[str, Decimal] = {}
        self.order_state: dict[str, dict[str, Any]] = {}
        self.dlq: list[dict[str, Any]] = []
        self.last_committed_offset: int | None = None

    def consume_batch(self, records: list[dict[str, Any]]) -> dict[str, int]:
        processed = 0
        dlq_added = 0
        stale_ignored = 0

        for record in records:
            offset = int(record.get("offset", -1))
            partition = int(record.get("partition", 0))
            raw_payload = record.get("raw_payload", "")

            try:
                if not isinstance(raw_payload, str):
                    raise TypeError("raw_payload must be a JSON string")
                decoded = json.loads(raw_payload, parse_float=Decimal)
                if not isinstance(decoded, dict):
                    raise ValueError("Decoded JSON payload must be an object")
                event = LedgerEvent.model_validate(decoded)
            except (json.JSONDecodeError, ValidationError, TypeError, ValueError) as exc:
                self.dlq.append(
                    {
                        "partition": partition,
                        "offset": offset,
                        "raw_payload": raw_payload,
                        "error_type": type(exc).__name__,
                        "error": str(exc),
                    }
                )
                self.last_committed_offset = offset
                dlq_added += 1
                continue

            existing = self.order_state.get(event.order_id)
            if existing is not None and event.version <= int(existing["version"]):
                stale_ignored += 1
                self.last_committed_offset = offset
                continue

            self.order_state[event.order_id] = {
                "account_id": event.account_id,
                "amount": event.amount,
                "version": event.version,
                "status": event.status,
            }
            self.balances[event.account_id] = (
                self.balances.get(event.account_id, Decimal("0.00")) + event.amount
            ).quantize(CENT, rounding=ROUND_HALF_EVEN)
            self.last_committed_offset = offset
            processed += 1

        return {
            "processed": processed,
            "dlq": dlq_added,
            "stale_ignored": stale_ignored,
        }

    def get_balance(self, account_id: str) -> Decimal:
        return self.balances.get(account_id, Decimal("0.00"))

    def get_balance_cents(self, account_id: str) -> int:
        return int(self.get_balance(account_id) * 100)
