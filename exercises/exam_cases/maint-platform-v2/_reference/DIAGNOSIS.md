# Diagnosis (hidden reference, never shipped to learners)

Root cause: `rollout/gate.py::decide` never consults `policy["min_requests"]`. With zero (or
very few) requests `error_rate` is 0.0, so the stage looks perfectly healthy and is promoted.
The policy docstring already defines the intended behaviour: fewer than `min_requests` has no
verdict yet and must be held.

Fix: in `decide`, after validation, return "hold" when `stage["requests"] < policy["min_requests"]`
(before looking at the error rate). `min_requests=0` still lets any stage be judged.
Regression tests: zero-traffic canary is held, 99 vs 100 request boundary, rollout stops at the
low-traffic stage.
