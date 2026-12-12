# Starter Portfolio Reviewer Packet Template (D1)

Use this layout inside your local capstone workspace before running `capstones/tools/portfolio_packet.py build-packet`.

## Required Workspace-Relative Packet Files

- `README.md` — Problem framing, exact local setup & reproduction command, and honest limitations
- `docs/ARCHITECTURE.md` — ASCII/Mermaid architecture diagram and failure-mode boundaries
- `docs/DATA_DICTIONARY.md` — Tables, grains, units, nullability, and currency/timezone contracts
- `docs/ADR_001_DECISION.md` — Architecture Decision Record (context, options rejected, quantified trade-offs)
- `docs/BENCHMARK_METHOD.md` — Small & stress fixture sizes, hardware constraints, multi-run measurements, and mock vs live disclosure
- `docs/INCIDENT_TIMELINE.md` — Release v2 change/incident timeline, rollback/backfill verification, and postmortem actions
- `docs/PR_AND_REVIEW.md` — PR summary, failing-then-passing regression proof, and response to reviewer feedback
- `PACKET_INPUTS.json` — Compact machine-readable summary linking baseline digest, v2 digest, regression proof, and multi-run benchmark JSON

## Privacy & Sanitization Rules

Never place personal emails, cloud credentials, API keys, raw container logs, absolute filesystem paths (`/home/...`, `/Users/...`, `C:\...`), or hidden exam answer keys inside packet files. `portfolio_packet.py build-packet` refuses to export if any restricted pattern is detected.

See `example_cap01_packet/` beside this file for a small synthetic example showing what clean reviewer artifacts look like.
