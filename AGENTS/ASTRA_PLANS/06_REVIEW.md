# Independent review · Beelzebub v3.2

12 December 2026 · Ren (Codex) · [Original plan](README.md) · [Run the full suites](../../README.md)

## Decision

The offline course is ready for study. My overall estimate is 7.5/10 for junior employability, with data engineering the best fit at 8/10. This assumes independent implementation of the offline assignments, incident repairs, capstones and follow-up work by a learner with no paid engineering experience. It measures preparation, with no placement data or individual learner assessment. A score of 5 indicates readiness for supervised tasks, 7 a credible junior applicant and 9 repeated evidence of independently shipping work.

| Junior role | Prior | Now | What changed and what still needs evidence |
| --- | ---: | ---: | --- |
| Data engineering | 7 | 8 | Executed SQL, unseen cases, a broken incremental loader and financial reconciliation. Next demonstrate a real scheduled pipeline and safe rerun. |
| Analytics engineering | 6 | 7 | Metric definition, exact per-currency reconciliation and a stakeholder brief. Validate a metric with a real dashboard user. |
| Applied AI | 6 | 6.5 | Retrieval regression tests and a maintenance task. Measure a real model on new questions and inspect incorrect answers. |
| MLOps | 5 | 6 | Model promotion gates, deployment drills and a maintained service project. Show an actual load test and recovery. |
| Platform and SRE | 5 | 5.5 | More recovery practice. Independent troubleshooting of a live system and collaborative incident response remain unproven. |

The overall rating prioritizes the learner's data engineering path. The five specialized roles have different entry requirements. Simply completing the chapter bar does not support these scores.

## Findings and changes

1. **Original SQL defect** — The seed-1 mock sprint now rejects both truncated answers and fails the design minimum. The reference suite covers eight executable challenges and seven deliberately incomplete read-only answers. Retain these as regression cases.
2. **CLI exchange** — A real passing practice report previously failed with “Practice report contains no pack results.” The app now accepts the runner's `tasks` list, handles a duplicate in the form, and rejects empty-test passes. A filtered pytest run cannot generate pack credit. Incident target validation checks individual entries.
3. **Graduation** — A zero-point exam labelled passed previously unlocked a milestone. Import now checks section scores, scoring anchors, critical flags and review state. CLI reports must match the assigned role and section. Change requests require regression evidence. Separate practice from timed, declared, unassisted attempts with an offline human review. A full-course attempt no longer silently satisfies four specialized exams.
4. **Learner flow** — Fixed the SQL practice destination and quiz minimum, aligned CLI case roles and pointed the displayed commands to the project virtual environment. Exam workspace paths include the attempt ID. Tab-local drafts and elapsed time survive pause and reload. Review scores start at zero. The initial design response locks when the follow-up opens.
5. **Portfolio** — Snapshot import rechecks grade and verification pairing. A reviewer packet and its regression must match the verified flagship and submission. One project's packet cannot complete another project. The early checkpoint now includes analytics and the interview sprint.
6. **Optional infrastructure** — Offline fixture counts no longer appear under local services. The local-model service path previously checked a mounted file and fabricated a citation from the top search hit. It now asks the loopback server for each answer, measures generation latency and checks the expected source against retrieved citations. This measures citation selection only. Factual accuracy still requires review.

## Verification and limits

- Typecheck, production build (113 modules), 188 tests in 18 Vitest files, 413 pytest tests, the offline/pure-module workflow check and Git whitespace checks passed.
- A disposable Chromium profile exercised the built app with requests mapped to local files. Imported an actual practice report twice, checked duplicate rejection, switched and resumed exam sections, reloaded and completed the five-part exam. Real SQLite workers and three real Python reports ran against synthetic reference work. Design stayed pending until a simulated self-review. The resulting practice score survived reload. No personal learner data was used.
- Checked exam sections for horizontal overflow at 320, 390, 768 and 1280 CSS pixels across the three themes. This was a focused regression pass. It did not repeat the entire historical visual sweep.
- Docker preflight reported an unreachable daemon. No live container, Kubernetes, GGUF, cloud or GPU claims. Go, Rust and Scala tools were unavailable. Native dispatch was exercised using stand-ins. The model path was tested with controlled replies and a connection failure. Repeat the optional profiles on a prepared machine before relying on runtime results.
- Small case banks can repeat. Offline reports and reviewer declarations are inspectable and editable. The portfolio generator checks the declared regression outcomes and artifacts. Independently reproduce the old failure and the fix before using a packet as hiring evidence.

## Recommended next evidence

From the maintained lakehouse, take one late merchant correction through a real local database, dbt build and scheduled rerun. Compare exact totals by currency, demonstrate an unchanged second replay, and ask someone unfamiliar with the project to reproduce the result and question one metric definition. Save the review and changes. This would address the largest remaining gap for the primary career path.
