# Diagnosis (hidden reference, never shipped to learners)

Root cause: `service/watermark.py::is_stale` uses `ts <= watermark`. Events whose timestamp
equals the watermark are discarded before `dedupe` can consult `boundary_ids`, so a second
event sharing the last second of an earlier batch silently vanishes. Reruns look clean
because the already-loaded boundary events are also dropped.

Fix: `ts < watermark`. `boundary_ids` plus `dedupe` already suppress replays at the boundary.
Regression tests: same-timestamp events split across two batches are both kept; replaying a
batch does not duplicate boundary events.
