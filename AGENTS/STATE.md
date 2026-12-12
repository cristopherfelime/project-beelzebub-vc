# AGENTS/STATE.md — `project-beelzebub-vc` (`beelzebub-sandbox`)

## Current Bookmark
- **Phase** Beelzebub v3.2 independent review and corrective pass
- **Last updated** 2026-12-12T11:54:09+08:00
- **Last active agent** Ren (Codex)

See [review and regrade](ASTRA_PLANS/06_REVIEW.md). Typecheck, 188 Vitest tests, production build, 413 pytest tests and offline checks passed. The production browser flow accepted real CLI results and preserved a completed test attempt after reload. Docker was unreachable. Native compiled runners and live model output remain unverified. Earlier results below describe Jasmin's initial implementation.

## Evidence, Assessment, Practice Extensions & Portfolio Lifecycle Rollout (A1–R1, 2026-12-12)

Implemented the full `AGENTS/ASTRA_PLANS/` roadmap while preserving the original 8 Acts / 54 core chapters, Midnight/Dusk/Paper Academy themes, 7 sandbox tracks, Tier-1 100% offline boundary, and v1/legacy-v2 progress compatibility:

1. **A1 & A2 — Execution-Backed SQL Crucible, Truthful Sprint Policy & Async UI:**
   - Added disposable offline Web Worker SQLite WASM grader (`src/utils/sqlGraderWorker.ts`, `src/utils/gradeSqlSubmission.ts`) and lazy held-out fixtures (`src/data/sqlCrucibleFixtures.ts`, 16 held-out cases across all 8 challenges) with `MAX_SQL_RESULT_ROWS = 500`, `EXPLAIN QUERY PLAN` index checks, DML postconditions, and edit-time receipt invalidation.
   - Replaced structural-only sprint pass and hiring verdicts with `evaluateSprintOutcomePolicy` (pre-rounding `rawScorePct`, section minima, strict receipt matching, async race coordinator `createSprintAttemptCoordinator`, `"Practice diagnostic & mock interview"` modal, clickable remediation jumps, and `"Earlier scoring method"` legacy labels).
2. **B1 & B2 — Practice/Incident/DAG Integrity & Independent Capstone Conformance:**
   - Switched `exercises/kata.py` & `exercises/Makefile` default target to `practice`, added non-destructive `reset`, compiled runner dispatch (`go`/`cargo`/`sbt`) + `--python-only`, closed `exercises/rust/starter/traits_and_async.rs` & `exercises/sql-de/dbt_mini_project/starter/` gaps, routed `exercises/iac/test_iac_offline.py` through target trees, added opt-in atomic privacy-safe reports (`beelzebub.practice_report.v1`, `beelzebub.incident_report.v1`), and added a cycle-checked 5-role prerequisite DAG (`CHAPTER_PREREQUISITES`, `CAPSTONE_PREREQUISITES`) synced 1:1 with `act1/2/4/5/6.ts` and `actIndex.ts`.
   - Built instructor-owned capstone conformance (`capstones/tools/conformance/` covering `cap-00..07` with valid + realistic broken reference adapters, trivial-test AST detection, native Go/Rust support for `cap-03`), upgraded `verify_capstone.py` to `beelzebub.verify_report.v2` (`100%` 42-criterion `rubric_coverage`, distinct `git_audit_digest` vs `submission_digest`, `dirty_working_tree`, provisional `suggested_grade_skeleton`), and wired paired `VERIFY_REPORT.json` + `GRADE_REPORT.json` validation + offline human review templates in `src/state/progressStore.ts` and `src/components/CapstoneHub.tsx`.
3. **B3 — Derived Evidence Store, Skills Demonstrated View & Offline Graduation Exam:**
   - Added additive optional `evidenceRecords`, `graduationExamAttempts`, `activeGraduationExam`, `completedSupplementalLessons`, `lastSupplementalLessonId` on `ProgressSnapshot` plus `saveProgressWithResult` storage quota/unavailable warning with one-click export.
   - Built pure on-read milestone derivation (`src/engines/evidenceEngine.ts`, 4 role milestones + separate Acts 0–2 Early DE checkpoint, regression invalidation on latest run, staleness detection) and compact `"Skills demonstrated"` panel in `RoadmapView.tsx`.
   - Built lazy 5-section Offline Graduation Exam (`src/engines/graduationExamEngine.ts`, `src/data/graduationExamBank.ts`, `src/components/GraduationExamModal.tsx`, `exercises/exam_runner.py`, `exercises/exam_cases/` with 6 CLI variants + 3 unseen SQL variants x 2 fixtures = 12 real SQLite fixtures, no cross-section compensation, pending design review, pause/reload persistence, and sanitized export).
4. **C1, C2, C3 & D1 — Optional Local Labs, Multi-Currency Analytics/Incident 12, Engineering Math & Portfolio Lifecycle:**
   - **C1 (`local-labs/`):** 8 pinned loopback-only (`127.0.0.1`) profiles (`postgres`, `dbt-core`, `airflow`, `redpanda`, `spark`, `kubernetes`, `prometheus-grafana`, `local-model`), `labctl.py` offline preflight/collision-guard/scoped-teardown launcher, and `beelzebub.local_lab_report.v1` JSON reports (`25` offline/fake-Docker tests).
   - **C2 & C3:** Lazy supplemental lessons registry (`src/curriculum/supplementalLessons.ts`, 4 C2 Analytics + 6 C3 Math lessons), pure `src/engines/analyticsReconciliationEngine.ts` & `src/engines/mathPractice.ts`, lazy `AnalyticsReconciliationVisual.tsx`, `MathPracticeVisual.tsx`, and `SupplementalLessonView.tsx`, plus `exercises/analytics/`, `exercises/math/`, and inherited multi-file `incidents/inc-12-revenue-reconciliation/` (`12` total incidents).
   - **D1 (`capstones/`):** `LIFECYCLE_GUIDE.md`, `cap-{01,05,06,07}/MAINTENANCE_BRIEF.md`, `portfolio-packet-starter/`, and `capstones/tools/portfolio_packet.py` (deterministic small/stress synthetic datasets, multi-run local benchmarks, sanitized `REVIEWER_PACKET.md` + `PORTFOLIO_PACKET.json` blocking private data/paths/stale baselines/missing artifacts) + spoiler-gated post-submission maintenance panel in `CapstoneHub.tsx`.

### v3.2 Verification Evidence (2026-12-12T09:16:46+08:00)
- **`npm run typecheck`:** Exit `0` (`0` errors).
- **`npm test` (`vitest run`):** **`18/18` test files, `184/184` tests passed** (incl. cross-language validation of `sample_paired_cap01.json`, `sample_cli_report_v1.json`, `sample_local_lab_report_v1.json`, and `sample_portfolio_packet_v1.json`).
- **`npm run build`:** Exit `0` (`dist/assets/index-*.js` `163K`, CSS `199K`, lazy `graduation-exam` `53K`, lazy `supplemental-practice` `63K`, lazy `sql-crucible-fixtures` `19K`, lazy `sqlGraderWorker` `63K`, local `dist/sql-wasm.wasm` `673K`).
- **Offline Python `pytest` (all 18 CI suites, `BEELZEBUB_TARGET=solutions`):** **`412 passed in 73.01s`** (exit `0`).
- **Offline/Purity/Shell/Diff Checks:** `OFFLINE_AND_PURITY_OK`, `BASH_SYNTAX_OK`, `GIT_DIFF_CLEAN`, `0` stray `.practice/` / `incidents/*/work/` / `.local-lab-state/` dirs.
- **Visual Browser QA (incognito profile via `preview_*`):** `0` external network requests, `0` console/page errors, `0` horizontal overflow across `320`/`390`/`768`/`1280` CSS px and Midnight/Dusk/Paper themes; verified fresh Chapter 0.1 landing, Full Scroll ch 2.2 (2 embedded labs), ch 1.1 matrix, ch 2.5 formulas, ch 1.3 C1/C2/C3 cards, all 7 Sandbox tracks, real Web Worker SQLite WASM execution + edit invalidation (`1/8 -> 0/8`), paired capstone rejection & acceptance, paused Graduation Exam persistence across reload, and C2/C3 interactive visuals.
- **Optional Runtimes Locally Untested (Honest Boundary):** `go`, `cargo`, `sbt`, `tofu` not installed on `PATH`; WSL2 Docker Desktop daemon stopped (`local-labs/labctl.py preflight --offline` reported `missing_prerequisite` cleanly); compiled dispatch & Docker lifecycles verified via fake executables and offline fixtures.

---

## Academy-wide visual rollout

- All 54 chapters use the shared navigation, chapter outline, code reader, quiz navigation and matching practice destinations. The four original Linux and SQL experiments remain available.
- Across 115 visual entries, 51 additional flows now use guided playback, 27 additional structural diagrams use five interactive layouts, 11 formula explorers offer live comparisons, and 22 sandbox exercises run in the reader. The sidebar and reader share short chapter labels.
- Updated all 21 tabs in the five technical tracks, drills, flashcards, interview preparation and eight capstones. Progress IDs, existing storage and optional cloud boundaries remain unchanged.
- Browser sweeps checked the four reading steps at 320 CSS pixels and all 115 visuals together across Full scroll pages at 1150 pixels. The sandbox sweep covered all seven tracks at 320 and 1280 pixels. Checked representative interactions across Midnight, Dusk and Paper. These checks cover rendering and selected interactions, not every possible input combination. Dense formula charts retain local horizontal scrolling on narrow screens.
- TypeScript passed. Vitest passed 155 tests in 16 files and pytest passed 273 tests. Vite transformed 100 modules without a chunk above 500 kB. The offline and pure-engine CI checks and `git diff --check` passed.

## Earlier five-area frontend reference

- Reworked the roadmap, shared navigation and reader. Added Midnight, Dusk and Paper themes and adjustable reading preferences. The progress format is unchanged.
- Chapter 0.1 now has a network sequence and cgroup experiment. Chapter 0.3 has an illustrative B-tree plan and MVCC timeline. The original curriculum IDs still select the four visuals.
- Kafka now shows offset movement, outcomes and matching execution logs. VRAM shows allocations and overflow against a selected machine.
- Browser checks covered desktop and narrow layouts down to 320 CSS pixels, selected network failures, OOM recovery, index traversal, concurrent readers, code expansion, Kafka rewind and DLQ recovery, VRAM overflow, track filtering and preference persistence. Other chapters and labs have not had individual visual review.
- TypeScript passed. Vitest passed 149 tests across 15 files. The production build transformed 95 modules with no chunk above 500 kB. The offline and pure-engine CI checks passed. All 273 Python tests passed.

---

## Beelzebub v3.1 — Full-Codebase Audit Fixes, Incident #11 & Hardening Pass (2026-12-07 12:16 +08:00)

Executed a full-codebase 5-dimension swarm audit and resolved **every Priority 1, Priority 2, and Priority 3 finding** across pure TypeScript engines, all 8 curriculum Acts + extras, UI/accessibility tablists, offline Python katas, Incident #11, Colab GPU notebooks, Cloud/Terraform labs, and CI guardrails:

1. **Priority 1 — Pure Privacy & Formula Engines (`src/engines/{privacyEngine,formulaEngine}.ts`, `src/__tests__/{privacyEngine,formulaEngine}.test.ts`):**
   - Hardened `privacyEngine.ts` with trailing-period & `@` lookaheads (clean sentence-ending PII redaction without corrupting decimals or emails), lifted explicit-consent enforcement across cross-border transfers in `id-uu-pdp` and `eu-gdpr`, added `BreachUrgency` `'not-notifiable'` for sub-threshold Singapore PDPA cases, scoped encryption Safe Harbor accurately (removing blanket Indonesia UU PDP/PP 33/2026 regulator opt-out while keeping Art. 35/46 precautionary filing), and validated all 38 official BPS province codes (incl. 2022 Papua splits `93..96`), JPN PB MyKad codes, and legacy/corporate NPWP16 (`privacyEngine.test.ts`: `17/17` PASS).
   - Synced `FORMULA_EQUATION_SPECS['kv-cache-memory']` to binary `/ 1024^3` and added `Number.isFinite` clamping guards to `calcBigQueryScanCost` (`formulaEngine.test.ts`: `12/12` PASS).
2. **Priority 1 & 2 — Curriculum Acts 0-7, Extras, `actIndex.ts` & Edge-Coherence Gate (`src/curriculum/acts/act0..7.ts`, `src/curriculum/extras/*.ts`, `src/curriculum/actIndex.ts`, `src/engines/interviewEngine.ts`, `src/__tests__/curriculumIntegrity.test.ts`):**
   - Fixed all Acts 0-3 technical/code-snippet findings (`ch-0-3` Index-Only `INCLUDE`, `ch-1-5` `$6.25/TiB`, `ch-1-8` explicit Dagster `LakehouseResource`, `ch-1-9` `4 Stores` + parameterized PyIceberg `EqualTo`, `ch-2-3` `PaneInfoTiming.LATE`, `ch-2-7` & `git-rebase-conflict-drop` rebase `--ours` polarity, `ch-3-5` Rust `move ||`, `fc-de-15` `ex=0` vs `ex=None`, `fc-rust-11` PyO3 `py.detach`).
   - Fixed all Acts 4-7 legal-engineering and code findings (`ACT_7` header/summary privacy coverage, `ch-7-3` `(?<!\w)` phone boundary & 3-leak quiz count, `ch-7-5` Lua `math.max(0, ...)` clock-skew guard & `json.dumps`, `ch-7-7` Malaysia JPDP quantitative DPO triggers `>20k`/`>10k` + 2025 phased dates, `ID_NIK_RE` Papua `93-96` + `PAYMENT_CARD_IIN_RE` BIN gating + `+62/+60/+65` phone regex, `compute_breach_deadline` `is_encrypted_at_rest` + per-jurisdiction Safe Harbor scoping, reproducing `q-7-7-1` PAN+NPWP input, and `priv-id-pp33-72h-breach-triage` Art. 35/46 accuracy).
   - Embedded inline `gcp-privacy` sims (`vis-ch-1-9-privacy-sim`, `vis-ch-7-7-privacy-sim`), `relatedLabTab: 'privacy'`, and `relatedIncidentPaths: ['incidents/inc-11-privacy-pii-erasure-leak']` in `ch-1-9` and `ch-7-7` (`115` total visuals, `22` embedded sims, `1:1` `actIndex.ts` parity), updated `ROLE_TRACKS` in `interviewEngine.ts`, and added an automated `animated-flow` edge-endpoint coherence assertion in `curriculumIntegrity.test.ts` — fixing all 32 dangling `activeNodeIds` endpoints across Acts 0-7 (`0` dangling edges across all `54` chapters).
3. **Priority 2 — UI Deep-Links, Breach Triage UX & WAI-ARIA 1.2 Tablists (`src/hooks/useTablistKeyboardNav.ts`, `src/curriculum/types.ts`, `src/components/{VisualDiagrams,ChapterReader,CapstoneHub,InterviewCrucibleModal}.tsx`, `src/labs/{GitCloudLab,MlOpsGenAiLab,DataEngineeringLab,RustGoLab,ScalaSparkLab}.tsx`, `vite.config.ts`):**
   - Built generic `<T extends string>` `useTablistKeyboardNav.ts` (pinned to `'app-core'`) implementing WAI-ARIA 1.2 roving `tabIndex` + `ArrowLeft`/`ArrowRight`/`Home`/`End` focus navigation across all 7 multi-tab labs & modals, plus `key` resets on `<AiStudioTip />` / `<ColabGpuTip />`.
   - Wired lazy `'gcp-privacy'` embedded sim (`0` static imports of `sandbox-labs-cloud` in `ChapterReader`), `'exercises/privacy': 'privacy'` Practice Bridge mapping, `relatedLabTab` deep-linking, and `GitCloudLab` Tab 4 upgrades (all 7 jurisdictions interactive in Breach Triage, statutory record-count preset pills + numeric input, `'not-notifiable'` & `'exempt-encrypted'` badges, normalized `git-cloud-tab-privacy` IDs).
4. **Priority 2 — Incident #11, Privacy Katas & Capstone Alignment (`incidents/inc-11-privacy-pii-erasure-leak/`, `incidents/{arena.py,README.md,test_incidents.py}`, `exercises/privacy/`, `exercises/README.md`, `capstones/`):**
   - Built offline **Incident #11 (`inc-11-privacy-pii-erasure-leak`)** with spoiler-free `PAGER_ALERT.md`, 3-stage `HINTS.md`, 245-line noisy `app.log`, DSAR/residency artifacts, `broken_service/` (raw NIK/MyKad/PAN RAG leak, OLTP-only delete leaving zombie lakehouse/RAG PII, `us-central1` residency drift), `reference_fix/`, and 5-check `verify.py`; registered across `arena.py`, `incidents/README.md`, and `test_incidents.py` (`11` total incidents).
   - Hardened `exercises/privacy/` (`corrupt_ciphertext_for_test` hook, `TypedDict` contracts, `_PAYMENT_CARD_IIN_RE`, 38 BPS codes, JPN PB guards, trailing-period/email lookaheads, length-prefixed AAD + owner check before shred check, GCP EEA `europe-*` + HIPAA healthcare overlay, `id-uu-pdp` precautionary filing & `my-pdpa-2024` processor notification parity), added Pack #10 to `exercises/README.md`, and aligned `cap-01`/`cap-07` docs and tools to Beelzebub v3.1 (`$10/mo` GDP bounds).
5. **Priority 1 & 3 — Colab Notebooks, Cloud Labs, Devcontainer & CI Hardening (`colab-labs/`, `cloud-labs/`, `scripts/bootstrap_wsl_toolchains.sh`, `.devcontainer/devcontainer.json`, `.github/workflows/ci.yml`):**
   - Fixed all 5 Colab notebooks (`colab-01` exact `best_iteration + 1` refit, `colab-02` `device_time_total` + T4 `GradScaler`, `colab-03` single `asyncio.run` + `torch.cuda.mem_get_info()`, `colab-04` decimal GB vs binary GiB + A100 80 GB + SFT VRAM release before DPO, `colab-05` CrossEncoder BF16 `.float()` + deterministic `zlib.crc32` + `dtype=` fallback) and synced `colab-labs/README.md` + `test_colab_labs.py` (`58` passed with `test_cloud_audit.py`).
   - Added `asia-southeast2` to `cloud_audit.py` & `teardown_lab.sh`, documented Synthetic `us-central1` vs Regulated Residency in `cloud-labs/README.md`, fixed Terraform `lab-02` unused data source & `lab-03` secret IAM `depends_on`, upgraded WSL Go bootstrap to `1.23.6` with `mktemp`, locked `.devcontainer` to `uv sync --frozen`, and hardened `.github/workflows/ci.yml` (`permissions: { contents: read }`, `bash -n`, extended offline purity across `src/components` & `src/labs`).

### Post-Audit-Hardening v3.1 Verification Evidence (2026-12-07 12:15 +08:00, Independent `verifier-2`)
- **`npm run typecheck` (`tsc --noEmit`):** Exit `0` (`0` errors).
- **`npm test` (`vitest run`):** **`12/12` test files, `124/124` tests passed** in `2.24s` (`curriculumIntegrity.test.ts`: `11/11`, `privacyEngine.test.ts`: `17/17`, `formulaEngine.test.ts`: `12/12`).
- **`npm run build` (`tsc --noEmit && vite build`):** **`88 modules transformed`**, built in `2.07s` (`0` JS chunks > 500 kB; largest: `crucible-data-Dd1-D-JP.js` `317.11 kB`) -> `dist/assets/index-CkJHA4im.js` (**`126.08 kB`**, `126,075 B`, gzip `36.23 kB`), `dist/assets/app-core-BLlOeBKm.js` (**`121.53 kB`**, `121,533 B`, gzip `41.03 kB`), `dist/assets/ChapterReader-CcrMrRMx.js` (**`128.05 kB`**, `128,047 B`, gzip `35.30 kB`, `0` static `sandbox-labs-cloud` or `sandbox-labs-mlops` imports), `dist/assets/sandbox-labs-cloud-B404ZkZr.js` (**`150.86 kB`**, `150,856 B`, gzip `44.31 kB`), `dist/assets/index-oTQ3tIuX.css` (**`53.67 kB`**, `53,674 B`, gzip `9.20 kB`), `dist/sql-wasm.wasm` (**`688,280 B`**, gzip `337,829 B`).
- **`exercises/python/.venv/bin/pytest -q ...` (all 11 Python suites):** **`273 passed in 13.13s`** (exit `0`).
- **Shell, Purity & Runtime Parity:** `bash -n` exit `0` across all 3 scripts; **8 Acts, 54 Chapters, 115 Visuals (`53` edge-coherent `animated-flow`, `29` Structural SVG Diagrams, `22` embedded sims, `11` formula-explorers), 270 Quizzes, 174 Flashcards, 56 Drills, 136 Glossary Terms, 58 Step 3 Math AST internals, 11 Incidents (`inc-01`..`inc-11`), 15 Pure Engines, 10 Exercise Packs / 11 `kata.py` Targets**; `0` non-SVG external URLs, `0` React/network leaks across `src/{engines,state,components,labs}`, `0` Unicode emojis, `0` leftover `.practice/` or `incidents/*/work/` dirs.

---

## Beelzebub v3.1 — Data Privacy Laws & Privacy-by-Design Expansion (2026-12-07 11:30 +08:00)

Expanded **Beelzebub v3.1** with comprehensive **Global & SEA Data Privacy Laws & Privacy-by-Design Engineering** coverage -- uniting **Indonesia UU PDP (Law 27/2022) + PP 33/2026 (eff. Jan 16, 2027) + PP 71/2019**, **Malaysia PDPA Amendment Act 2024**, **EU GDPR**, **Singapore PDPA**, **US CCPA/CPRA**, **US HIPAA**, and the **EU AI Act** across two new chapters, a pure privacy simulation engine, a new interactive `GitCloudLab` Tab 4 workbench, 12 glossary entries, 10 flashcards, 4 Chaos Drills, and a pure-stdlib Python kata pack (`exercises/privacy/`):

1. **Pillar 1 -- Pure Privacy Engine, Glossary & Spaced-Repetition Content (`src/engines/privacyEngine.ts`, `src/__tests__/privacyEngine.test.ts`, `src/engines/glossaryEngine.ts`, `src/curriculum/extras/{act01Extras,act67Extras}.ts`):**
   - Created `src/engines/privacyEngine.ts` (15th pure Node-safe engine, 0 React imports, 0 browser globals) exporting `PRIVACY_JURISDICTIONS` (7 frameworks), `evaluateCrossBorderTransfer`, `evaluateBreachTriage`, `simulateDsarErasure`, and `scrubSeaAndGlobalPii` (strict precedence: Luhn PAN -> 16-digit ID NIK -> ID NPWP -> MY MyKad hyphenated/hyphenless -> SEA/intl phone -> email), verified by `13` unit tests in `src/__tests__/privacyEngine.test.ts`.
   - Added `12` unique privacy/governance entries to `src/engines/glossaryEngine.ts` (`136` terms total: `uu-pdp`, `pp-33-2026`, `my-pdpa-2024`, `gdpr`, `sg-pdpa`, `ccpa-cpra`, `eu-ai-act`, `crypto-shredding`, `dsar`, `dpia`, `dpo`, `data-residency`).
   - Added `10` SM-2 flashcards (`fc-priv-01`..`fc-priv-10`, `174` total) and `4` Chaos Drills (`priv-lakehouse-crypto-shredding`, `priv-cross-border-residency-leak`, `priv-id-pp33-72h-breach-triage`, `priv-my-pdpa-biometric-dpo`, `56` total).
2. **Pillar 2 -- Two New Deep Chapters & Curriculum Index Sync (`src/curriculum/acts/{act1,act7}.ts`, `src/curriculum/actIndex.ts`, `src/engines/interviewEngine.ts`, `src/__tests__/curriculumIntegrity.test.ts`):**
   - Appended **`ch-1-9`** (`number: '1.9'`, `Lakehouse Data Governance, Crypto-Shredding, DSAR Erasure & Cross-Border Residency`) to `ACT_1.chapters` (`4` sections, `2` visuals incl. `vis-ch-1-9-dsar-shred-lanes` `timeline-lanes` + `vis-ch-1-9-residency-flow` `animated-flow`, `2` code comparisons, `2` Math AST internals, `5` anti-bias quiz questions).
   - Appended **`ch-7-7`** (`number: '7.7'`, `Global & SEA Data Privacy Laws -- Indonesia UU PDP / PP 33/2026, Malaysia PDPA 2024, GDPR & AI Governance`) to `ACT_7.chapters` (`4` sections, `3` visuals incl. `vis-ch-7-7-jurisdiction-matrix` `matrix-grid` + `vis-ch-7-7-breach-72h-timeline` `timeline-lanes` + `vis-ch-7-7-privacy-by-design-flow` `animated-flow`, `2` code comparisons, `2` Math AST internals, `5` anti-bias quiz questions).
   - Synced `src/curriculum/actIndex.ts` (`54` chapters, `113` visuals, `1:1` parity), `src/engines/interviewEngine.ts` (`ROLE_TRACKS`: `full-staff` 54, `data-engineer` 37, `mlops` 38, `applied-genai` 25, `platform-sre` 31), and `src/__tests__/curriculumIntegrity.test.ts` (`54` chapters, `270` quizzes, `>= 174` flashcards, `>= 56` drills, `privacyEngine.ts` pure-engine assertion).
3. **Pillar 3 -- Interactive `GitCloudLab` Tab 4, `App.tsx` Registration & Chunk Pinning (`src/labs/GitCloudLab.tsx`, `src/App.tsx`, `vite.config.ts`):**
   - Extended `GitCloudLab.tsx` with **Tab 4: `Privacy Laws & Residency (ID/MY/GDPR)`** (`gitcloud-tab-privacy` <-> `gitcloud-panel-privacy`, WAI-ARIA 1.2 compliant, tab-aware `<AiStudioTip />`) featuring 4 interactive workbenches (7-Jurisdiction Reference Matrix, Cross-Border Residency & Transfer Evaluator, 72h Multi-Jurisdiction Breach Triage Simulator, and DSAR Crypto-Shredding + Multi-Country SEA PII Scrubber).
   - Registered `'privacy-residency-lab'` in `REGISTERED_LAB_ACTIVITY_IDS` (`TOTAL_LAB_ACTIVITIES = 22`), added `'privacy'` to `VALID_GIT_CLOUD_TABS`, updated the `'git-cloud'` lab subtitle in `src/App.tsx`, and pinned `/src/engines/privacyEngine.ts` to `'sandbox-labs-cloud'` in `vite.config.ts`.
4. **Pillar 4 -- Offline Privacy Kata Pack & CI Gate (`exercises/privacy/`, `exercises/kata.py`, `exercises/Makefile`, `.github/workflows/ci.yml`):**
   - Created `exercises/privacy/` (`README.md`, `starter/katas.py`, `solutions/katas.py`, `test_privacy_katas.py`) implementing `6` pure Python 3.12 stdlib katas (`scrub_sea_pii`, `CryptoShredVault`, `evaluate_cross_border_transfer`, `triage_breach_deadlines`, `plan_dsar_erasure`, `validate_dpia_and_consent`) with `14` pytest tests.
   - Registered `"privacy"` in `exercises/kata.py` (`10` exercise packs / `11` `kata.py` targets), added `test-privacy` to `exercises/Makefile`, and appended `exercises/privacy` to `.github/workflows/ci.yml` (`11` offline Python suites).

### Post-Privacy-Expansion v3.1 Verification Evidence (2026-12-07 11:30 +08:00)
- **`npm run typecheck` (`tsc --noEmit`):** Exit `0` (`0` errors).
- **`npm test` (`vitest run`):** **`12/12` test files, `118/118` tests passed** in `1.07s` (`privacyEngine.test.ts`: `13` tests; `curriculumIntegrity.test.ts`: `11` tests).
- **`npm run build` (`tsc --noEmit && vite build`):** **`87 modules transformed`**, built in `1.78s` (`0` JS chunks > 500 kB; largest: `crucible-data-fxPpyGt1.js` `316.24 kB`) -> `dist/assets/index-C9_jCCJ_.js` (**`125.69 kB`**, `125,694 B`, gzip `36.13 kB`), `dist/assets/app-core-HolNnx0l.js` (**`121.02 kB`**, `121,023 B`, gzip `40.79 kB`), `dist/assets/ChapterReader-CdD-zNMA.js` (**`127.89 kB`**, `127,886 B`, gzip `35.20 kB`, `0` static `sandbox-labs-cloud` or `sandbox-labs-mlops` imports), `dist/assets/sandbox-labs-cloud-wPTjq3aR.js` (**`147.27 kB`**, `147,266 B`, gzip `43.05 kB`), `dist/assets/index-oTQ3tIuX.css` (**`53.67 kB`**, `53,674 B`, gzip `9.20 kB`), `dist/sql-wasm.wasm` (**`688,280 B`**, gzip `336,401 B`).
- **`exercises/python/.venv/bin/pytest -q ...` (all 11 Python suites incl. `exercises/privacy` `14` tests):** **`265 passed in 10.97s`**.
- **Runtime Curriculum & Hygiene Parity:** **8 Acts, 54 Chapters, 270 Quiz Questions, 174 Flashcards, 56 Chaos Drills, 136 Glossary Terms, 29 Structural SVG Diagrams (`53` animated-flow, `113` total visuals), 58 Step 3 Math AST internals, 7 Privacy Jurisdictions, 22 Registered Lab Activities, 10 Exercise Packs / 11 `kata.py` Targets**; `0` non-SVG external URLs, `0` React/network leaks in `src/engines/` & `src/state/`, `0` Unicode emojis across `src/`, `exercises/privacy/`, `.github/workflows/ci.yml`, and docs; WAI-ARIA 1.2 compliant Tab 4; `0` leftover `.practice/` or `incidents/*/work/` dirs.

---

## Beelzebub v3.1 Tier-2B — Optional Google Colab GPU Burst Labs (2026-11-25 13:28 +08:00)

Added optional **Tier-2B Google Colab GPU Burst Labs (`colab-labs/`)** designed around Google AI Pro's **200 Compute Units/month** (`90-day FIFO` rollover) at **`$0` extra GCP billing**, keeping Tier-1 100% offline/GPU-free and Tier-2A `$10/mo` GDP GCP CLI labs free of `$450-$700+/mo` 24/7 Vertex AI GPU endpoints:

1. **Pillar 1 — Tier-2B Colab GPU Burst Pack (`colab-labs/`, `cloud-labs/README.md`):**
   - Created `colab-labs/README.md` documenting the 4-pool workflow, dynamic CU burn table (High-RAM CPU, T4 `15 GB`, NVIDIA L4 `22.5 GB` `~1.6 CU/hr` default, TPU v5e-1/v6e-1, A100 `40/80 GB`), 90-day FIFO rollover rule, VS Code Google Colab extension idle-drain warning, zero-secrets policy (`google.colab.userdata`), and mandatory 3-part notebook contract (`Cell 1` metadata/guardrails, `Cell 2` CUDA/VRAM/BF16 check + CPU fallback, final cell `COLAB_RUN_SUMMARY.json` + `AUTO_UNASSIGN = True` -> `runtime.unassign()`).
   - Built **5** clean-output (`outputs: []`, `execution_count: null`) nbformat 4 notebooks: `colab-01-gbdt-shap-onnx/lab.ipynb` (`ch-4-2, ch-4-3, ch-4-5, ch-4-6, cap-04`), `colab-02-pytorch-amp-profiler/lab.ipynb` (`ch-4-7, cap-04`), `colab-03-vllm-kvcache-bench/lab.ipynb` (`ch-5-2, ch-6-1, cap-05, cap-07`), `colab-04-qlora-sft-dpo-budget/lab.ipynb` (`ch-6-2, ch-6-6, cap-06`), and `colab-05-hybrid-rag-rerank-docling/lab.ipynb` (`ch-6-3, ch-6-5, ch-6-6, cap-06, cap-07`).
   - Cross-linked `colab-labs/` in `cloud-labs/README.md` on the 24/7 Vertex AI L4 cost-trap row.
2. **Pillar 2 — Pure MLOps Colab Estimators & Curriculum Index (`src/engines/mlopsEngine.ts`, `src/curriculum/colabLabsIndex.ts`, `src/curriculum/acts/act4.ts`..`act6.ts`):**
   - Appended `Colab L4 (22.5 GB VRAM)`, `Colab A100 (40 GB VRAM)`, and `Colab A100 (80 GB VRAM)` targets to `calculateVramBudget`, and added pure `ColabGpuTier`, `ColabCuBudgetEstimate`, and `estimateColabCuBudget` across 6 GPU/TPU tiers (`200 CU/mo` default) in `src/engines/mlopsEngine.ts`.
   - Created zero-React, zero-browser-global `src/curriculum/colabLabsIndex.ts` (`COLAB_LABS`, `getColabLabById`, `getColabLabsForChapter`, `getColabLabsForCapstone`, `getColabLabsForMlOpsTab`) covering all 11 mapped chapters, `cap-04`..`cap-07`, and all 6 MLOps tabs, plus updated GCP cost guardrails in `act4.ts`..`act6.ts`.
3. **Pillar 3 — Collapsible `<ColabGpuTip />` UI, MLOps CU Estimator & Chunk Pinning (`src/components/ColabGpuTip.tsx`, `src/labs/MlOpsGenAiLab.tsx`, `src/components/{ChapterReader,CapstoneHub,RoadmapView}.tsx`, `src/styles/theme.css`, `vite.config.ts`):**
   - Built collapsed-by-default `<ColabGpuTip />` (`<details className="colab-gpu-tip">`) with GPU/CU badge, 100% offline Tier-1 note, 200 CU/mo guardrail, notebook paths, and `role="status" aria-live="polite"` clipboard copy feedback; wired across `RoadmapView`, `ChapterReader`, `CapstoneHub`, and `MlOpsGenAiLab` (plus interactive Colab CU estimator on Tab 1).
   - Added `.colab-gpu-tip*` rules in `src/styles/theme.css` and pinned `ColabGpuTip.tsx` and `colabLabsIndex.ts` to `'app-core'` in `vite.config.ts`.
4. **Pillar 4 — Offline Tests, CI Gate & Wave C Doc Sync (`colab-labs/tools/test_colab_labs.py`, `src/__tests__/{mlopsEngine,curriculumIntegrity}.test.ts`, `.github/workflows/ci.yml`):**
   - Added `colab-labs/tools/test_colab_labs.py` (`34` tests) verifying nbformat 4, clean outputs, 3-part cell contracts, Python 3.12 `ast.parse`, zero secrets/emojis, and domain contracts; added 2 tests in `mlopsEngine.test.ts` (`9` total) and 1 Tier-2B test in `curriculumIntegrity.test.ts` (`11` total); wired `colab-labs/tools/test_colab_labs.py` into `.github/workflows/ci.yml` (`10` Python suites).

### Post-Tier-2B v3.1 Verification Evidence (2026-11-25 13:28 +08:00)
- **`npm run typecheck` (`tsc --noEmit`):** Exit `0` (`0` errors).
- **`npm test` (`vitest run`):** **`11/11` test files, `105/105` tests passed** in `1.03s` (`mlopsEngine`: `9` tests; `curriculumIntegrity`: `11` tests).
- **`npm run build` (`tsc --noEmit && vite build`):** **`86 modules transformed`**, built in `1.20s` (`0` chunks > 500 kB) -> `dist/assets/index-BsqqjhOL.js` (**`123.80 kB`**, `123,795 B`, gzip `35.48 kB`), `dist/assets/app-core-C_q0adhO.js` (**`114.84 kB`**, `114,843 B`, gzip `38.47 kB` — includes `ColabGpuTip.tsx` & `colabLabsIndex.ts`), `dist/assets/ChapterReader-D-KLwObz.js` (**`127.89 kB`**, `127,886 B`, gzip `35.20 kB`, `0` static `sandbox-labs-cloud` imports and `0` static `sandbox-labs-mlops` imports), `dist/assets/index-oTQ3tIuX.css` (**`53.67 kB`**, `53,674 B`, gzip `9.20 kB`), `dist/sql-wasm.wasm` (**`688,280 B`**).
- **`exercises/python/.venv/bin/pytest -q ...` (all 10 Python suites incl. `colab-labs/tools/test_colab_labs.py` `34` tests):** **`251 passed in 8.68s`**.
- **`HYGIENE_GATES_ALL_OK`:** `0` non-SVG external URLs, `0` React/network/browser-global leaks in `src/engines/`, `src/state/`, or `src/curriculum/colabLabsIndex.ts`, `0` Unicode emojis, `0` `.practice/` or `incidents/*/work/` dirs.

---

## Beelzebub v3.1 — Final Wave 3 Closure Milestone (2026-11-25T12:05 +08:00)

Completed all v3.1 comprehension, mathematical clarity, visual primitives, and closure verification gates:

1. **Pure Offline Math AST & Live Equation Ribbon (`src/engines/mathAstEngine.ts`, `src/components/MathExpression.tsx`, `src/engines/formulaEngine.ts`, `src/__tests__/mathAstEngine.test.ts`):**
   - Built a 100% offline Math AST tokenizer/parser/substitutor supporting fractions, nested scripts, Greek symbols (`lambda`, `rho`, `theta`), multi-line/piped clauses, and path-safe escaping (zero KaTeX/MathJax CDN dependencies).
   - Wired `<LiveEquationRibbon />` across all **9 Formula Visualizers** (`FORMULA_EQUATION_SPECS`, 1:1 variable parity tested) and `<MathExpression />` across all **54 Step 3 Internals formulas**.
2. **Offline Technical Glossary & Popovers (`src/engines/glossaryEngine.ts`, `src/components/GlossaryContext.tsx`, `src/components/InlineText.tsx`):**
   - Created a **124-term offline technical glossary** spanning all 8 `ProfessionTag` domains (`foundations`, `git`, `de`, `gcp`, `k8s`, `systems`, `mlops`, `genai`) with whole-word, CLI-flag-safe, code-span-safe prose matching (`detectChapterGlossaryIds` & `tokenizeWithGlossary`) and interactive dotted-underline popovers in `ChapterReader`.
3. **52/52 Intuition First, Step 1 Visual Anchors & 26 Structural SVG Diagrams (`src/curriculum/acts/act0.ts`..`act7.ts`, `src/engines/structuralVisualEngine.ts`, `src/components/StructuralDiagrams.tsx`, `src/components/ChapterReader.tsx`):**
   - Added **Intuition First** blocks (`analogy`, `plainEnglish`, `>= 3` validated `keyTermIds`) across **52/52 chapters** and **Step 1 Visual Anchors** (`26` explicit `step1AnchorVisualId` pointers + deterministic `ChapterReader` visual fallback across all 52 chapters).
   - Built **5 native SVG visual primitives** (`memory-budget: 7`, `timeline-lanes: 8`, `response-curve: 5`, `matrix-grid: 4`, `ring-quorum: 2`) totaling **26 Structural SVG Diagrams** across all 8 Acts (`act-0: 3, act-1: 3, act-2: 4, act-3: 3, act-4: 4, act-5: 3, act-6: 3, act-7: 3`, `108` total chapter visuals).
4. **Wave 3 Closure Parity & Strict Test Gates (`src/curriculum/actIndex.ts`, `src/__tests__/curriculumIntegrity.test.ts`):**
   - Synced all **26** updated `visualsCount` entries in `src/curriculum/actIndex.ts` (`1:1` parity across all `52` chapters, zero static imports of `act0..act7`/`registry`).
   - Tightened `src/__tests__/curriculumIntegrity.test.ts`: promoted `chapter.intuition` (`analogy`, `plainEnglish`, `>= 3` resolved `keyTermIds`) to **required on all 52 chapters**, added explicit `structural-diagram` coverage gate (`>= 2` per Act, `>= 20` total, `>= 2` per primitive across all 5 primitives), and explicitly verified dynamic pure-engine coverage of `mathAstEngine.ts`, `glossaryEngine.ts`, and `structuralVisualEngine.ts`.

### Post-Wave-3 v3.1 Verification Evidence (2026-11-25T12:05 +08:00)
- **`npm run typecheck` (`tsc --noEmit`):** Exit `0` (`0` errors).
- **`npm test` (`vitest run`):** **`11/11` test files, `102/102` tests passed** in `965ms` (including `mathAstEngine.test.ts` `10`, `glossaryAndStructural.test.ts` `9`, tightened `curriculumIntegrity.test.ts` `10`).
- **`npm run build` (`tsc --noEmit && vite build`):** **`84 modules transformed`**, built in `1.14s` -> `dist/assets/index-B-dAU8GA.js` (**`121.64 kB`**, `121,643 B`, gzip `34.51 kB`), `dist/assets/app-core-CRCRbGwm.js` (`104.67 kB`, `104,668 B`, gzip `36.19 kB`), `dist/assets/ChapterReader-D6lLk9Oy.js` (`126.73 kB`, `126,727 B`, gzip `34.88 kB`, `0` static `sandbox-labs-cloud` imports — only lazy `React.lazy` import), `dist/sql-wasm.wasm` (**`688,280 B`**), zero `>500 kB` chunk warnings.
- **`exercises/python/.venv/bin/pytest -q ...` (all 9 Python suites):** **`217 passed in 8.45s`**.
- **Offline / Purity / CSS / Emoji / Scratch Hygiene:** `0` non-SVG external URLs across `index.html`, `MathExpression.tsx`, `AiStudioTip.tsx`, `StructuralDiagrams.tsx`, and `GlossaryContext.tsx`; `0` `react`/network/browser-global code accesses in all `14` `src/engines/` and `src/state/` modules; `0` `64ch`/`74ch` width caps in `src/styles/theme.css`; `0` Unicode emojis across `src/`, docs, and logs; `0` leftover `.practice/` or `incidents/*/work/` dirs.

---

## UX Polish & In-App Google AI Studio Quota-Saver Milestone (2026-11-25T11:01 +08:00)

1. **Full-Width Layout Alignment (`src/styles/theme.css`, `PRODUCT.md`):**
   - Removed the 8 `64ch`/`74ch` width caps on `.pain-first-card`, `.lesson-section`, `.lesson-bullets`, `.takeaway-callout`, and `.chapter-subtitle`, and switched `.roadmap-hero-main` to `flex: 1 1 320px; min-width: 0;`, eliminating left-pinched text/cards across `ChapterReader`, `CapstoneHub`, `GitCloudLab`, `MlOpsGenAiLab`, `VisualDiagrams`, `InterviewCrucibleModal`, and `RoadmapView`.
2. **Collapsible `<AiStudioTip />` Reminders Across 11 UI Views (`src/components/AiStudioTip.tsx`, `vite.config.ts`):**
   - Added collapsed-by-default `<details>` reminders with context-aware prompts, anti-spoiler/WSL2 execution guardrails, and clipboard copy (`role="status" aria-live="polite"`) across `RoadmapView`, `ChapterReader` (Steps 1 & 2), `CapstoneHub`, `InterviewCrucibleModal` (Diagnostic & 30m Sprint), `DataEngineeringLab`, `MlOpsGenAiLab`, `RustGoLab`, `ScalaSparkLab`, `ChaosDrillsLab`, `RefreshCallbackLab`, and `GitCloudLab`.
   - Pinned `src/components/AiStudioTip.tsx` to `'app-core'` in `vite.config.ts` and synced exact entry chunk size (**`121.64 kB`**) across `README.md`, `PRODUCT.md`, `AGENTS/PROJECT_CONTEXT.md`, `AGENTS/STATE.md`, and `AGENTS/HANDOFF.md`.
   - **Verified (`task-884`):** `npm run typecheck` (`0` errors), `npm test` (`9/9` files, `82/82` tests passed in `1.95s`), `npm run build` (`78` modules -> `dist/assets/index-CZ27Imyp.js` `121.64 kB` / `121,643 B`, `ChapterReader-BsClE_a4.js` `93.57 kB` with `0` static `sandbox-labs-cloud` imports, `dist/sql-wasm.wasm` `688,280 B`), `AISTUDIO_TIP_GATE_OK`.

---

## Phase 10 Final Micro-Polish & Full Convergence Milestone (2026-11-24T12:58 +08:00)

Resolved the final `2 [P2]` findings + `4` rubric prose abbreviations reported by Round 5 Perspective 1 and achieved **`ZERO_ACTIONABLE_FINDINGS`** across all four audit perspectives (`0 [P0]`, `0 [P1]`, `0 [P2]`):

1. **`cap-05` Hotfix Branch & Spoiler Hygiene (`act5.ts`, `capstones/cap-05/`):**
   - Aligned branch references cleanly to `hotfix/canary-remediation` (removing all `hotfix/canary-probes-memory` drift outside the negative regression assertion in `capstones/tools/test_capstone_tools.py:901` and historical notes) across `src/curriculum/acts/act5.ts` (`ch-5-5` + `CAPSTONE_5.teammatePrompt`) and `capstones/cap-05/TEAMMATE_PROMPT.md` (`L44`, `L69`, `L93`).
   - Removed residual semantic disclosure of planted canary faults (`readinessProbe` / memory ceiling / OOM) from `capstones/cap-05/GITHUB_MODE.md` (`L36-41`), `capstones/cap-05/GRADING_RUBRIC.json` (`L42`), and `capstones/cap-05/TEAMMATE_PROMPT.md` Incident Commander checklist (`L93-97`), keeping planted defect details strictly inside AI teammate/grader prompts.
   - Aligned `git_audit.py` rubric descriptions with `--min-conventional-rate 0.90` across `capstones/cap-04/GRADING_RUBRIC.json:62`, `src/curriculum/acts/act4.ts:2986`, `capstones/cap-06/GRADING_RUBRIC.json:42`, and `src/curriculum/acts/act6.ts:2929`.

2. **All-4-Perspective Convergence Sign-Off (`0 [P0]`, `0 [P1]`, `0 [P2]`):**
   - **Perspective 1 (Learner UX, Study-Loop & Quickstart):** `ZERO_ACTIONABLE_FINDINGS` in Round 6 (`antigravity_antigravity_4`).
   - **Perspective 2 (Staff Architect Technical Accuracy):** `ZERO_ACTIONABLE_FINDINGS` in Round 5 (`antigravity_antigravity_5`).
   - **Perspective 3 (`$10/mo` FinOps & Security):** `ZERO_ACTIONABLE_FINDINGS` in Round 4 (`antigravity_antigravity_6`, untouched thereafter).
   - **Perspective 4 (Hiring, Offline/Bundle, A11y/CSS, CI & Doc Parity):** `ZERO_ACTIONABLE_FINDINGS` in Round 5 (`antigravity_antigravity_7`).

### Final Verification Evidence (2026-11-24T12:54–12:58 +08:00, `task-707` & Round 6 P1)
- **`npm run typecheck` (`tsc --noEmit`):** Exit `0` (`0` errors).
- **`npm test` (`vitest run`):** **`9/9` test files, `82/82` tests passed** in `939ms`.
- **`npm run build` (`tsc --noEmit && vite build`):** **`77 modules transformed`**, built in `1.05s` -> `dist/assets/index-DV9vnZ-B.js` (**`120.48 kB`**, `120,478 B`, gzip `33.95 kB`), `ChapterReader-DMPqv2mf.js` (`91.79 kB`, `91,793 B`, `0` static `sandbox-labs-cloud` imports), `dist/sql-wasm.wasm` (**`688,280 B`**).
- **`exercises/python/.venv/bin/pytest -q ...` (all 9 Python suites):** **`217 passed in 8.33s`**.
- **Day-1 Quickstart & Arena Baseline (`task-646`, unchanged engine/kata/incident files since):** `kata.py reset all && kata.py test all --target solutions` (`111 passed in 0.54s`), `incidents/arena.py verify inc-03-kafka-poison-dlq --target reference_fix` (`4/4` `[PASS]`).
- **Offline / Purity / A11y / Emoji / Clean-Tree Hygiene:** `0` non-SVG external URLs in `index.html`; `0` `react`/network calls in `src/engines/`/`src/state/`; `0` WAI-ARIA prohibited named containers across 145 labeled elements; `0` Unicode emojis across source and docs; `0` leftover `.practice/` or `work/` dirs. *(Manual git reminder for Jeremie: `capstones/tools/__pycache__/test_capstone_tools.cpython-312-pytest-9.2.0.pyc` was committed in an earlier commit and can be unindexed manually with `git rm --cached`.)*

---

## Phase 9 Polish Wave Milestone (2026-11-24T12:44 +08:00)

Resolved all 7 remaining `[P2]` findings across Round 4 Perspectives 1, 2, and 4 (Round 4 Perspective 3 FinOps/Security already returned `ZERO_ACTIONABLE_FINDINGS`), added `mlopsEngine.test.ts` precision assertions, and aligned exact bundle metrics:

1. **Learner UX & Capstone Parity (`act3.ts`, `act4.ts`, `act5.ts`, `act6.ts`, `cap-03..06`):**
   - Synchronized `--min-conventional-rate` flags (`0.85` `cap-03`, `0.90` `cap-04`/`cap-06`) across `capstones/cap-03/{SPEC.md,GRADER_PROMPT.md,GRADING_RUBRIC.json}`, `capstones/cap-04/{SPEC.md,GRADER_PROMPT.md}`, `capstones/cap-06/{SPEC.md,GRADER_PROMPT.md}`, and `act3.ts`/`act4.ts`/`act6.ts` (`cap-06/SPEC.md` also uses `~/beelzebub-capstones/cap-06`).
   - Redacted residual `hotfix/canary-probes-memory`, `128Mi`/`1Gi`/`Exit 137`, and `readinessProbe` spoilers in `capstones/cap-05/GITHUB_MODE.md` and `capstones/cap-05/GRADING_RUBRIC.json` (preserving diagnosis-first workflow).

2. **Staff Technical Accuracy (`act1.ts`, `act4.ts`, `DataEngineeringLab.tsx`, `mlopsEngine.ts`, `mlopsEngine.test.ts`):**
   - Replaced scalar subquery inside `DATE_SUB(...)` in `act1.ts` `ch-1-7` dbt incremental BigQuery example with `WHERE DATE(updated_at) >= DATE_SUB(CURRENT_DATE(), INTERVAL 3 DAY)`.
   - Aligned `apply_cuped` variance estimator in `act4.ts` `ch-4-6` to sample variance `np.var(x_pre, ddof=1)` matching `np.cov(..., ddof=1)`.
   - Extended `isDialectSpecificWarehouseSql` in `DataEngineeringLab.tsx` to catch `TIMESTAMP '...'` literals and `::type` casts without false positives.
   - Derived `budgetConsumedIn1hPct`, `budgetConsumedIn6hPct`, and `hoursToExhaustBudget` from unrounded `rawBurnRate` in `mlopsEngine.ts` (avoiding rounding distortion and `null` exhaustion time on tiny non-zero error rates), covered by new `mlopsEngine.test.ts` assertions.

3. **WAI-ARIA 1.2 & Docs Parity (`App.tsx`, docs):**
   - Added `role="region"` and `tabIndex={0}` to `<pre id="export-preview" aria-labelledby="export-preview-label">` in `src/App.tsx` for WAI-ARIA 1.2 compliance and keyboard scrollability.
   - Synced entry chunk metric to `120.48 kB` (`dist/assets/index-Dsupes_1.js`) across `README.md`, `PRODUCT.md`, `AGENTS/PROJECT_CONTEXT.md`, `AGENTS/STATE.md`, and `AGENTS/HANDOFF.md`.

### Post-Phase-9 Verification Evidence (2026-11-24T12:43 +08:00, `task-646`)
- **`npm run typecheck` (`tsc --noEmit`):** Exit `0` (`0` errors).
- **`npm test` (`vitest run`):** **`9/9` test files, `82/82` tests passed** in `953ms`.
- **`npm run build` (`tsc --noEmit && vite build`):** **`77 modules transformed`**, built in `1.10s` -> `dist/assets/index-Dsupes_1.js` (**`120.48 kB`**, `120,478 B`, gzip `33.94 kB`), `ChapterReader-CWDfZtSm.js` (`91.79 kB`, `91,793 B`, `0` static `sandbox-labs-cloud` imports), `dist/sql-wasm.wasm` (**`688,280 B`**).
- **`exercises/python/.venv/bin/pytest -q ...` (all 9 Python suites):** **`217 passed in 8.33s`**.
- **Day-1 Quickstart Smoke Test:** `exercises/kata.py reset all && exercises/kata.py test all --target solutions` -> **`111 passed in 0.54s`** (`[OPTIONAL-MISSING]` notice for `go`/`rust`/`scala`), `.practice/` cleaned.
- **Incident Arena & Shell Checks:** `python3 incidents/arena.py verify inc-03-kafka-poison-dlq --target reference_fix` (`4/4` `[PASS]`); `bash -n cloud-labs/tools/teardown_lab.sh cloud-labs/lab-05-ephemeral-burst/dataproc/submit_batch.sh` (exit `0`).
- **Offline / Purity / Emoji / Workspace Hygiene:** `0` non-SVG external URLs in `index.html`, `0` `react`/network calls in `src/engines/`/`src/state/`, `0` Unicode emojis across `src/` and all 15 checked docs, `0` leftover `.practice/` or `work/` dirs.

---

## Phase 8 Round 3 Remediation Milestone (2026-11-24T12:22 +08:00)

Resolved all 14 actionable Round 3 findings (`0 [P0]`, `2 [P1]`, `12 [P2]`) inline, added regression assertions, and synced governance & cloud-lab docs:

1. **Capstone Mode C, Scaffolding & Lab Security (`act4.ts`, `act5.ts`, `actIndex.ts`, `CapstoneHub.tsx`, `cloud-labs/`):**
   - Pointed `CAPSTONE_4.cloudLabMode.labPath` and `teardownCmd` to `cloud-labs/lab-05-ephemeral-burst/vertex-kfp` (fixing uninitialized `gke/main.tf` `terraform destroy` crash), reordered `asmodeusScaffoldCmd` (`git init -b main && uv init ... --vcs none`), and redacted residual `hotfix/canary-probes-memory` / probe-OOM spoilers in `CAPSTONE_5`.
   - Added per-capstone `--min-conventional-rate` (`0.85` `cap-03`, `0.90` `cap-04`/`cap-06`) in `CapstoneHub.tsx` `buildGitAuditCommand`.
   - Removed invalid `--audiences` from developer `authorized_user` `gcloud auth print-identity-token` examples in `cloud-labs/lab-03-ml-serving/README.md`, fixed multi-region Check 07 `token_status` persistence in `cloud_audit.py`, converted `teardown_lab.sh` to a two-pass canonical pre-flight check before any `terraform destroy`, and added regressions in `test_cloud_audit.py`.

2. **SQL Crucible Dialects, Burn-Rate Boundary, Crucible UX & WAI-ARIA 1.2 (`DataEngineeringLab.tsx`, `mlopsEngine.ts`, `InterviewCrucibleModal.tsx`, `GitCloudLab.tsx`, `ChapterReader.tsx`, `VisualDiagrams.tsx`):**
   - Extended `isDialectSpecificWarehouseSql` and decoupled Dialect Note display so Challenge 2 (`sql-gaps-islands`) Postgres/DuckDB SQL completes cleanly without silent SQLite coercion failure.
   - Switched `evaluateDriftAndBurnRate` comparisons to `rawBurnRate + 1e-9` (preventing rounding misses on non-12h-multiple windows like `100h`, tested in `mlopsEngine.test.ts`).
   - Kept unflipped flashcards readable after Sprint submit (`isRevealed || sprintLocked`), disabled expired/graded timer buttons in `InterviewCrucibleModal.tsx`, and added valid ARIA roles (`role="progressbar"`, `role="region"`, `role="group"`) across all 4 `aria-label` containers.

3. **Governance & Repo Hygiene (`CLAUDE.md`, `cloud-labs/bootstrap/README.md`, `.gitignore`, `AGENTS/HANDOFF.md`):**
   - Synced `CLAUDE.md` to v3 two-tier offline/`cloud-labs/` boundaries, `AGENTS/AGENTS_LOGS/`, and the full 9-suite `pytest` gate; aligned `cloud-labs/bootstrap/README.md` with `tag_state = "ANY"` AR deletion + zero soft-delete GCS; generalized `.gitignore` to `__pycache__/`, `*.py[cod]`, `.pytest_cache/`.

### Post-Phase-8 Verification Evidence (2026-11-24T12:20 +08:00, `task-563`)
- **`npm run typecheck` (`tsc --noEmit`):** Exit `0` (`0` errors).
- **`npm test` (`vitest run`):** **`9/9` test files, `82/82` tests passed** in `1.04s`.
- **`npm run build` (`tsc --noEmit && vite build`):** **`77 modules transformed`**, built in `1.18s` -> `dist/assets/index-BhwpjilS.js` (**`120.45 kB`**, `120,453 B`, gzip `33.93 kB`), `ChapterReader-DGgSa4e9.js` (`91.79 kB`, `0` static `sandbox-labs-cloud` imports), `dist/sql-wasm.wasm` (**`688,280 B`**).
- **`exercises/python/.venv/bin/pytest -q ...` (all 9 Python suites):** **`217 passed in 8.88s`**.
- **Day-1 Quickstart Smoke Test:** `exercises/kata.py reset all && exercises/kata.py test all --target solutions` -> **`111 passed in 0.43s`** (`[OPTIONAL-MISSING]` notice for `go`/`rust`/`scala`), `.practice/` cleaned.
- **Incident Arena & Shell Checks:** `python3 incidents/arena.py verify inc-03-kafka-poison-dlq --target reference_fix` (`4/4` `[PASS]`); `bash -n cloud-labs/tools/teardown_lab.sh cloud-labs/lab-05-ephemeral-burst/dataproc/submit_batch.sh` (exit `0`).
- **Offline / Purity / Emoji / Workspace Hygiene:** `0` external URLs, `0` `react`/network calls in `src/engines/`/`src/state/`, `0` Unicode emojis across all code and docs (`CLAUDE.md` & `bootstrap/README.md` included), `0` leftover `.practice/` or `work/` dirs.

---

## Phase 7 Round 2 Remediation Milestone (2026-11-24T11:51 +08:00)

Resolved all 23 actionable Round 2 findings (`4 [P0]`, `8 [P1]`, `11 [P2]`) across workers `7A`–`7C`, added Vitest & pytest regression assertions, and synced all docs cleanly:

1. **FinOps, Live Cloud Audit, IaC & Capstones (`7A`):**
   - `cloud-labs/tools/cloud_audit.py`: switched Check 10 to `--location=all`, added Check 08 Knative v1 `scalingMode`/`manualInstanceCount` inspection + `--scaling=auto`, removed broad Check 07 HTTP 403 `aiplatform.googleapis.com` substring swallowing, and added Check 01 zonal VM extraction for regional disks.
   - `cloud-labs/tools/teardown_lab.sh`: canonicalized `LAB_DIR` and every `TF_DIR` via `pwd -P` to block `cloud-labs` or `cloud-labs/bootstrap/.` from touching `bootstrap/`.
   - `cloud-labs/lab-03-ml-serving/{deploy-canary.yml,README.md}`: replaced unsupported `describe --filter` with JSON parsing and preserved concrete pinned `stable` tags across failed canary rollbacks.
   - `cloud-labs/lab-04-genai-eval/{run_bounded_eval.py,README.md}`: gated `thinkingConfig` to `gemini-2.5-*` models and migrated default `--embedding-model` to `gemini-embedding-001` (`ALLOWED_EMBEDDING_MODELS` allowlist).
   - `cloud-labs/lab-05-ephemeral-burst/gke/main.tf`: granted `roles/container.defaultNodeServiceAccount` + `roles/artifactregistry.reader` to GKE Autopilot node SA.
   - `exercises/iac/test_iac_offline.py` & `capstones/`: hardened strict multi-provider CEL WIF clauses, scoped multi-stage Dockerfile `USER` checks strictly after the last `FROM`, checked Cloud Run service-level `minScale`/`manualInstanceCount`, and redacted `cap-02/GRADING_RUBRIC.json` spoilers.

2. **Bundle Split, Pure Engines, Visualizers, Labs & A11y (`7B` + Coordinator Step 1):**
   - Pinned `ArchNodeGraphics.tsx` to `app-core` in `vite.config.ts` (`ChapterReader-2g90myF2.js` now has `0` static imports of `sandbox-labs-cloud`).
   - Fixed Challenge 6 (`sql-asof-pit-ttl`) in `sqlCrucibleEngine.ts` so `sqliteReferenceSql` passes `evaluateSqlAttempt` (`8/8` both flavors tested in `assessmentAndCrucible.test.ts`).
   - Hardened `mlopsEngine.ts` `buildStructuredChunks` (prose-only overlap tails -> `0` broken blocks across `overlapTokens=0..60` on multi-block Markdown docs) and exposed `pageThresholdX` / `ticketThresholdX` (wired dynamically into `MlOpsGenAiLab.tsx` Tab 5).
   - Exposed `effectiveCpuRequestMillicores` / `effectiveMemoryRequestMiB` in `formulaEngine.ts` + `K8sPodSizingVisualizer`, separated DuckDB `.fetchall()` vs Polars `.collect()` explanations in `StorageIoScanVisualizer`, replaced `make sql-crucible` in `DataEngineeringLab.tsx`, and converted sidebar Workspace Mode (`App.tsx`) + `Full Scroll` stepper (`ChapterReader.tsx`) cleanly to `role="group"` / `aria-pressed`.

3. **Curriculum Capstone UX & Full Doc Parity (`7C` + Coordinator Step 3):**
   - Updated `CAPSTONE_3`/`CAPSTONE_6` `localSimCommand` (`git -C ... init -b main` preserving unborn `main`), redacted `CAPSTONE_2` & `CAPSTONE_5` spoilers in `act2.ts`/`act5.ts`, synced `actIndex.ts` 1:1 (`gemini-embedding-001` guardrail included), and fixed doc parity across `README.md`, `PRODUCT.md`, `AGENTS/PROJECT_CONTEXT.md`, `AGENTS/STATE.md`, `capstones/README.md`, `cloud-labs/README.md`, and `exercises/README.md`.

### Post-Phase-7 Verification Evidence (2026-11-24T11:50 +08:00, `task-433`)
- **`npm run typecheck` (`tsc --noEmit`):** Exit `0` (`0` errors).
- **`npm test` (`vitest run`):** **`9/9` test files, `82/82` tests passed** in `2.25s`.
- **`npm run build` (`tsc --noEmit && vite build`):** **`77 modules transformed`**, built in `2.96s` -> `dist/assets/index-BjetZhOn.js` (**`120.42 kB`**, `120,420 B`, gzip `33.94 kB`), `ChapterReader-2g90myF2.js` (`91.75 kB`, `0` static `sandbox-labs-cloud` imports), `dist/sql-wasm.wasm` (**`688,280 B`**).
- **`exercises/python/.venv/bin/pytest -q ...` (all 9 Python suites):** **`217 passed in 19.29s`**.
- **Day-1 Quickstart Smoke Test:** `exercises/kata.py reset all && exercises/kata.py test all --target solutions` -> **`111 passed in 1.35s`** (`[OPTIONAL-MISSING]` notice for `go`/`rust`/`scala`), `.practice/` cleaned.
- **Incident Arena & Shell Checks:** `python3 incidents/arena.py verify inc-03-kafka-poison-dlq --target reference_fix` (`4/4` `[PASS]`); `bash -n cloud-labs/tools/teardown_lab.sh cloud-labs/lab-05-ephemeral-burst/dataproc/submit_batch.sh` (exit `0`).
- **Offline / Purity / Emoji / Workspace Hygiene:** `0` external URLs, `0` `react`/network calls in `src/engines/`/`src/state/`, `0` Unicode emojis across all code and docs, `0` leftover `.practice/` or `work/` dirs.

---

## Beelzebub v3 & Phase 6 Remediation Milestone (2026-11-24T10:45 +08:00)

Implemented all 3 Beelzebub v3 waves and completed full **Phase 6 Remediation (`6A`–`6D`) + Step 2 Tests/CI + Step 3 Docs** resolving every `[P0]`, `[P1]`, and actionable `[P2]` finding from Round 1's 4-perspective audit:

1. **Tier-2 Optional Live GCP Cloud Labs (`cloud-labs/`) & Hardened FinOps/Security (`6A`):**
   - Built `cloud-labs/` (`bootstrap/` `$10/mo` GDP `EXCLUDE_ALL_CREDITS` budget, zero-soft-delete GCS, AR `ANY` `DELETE` policy, WIF; `lab-01-lakehouse-bq`..`lab-05-ephemeral-burst`; `tools/cloud_audit.py` + `tools/teardown_lab.sh`).
   - Hardened `cloud_audit.py` (Check 01 stopped-VM attached disks, Check 07 Vertex AI REST `/featurestores` & `/featureOnlineStores`, Check 08 Cloud Run v2 `scaling` & non-US regions, Check 10/11 AR `450 MiB` & GCS `4.5 GiB` global caps + non-`STANDARD`, Check 12 `state!=DESTROYED`, location-aware dedupe) and `lab-03` `--to-tags "stable=100"` rollback + `lab-04` `thinkingBudget: 0`.
   - Fixed `exercises/iac/` (`PRACTICE_DIR` isolation, `BEELZEBUB_TARGET=practice|solutions`, strict CEL WIF & `cpu_idle` checks, GitHub Actions `env:` hardening), `incidents/arena.py` (`_resolve_python()` preferring `.venv`), `inc-07-iac-wif-drift`..`inc-10-docker-dns-split-listener` (10 total incidents, spoiler-free `PAGER_ALERT.md` / `HINTS.md`), and `capstones/tools/` (`setup_team_sim.py` `-m` merge & lowercase hook, `git_audit.py` annotated tags / `working-tree-clean` / `main`-reachable reverts / unquoted secrets, `verify_capstone.py` `.venv` fallback + `cap-07` static-key/IAM/`USER`/HPA/ingress checks).

2. **Pure Engines, Browser WASM SQLite & Polyglot Exercise Packs (`6B`):**
   - Installed `sql.js@1.17.0` (`public/sql-wasm.wasm` `688,280 B`) + `src/utils/browserSqlRunner.ts` (Vite `BASE_URL` + Node `import.meta.url`, quote-aware DDL guard) and fixed `sqlCrucibleEngine.ts` `sql-retention-cohort` (`cohort_sizes` CTE, `e.event_ts >= c.signup_ts`) + `MATERIALIZED` CTE support.
   - Overhauled `formulaEngine.ts` (mass-conserving Spark salting, exact Erlang-C Little's Law `L = lambda * W`, K8s `hpaBlocked` + limit-defaulting, Qwen/Llama `queryHeads`, continuous sharding RTO), `mlopsEngine.ts` (`evaluateAbExperiment` continuous MDE + `cupedStatisticallySignificant`, dynamically scaled `evaluateDriftAndBurnRate`, explicit-syntax `evaluateRagPipelineSandbox`), `gcpEngine.ts` (strict WIF CEL parser rejecting `||`/`!=`/`.matches`), `interviewEngine.ts` (`ROLE_TRACKS` 1:1 synced + `inc-07..10` + capped recommendations), and `progressStore.ts` (`validateCloudAuditJson` consistency + prototype-key guards).
   - Built `exercises/genai/` (12 katas), `exercises/data-platform/` (9 katas), `exercises/sql-de/polars_duckdb/`, runnable DuckDB `dbt_mini_project/`, mock `pyspark_katas.py`, and fixed compiled overlay practice targets in `exercises/kata.py` + `Makefile`.

3. **Curriculum Depth, Code Splitting, Crucible UI & A11y (`6C` & `6D`):**
   - Expanded curriculum to **8 Acts / 52 Chapters** (`+ ch-1-8, ch-4-7, ch-5-7, ch-7-6`), **260 quiz questions** (`65/65/65/65`), **52 Chaos Drills**, **164 Flashcards**, and accurate technical/API details (`engine="streaming"`, `zipmap=False`, ZeRO-1/2/3 math, `pass^k`, `CASE WHEN` TTL); synced slim `src/curriculum/actIndex.ts` and `vite.config.ts` `manualChunks` (`120.51 kB` entry chunk).
   - Upgraded `App.tsx`, `RoadmapView.tsx`, `ChapterReader.tsx`, `CapstoneHub.tsx`, `InterviewCrucibleModal.tsx`, `VisualDiagrams.tsx` (lazy `GitCloudLab`), `DataEngineeringLab.tsx`, `MlOpsGenAiLab.tsx` (6 tabs), `GitCloudLab.tsx` (3 tabs + `$10/mo` mode), `RustGoLab.tsx` (3 tabs), `ScalaSparkLab.tsx` (3 tabs), and `theme.css` (capture-phase `Escape`, self-disabling focus-trap recovery, `<h1>-><h2>-><h3>`, `.table-scroll` across all tables, WAI-ARIA `tablist`/`tabpanel` + `aria-pressed`, `--*-text` tokens, reduced-motion `<animateMotion>`).

4. **Tests, CI & Doc Parity (Coordinator Step 2 & Step 3):**
   - Expanded `src/__tests__/` (`curriculumIntegrity.test.ts` `actIndex.ts` + `ROLE_TRACKS` + pure-engine gates, plus regression assertions across `formulaEngine.test.ts`, `assessmentAndCrucible.test.ts`, `mlopsEngine.test.ts`, `gitAndGcpEngines.test.ts`, `progressStore.test.ts`).
   - Hardened `.github/workflows/ci.yml` (`uv sync --frozen`, offline/purity check, zero-dep `verify-go-rust`) and synced all 7 Markdown governance/product docs.

### Post-Phase-6 Verification Evidence (2026-11-24T10:42 +08:00)
- **`npm run typecheck` (`tsc --noEmit`):** Exit `0` (`0` errors).
- **`npm test` (`vitest run`):** **`9/9` test files, `82/82` tests passed** in `877ms`.
- **`npm run build` (`tsc --noEmit && vite build`):** **`77 modules transformed`**, built in `1.07s` -> `dist/assets/index-CteH3zs5.js` (**`120.51 kB`**, gzip `33.96 kB`), `dist/sql-wasm.wasm` (**`688,280 B`**).
- **`exercises/python/.venv/bin/pytest -q ...` (all 9 Python suites):** **`215 passed in 7.83s`**.
- **Day-1 Quickstart Smoke Test:** `exercises/kata.py reset all && exercises/kata.py test all --target solutions` -> all 10 pack targets reset cleanly, **`111 passed in 0.39s`** across Python-runnable packs (`go`/`rust`/`scala` reported `[OPTIONAL-MISSING]` on WSL host), `.practice/` cleaned afterward.
- **Incident Arena Smoke Test:** `python3 incidents/arena.py verify inc-03-kafka-poison-dlq --target reference_fix` -> exit `0` (`4/4` `[PASS]`).
- **Offline / Purity / Emoji / Workspace Hygiene:** `0` external URLs, `0` `react` imports or network APIs in `src/engines/` or `src/state/`, `0` Unicode emojis across all code/exercise/incident/cloud-lab/capstone directories, `0` leftover `.practice/` or `work/` folders.

---

## Earlier Milestones (Preserved History)

## All-4-Phases Employment Crucible Milestone (2026-11-24T02:55 +08:00)

Upgraded Beelzebub v2 from an interactive textbook into an offline **Employment Crucible** across curriculum, assessments, coding/SQL/DSA/IaC katas, capstones, noisy incident labs, and interactive UI labs:

1. **Phase 1 — Credibility, Technical Fixes & Anti-Bias Assessment Hardening:**
   - **Curriculum Fixes (`src/curriculum/acts/act0.ts`..`act7.ts`):** Fixed Linux cgroup v2 (`anon + file + kernel`), PostgreSQL MVCC `snap.xip[]`/`xmax` visibility, SQL CTE/Window Function comparisons (`ch-0-3`), Polars `engine="streaming"`, atomic SCD-2 backfill dedup + Arrow `ns` trap, Redis Lua `EVAL` single-flight lock, consistent `confluent_kafka` consumer + `parse_float=Decimal`, Beam `TimestampedValue` element wrapping, modern PySpark/Scala DataFrames (`ch-2-5`), Go `errgroup.SetLimit` + `net/http`/timeouts/`pprof`, Rust `std::thread::scope` + PyO3 `py.detach`, ONNX `zipmap: False`, DuckDB `ASOF LEFT JOIN` TTL via `CASE WHEN`, MLflow `register_model`, tree-leaf `2^d` math, `sigmoid` vs `isotonic` cutoff, valid K8s Deployment (`spec.selector`, `template.metadata.labels`, `securityContext`, `lifecycle.preStop`), `ort.SessionOptions` `intra_op_num_threads = 1`, QLoRA 112 GB math + Qwen2.5 vs Llama-3 KV heads + `prepare_model_for_kbit_training`, HNSW heap+index memory, empty-`gold_ids` recall exclusion, Redis read-working-set sizing, Luhn PAN + hyphenated/hyphenless MyKad PII redaction, and removed `ch-7-5` duplicate Git revert in favor of Staff System Design Primitives (token bucket, outbox/Saga, L4/L7, OTel SLO burn-rate).
   - **Formula & Quiz Anti-Bias (`src/engines/formulaEngine.ts`, `src/engines/assessmentEngine.ts`, `src/__tests__/curriculumIntegrity.test.ts`):** Removed impossible `Math.min` clamping in `calcStorageIoScan` and added `executionMode: 'streaming' | 'eager'` (matching Chaos Drill `de-duckdb-polars-oom-collect`); rebuilt all **240 quiz questions** (`48` chapters x `5` Qs, `>= 2` `codeSnippet`s/chapter, CI-enforced `15-35%` per-letter distribution & `<= 38%` strictly-longest rate); rebuilt/expanded **45 Chaos Drills** (`33 -> 45`, balanced `a/b/c/d` answers, `diagnosticKeywords` on all 45) + **152 atomic Flashcards** (`120 -> 152`).
   - **Assessment Friction & Strict Grading UI (`src/components/ChapterReader.tsx`, `src/labs/ChaosDrillsLab.tsx`, `src/components/CapstoneHub.tsx`, `src/state/progressStore.ts`, `src/App.tsx`, `src/styles/theme.css`):** Deterministic per-attempt option shuffling (`deterministicShuffleOptions`), anti-leakage quiz feedback on failed attempts, Chaos Drills Step 1 active root-cause hypothesis gate + wrong-option lockout, strict `validateCapstoneGradeJson(raw, expectedCapstone)` rejecting mismatched criteria/sums or `< passingScore (80)` claims, AWS/Azure/Snowflake/Databricks crosswalk rendering, `Frugal Lab` / `Enterprise` profile toggle, and `[P1]` mobile Focus Mode drawer fix.

2. **Phase 2 — Failing-Starter Polyglot Katas, Offline SQL Crucible, DSA & IaC (`exercises/`):**
   - **Python (`exercises/python/`):** Fixed `retry_with_deadline` jitter/exception filtering/deadline guard + split `starter/katas.py` (`NotImplementedError`) & `solutions/katas.py` (**12 production katas**, `21/21` pytest).
   - **SQL & DE Crucible (`exercises/sql-de/`):** Seeded deterministic SQLite 3.53.1 DB (`seed_db.py`) + **25 runnable SQL katas** (`starter/queries.py` vs `solutions/queries.py` + `EXPLAIN QUERY PLAN` index seek test, `27/27` pytest) + offline `dbt_mini_project/` + `pyspark_katas.py`.
   - **DE & Systems DSA (`exercises/dsa/`):** **20 katas** across `starter/problems.py` & `solutions/problems.py` (`21/21` pytest).
   - **IaC (`exercises/iac/`) & Polyglot Upgrades (`exercises/go/`, `exercises/rust/`, `exercises/scala/`, `exercises/Makefile`):** Terraform/OpenTofu HCL + WIF + GitHub CI policy verifier (`6/6` pytest); bounded backpressure + `http_server.go` + table-driven/benchmark `pool_test.go`; zero-copy `std::thread::scope` + `Result` panic propagation + `traits_and_async.rs`; Scala `Either` `for`-comprehension + `saltedWindowReduce`.

3. **Phase 3 — 6 New Tier-1 Chapters, Capstone Hardening & In-App SQL/Design Crucible:**
   - **6 New Chapters (`42 -> 48`):** `ch-0-6` (Testing, HTTP/REST/Auth & Linux Live Diagnostics), `ch-1-7` (Production `dbt`, Debezium CDC, Schema Registry & Governance), `ch-2-7` (Dedicated Git Part II Team Collaboration), `ch-4-6` (Online A/B Testing, Power, SRM, CUPED, SHAP & Governance), `ch-5-6` (Terraform/OpenTofu IaC, CI/CD & K8s Platform Core), `ch-6-6` (Doc Chunking, SFT/DPO/GRPO, Durable Agents & OWASP LLM).
   - **In-App Crucible & Active Recall (`src/engines/sqlCrucibleEngine.ts`, `src/labs/DataEngineeringLab.tsx`, `src/labs/RefreshCallbackLab.tsx`, `src/components/VisualDiagrams.tsx`):** Tab 5 (`SQL & Design Crucible`: **8 SQL challenges** with comment stripping + **5 Staff System-Design Pushback scenarios**), active-recall typing box before flashcard flip, and `Streaming` vs `Eager` OOM toggle on `StorageIoScanVisualizer`.
   - **Capstones & Tools (`capstones/`):** Removed `cap-02/SPEC.md` bug spoilers, fixed `cap-02`/`cap-07` `GITHUB_MODE.md`, unified `passingScore: 80` across all 8 `GRADING_RUBRIC.json`, added local `docker-compose.yml` tracks (`cap-05`, `cap-06`), bundled dirty starter datasets (`capstones/datasets/cap-00,01,02,04,06`), hardened `git_audit.py` (rejects empty reverts, `--min-conventional-rate 0.80`, DB URI/password/JWT/`.envrc` secret detection, `audit_digest`), and created stdlib `capstones/tools/verify_capstone.py` (`15/15` pytest).

4. **Phase 4 — 6 Broken-Repo Noisy Incident Labs (`incidents/`):**
   - `inc-01-oom-exit137`, `inc-02-sql-seqscan-scd2`, `inc-03-kafka-poison-dlq`, `inc-04-pit-leakage-ttl`, `inc-05-rag-injection-mrl`, `inc-06-k8s-rolling-502` — each with `INCIDENT_BRIEF.md`, 248-line noisy `artifacts/app.log` + telemetry/dumps, `broken_service/`, `reference_fix/`, and `verify.py` (`25/25` pytest).

### Post-Edit Verification (2026-11-24T02:52 +08:00)
- **`npm run typecheck` (`tsc --noEmit`):** Exit `0` (`0` errors).
- **`npm test` (`vitest run`):** **`9/9` test files, `64/64` tests passed** in `827ms` (includes new `assessmentAndCrucible.test.ts` + anti-bias CI gates in `curriculumIntegrity.test.ts` + new `progressStore` & `formulaEngine` tests).
- **`npm run build` (`tsc --noEmit && vite build`):** **`69 modules transformed`**, built in `970ms` (`dist/index.html` `0.85 kB`, `dist/assets/index-D9H5z9Y6.css` `40.10 kB`, `dist/assets/index-BcVOPwg-.js` `1,747.24 kB`).
- **`exercises/python/.venv/bin/pytest -q exercises/python exercises/sql-de exercises/dsa exercises/iac capstones/tools/test_capstone_tools.py incidents/test_incidents.py`:** **`115 passed in 1.94s`** (`python: 21`, `sql-de: 27`, `dsa: 21`, `iac: 6`, `capstones: 15`, `incidents: 25`).
- **Offline & Pure-Engine Audits:** `0` non-w3 URLs in `index.html`, `0` runtime `fetch()` or external `<script>`/`<link>` in app code, `0` `react` imports in `src/engines/` or `src/state/`, `0` emojis across modified/created files. (Note: `go`, `rustc`/`cargo`, `sbt`, and `terraform` are not installed in this WSL container, so Go/Rust/Scala/HCL packs are verified statically/structurally where runtime compilers are absent.)

---

## Completed Beelzebub v2 Inventory

- **Dual-Mode Browser App (`src/`):**
  - `src/App.tsx` + `src/styles/theme.css`: Academy Roadmap (default) & Free Sandbox (`1`–`7`), **Focus Mode** (`Hide/Show Sidebar`), non-sticky single-row topbar, collapsed `Jump to Unit (0-7)` sidebar drawer, quiet status counters filtered against registered Acts/Capstones, `Escape`-anywhere modal dismissal, deferred `URL.revokeObjectURL`.
  - **Curriculum (`src/curriculum/`):** **8 Acts / Units (`act0.ts`..`act7.ts`)**, **42 Chapters** (including Data Engineering, Polyglot Storage Selection `ch-1-6`, Sharding/Consistent Hashing/Quorums/WAL PITR `ch-2-6`, Rust/Go Systems, Production ML, Kubernetes/GKE `ch-5-3`, GenAI/RAG/Evals, System Analysis Back-of-the-Envelope Math & Security/IAM `ch-7-1`..`ch-7-5`), and **8 Capstones (`CAPSTONE_0`..`CAPSTONE_7`)**.
  - **Visuals & UX (`src/components/`):**
    - `RoadmapView.tsx`: **Duolingo-inspired winding S-curve Unit Path** (`Path View` / `Compact Grid`), collapsible Track Filter drawer, Unit Guidebooks, floating `START`/`RESUME` beacon, inline chapter/capstone preview regions, Capstone Trophy nodes.
    - `ChapterReader.tsx`: **Calm 4-Step Study Stepper** (`1. Story & Concepts`, `2. Visuals & Labs`, `3. Code & Internals`, `4. Quiz & Unlock` + `Full Scroll` toggle), shared `getQuizPassThreshold` gate, flashcard unlock banner.
    - `ArchNodeGraphics.tsx`: **10 pure-SVG offline architectural silhouettes + emblems** (`database`, `cache`, `cloud-storage`, `cdn-region`, `stream`, `container`, `shield`, `ai-chip`, `git-pipeline`, `client`) + `inferArchNodeKind()`.
    - `VisualDiagrams.tsx`: 3-layer zero-clip animated flow renderer with outer-gutter multi-row routing & top-layer clamped edge labels + **9 interactive Formula Visualizers** (incl. `ShardingReplicationVisualizer`).
    - `CapstoneHub.tsx`: Offline simulator + `git_audit.py` command workbench (`capstones/tools/`) + prompt kits + validated `GRADE_REPORT.json` import.
  - **Engines (`src/engines/`):** `deSimulator.ts`, `mlopsEngine.ts`, `systemsEngine.ts`, `sparkEngine.ts`, `gitEngine.ts`, `gcpEngine.ts`, `formulaEngine.ts`, `inlineMarkdown.ts` (pure O(n) inline `code`/`**bold**` tokenizer).
  - **Labs (`src/labs/`):** 7 interactive tracks (`DataEngineeringLab`, `MlOpsGenAiLab`, `RustGoLab`, `ScalaSparkLab`, `ChaosDrillsLab`, `RefreshCallbackLab`, `GitCloudLab` with dynamic stacked-tag DAG layout & 11 semantic GCP service shapes).
  - **Content Pools (`src/data/`):** **33** Chaos Drills + **120** progressively unlocked SM-2 Flashcards.
  - **Offline Capstone Packs (`capstones/`):** `cap-00/`..`cap-07/` docs & rubrics (`100` pts each) + Python 3.12 stdlib `capstones/tools/setup_team_sim.py` (pre-flight directory check, local `core.hooksPath = hooks`, executable `pre-receive` hook blocking direct `main` pushes) and `capstones/tools/git_audit.py` (NUL `-z` path scanning, `Revert "..."` conventional handling, reachable history blob/secret scanning, `--strict-exit`).
  - **Impeccable Product & Live Setup (`/impeccable init`):** `PRODUCT.md` (`<!-- impeccable:product-schema 1 -->`, `web`), `.impeccable/config.json` (`buildPath: "code"`), and `.impeccable/live/config.json` (`index.html`, `cspChecked: true`).
  - **Wave 1 UI Deslopify (`distill` + `audit` + `layout` across `App.tsx`, `RoadmapView.tsx`, `ChapterReader.tsx`, `VisualDiagrams.tsx`, `theme.css`):** Removed duplicate chrome/counters & redundant Roadmap topbar, collapsed `<=1024px` sidebar into a sticky `52px` top drawer, unboxed S-curve units & `74ch` monograph sections, flattened 5 `135deg` washes, fixed WCAG AA `.unit-kicker`/`.duo-caption-num` contrast, added unified `:focus-visible` + modal focus trap + WAI-ARIA `tablist`/`tabpanel` + `Escape` popover dismissal, and gated SMIL `<animateMotion>` behind `isPlaying && !prefersReducedMotion`.
  - **Wave 2 UI Deslopify (`quieter` + `polish` + 5 Live-Review Catches across `UiIcons.tsx`, `App.tsx`, `RoadmapView.tsx`, `ChapterReader.tsx`, `ArchNodeGraphics.tsx`, `VisualDiagrams.tsx`, `CapstoneHub.tsx`, `GitCloudLab.tsx`, `theme.css`):** Added cohesive `UiIcons.tsx` SVG set and replaced bracketed ASCII tags/arrows in Academy views; restricted `.kbd-chip` to real shortcuts (`1`–`7`, `Esc`); dropped `Offline · ` sidebar footer wrap (`1`-line status), hid duplicate `.desktop-backup-btn` and sized `.sidebar.mobile-open` snugly at `<=1024px`; fixed doubled `Step N:` `.step-dot` prefixes; used `·` and singular/plural counts in S-curve popovers; converted `.pain-first-cost` to a top hairline divider; elevated Monograph prose (`15px`/`1.72`, `18px` `h3`, `text-wrap: balance`/`pretty`); muted inactive SVG flow nodes (`#121722`/`#334155`) with dynamic legend (`visibleLegendKinds`); removed BigQuery static shimmer & `.svg-node-pulse`; enforced `limitMb >= requestMb` slider sync in `K8sPodSizingVisualizer`; raised `.nav-meta-tag` & S-curve micro-text contrast/sizing.
  - **Wave 2.1 UI Polish & P1/P2 Hotfixes (`inlineMarkdown.ts`, `InlineText.tsx`, `inlineMarkdown.test.ts`, `App.tsx`, `VisualDiagrams.tsx`, `ChapterReader.tsx`, `CapstoneHub.tsx`, `DataEngineeringLab.tsx`, `MlOpsGenAiLab.tsx`, `GitCloudLab.tsx`, `theme.css`):** Scoped `.formula-svg-box > svg` (fixed `96–182px` formula badge icon blow-up); removed inactive SVG `<g>` `opacity={0.76}` & lifted inactive label fills (`6.79:1–12.07:1` WCAG AA) + raised flow label sizes (`>=10.5px`); added pure React `<InlineText />` (`code` + `strong`) across Chapter prose/quizzes and Capstone summaries/criteria/rubric descriptions; expanded `LEGEND_KINDS` to all `10/10` `ArchNodeKind` shapes; added single `.topbar-minimal` Capstone breadcrumb + unboxed `.capstone-hub-header`, typed `ok`/`warn` toast with `aria-live`, and `.table-scroll` wrappers (`0px` overflow at `390px`); fixed `390x844` `72x72` `.duo-node-btn` (`flex-shrink: 0`), `52px` `.mobile-nav-bar`, drawer focus move/trap/`Escape` restore, `<h1> -> <h2>` Chapter/Capstone heading outline, `64ch` reading measure (`overflow: 0` & `0` detector findings on Ch `0.1` Step 1), zero `border-left` dividers across `theme.css`, stripped leading `\d+\.` in `.step-dot` `aria-label`, and replaced Free Sandbox `[Done]`/`[SAFE]`/`[WATCH]`/`[BURN ALERT]`/`[ORPHANED...]` ASCII tags.

---

## Wave 2.1 Verification & Final Critique (2026-11-24T01:16 +08:00, Task `task-672`)

- **`npm run typecheck`:** Exit `0` (`0` errors).
- **`npm test`:** `Test Files: 8 passed (8)` (incl. `inlineMarkdown.test.ts`), `Tests: 57 passed (57)` in `773ms`.
- **`npm run build`:** `67 modules transformed`, `built in 880ms` (`dist/assets/index-C95gM48g.css` `38.68 kB`, `dist/assets/index-C5lnJEXa.js` `1,313.66 kB`).
- **`exercises/python/.venv/bin/pytest -q exercises/python capstones/tools/test_capstone_tools.py`:** `13 passed in 0.68s`.
- **Detector & Multi-Viewport Browser Evidence (Assessment B):**
  - Static source (`9` files): Exit `0`, **`0` primary / `0` advisory**.
  - Landing URL (`1280x800`, `768x900`, `390x844`): Exit `0`, **`0` primary / `1` advisory** (`em-dash-overuse` on `body`).
  - Interior CDP (`1280x800`): Ch `0.1` Step 1 (`0` primary / `0` advisory), Ch `6.1` Step 2 KV-Cache (`0` primary / `0` advisory), `CapstoneHub` (`0` primary / `2` advisories), Ch `5.3` Step 2 (`0` `text-occlusion`, `12x12` badge SVGs, `10/10` legend coverage, `2` downscaled SVG `tiny-text` notes on `Limit`/`HPA`).
  - Mobile `390x844` & Offline Audit: `72x72` S-curve nodes, `52px` mobile bar, drawer focus trap + `Escape` restore, `CapstoneHub` `390/390` (`0px` overflow), `0` console errors, `60/60` (`100%`) requests strictly to `http://127.0.0.1:5173`.
- **Final Post-Wave-2.1 Dual-Agent Critique ([`.impeccable/critique/2026-11-23T17-16-55Z__src-app-tsx.md`](../.impeccable/critique/2026-11-23T17-16-55Z__src-app-tsx.md)):** **`31/40` (`Good`, trend `23 -> 29 -> 31/40`, `+8` overall; `P0: 2 -> 0 -> 0`, `P1: 2 -> 3 -> 1`)**.
  - **Optional Post-Commit Backlog (`1` P1, `3` P2, `1` P3):** (1) `[P1]` scope `.app-shell.focus-mode .sidebar:not(.mobile-open)` so narrowing `<=1024px` while `Focus Mode` is active still lets the mobile drawer open; (2) `[P2]` wrap `CapstoneHub` `row.label` & `githubModeSteps`, `RoadmapView` popover headline, `VisualSpecRenderer` subtitle, and 2 lab JSX strings with `<InlineText>`/`<code>` + add `overflow-wrap: anywhere` on `.pain-first-heading` (`+6px` Ch `0.1` `390px` wrap); (3) `[P2]` add landing `<h1>` on non-focus Roadmap, `role="tab"`/`aria-selected` across remaining Sandbox labs, and `>=5000ms` / persistent warn alerts; (4) `[P2]` bump `K8sPodSizingVisualizer` `Limit`/`HPA`/`P1..P3` & `GitCloudLab` SVG label sizes + orphaned node contrast; (5) `[P3]` phone `CapstoneHub` collapsible rail & `44px` coarse pills.

---

## Wave 2 Verification & Post-Wave-2 Critique (2026-11-24T00:48 +08:00, Task `task-470`)

- **`npm run typecheck`:** Exit `0` (`0` errors).
- **`npm test`:** `Test Files: 7 passed (7)`, `Tests: 52 passed (52)` in `751ms`.
- **`npm run build`:** `65 modules transformed`, `built in 881ms` (`dist/assets/index-C4N2lYAE.css` `37.46 kB`, `dist/assets/index-oFNf5yHR.js` `1,309.31 kB`).
- **`exercises/python/.venv/bin/pytest -q exercises/python capstones/tools/test_capstone_tools.py`:** `13 passed in 0.61s`.
- **`impeccable detect --json` (`http://127.0.0.1:5173` at `1280x800`, `768x900`, `390x844`):** Exit `0`, **`0` primary / `1` advisory** (`em-dash-overuse` on `body` from curriculum chapter titles) — down from `132` primary / `51` advisory (`183` total) pre-Wave-1.
- **100% Offline CDP Audit:** `48/48` network requests strictly to `http://127.0.0.1:5173`, `0` console errors/warnings, `0` uncaught exceptions, `0` external hosts.
- **Post-Wave-2 Dual-Agent Critique ([`.impeccable/critique/2026-11-23T16-47-51Z__src-app-tsx.md`](../.impeccable/critique/2026-11-23T16-47-51Z__src-app-tsx.md)):** **`29/40` (`Good`, `+6` vs. `23/40` pre-Wave-1 baseline; `P0: 2 -> 0`, `P1: 2 -> 3`)**. Identified 5 prioritized follow-ups for Wave 2.1: (1) `[P1]` `.formula-svg-box > svg` so 12px `UiIcons` badges stop stretching to `96–182px` in 3 formula labs (`text-occlusion`); (2) `[P1]` drop group `opacity={0.76}` on inactive `<g>` nodes (`3.90:1` sublabel contrast) and raise SVG micro-text; (3) `[P1]` `flex-shrink: 0` on `.duo-node-btn`, keep `.mobile-nav-bar` locked to `52px`, `minmax(0, 1fr)` + table scroll wrapper in `CapstoneHub` (`+11px` overflow at `390x844`), and drawer focus management; (4) `[P2]` inline Markdown renderer + typed `CapstoneHub` toast + lab `[Done]`/`[SAFE]` sweep; (5) `[P2]` `CapstoneHub` unboxed header, `h2` outline, `border-left` cleanup, and full 10-shape legend.

---

## Wave 1 Verification (2026-11-24T00:10 +08:00, Task `task-260`)

- **`npm run typecheck`:** Exit `0` (`0` errors).
- **`npm test`:** `Test Files: 7 passed (7)`, `Tests: 52 passed (52)` in `714ms`.
- **`npm run build`:** `64 modules transformed`, `built in 966ms` (`dist/assets/index-DvmBRF8X.css` `37.35 kB`, `dist/assets/index-DC0LbmTx.js` `1,304.57 kB`).
- **`impeccable detect --json` (`http://127.0.0.1:5173` at `1280x800` & `768x900`):** `0` `low-contrast`, `0` `dark-glow`, `0` `side-tab`, `0` `tiny-text` (remaining `178` items are Wave 2 `undersized-ui-text`/`tight-leading` + intentional `hard-offset-shadow`/`em-dash-overuse`).
- **Headless Chromium CDP QA (`1280x800` & `768x900`):** Verified `overflowPx: 0`, `mobileNavVisible: true`, `unit0NodeTop: 449.25` above the fold, working drawer toggle, `:focus-visible` outline (`rgb(249, 115, 22) solid 2px`), `animateMotionCount: 0` when paused, and `stepDotHeight: 36` (`aria-current="step"`).

---

## Verified Baseline (2026-11-23T22:55 +08:00, Task `task-1020`)

All checks executed natively in WSL2 Ubuntu (`~/projects/project-beelzebub-vc`) AFTER all final code and test edits:

1. **Python & Capstone Tooling (`exercises/python/.venv/bin/pytest -q exercises/python capstones/tools/test_capstone_tools.py`):**
   - **`13 passed in 0.55s`** (covers original `exercises/python` kata tests + `setup_team_sim.py` hooks/partial-init protection + `git_audit.py` historical deleted-secret detection, `-z` paths, tags, reverts, and `--strict-exit`).
2. **TypeScript (`npm run typecheck` -> `tsc --noEmit`):**
   - **Exit `0` (`0` errors, `strict: true`, `isolatedModules: true`).**
3. **Vitest Suite (`npm test` -> `vitest run`):**
   - **`Test Files: 7 passed (7)`**, **`Tests: 52 passed (52)`** in **`752ms`** (`deSimulator`, `progressStore`, `formulaEngine`, `mlopsEngine`, `gitAndGcpEngines`, `systemsAndSpark`, `curriculumIntegrity`).
4. **Production Build (`npm run build` -> `tsc --noEmit && vite build`):**
   - **`64 modules transformed`**, **`built in 921ms`** -> emitted `dist/index.html` (`0.85 kB`), `dist/assets/index-CivKdFnn.css` (`34.78 kB`), `dist/assets/index-BvTQnHzI.js` (`1,300.76 kB`).
   - *(Non-blocking note: single JS bundle exceeds Vite's default 500 kB chunk warning — good candidate for future lazy/manualChunk splitting once working in the dedicated Beelzebub project.)*
5. **Browser Preview Visual QA (`1280x800` & `768x900`):**
   - Verified Duolingo S-curve Roadmap landing (`8` Units, `50` nodes), Chapter 2.6 Step 2 in Focus Mode (3D database cylinders, cloud storage bucket, security shield crest, routed `PITR replay drill` arc), and Free Sandbox -> Git, GCP & K8s -> 11-service GCP Blueprint with `0` horizontal overflow (`overflowPx: 0`) and `0` error-boundary failures. All preview tabs and Vite dev daemons closed cleanly.
6. **Independent Read-Only Frontier Audit (`antigravity_antigravity_4`, Neon High):**
   - Audited state persistence, SVG geometry, interactive lab state, A11y semantics, curriculum metadata, and capstone tooling; caught 24 real edge cases across `progressStore.ts`, `App.tsx`, `ChapterReader.tsx`, `RoadmapView.tsx`, `ArchNodeGraphics.tsx`, `VisualDiagrams.tsx`, `GitCloudLab.tsx`, `CapstoneHub.tsx`, `act0/1/4/5/6.ts`, `setup_team_sim.py`, and `git_audit.py` — **100% resolved and regression-tested** in this state.

---

## Next Steps for Jeremie & Dedicated Beelzebub Workspace
1. Review `git status` and create your manual commit on `main` (e.g., Beelzebub v3).
2. Open `\\wsl.localhost\Ubuntu\home\user\projects\project-beelzebub-vc` as its own dedicated T3 Code project using `AGENTS/HANDOFF.md` and the ready-to-paste Handoff Prompt.
