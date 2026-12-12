# Change request section: orders revenue (capstone 01 artifact)

`orders/` is your previously submitted capstone artifact: it cleans order rows and
reports daily revenue. Its tests in `tests/` pass today. Baseline behaviour is recorded in
`exam_baseline.json` (a digest of this starter); your submission must end up with a
different digest.

## Baseline behaviour

- `daily_revenue(rows)` returns `{day: total_cents}` in ascending day order, skipping
  cancelled orders and malformed rows.
- `dedupe_orders(rows)` keeps the **first** row seen for each `order_id`.

## NEW REQUIREMENT (revealed now)

Finance now sends corrections as additional rows for the same `order_id`:

1. For duplicate `order_id`s the row with the greatest `updated_at` wins. On a tie, the
   row that appears **later** in the input wins. A missing `updated_at` counts as `0`.
2. If the winning row is `cancelled`, the order contributes nothing, even if an older row
   was active.
3. A winning row may carry a different `day`; revenue moves to that day.
4. `dedupe_orders(rows)` returns the winning rows ordered by each `order_id`'s first
   appearance in the input.
5. Everything not mentioned above keeps its current behaviour (validation, ordering,
   cancelled handling, malformed rows skipped).

## Your task

1. Update the code for the new requirement.
2. The old test `test_duplicate_order_first_row_wins` encodes superseded behaviour:
   update or replace it.
3. Add new tests for the new behaviour. At least one must **fail on the original code and
   pass on yours**.
4. Keep every other existing test passing.

Work offline, stdlib + pytest only. No reference solution ships with this workspace.
