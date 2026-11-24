# INC-03 Progressive Triage Hints

Use these only if you get stuck while investigating `artifacts/` and patching `work/`.

<details>
<summary>Hint 1: Symptom Triage (What to inspect in artifacts/)</summary>

1. Inspect `artifacts/consumer_lag.csv` around `23:33:00Z`: notice `committed_offset` freezes at `1041`, `dlq_count` stays `0`, and `crash_restarts` ticks up every 15 seconds.
2. Filter `artifacts/app.log` for warning and error records to see the three distinct anomalies: a decode error at offset `1042`, a precision discrepancy on `acct-1`, and an order state regression on `ord-9001`.
3. Examine `work/consumer.py` line by line inside `LedgerConsumer.consume_batch`.

</details>

<details>
<summary>Hint 2: Root Cause Isolation</summary>

1. **Poison-pill livelock:** `json.loads(record["raw_payload"])` and field lookups run without `try/except` or schema validation, so a corrupt JSON string or missing/invalid field aborts the entire batch before `self.last_committed_offset` updates.
2. **IEEE-754 money drift:** Amounts are parsed and accumulated using Python `float` (`0.1 + 0.2 == 0.30000000000000004`) instead of exact fixed-point `Decimal` (`parse_float=Decimal`).
3. **Stale replay overwrite:** `consume_batch` unconditionally overwrites `self.order_state[order_id]` and adds `amount` to `self.balances[account_id]` without checking whether `incoming.version > existing["version"]`.

</details>

<details>
<summary>Hint 3: Fix & Verification Checklist</summary>

1. Wrap per-record parsing and schema validation (e.g. Pydantic `BaseModel` with `json.loads(raw_payload, parse_float=Decimal)`) in `try/except`:
   - On failure, append a dict with `partition`, `offset`, `raw_payload`, `error_type`, and `error` to `self.dlq`, advance `self.last_committed_offset = offset`, increment `dlq_added`, and `continue`.
2. Store and return balances as exact `Decimal` quantized to `Decimal("0.01")` (`ROUND_HALF_EVEN`), with `get_balance_cents(account_id)` returning `int(self.get_balance(account_id) * 100)`.
3. Enforce monotonic versioning: if `order_id` already exists in `self.order_state` and `event.version <= int(existing["version"])`, increment `stale_ignored`, update `self.last_committed_offset = offset`, and `continue` without mutating order state or crediting balance again.
4. Run:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-03-kafka-poison-dlq/verify.py --target work
   ```

</details>
