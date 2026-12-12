# Capstone 05 — Post-Submission Maintenance Brief (ML Serving & Contract Recovery)

- **Flagship Role:** MLOps & Platform Reliability (`cap-04` -> `cap-05` -> feeds `cap-07`)
- **Estimated Maintenance Time:** 2–3 hours after v1 verified pass
- **Prerequisites:** Verified `cap-04` + `cap-05` baseline, `ch-4-3`, `ch-5-2`, `ch-5-4`

## Release v2 Surprise Change Request

> **Trigger:** A newly trained v2 model changes one feature contract field (renaming/rescaling a velocity feature) and introduces a synchronous preprocessing bottleneck that saturates the serving queue under burst traffic.

### Required Engineering Changes
1. **Backward-Compatible Contract Adapter & Guard:** Support dual-schema validation (`v1` and `v2` contract versions) with explicit schema rejection on unknown/malformed payloads and zero silent NaN coercion.
2. **Bounded Concurrency & Safe Rollback:** Enforce bounded in-flight queue depth (returning deterministic `429`/`503` backpressure instead of unbounded memory growth) and demonstrate an automated rollback trigger back to v1 artifact digest.
3. **Regression Test (Old Fails -> New Passes):** Add an in-process test reproducing the contract mismatch + queue saturation failure against v1, then passing cleanly on v2.
4. **Measured Comparison & Rollback Postmortem:**
   - Prediction parity delta (within declared tolerance) on golden cases
   - Error rate (`5xx` vs controlled `429/503`) under bounded synthetic burst
   - `p50` / `p95` latency across >= 3 runs (`small` and `stress` presets) with local hardware constraints
   - Concise blameless rollback postmortem timeline and prevention checklist.

## Reproducible Local Commands

```bash
python3 capstones/tools/portfolio_packet.py generate-dataset --project cap-05 --preset small --seed 202605 --out /tmp/cap05-v2-data
python3 capstones/tools/portfolio_packet.py benchmark --project cap-05 --preset small --runs 3 --out /tmp/cap05-bench.json
python3 capstones/tools/portfolio_packet.py build-packet --project cap-05 --workspace /tmp/beelzebub-cap-05 --out-dir /tmp/cap05-packet
```
