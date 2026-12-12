# Reference approach (hidden, never shipped to learners)

Replace first-wins in `dedupe_orders` with latest-wins: keep a dict keyed by `order_id`
(insertion order = first appearance) and replace the stored order when
`new.updated_at >= stored.updated_at` (ties go to the later input row). `daily_revenue` is
unchanged: cancelled winners are already skipped. Update the superseded test to assert
latest-wins and add tests for ties, cancelled winners, day moves and missing `updated_at`.
