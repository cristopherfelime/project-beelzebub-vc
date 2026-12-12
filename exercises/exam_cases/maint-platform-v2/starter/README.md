# Maintenance section: canary rollout engine

You inherit `rollout/`, a small canary-rollout decision engine you have not seen before,
plus its test suite in `tests/`. Everything in `tests/` passes today.

## Bug report (as filed, unedited)

> Release manager: "Last night checkout-svc went to 100% even though the canary graphs
> looked suspiciously flat. We rolled back by hand at 06:10 and the postmortem says the
> engine 'approved something it had no business approving'. Can someone make sure this
> can't happen again?"

## Your task

1. Reproduce the problem and find the root cause (read all modules, not just the one the
   symptom points at).
2. Fix the service with the smallest correct change.
3. Add at least one regression test (ideally two) in a new or existing test file. It must
   **fail on the original code and pass on your fix**.
4. Keep every existing test passing; do not delete or weaken existing tests.

Do not change public function names or return shapes. Work offline, stdlib + pytest only.
No diagnosis or reference fix ships with this workspace.
