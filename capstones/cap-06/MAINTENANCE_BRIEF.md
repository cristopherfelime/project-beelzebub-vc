# Capstone 06 — Post-Submission Maintenance Brief (Applied AI Retrieval & Abstention)

- **Flagship Role:** Applied GenAI (`cap-06` -> feeds `cap-07`)
- **Estimated Maintenance Time:** 2–3 hours after v1 verified pass
- **Prerequisites:** Verified `cap-06` baseline, `ch-6-3`, `ch-6-4`, `ch-6-5`

## Release v2 Surprise Change Request

> **Trigger:** 20% of the internal policy corpus is revised with superseded clauses, AND the held-out eval set introduces unanswerable questions that lack any grounded supporting chunk.

### Required Engineering Changes
1. **Atomic Re-Index & Citation Subset Enforcement:** Re-index revised documents deterministically (preserving unit L2 norms), remove stale superseded chunks, and verify every emitted citation ID belongs strictly to retrieved evidence chunks.
2. **Grounded Abstention Gate:** When top retrieval score or lexical+vector support falls below a calibrated threshold, return an explicit abstention response instead of fabricating an unsupported answer.
3. **Regression Test (Old Fails -> New Passes):** Prove baseline v1 fails on superseded-clause or unanswerable-question slices, and that an induced metric regression exits nonzero in CI.
4. **Measured Comparison & Error Analysis by Slice:**
   - Held-out `Recall@5`, `MRR`, citation validity rate, abstention accuracy, and latency across >= 3 runs (`small` and `stress` presets)
   - Concrete retrieval error examples broken down by slice (updated docs vs unanswerable vs multi-hop)
   - Explicit disclosure when evaluated with local deterministic mock embeddings vs an optional user-supplied local model.

## Reproducible Local Commands

```bash
python3 capstones/tools/portfolio_packet.py generate-dataset --project cap-06 --preset small --seed 202606 --out /tmp/cap06-v2-data
python3 capstones/tools/portfolio_packet.py benchmark --project cap-06 --preset small --runs 3 --out /tmp/cap06-bench.json
python3 capstones/tools/portfolio_packet.py build-packet --project cap-06 --workspace /tmp/beelzebub-cap-06 --out-dir /tmp/cap06-packet
```
