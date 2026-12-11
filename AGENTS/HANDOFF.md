# `project-beelzebub-vc` — Full Maintainer & Cold-Start Handoff Guide (v3.1)

Welcome, future Jasmin (Gemini) or Ezra (Claude)! This document is the self-contained handoff brief for continuing development of **Beelzebub v3.1** (`beelzebub-sandbox`) inside `\\wsl.localhost\Ubuntu\home\user\projects\project-beelzebub-vc`.

Always follow the Mandatory Session Boot Read Order in [`AGENTS.md`](../AGENTS.md) (`AGENTS/PROJECT_CONTEXT.md` -> `AGENTS/STATE.md` -> `AGENTS/HANDOFF.md` -> newest log in `AGENTS/AGENTS_LOGS/`) and append a new immutable session log under `AGENTS/AGENTS_LOGS/` whenever completing a milestone.

---

## 1. Where Things Stand Right Now (v3.1)

**Beelzebub v3.1** delivers a **Tier-1 100%-offline Engineering Academy, Browser WASM SQL/Design Crucible, Noisy Incident Arena & Capstone Studio** paired with **optional Tier-2A `$10/mo` GDP CLI GCP Cloud Labs (`cloud-labs/`)** and **optional Tier-2B Google Colab GPU Burst Labs (`colab-labs/`, `200 CUs/mo` via Google AI Pro at `$0` extra GCP billing)**:

| Layer | Current Verified Inventory | Key Paths |
| --- | --- | --- |
| **App Shell, Bundle Split & State** | Code-split Vite bundle (`100` modules, `142.67 kB` entry chunk, `120.44 kB` `app-core` incl. `useTablistKeyboardNav.ts`, `ColabGpuTip.tsx` & `colabLabsIndex.ts`, `152.31 kB` `ChapterReader` with `0` static `sandbox-labs-cloud` or `sandbox-labs-mlops` imports, `174.28 kB` `sandbox-labs-cloud` incl. `privacyEngine.ts`, `203.44 kB` CSS, `0` warnings >500 kB), Dual Workspace (`Academy Roadmap` + `Free Sandbox` `1`–`7`, `22` registered lab activities), WAI-ARIA 1.2 keyboard tablists (`useTablistKeyboardNav.ts`), Focus Mode, adjustable reading width and full-width diagrams, collapsible `<AiStudioTip />` (11 views) + `<ColabGpuTip />` (4 views), Role Fast-Track & `$10/mo` GDP persistence (`v1 -> v2` migration, `validateCapstoneGradeJson`, `validateCloudAuditJson`), accessible focus-trapped modals & capture-phase `Escape` | `vite.config.ts`, `src/App.tsx`, `src/hooks/useTablistKeyboardNav.ts`, `src/styles/theme.css`, `src/state/progressStore.ts` |
| **Curriculum & Lazy Index** | **8 Acts (`act0`..`act7`), 54 Chapters (`54/54` Intuition First + Step 1 Visual Anchors, `115` total visuals incl. `29` structural diagrams, `22` inline lab instances across five sandbox families, and `53` edge-coherent `animated-flow` diagrams; incl. `ch-1-9` Crypto-Shredding/Residency & `ch-7-7` Global/SEA Privacy Laws), 270 balanced quiz questions, 8 Capstones**, lazy `loadActModule` via slim zero-static-import `actIndex.ts` (`1:1` parity incl. `relatedLabTab`) + pure `colabLabsIndex.ts` mapping 5 Tier-2B Colab labs across 11 Acts 4–6 chapters, `cap-04`..`cap-07`, and all 6 MLOps tabs | `src/curriculum/actIndex.ts`, `src/curriculum/colabLabsIndex.ts`, `src/curriculum/registry.ts`, `src/curriculum/acts/*.ts`, `src/curriculum/extras/*.ts` |
| **Roadmap, Reader, Glossary & Visuals** | Collapsible unit path and grid with a career selector scoping the next lesson (`full-staff` 54, `data-engineer` 37, `mlops` 38, `applied-genai` 25, `platform-sre` 31), 4-Step Reader + **136-term offline glossary** with inline dotted-underline popovers + `.venv` Practice Bridge (`arena.py` & `kata.py`), **15m auto-timed Diagnostic Exam** & **30m locked Mixed Interview Sprint**, 10 SVG silhouettes + **29 structural diagrams** (5 primitives) + **9 Formula Visualizers & 58 Step 3 Internals formulas** via pure offline Math AST + Live Equation Ribbon, and collapsible `<ColabGpuTip />` GPU burst cards | `src/components/{RoadmapView,ChapterReader,GlossaryContext,InlineText,AiStudioTip,ColabGpuTip,InterviewCrucibleModal,ArchNodeGraphics,VisualDiagrams,StructuralDiagrams,MathExpression}.tsx` |
| **Pure Engines & WASM SQLite** | **19 pure Node-safe TS modules** (`0` `react` imports): Erlang-C Little's Law, mass-conserving Spark salting, Qwen/Llama GQA KV-cache, Colab L4 (`22.5 GB`) & A100 (`40/80 GB`) VRAM targets + `estimateColabCuBudget` (`200 CU/mo` pool across 6 GPU/TPU tiers), K8s `hpaBlocked`, scaled SLO burn-rate, CUPED/SRM, strict WIF CEL parser, **`privacyEngine.ts`** (7 jurisdictions incl. ID UU PDP + PP 33/2026 [eff. Jan 16, 2027], MY PDPA 2024, EU GDPR, SG PDPA, US CCPA/CPRA, HIPAA, EU AI Act; cross-border residency; 72h breach triage; DSAR crypto-shredding; SEA PII scrubber), pure **Math AST parser/substitutor**, **136-term glossary engine**, **5 structural diagram layout engines**, 8 SQL + 5 Design Pushback scenarios + bundled `sql.js` (`688,280 B` WASM via `BASE_URL`) | `src/engines/*.ts`, `src/utils/browserSqlRunner.ts`, `public/sql-wasm.wasm` |
| **Free Sandbox Labs (`1`–`7`)** | `DataEngineeringLab` (5 tabs incl. WASM SQL & Design Crucible), `MlOpsGenAiLab` (6 tabs incl. Colab L4/A100 VRAM targets, `200 CU/mo` Colab GPU estimator & `<ColabGpuTip />`), `RustGoLab` (3 tabs), `ScalaSparkLab` (3 tabs), `ChaosDrillsLab` (**56** hypothesis-gated drills), `RefreshCallbackLab` (**174** flashcards + active recall), `GitCloudLab` (4 tabs incl. `$10/mo` FinOps, Network/WIF Tracer & **Tab 4: Privacy Laws & Residency**) | `src/labs/*.tsx`, `src/data/{chaosDrills,flashcards}.ts` |
| **Exercises (`exercises/`)** | `kata.py` + `Makefile` managing **10 packs / 11 targets**: `python`, `sql-de` (25 SQLite katas, runnable DuckDB `dbt_mini_project/`, mock PySpark, `polars-duckdb`), `dsa`, `genai`, `data-platform`, `iac`, `privacy` (6 pure stdlib katas, 14 pytest tests), `go`, `rust`, `scala` | `exercises/kata.py`, `exercises/{python,sql-de,dsa,genai,data-platform,iac,privacy,go,rust,scala}/` |
| **Incidents (`incidents/`)** | **11 noisy broken-repo labs** (`inc-01`..`inc-11`, incl. `inc-11-privacy-pii-erasure-leak`) + `arena.py` (`init`, auto-`.venv` `verify`, `reset`), spoiler-free `PAGER_ALERT.md` / `HINTS.md` | `incidents/arena.py`, `incidents/inc-01..11/`, `incidents/test_incidents.py` |
| **Capstones, Cloud Labs (2A) & Colab Labs (2B)** | **8 packs (`cap-00`..`cap-07`)** + stdlib `setup_team_sim.py`, `git_audit.py`, `verify_capstone.py`; optional **Tier-2A `$10/mo` GDP `cloud-labs/`** (`bootstrap/` + `lab-01..05/` + `cloud_audit.py` incl. `asia-southeast2` + `teardown_lab.sh`); optional **Tier-2B `colab-labs/`** (`README.md`, 5 clean-output `.ipynb` notebooks `colab-01`..`colab-05`, `tools/test_colab_labs.py`, `runtime.unassign()` + VS Code disconnect guardrails) | `capstones/`, `cloud-labs/`, `colab-labs/`, `src/components/CapstoneHub.tsx` |
| **Tests & CI** | **`16/16` Vitest (`155/155` tests)** + **`11` pytest suites (`273` tests)** + `tsc --noEmit` (`0` errors) + CI offline/purity/`bash -n`/frozen-uv/`verify-go-rust` | `src/__tests__/*.test.ts`, `exercises/privacy/test_privacy_katas.py`, `colab-labs/tools/test_colab_labs.py`, `.github/workflows/ci.yml` |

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
Hey Jasmin! We're continuing Beelzebub v3.1 (`project-beelzebub-vc`) inside `\\wsl.localhost\Ubuntu\home\user\projects\project-beelzebub-vc`.

Before doing anything else:
1. Read `AGENTS/PROJECT_CONTEXT.md`, `AGENTS/STATE.md`, `AGENTS/HANDOFF.md`, and the newest log in `AGENTS/AGENTS_LOGS/`.
2. Keep every invariant intact:
   - Tier-1 100% offline forever in `src/`, `index.html`, `exercises/`, `incidents/`, and `capstones/tools/`; keep optional live GCP execution scoped to Tier-2A `cloud-labs/` + Mode C (`$10/mo` GDP budget) and optional GPU notebook bursts scoped to Tier-2B `colab-labs/` (`200 CUs/mo` AI Pro pool, `$0` extra GCP spend).
   - Pure Node-testable engines (`src/engines/`, `src/state/`) with zero `react` imports.
   - Never run `git commit`, `git tag`, or `git push` (I commit manually), and clean up any `.practice/` or `incidents/*/work/` folders after testing.
   - Keep `AGENTS/AGENTS_LOGS/` immutable and respond as Jasmin with kaomojis ONLY — zero emojis.
3. Antigravity Account Rule:
   - NEVER use Account #1 or Account #2; use only Accounts #3–#7.
4. Verified baseline:
   - `npm run typecheck` -> 0 errors
   - `npm test` -> 16/16 files, 155/155 tests passed
   - `npm run build` -> 100 modules, 142.67 kB entry chunk (`120.44 kB` `app-core`, `152.31 kB` `ChapterReader`, `174.28 kB` `sandbox-labs-cloud`, `203.44 kB` CSS) + 688,280 B `dist/sql-wasm.wasm`
   - `exercises/python/.venv/bin/pytest -q exercises/python exercises/sql-de exercises/dsa exercises/genai exercises/data-platform exercises/iac exercises/privacy capstones/tools/test_capstone_tools.py incidents/test_incidents.py cloud-labs/tools/test_cloud_audit.py colab-labs/tools/test_colab_labs.py` -> 273 passed (11 suites, incl. 11 incidents `inc-01..11`)

Confirm what you loaded and ask what milestone we want to tackle next!
```
