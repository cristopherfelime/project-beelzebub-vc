# R1 · Verification, release and Ren's regrade

[Work ledger](README.md) · [Handoff](HANDOFF.md)

## Baseline and change control

Record current HEAD, local edits, available commands and failing tests before implementation. The last documented v3.1 run had 155 Vitest and 273 pytest passes. Those counts describe repository checks. Never use them to infer learning outcomes. Verify against the current checkout and expect test counts to grow.

For each work item record affected paths, the original failure, its regression test, one successful path, one negative path, any unsupported environment and the next action. Run focused tests during development and the entire baseline suite before handing back. Use temporary copies for destructive tests. Do not reset existing study data or practice trees.

### Existing commands from the repository root

```bash
npm run typecheck
npm test
npm run build
exercises/python/.venv/bin/pytest -q \
  exercises/python exercises/sql-de exercises/dsa \
  exercises/genai exercises/data-platform exercises/iac exercises/privacy \
  capstones/tools/test_capstone_tools.py incidents/test_incidents.py \
  cloud-labs/tools/test_cloud_audit.py colab-labs/tools/test_colab_labs.py
git diff --check
git status --short
```

Add new packs, CLI suites, report compatibility tests and conformance tests to the maintained commands and `.github/workflows/ci.yml` as they land. Keep Vitest files in `src/__tests__/*.test.ts` with explicit Vitest imports. Run the offline and engine purity checks defined by CI. Compare production chunk sizes and initial load against the baseline. Ensure optional engines and large fixtures stay lazy. Check untracked additions separately from Git diff output.

### Required regression evidence

| Boundary | Positive case | Must fail or remain incomplete |
| --- | --- | --- |
| SQL | All eight reference variants and an equivalent rewrite | Seven truncated results, wrong value, wrong column, duplicate error, missed index, wrong DML state |
| Sprint | Complete case with execution receipts and minimums met | Seed 1 false positive, partial submission, stale result, unavailable runtime, duplicate submit |
| Practice | Repaired learner files and actual compiled tests | Broken practice beside valid solutions, missing toolchain, skipped required runner |
| Capstones | Matched reports with verified behavior | Trivial tests, missing criterion, stale digest, incompatible mode, provisional grade, skipped essential checks |
| Progress | v1 and old v2 import, new round-trip and resume | Malformed or oversized evidence, stale task version, unknown IDs and partial destructive import |
| Graduation | New case completed independently, reviewed, exported and reopened | High total with a weak section, self-report only, assisted attempt, absent review |
| Practice extensions | Known math outputs, dashboard reconciliation, scoped local recovery | Missing dependencies, duplicate refunds, zero denominator, interrupted teardown |
| Portfolio | Reproducible change and redacted packet | Missing artifacts, unreproduced benchmark, stale baseline or accidental private content |

## Browser verification

Use the environment's permitted browser workflow and a disposable learner profile. Keep browser test harnesses separate from Node Vitest. Check fresh start and migrated data in Midnight, Dusk and Paper. Cover 320, 390, 768 and 1280 CSS pixels, keyboard-only navigation, focus restoration, reduced motion, long feedback, idle timers and reload. Inspect console errors, horizontal overflow and remote requests. Ensure the local WASM asset works with external access disabled.

1. Open chapter 0.1 from a fresh roadmap. Finish a quiz, resume and verify chapter count without independent credit.
2. Run SQL in the standalone lab and the sprint. Edit after success, resubmit during a slow run, close and retry. Ensure one history entry per finished attempt and exact recovery guidance.
3. Import one real synthetic verifier/grade pair and a mismatched pair. Confirm useful errors, persistence and no partial changes. Change role, export, clear only the disposable profile and reimport.
4. Complete a synthetic exam from selection through CLI handoff, pending review, retry and evidence export. Check that self-review and independently reviewed results remain distinct.
5. Exercise new visuals, keyboard controls and project maintenance. Revisit Full scroll chapter 2.2 with its two embedded labs, chapter 1.1 matrix, 2.5 formulas and all seven sandbox entry points.
6. Record exact paths, viewports, observations and unresolved gaps. Close sessions started for testing. Never include raw learner data in captured examples.

## Release checklist

- Sync `README.md`, learner instructions, CLI help, capstone guides, project context, state and cold-start handoff with verified behavior. Keep a new immutable session log per repository rules. Update the ledger with scoped verification and remaining work.
- Keep changes inspectable. Record any schema changes, recovery procedure and old-version limitations. Validate that an original progress export can be restored in the original app. Keep experimental work removable independently from existing content.
- Separate “implemented”, “verified in this environment”, “blocked” and “optional runtime untested” in the final report. Give Ren the new command list and a small reproducible synthetic case for every major feature. No autonomous commits, pushes, tags or publishing.

## Independent review after implementation

Ren should start from a clean disposable profile and inspect the actual diff and running experience. Do not rely on screenshots or a reported test total alone. Generate fresh cases beyond those Jasmin used. Re-run the original seeded SQL regression, alter an unseen fixture, try a plausible but wrong pipeline, alter one paired report and inspect a full successful learner path. Verify that old history survives. Sample a real local service when available. Record any runtime coverage limits.

Regrade on the same assumptions as the original review. Rate a first-time candidate who independently completed the offline work with no paid engineering experience. Separate optional operational evidence and external collaboration. Assess content, practical coding, assessment reliability, operational debugging, business communication and portfolio reproducibility. Compare junior DE, analytics, applied AI, MLOps and platform readiness to the prior judgments of 7, 6, 6, 5 and 5 out of 10. Give reasons for each change and uncertainty. No automatic score increase for new features. Use current job descriptions if refreshing market comparisons. Grade the curriculum's potential separately from Jeremie's personal skills.
