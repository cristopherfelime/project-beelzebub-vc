# Change request section: model promotion gate (capstone 06 artifact)

`gate/` is your previously submitted capstone artifact: it decides whether a candidate
model replaces the champion. Its tests in `tests/` pass today. Baseline behaviour is
recorded in `exam_baseline.json` (a digest of this starter); your submission must end up
with a different digest.

## Baseline behaviour

`evaluate_candidate(candidate, champion, min_gain=0.005)` validates both model cards
(`{"model_id": str, "auc": float, "slices": {name: float}}`) and returns
`{"model_id", "gain", "promote"}` where `gain = metrics.delta(candidate.auc, champion.auc)`
and `promote = gain >= min_gain`. `metrics.delta(a, b)` is `round(a - b, 6)`.

## NEW REQUIREMENT (revealed now)

Compliance requires slice protection:

1. New keyword argument `max_slice_drop=0.02`.
2. A slice **reported by the champion** is *regressed* when
   `metrics.delta(champion_slice, candidate_slice) > max_slice_drop` (strictly greater).
   A champion slice that is missing from the candidate also counts as regressed.
   Slices that exist only on the candidate are ignored.
3. The result gains `"blocked_slices"`: the sorted list of regressed slice names (`[]`
   when none).
4. `promote` is true only when `gain >= min_gain` **and** `blocked_slices` is empty.
5. Everything else (validation errors, `model_id`, `gain` value and rounding) is unchanged.

## Your task

1. Update the code for the new requirement.
2. The old test `test_result_shape_is_exact` encodes the superseded result shape: update or
   replace it.
3. Add new tests for the new behaviour. At least one must **fail on the original code and
   pass on yours**.
4. Keep every other existing test passing.

Work offline, stdlib + pytest only. No reference solution ships with this workspace.
