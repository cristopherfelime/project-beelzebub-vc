# Beelzebub Post-Submission Portfolio Lifecycle Guide (D1)

Shipping a passing capstone is step one. Real engineering work starts after v1 is live, when requirements shift, upstream schemas break, or latency spikes under load.

This guide defines the offline, reproducible post-submission lifecycle for the three flagship projects (`cap-01`, `cap-05`, `cap-06`) and their integration in `cap-07`.

## Four-Stage Maintenance Loop

1. **Verified Baseline (Release v1)**
   - Complete the capstone offline and verify with `capstones/tools/verify_capstone.py --capstone <id> --repo <dir> --json > VERIFY_REPORT.json`.
   - Record your baseline `submission_digest`, `verification_run_id`, and multi-run local benchmark (`portfolio_packet.py benchmark`).
2. **Surprise Change Request (Release v2, Separate Seed)**
   - Reveal the project's `MAINTENANCE_BRIEF.md` change request (gated behind disclosure in the Capstone Hub UI).
   - Generate deterministic v2 synthetic data using a distinct seed (`portfolio_packet.py generate-dataset --seed 202602`).
   - Write a regression test that **fails** against your baseline v1 code and **passes** against your v2 fix. Be explicit whenever a changed business rule intentionally alters output totals.
3. **Second Measured Release & Incident Note**
   - Re-run verification and benchmark multiple executions (`--runs 3`) to report median and variation alongside local CPU/RAM constraints. Label local mock outputs clearly; never invent benchmarks or customer impact.
4. **Sanitized Reviewer Packet Export**
   - Run `python3 capstones/tools/portfolio_packet.py build-packet --project <cap-01|cap-05|cap-06> --workspace <dir> --out-dir <out>`.
   - Produces sanitized `REVIEWER_PACKET.md` (readable in under 3 minutes) and `PORTFOLIO_PACKET.json` (`beelzebub.portfolio_packet.v1`) for import into the Academy Roadmap **Skills demonstrated** panel.
   - Automatic privacy checks block absolute paths, emails, credentials/tokens, raw logs, hidden fixtures, and answer keys.

## Early Career Data Engineering Checkpoint (Acts 0–2)

Learners targeting an early Data Engineering role can complete an optional portfolio checkpoint after Acts 0–2 without losing full-course milestones:
- Verified `cap-00`, `cap-01` (+ `cap-01/MAINTENANCE_BRIEF.md` v2 restatement), and `cap-02`
- Verified `exercises/analytics` and `incidents/inc-12-revenue-reconciliation`
- Sanitized `cap-01` reviewer packet (`PORTFOLIO_PACKET.json`) and an independent practice interview

## Boundary Guarantees

- 100% offline reproducible on local fixtures (independent of optional `local-labs/` Docker services or GCP Mode C).
- The Beelzebub app never publishes repos, provisions infrastructure, or executes Git commands on your behalf.
