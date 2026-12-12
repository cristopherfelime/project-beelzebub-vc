# Reference approach (hidden, never shipped to learners)

In `evaluate_candidate` add `max_slice_drop=0.02`; compute
`blocked = sorted(name for name, champ in champion["slices"].items() if name not in
candidate["slices"] or delta(champ, candidate["slices"][name]) > max_slice_drop)`; return
`blocked_slices` and `promote = gain >= min_gain and not blocked`. Update the superseded exact
shape test and add tests for a blocked slice with a large gain, the exact 0.02 boundary (not
blocked), a missing slice, sorted multiple blocked slices, and a custom `max_slice_drop`.
