# Maintenance section: incremental event loader

You inherit `service/`, a small incremental event loader you have not seen before, plus
its test suite in `tests/`. Everything in `tests/` passes today.

## Bug report (as filed, unedited)

> Ops: "After the nightly job we sometimes find fewer rows in the warehouse than a full
> reload gives us. It is never many, and it seems to cluster around batch boundaries.
> Reruns of the same file don't change anything. Nobody can say which rows are missing."

## Your task

1. Reproduce the problem and find the root cause (the symptom and the cause may live in
   different modules).
2. Fix the service with the smallest correct change.
3. Add at least one regression test (ideally two) in a new or existing test file. It must
   **fail on the original code and pass on your fix**.
4. Keep every existing test passing; do not delete or weaken existing tests.

Do not change the public function names or return shapes. Work offline, stdlib + pytest
only. No diagnosis or reference fix ships with this workspace.
