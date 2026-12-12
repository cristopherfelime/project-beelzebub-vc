# INC-12 Incident Handoff Deliverables

Complete all four sections below before running `verify.py --target work`.

## 1. Reproduction

TODO: Document the exact command and fixture you ran to reproduce the Finance vs Product discrepancy, duplicate inflation, combined-currency error, and zero-denominator crash.

## 2. Backfill Plan

TODO: Document the idempotent backfill scope (`2026-11-19`..`2026-11-21`), dry-run control-total verification (`unexplained_residual_minor == 0`), and rollback strategy.

## 3. PR Summary

TODO: Summarize the root cause across `ingest.py`, `transform.py`, and `report.py`, the minimal patch applied, and confirmation that `build_baseline_product_report` remains unchanged.

## 4. Response to Reviewer Change Request

TODO: Address both reviewer questions from `artifacts/finance_vs_product_ticket.txt`:
- (a) Behavior on zero-settled or empty filtered slices.
- (b) Structural and test-enforced guarantee preventing MYR and SGD minor units from ever being summed into a single monetary total.
