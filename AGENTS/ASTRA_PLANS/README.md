# Beelzebub · From course progress to demonstrated skills

**Implementation brief for Jasmin (Gemini 4 Neon) · 12 December 2026 · Ren (Codex)**

The original plan started at `1adb810`. Jasmin implemented the work below. Read [Ren's independent review and follow-up fixes](06_REVIEW.md) for the current verification results and remaining operational limits. The ledger records the original delivery.

Jeremie is starting from zero course progress while balancing university and another project. Preserve the welcoming first lesson, the current themes and the ability to study in short sessions. The main career path is data engineering, then ML platforms and applied AI. Give the learner a useful first portfolio milestone after Acts 0–2. Let them keep studying when a toolchain, reviewer or optional runtime is unavailable.

## Start here

1. Read the repository's `AGENTS.md`, then [project context](../PROJECT_CONTEXT.md), [state](../STATE.md), [handoff](../HANDOFF.md) and the newest available working log under `AGENTS/AGENTS_LOGS/`, in that order. Check local instructions including `GEMINI.md`, working tree and current HEAD. Respect existing edits.
2. Read this index and [verification and review](05_VERIFICATION.md), then the file for the first unfinished work item. The assignment is already chosen. Begin implementation with a failing regression for the SQL scorer. Do not start a second planning pass.
3. Work in the sequence below. Each ID is a reviewable change with tests. Complete as many as possible in order. If context or quota runs short, leave working code, update the ledger and give the next exact action. Keep unfinished features off the main navigation until usable.
4. [Jasmin's handoff prompt](HANDOFF.md) is copyable. Ren's later review should use the independent cases in [verification](05_VERIFICATION.md).

## Work ledger

Change a row to active, verified with evidence, or blocked with the concrete cause. Keep the next step current. Link test names and a short result, with no generated output or private data. The linked plans specify completion criteria.

| ID | Deliverable | Depends on | State | Next action or evidence |
| --- | --- | --- | --- | --- |
| [A1](01_ASSESSMENT.md) | Executed sprint SQL and truthful feedback | Baseline | Verified | `assessmentAndCrucible.test.ts` (15/15 PASS) + real browser Web Worker SQLite WASM QA (`3/3` visible+held-out pass, edit invalidation `1/8 -> 0/8`, `index_scan_missing` on starter); all 8 refs pass 3 cases, 7x `LIMIT 1` fail |
| [A2](01_ASSESSMENT.md) | Scoring policy, history and async UI | A1 | Verified | `assessmentAndCrucible.test.ts` + `progressStore.test.ts` + browser modal QA: pre-rounding 79.5 vs 80, minima, deferred-promise races, truthful `"Practice diagnostic & mock interview"` title, zero hiring claims, legacy badge |
| [B1](02_EVIDENCE.md) | Practice, incident and prerequisite integrity | A2 | Verified | `exercises/test_kata_runner.py` + `incidents/test_incidents.py` + `curriculumIntegrity.test.ts`: practice default, non-destructive reset, fake compiled dispatch, dbt/Rust/IaC practice isolation, atomic privacy-safe reports, 5-role prerequisite DAG (1:1 synced); optional `go`/`cargo`/`sbt` absent locally (fake executables verified) |
| [B2](02_EVIDENCE.md) | Capstone conformance and report pairing | B1 | Verified | `capstones/tools/test_conformance.py` + `test_capstone_tools.py` (35/35 PASS) + `progressStore.test.ts` (14/14 PASS) + browser paired import QA: all 8 capstones valid+broken adapters, 100% 42-criterion rubric coverage, provisional skeleton rejected, cross-language `sample_paired_cap01.json` matched & mismatch rejected without mutating state |
| [B3](02_EVIDENCE.md) | Evidence store and offline graduation exam | A2, B1, B2 | Verified | `evidenceAndExam.test.ts` (8/8 PASS, 12 real SQLite exam fixtures + full empty->reviewed walkthrough) + `exercises/test_exam_runner.py` (61/61 PASS) + cross-language `sample_cli_report_v1.json` + browser pause/reload persistence QA |
| [C1](03_PRACTICE.md) | Local services and failure drills | B3 | Verified (offline/fake-Docker) | `local-labs/test_local_labs.py` (25/25 PASS) + cross-language `sample_local_lab_report_v1.json` + read-only `labctl.py preflight --offline`: 8 pinned loopback-only profiles (`postgres`, `dbt-core`, `airflow`, `redpanda`, `spark`, `kubernetes`, `prometheus-grafana`, `local-model`), collision refusal & scoped teardown; live Docker daemon stopped in WSL2 (untested live) |
| [C2](03_PRACTICE.md) | Business analytics and maintenance | B3 | Verified | `mathAndAnalytics.test.ts` + `exercises/analytics` + `incidents/inc-12-revenue-reconciliation` (`incidents/test_incidents.py` 12/12 incidents) + browser C2 dashboard QA (MYR 13,000 local vs 17,000 UTC, SGD isolated, empty state) |
| [C3](03_PRACTICE.md) | Math and statistics sequence | B3 | Verified | `mathAndAnalytics.test.ts` (7/7 PASS) + `exercises/math` + 6 lazy supplemental lessons (`MathPracticeVisual.tsx`) + browser visual & hand-check QA |
| [D1](04_PORTFOLIO.md) | Three maintained projects and review packets | C1–C3 | Verified | `capstones/tools/test_portfolio_packet.py` (14/14 PASS, positive+negative privacy/stale/missing/unreproduced checks) + `LIFECYCLE_GUIDE.md` + `cap-{01,05,06,07}/MAINTENANCE_BRIEF.md` + `CapstoneHub` spoiler-gated maintenance panel + cross-language `sample_portfolio_packet_v1.json` |
| [R1](05_VERIFICATION.md) | Release and independent regrade handoff | All | Verified | `tsc --noEmit` (0 err), Vitest `18/18` (`184/184`), Vite build (`163K` entry, lazy chunks, `673K` local WASM), `18` pytest suites (`412/412`), `OFFLINE_AND_PURITY_OK`, `BASH_SYNTAX_OK`, `GIT_DIFF_CLEAN`, browser QA (`320/390/768/1280`px, Midnight/Dusk/Paper, 0 external requests, 0 console errors), Ren handoff ready |

A1–A2 are the first delivery. B1–B3 make the independent assessment usable. C1–C3 can proceed independently once evidence contracts settle. D1 must have a fully offline route even when an optional C1 runtime cannot be tested. Report gaps separately. If splitting work, assign one owner for shared contracts, progress, App, CSS, CI and integration.

## Preserve these boundaries

- Tier 1 stays local and offline. No accounts, network downloads at runtime, paid infrastructure, cloud authentication, remote model calls or external publishing. Keep GCP and Colab optional and unchanged. Never run live cloud actions for this plan.
- Keep the slim curriculum index, lazy Act and lab loading, existing IDs, tab contracts, shortcuts, reading modes and progress imports. Preserve the seven sandbox tracks. Add practice through contextual links and the Resources drawer.
- Reuse `src/styles/theme.css`, the current Academy components, inline SVG and local fonts. Keep calculations and state transitions in pure Node-safe TypeScript. React handles presentation. Browser/worker and filesystem operations stay in adapters.
- Leave the repo's Git history to Jeremie. Never commit, tag, push, publish or reset his work. Keep learner work, reports, keys and scratch data out of Git. Use disposable copies for destructive fixture tests. Preserve existing practice files.
- These are proposed implementation choices, including the thresholds. Record justified changes here. A local self-study score cannot certify authorship, employment, seniority or production experience. Keep automated outcomes, independent review and learner declarations distinguishable.

## What success looks like

A new learner can take a short lesson, return later, solve a real work sample, inspect a precise failing case, remediate it and export evidence of what actually ran. A returning learner retains their history. A reviewer can reproduce results offline and identify what remains unverified. Neither path depends on optional services.
