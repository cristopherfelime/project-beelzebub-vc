# `project-beelzebub-vc` — Full Maintainer & Cold-Start Handoff Guide (v3.2)

Welcome, future Jasmin (Gemini) or Ezra (Claude)! This document is the self-contained handoff brief for continuing development of **Beelzebub v3.2** (`beelzebub-sandbox`) inside `\\wsl.localhost\Ubuntu\home\user\projects\project-beelzebub-vc`.

Always follow the Mandatory Session Boot Read Order in [`AGENTS.md`](../AGENTS.md) (`AGENTS/PROJECT_CONTEXT.md` -> `AGENTS/STATE.md` -> `AGENTS/HANDOFF.md` -> newest log in `AGENTS/AGENTS_LOGS/`) and append a new immutable session log under `AGENTS/AGENTS_LOGS/` whenever completing a milestone.

---

## 1. Where Things Stand Right Now (v3.2)

**Beelzebub v3.2** delivers a **Tier-1 100%-offline Engineering Academy, Browser WASM SQL/Design Crucible, Noisy Incident Arena & Capstone Studio** paired with **optional Tier-2A `$10/mo` GDP CLI GCP Cloud Labs (`cloud-labs/`)** and **optional Tier-2B Google Colab GPU Burst Labs (`colab-labs/`, `200 CUs/mo` via Google AI Pro at `$0` extra GCP billing)**:

| Layer | Current Verified Inventory | Key Paths |
| --- | --- | --- |
| **App Shell, Bundle Split & State** | Code-split Vite bundle (`163K` entry chunk, `199K` CSS, lazy `graduation-exam` `53K`, lazy `supplemental-practice` `63K`, lazy `sql-crucible-fixtures` `19K`, lazy `sqlGraderWorker` `63K`, local `dist/sql-wasm.wasm` `673K`, `0` chunks >500 kB), Dual Workspace (`Academy Roadmap` + `Free Sandbox` `1`–`7`, `22` registered lab activities) + lazy `Analytics & Math` supplemental view, WAI-ARIA 1.2 tablists, Focus Mode, Midnight/Dusk/Paper themes, additive v2 progress store (`capstoneVerifyReports`, `capstoneGradeHistory`, `evidenceRecords`, `graduationExamAttempts`, `activeGraduationExam`, `completedSupplementalLessons`, storage quota warning + export) | `vite.config.ts`, `src/App.tsx`, `src/state/progressStore.ts`, `src/styles/theme.css` |
| **Curriculum & Lazy Supplemental Index** | **8 Acts (`act0`..`act7`), 54 Core Chapters (`115` visuals, `270` quizzes), 8 Capstones** untouched in `actIndex.ts` + **lazy supplemental registry** (`10` lessons: 4 C2 Business Analytics + 6 C3 Engineering Math + 8 C1 contextual Local Lab cards), 5-role cycle-checked prerequisite DAG (`CHAPTER_PREREQUISITES`, `CAPSTONE_PREREQUISITES`) synced 1:1 with `act*.ts` & `actIndex.ts` | `src/curriculum/actIndex.ts`, `src/curriculum/supplementalLessons.ts`, `src/curriculum/acts/*.ts` |
| **Evidence, Graduation Exam & Visuals** | Derived `"Skills demonstrated"` panel (`evidenceEngine.ts`, 4 role milestones + separate Early DE checkpoint), **Offline 5-section Graduation Exam** (`graduationExamEngine.ts`, `graduationExamBank.ts`, `GraduationExamModal.tsx`, `exercises/exam_runner.py`), truthful `"Practice diagnostic & mock interview"` sprint (`v2-exec-sql`), paired `VERIFY_REPORT.json` + `GRADE_REPORT.json` & D1 Maintenance panel in `CapstoneHub.tsx`, interactive C2 Multi-Currency Reconciliation Dashboard & C3 Math Practice visuals | `src/engines/{evidenceEngine,graduationExamEngine,mathPractice,analyticsReconciliationEngine}.ts`, `src/components/{RoadmapView,CapstoneHub,GraduationExamModal,SupplementalLessonView,AnalyticsReconciliationVisual,MathPracticeVisual}.tsx` |
| **Pure Engines & WASM SQLite Worker** | **23 pure Node-safe TS modules** (`0` `react` imports) + disposable offline Web Worker SQLite WASM grader (`sqlGraderWorker.ts`, `gradeSqlSubmission.ts`, `sqlCrucibleFixtures.ts`) executing primary + held-out fixtures with `MAX_SQL_RESULT_ROWS = 500` and edit invalidation | `src/engines/*.ts`, `src/utils/{browserSqlRunner,gradeSqlSubmission,sqlGraderWorker}.ts`, `public/sql-wasm.wasm` |
| **Exercises (`exercises/`)** | `kata.py` (`--target practice` default, non-destructive `reset`, compiled runner dispatch, atomic `beelzebub.practice_report.v1`) + `Makefile` managing **12 packs / 14 targets** (adding `dbt-duckdb`, `analytics`, `math`) + offline graduation exam CLI (`exam_runner.py` + 6 unseen variants in `exam_cases/`) | `exercises/kata.py`, `exercises/exam_runner.py`, `exercises/{analytics,math,exam_cases}/` |
| **Incidents (`incidents/`)** | **12 noisy broken-repo labs** (`inc-01`..`inc-12`, incl. multi-file `inc-12-revenue-reconciliation`) + `arena.py` (`--report` emitting atomic `beelzebub.incident_report.v1`) | `incidents/arena.py`, `incidents/inc-01..12/`, `incidents/test_incidents.py` |
| **Capstones, Local Labs (C1), Cloud (2A) & Colab (2B)** | **8 packs (`cap-00`..`cap-07`)** + instructor conformance suite (`capstones/tools/conformance/`), `verify_capstone.py` v2 (`beelzebub.verify_report.v2`, 100% 42-criterion rubric coverage), D1 lifecycle briefs & `portfolio_packet.py` (`beelzebub.portfolio_packet.v1`); optional **C1 `local-labs/`** (8 loopback-only pinned profiles + `labctl.py`); optional Tier-2A `cloud-labs/` & Tier-2B `colab-labs/` | `capstones/`, `local-labs/`, `cloud-labs/`, `colab-labs/` |
| **Tests & CI** | **`18/18` Vitest (`188/188` tests)** + **`18` offline Python pytest suites (`413` tests)** + `tsc --noEmit` (`0` errors) + CI offline/purity/`bash -n`/frozen-uv/`verify-go-rust` | `src/__tests__/*.test.ts`, `.github/workflows/ci.yml` |

---

### Academy-wide visual rollout · 2026-12-12

- All 54 chapters use short labels, an outline, guided Explore and a Full scroll view. Appearance preferences remain separate from progress exports.
- `lessonGuides.ts` follows curriculum section and visual order. Keep `relatedLabTab` aligned in each Act and the slim index. `simTargets.ts` maps all 19 simulator IDs to typed tabs. Keep lab implementations lazy in `VisualDiagrams.tsx`.
- The four custom visuals in 0.1 and 0.3 take precedence. The other 51 flows use `FlowWalkthrough.tsx`, 27 structural visuals share five interactive layouts, 11 calculators support comparisons and 22 lab instances run inline. Use `npm test -- lessonGuides glossaryAndStructural` after curriculum edits.
- Browser regression checks should include Full scroll in 2.2 (two data labs together), formula comparison in 2.5, matrix filtering in 1.1, mock interview sections at 320px and the eight capstone workspaces. Individual control combinations still need targeted checks when edited.

## 2. Antigravity Account Routing Policy

1. **NEVER use Account `#1` (`antigravity`) or Account `#2` (`antigravity_antigravity_2`)** — reserved strictly for Jeremie's personal use.
2. Run main coordinator/planner turns and delegate workers exclusively on **Accounts `#3`–`#7` (`antigravity_antigravity_3`..`7`)**, routing parallel delegates with `model: "gemini-pro-orchestrator-neon"` cleanly across distinct available accounts.

---

## 3. Non-Negotiable Engineering Guardrails

1. **Tier-1 100% Offline Forever:** Never add CDN `<script>`/`<link>`, Google Fonts, external image URLs, telemetry, or remote `fetch()` calls anywhere in `src/`, `index.html`, or `capstones/tools/`. Keep `public/sql-wasm.wasm` loaded locally via `BASE_URL`.
2. **Manual Git Policy:** NEVER run `git commit`, `git tag`, or `git push` — Jeremie reviews and commits manually.
3. **Immutable Working Logs:** Create NEW timestamped logs under `AGENTS/AGENTS_LOGS/LOG_YYYYMMDD_HHMMSS_<AGENT>.md` (gitignored); never overwrite previous logs. Update `AGENTS/STATE.md` cleanly at session end.
4. **Persona & Output Rule:** When acting as **Jasmin**, use **kaomojis ONLY — zero Unicode emojis** anywhere in code, docs, tests, logs, or responses.
5. **Clean Scratch Directories:** Always remove temporary `exercises/*/.practice/` and `incidents/*/work/` staging directories after running `kata.py` or `arena.py` checks.
6. **Clean Dev Preview Discipline:** If starting a Vite server or T3 Preview tab during visual QA, close preview tabs and stop background servers before ending the turn.

---

## 4. Recommended Next Milestones (Post-v3)

1. **Visual Playwright / Browser E2E Regression Suite:**
   - Wire optional headless browser smoke checks covering `390x844` mobile drawer/table overflow, `Escape` capture dismissal, and live `sql.js` query execution in the Data Engineering Lab.
2. **Optional Containerized Polyglot Runner (`docker`):**
   - Document or run `exercises/go` (`go test -race ./...`), `exercises/rust` (`cargo test`), and `exercises/scala` (`sbt test`) using `.devcontainer/devcontainer.json` or `./scripts/bootstrap_wsl_toolchains.sh` locally when practicing compiled tracks.
3. **Live Cloud Practice Sprint:**
   - Provision `cloud-labs/bootstrap/` against Jeremie's `$10/mo` GDP sandbox GCP project, run `lab-01`..`lab-05` ephemeral drills, finish with `cloud-labs/tools/teardown_lab.sh`, and import `CLOUD_AUDIT.json` into `CapstoneHub`.

---

## 5. Copy-Pasteable Cold-Start Handoff Prompt

```text
Hey Jasmin! We're continuing Beelzebub v3.2 (`project-beelzebub-vc`) inside `\\wsl.localhost\Ubuntu\home\user\projects\project-beelzebub-vc`.

Before doing anything else:
1. Read `AGENTS/PROJECT_CONTEXT.md`, `AGENTS/STATE.md`, `AGENTS/HANDOFF.md`, and the newest log in `AGENTS/AGENTS_LOGS/`.
2. Keep every invariant intact:
   - Tier-1 100% offline forever in `src/`, `index.html`, `exercises/`, `incidents/`, and `capstones/tools/`; keep optional live GCP execution scoped to Tier-2A `cloud-labs/` + Mode C (`$10/mo` GDP budget) and optional GPU notebook bursts scoped to Tier-2B `colab-labs/` (`200 CUs/mo` AI Pro pool, `$0` extra GCP spend).
   - Pure Node-testable engines (`src/engines/`, `src/state/`) with zero `react` imports.
   - Never run `git commit`, `git tag`, or `git push` (I commit manually), and clean up any `.practice/` or `incidents/*/work/` folders after testing.
   - Keep `AGENTS/AGENTS_LOGS/` immutable and respond as Jasmin with kaomojis ONLY — zero emojis.
3. Antigravity Account Rule:
   - NEVER use Account #1 or Account #2; use only Accounts #3–#7.
4. Read the latest independent review at AGENTS/ASTRA_PLANS/06_REVIEW.md. Use the current README verification commands. The last run passed typecheck, 188 Vitest tests, the production build and 413 pytest tests. Live Docker and compiled toolchains remain unverified here.

Confirm what you loaded and ask what milestone we want to tackle next!
```
