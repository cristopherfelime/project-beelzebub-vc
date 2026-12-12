# B · Evidence of independent work

[Work ledger](README.md) · [Practice extensions](03_PRACTICE.md)

## B1 · Verify the learner's work

1. Inventory `PACK_REGISTRY` in `exercises/kata.py`, the Makefile, incident runner, CI and all documented commands. Make the learner-facing path explicitly select practice. Prefer practice by default after migrating solution checks to explicit `--target solutions`. Print the target and never substitute solutions when a practice file is missing. Keep resets non-destructive and give setup instructions.
2. Make `test all` dispatch installed Go, Rust and Scala runners and the pytest packs, including the nested Polars/DuckDB target exactly once. Preserve a deliberate Python-only option for CI. Distinguish skipped, missing toolchain, no tests collected, incomplete starter, failed and passed. Required failures exit nonzero. A missing required runtime leaves that track incomplete. No silent toolchain downloads. Test dispatch with fake executables and real cached compilers where available.
3. Trace file resolution end to end. In `exercises/iac/test_iac_offline.py` route learner policy checks through the selected tree, keep fixture self-tests explicit, remove starter comments that state the fixes and prove an incorrect practice file fails beside a valid solution. Inspect Rust overlays for missing starter modules including `traits_and_async.rs`. Supply a real dbt mini-project starter or clearly separate example-only files from graded work. Label mock Spark and the DuckDB template interpreter accurately.
4. Add opt-in machine-readable reports to the kata runner and `incidents/arena.py verify`. Only practice and incident `work` runs count. Include task ID, target, tool, status, checks run, fixture version and source digest. Exclude absolute paths, source text and raw logs. Write aggregate reports atomically even on a failed case. Never overwrite learner work. Prove broken starter fails, known fix passes, and a regression invalidates the earlier result.
5. Audit `src/engines/interviewEngine.ts` role plans against all capstone requirements. For Applied GenAI, move cap-03 to elective systems practice or supply a complete Go/Rust prerequisite path. Prefer the elective with cap-01 and its necessary data lessons as preparation for cap-07. Add prerequisite links for container, serving, data and deployment topics missing from each path. Define a single prerequisite map with alternative tracks, generate recommended order and test all five roles for reachability, duplicates and cycles. Keep unrestricted browsing.

**Exit** — In a disposable workspace a deliberately broken practice target cannot receive a pass via bundled answers. Every requested pack is accounted for. Every role's required work has an attainable preparation path.

## B2 · Independent capstone checks

Start with cap-01. Read its `SPEC.md`, `GRADING_RUBRIC.json`, `GRADER_PROMPT.md`, curriculum mirror, `capstones/README.md` and `capstones/tools/{git_audit,verify_capstone,test_capstone_tools}.py`. Extend each sibling capstone in a separate slice.

1. Publish a small versioned input/output contract for each deliverable. Where current function names are flexible, add a thin learner adapter accepting a JSON fixture and emitting normalized results. Keep algorithms and framework choices flexible. Provide example fixtures and one reference self-test in tooling, outside learner imports. Keep the verifier stdlib-compatible. Run code only in an explicitly selected local learner workspace, with a fixed argument list, scoped environment, timeout, bounded output and disposable fixture directory. A subprocess is not a security sandbox. Never execute imported JSON as code.
2. Add instructor-owned behavioral tests under proposed `capstones/tools/conformance/`. Use deterministic alternate cases and independent expected outputs. Preserve learner-authored tests and Git audit. Require both where specified. A missing adapter, skipped essential check, tool failure or test suite containing only trivial assertions cannot award verified status. Respect native tests for cap-03. Do not require a Python suite for pure Go/Rust.
3. For every row below test one valid implementation and a realistic broken variant. Use fixtures to test the verifier itself without expensive dependencies. Separately exercise actual learner-facing commands where prerequisites exist.

| Capstone | Minimum independent test | Evidence for reviewer |
| --- | --- | --- |
| 00 | Reject malformed input, retain exact money, stable IDs on replay | Explain isolation of business logic and bisect evidence |
| 01 | Run same batch twice, correct a historical row, verify current flag, non-overlap, quarantine and totals | Explain pruning from actual plans |
| 02 | Duplicate, stale version, out-of-order and late events, poison record routed once | Review conflict resolution and identified teammate defects |
| 03 | Deterministic output under bounded load, cancellation or error cleanup for the selected native track | Explain ownership, backpressure and resource measurements |
| 04 | Preserve cold starts, reject future/stale features, verify split gaps, rerun predictions and compare ONNX within specified tolerance | Defend calibration and business cost |
| 05 | Cold readiness, ready after warmup, saturated queue and drift response using in-process tests | Reconstruct rollback from evidence and postmortem |
| 06 | Validate normalized vectors, citation subset, bounded retries and nonzero exit on an induced metric regression | Explain retrieval errors by slice |
| 07 | Replay ingestion through feature lookup and retrieval, verify degraded behavior and independently recompute capacity units | Defend the architecture change, failure budget and review decisions |

4. Replace implicit full marks for untested criteria with explicit mappings. Every rubric ID must have automated checks, reviewer requirements or both. Validate coverage against all eight rubric files. Keep `max_achievable_score` a ceiling. Label the suggested skeleton provisional and reject it as a final grade. Retain the existing 80/100 minimum plus all essential checks. A pending review remains pending. Allow an offline human review using the same rubric. Preserve existing AI grading as optional and disclose its provenance.
5. Pair `VERIFY_REPORT.json` and `GRADE_REPORT.json` in `src/components/CapstoneHub.tsx` and validators in `src/state/progressStore.ts`. Define a shared schema and fixtures across Python and TS. Match capstone ID, normalized mode, rubric version, audit digest, submission digest and verification run ID. Keep `git_audit_digest` distinct from a deterministic hash of relevant submitted source, tests and artifacts. Exclude generated reports, caches and private data. Detect changed or dirty inputs on recheck. Preserve snake_case verifier and camelCase app boundaries via explicit mapping.
6. Recompute totals, bounds, unique criteria, mandatory outcomes and reviewer decisions before awarding credit. Show exact discrepancies. Reject mismatched pairs without replacing valid progress. Keep legacy standalone grades visible as unverified. Treat a local digest as a consistency check only. Never present an import as proof of identity or tamper resistance.

**Exit** — An empty implementation with passing self-written tests fails. Passing reports import only for matching work. Re-running altered work shows the newer outcome and keeps history. Every rubric point has an accountable source.

## B3 · Graduation and progress

### Store and display

- Extend `src/types/sandbox.ts`, `src/state/progressStore.ts`, `src/App.tsx`, `RoadmapView.tsx` and progress tests together. Prefer additive optional v2 fields with the existing storage key. If incompatible, implement an explicit dual-reader migration and recoverable export first. Preserve v1/v2 fixtures, legacy scores, card schedules, roles, budgets, cloud audits and independent display preferences.
- Proposed evidence record fields are `schemaVersion, policyVersion, taskId, roleId, attemptId, source, target, fixtureVersion, submissionDigest, status, checks, reviewedByType, completedAt`. Store compact summaries only. Validate IDs, size, finite ranges, timestamps, duplicates and permissible sources before atomic import. Bound history with a documented retention rule. Handle unavailable storage and quota errors with an export path. Derive milestones on read from valid evidence, never trust an imported badge.
- Keep the existing chapter fraction labelled “Chapters completed”. Add a separate compact “Skills demonstrated” view with one next action, gaps by role, provenance, retry and export. A first visit should emphasize lesson 0.1. Avoid blocking lessons behind assessment. Make alternative tracks explicit.

| Proposed milestone | Evidence required for selected role |
| --- | --- |
| Foundations completed | Relevant Act 0 quizzes and a fresh executable SQL and Python check |
| Implementation verified | Required practice targets, role incidents and capstone conformance checks passed for the submitted versions |
| Interview practice passed | Independent exam below with all section minima and reviewed defense |
| Portfolio ready for review | One reproducible flagship, a follow-up change and a complete reviewer packet |

Use an explicit per-role manifest for required chapters, practice IDs, incidents and capstones. Separate full-course completion from the Acts 0–2 early DE checkpoint. Optional languages apply only to relevant paths. Role switching recomputes scope without deleting evidence. Report progress on each milestone independently.

### Exam sequence

1. Create a lazy offline exam view and pure state machine. Use a separate case bank from solved quizzes and drills. Supply at least two variants per section with stable seeds, unseen data and versioned expectations. Begin with DE, then adapt incident, design and change requests for ML, AI and platform roles. Full-course mode samples across specialties and records coverage. Avoid immediate repeats. Allow the learner to pause between sections and resume after reload. Provide untimed practice separately.
2. Proposed exam has five 20-point sections. SQL requires two executed queries on alternate fixtures. Python requires a fresh implementation and learner tests. Maintenance requires diagnosing an unfamiliar multi-file service and adding a regression test. Design requires written trade-offs and a timed follow-up. Change request requires modifying a previously submitted capstone after a new requirement is revealed. Suggest 20, 35, 40, 20 and 45 minutes respectively. Record timing, accommodations and assistance transparently.
3. Provide a local CLI bundle for Python, maintenance and change tasks. Connect to the app by validated JSON file exchange. No browser shell integration. Keep first attempts free of worked answers and AI hints, offer coaching after submission, preserve attempt history and label assisted retries. Independence is declared by the learner. A fresh attempt can earn independent credit.
4. Score each section as four named 5-point checks with published anchors for 0, 3 and 5. Require at least 16/20 per section, both SQL tasks correct, all critical correctness checks and a reviewed design response. No compensation across sections. For design assess requirements, quantified trade-offs, failure recovery and adaptation to follow-up. Require recorded rationale and reviewer type. Show pending review separately from machine results. Self-review is useful for practice. External review may be offline and is never a prerequisite for continuing lessons.
5. Test success, partial completion, time expiry, pause/reload, assisted retry, duplicate import, failure after earlier success, stale evidence, role change and pending review. Deliver a walkthrough from an empty snapshot through an exported reviewed attempt using synthetic fixtures.

**Exit** — A 100% chapter bar or perfect practice sprint alone earns no independent exam result. A learner can see exactly what evidence is missing and continue offline.
