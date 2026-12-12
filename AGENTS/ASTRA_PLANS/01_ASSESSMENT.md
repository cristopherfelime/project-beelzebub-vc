# A · Repair the interview assessment first

[Work ledger](README.md) · [Verification](05_VERIFICATION.md)

## A1 · Execute the submitted query

### Reproduce before editing

Use `src/__tests__/assessmentAndCrucible.test.ts`. Read its existing SQL execution tests and the perfect sprint assertion. Run `npm test -- assessmentAndCrucible` before changing expectations. Capture current behavior, then write assertions for the corrected behavior. Do not leave a test that requires the old false positive.

1. Build `buildInterviewSprint(1, CHAOS_DRILLS, SQL_CRUCIBLE_CHALLENGES, DESIGN_PUSHBACK_SCENARIOS, FLASHCARDS)` using production data. At the baseline this selects `sql-sargable-btree`, `sql-window-dedup` and `design-hybrid-rag-enterprise`. Also pin the two challenge IDs explicitly in one regression so reshuffling cannot silently remove coverage.
2. For each of the seven read-only challenges take `sqliteReferenceSql ?? referenceSql`, trim its trailing semicolon and append ` LIMIT 1;`. Check that the unchanged reference succeeds and the shortened result loses rows. The baseline structural checker awarded 100% to all seven. Do not append LIMIT to the transactional SCD-2 script.
3. For seed 1 supply those shortened answers, correct drill choices, all five recalled IDs and only question zero of the design response filled with the scenario's model answer. The baseline awards 85%, two SQL passes, zero design passes and `Hire / Staff Ready`. The new result must report zero SQL passes, a failed design section and targeted remediation regardless of total.
4. Run the eighth challenge with a valid script and then one that leaves the wrong state. Verify the post-transaction table. Also test an answer returning the right columns and count with one wrong value.

### Implementation order

1. Keep `src/engines/sqlCrucibleEngine.ts` as a fast structural coach. Separate hints about syntax or technique from mandatory challenge constraints. Valid equivalent SQL should pass unless a declared objective requires a particular property. Keep safety validation enforced by the runner.
2. Reuse `src/utils/browserSqlRunner.ts` and bundled `public/sql-wasm.wasm`. Add an async adapter, for example `src/utils/gradeSqlSubmission.ts`. Give it an immutable submission with challenge ID, exact draft, fixture version and attempt ID. Execute on fresh databases per case. Return typed outcomes for correct, incorrect, unsupported dialect, invalid query, timeout and runtime unavailable. Retain column, duplicate, ordering, NULL, index-plan and DML postcondition semantics. Close databases even on errors.
3. Add at least two alternative fixture sets per challenge in a lazily loaded module. Vary IDs, ties, boundary times, missing matches, duplicates, partition dates and out-of-order corrections. Define expected outputs independently and check them against the reference. A query hardcoding the example rows must fail. Show a diagnostic category before revealing worked examples. Local fixtures are inspectable, so describe them as held out during the attempt.
4. Practice can explain warehouse syntax. Scored attempts must have an executable SQLite-compatible answer. Give dialect guidance before starting. Display unsupported answers as unverified with a retry path. A dialect flag never substitutes for execution. Include tests for dialect examples already accepted as structural practice.
5. Keep `scoreInterviewSprint` in `src/engines/interviewEngine.ts` pure. Supply the adapter results as data, matched by question, attempt, exact submission and fixture version. No successful grade from missing, partial, stale, duplicate, failed or unknown results. Do not send answer keys or raw drafts into progress. Keep the denominator for required tasks. Infrastructure failure leaves a retryable incomplete attempt.
6. In `src/labs/DataEngineeringLab.tsx` use the same execution rules for the SQL completion callback. Invalidate prior success on edit and prevent an older response from winning. Map the active prompt to the exact draft graded. Retain structural feedback and the current WASM lab controls.
7. Bound SQL execution time and result size. Synchronous WASM can block the UI. Use a disposable local worker with termination for the browser, an injectable adapter for Node tests and a clear retry message on failure. A promise timeout alone cannot interrupt synchronous work. Check offline asset paths under Vite's base URL and in the production build.

**A1 exit** — All eight references succeed, all seven truncated queries fail execution-based grading, wrong final state fails and an alternate correct query passes. The two SQL surfaces agree. Preserve the existing forbidden-statement tests and inspect the bundle split.

## A2 · Make the score understandable

1. In `src/components/InterviewCrucibleModal.tsx` freeze a submission on submit or expiry, stop its timer, lock editing while grading, indicate busy state and announce the result. Use an attempt token. Ignore responses after close, replacement or unmount. Two rapid clicks or an expiry race must record once. Allow a runtime retry with the same frozen input. Keep feedback, keyboard focus return and fresh-sprint reset reliable.
2. Retain the 30-minute practice mix and 25/35/25/15 weights for drills, SQL, design and recall. Keep the 15-minute diagnostic independent. Explicitly label recall as self-rated. Label the design heuristic as rubric coverage. It cannot establish correctness. Give one next action per missed requirement and link to the exact practice surface.
3. Proposed practice result precedence, evaluated before rounding the displayed score
   - Incomplete when required execution could not be verified. Never silently drop a required section.
   - Needs practice if total <80, either SQL answer fails, either drill fails, design fails its existing 70% and substance checks, or fewer than three of five cards were recalled.
   - Practice target met otherwise. This has no automatic graduation effect. Use a separate explicit policy for deliberately short test bundles. Empty input never earns a pass.
4. Search for all old readiness strings in UI, stored history rendering, test expectations and guides. Preserve legacy numeric history with a visible “Earlier scoring method” label. Extend `InterviewAttemptRecord` and its serializer, validator, history mapper and parent callback together. Persist a scoring version, section results and reason codes. See [B3](02_EVIDENCE.md) for compatibility.
5. Tests must include a high aggregate with a failed compulsory section, 79.5 versus 80 before rounding, an empty bundle, duplicated recall IDs, unavailable WASM, a stale edit and the successful full path. Use injectable deferred promises for races. Test the real components in a browser for submit, timeout, retry, close and restart.

**A2 exit** — A result explains what ran, why it passed or failed and where to practice. No readiness or employment claim is derived from a quiz, sprint or aggregate. Update the ledger and run the release gates before handing off this slice.
