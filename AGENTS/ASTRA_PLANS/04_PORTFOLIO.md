# D1 · Three projects maintained beyond submission

[Work ledger](README.md) · [Review procedure](05_VERIFICATION.md)

Extend cap-01, cap-05 and cap-06 with maintenance briefs. Let cap-07 integrate their outputs. Build the assignment infrastructure and example fixtures. Leave the learner's solutions, measurements, personal portfolio and external publication to the learner.

## Delivery sequence

1. Add a lifecycle guide under `capstones/` and a maintenance brief beside each flagship spec. Update curriculum mirrors and `src/components/CapstoneHub.tsx` with a compact post-submission view. Show expected time, prerequisites, last verified submission, reviewer status and one next step. Gate spoilers by disclosure and keep unrestricted study access.
2. Provide a starter packet with README, setup command, architecture diagram, data dictionary, decision record, tests, benchmark method, incident timeline, PR description, review response and limitations. Provide a small synthetic example indicating what a useful artifact looks like.
3. Implement a baseline run, a surprise change after baseline submission, a regression or incident and a second measured release. Use a separate seed for the change. Capture previous and current digests and correctness checks. Require a regression test that fails against the old behavior and passes against the change. Be explicit about when a changed requirement intentionally alters output.
4. Offer local review with rubric and change request. Record human, assisted or self-review honestly. Preserve the original attempt and subsequent revisions. Optional external collaboration remains learner-controlled.
5. Export a sanitized Markdown summary and compact machine-readable manifest. Exclude raw logs, filesystem paths, personal data, credentials, hidden fixtures and answer keys. Include artifact references relative to the learner workspace, evidence sources, fixture sizes, version, device constraints, measurements and limitations. Never invent benchmarks or customer impact.

| Flagship | Second release request | Measurements and explanation |
| --- | --- | --- |
| Lakehouse · cap-01 | A merchant changes tiers retroactively and Finance restates one day. Rebuild affected partitions without double counting | Control totals, row history, scanned partitions, elapsed time and a business summary |
| ML serving · cap-04 to cap-05 | A model update changes a feature contract and saturates the service. Restore compatibility and recover | Prediction parity, error rate, p50/p95 latency, bounded concurrency and a rollback postmortem |
| Applied AI · cap-06 | Documents change and some new questions lack a grounded answer. Improve retrieval or abstain | Compare held-out Recall@5, MRR, citation validity, abstentions and latency by slice, with error examples |

Use deterministic larger synthetic data in addition to the tiny starter fixtures. Publish configurable small and stress presets, bounded by available RAM and time. Measure several runs on the same workload and report variation. No fixed performance promise across machines. Local mock results must be labelled. A live local model or service can enrich the evidence independently.

## Early career route

After Acts 0–2 show an optional DE portfolio checkpoint with cap-00 through cap-02, a maintained lakehouse, the reconciliation brief and an independent work sample. Surface missing evidence and a practice interview. Preserve full-course goals. A learner can continue to ML or infrastructure later without losing the checkpoint.

## Acceptance

A reviewer can follow the exported instructions on a clean local fixture, reproduce one result, inspect a failed regression, verify the fix and understand the trade-off in under a few minutes of reading. Broken links, missing measured data and mock-only service claims are visible. The learner can update a single project without resetting other evidence. The application never publishes, provisions infrastructure or performs Git actions.
