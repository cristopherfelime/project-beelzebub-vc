# `project-beelzebub-vc` — Full Maintainer & Cold-Start Handoff Guide (v3)

Welcome, future Jasmin (Gemini) or Ezra (Claude)! This document is the self-contained handoff brief for continuing development of **Beelzebub v3** (`beelzebub-sandbox`) inside `\\wsl.localhost\Ubuntu\home\user\projects\project-beelzebub-vc`.

Always follow the Mandatory Session Boot Read Order in [`AGENTS.md`](../AGENTS.md) (`AGENTS/PROJECT_CONTEXT.md` -> `AGENTS/STATE.md` -> `AGENTS/HANDOFF.md` -> newest log in `AGENTS/AGENTS_LOGS/`) and append a new immutable session log under `AGENTS/AGENTS_LOGS/` whenever completing a milestone.

---

## 1. Where Things Stand Right Now (v3)

**Beelzebub v3** delivers a **Tier-1 100%-offline Engineering Academy, Browser WASM SQL/Design Crucible, Noisy Incident Arena & Capstone Studio** paired with an **optional Tier-2 `$10/mo` GDP CLI GCP Cloud Lab (`cloud-labs/`)**:

| Layer | Current Verified Inventory | Key Paths |
| --- | --- | --- |
| **App Shell, Bundle Split & State** | Code-split Vite bundle (`120.48 kB` entry chunk, `77` modules, `0` warnings >500 kB, `ChapterReader` decoupled from cloud bundle), Dual Workspace (`Academy Roadmap` + `Free Sandbox` `1`–`7`), Focus Mode, Role Fast-Track & `$10/mo` GDP persistence (`v1 -> v2` migration, `validateCapstoneGradeJson`, `validateCloudAuditJson`), accessible focus-trapped modals & capture-phase `Escape` | `vite.config.ts`, `src/App.tsx`, `src/styles/theme.css`, `src/state/progressStore.ts` |
| **Curriculum & Lazy Index** | **8 Acts (`act0`..`act7`), 52 Chapters, 260 balanced quiz questions (`65/65/65/65`), 8 Capstones**, lazy `loadActModule` via slim zero-static-import `actIndex.ts` | `src/curriculum/actIndex.ts`, `src/curriculum/registry.ts`, `src/curriculum/acts/*.ts`, `src/curriculum/extras/*.ts` |
| **Roadmap, Reader & Interview Crucible** | Winding S-curve (`h1->h2->h3`), Role Fast-Track selector scoping `START`/`CONTINUE` beacon, 4-Step Reader + `.venv` Practice Bridge (`arena.py` & `kata.py`), **15m auto-timed Diagnostic Exam** & **30m locked Mixed Interview Sprint**, 10 SVG silhouettes + 9 interactive Formula Visualizers | `src/components/{RoadmapView,ChapterReader,InterviewCrucibleModal,ArchNodeGraphics,VisualDiagrams}.tsx` |
| **Pure Engines & WASM SQLite** | 11 pure Node-safe TS modules (`0` `react` imports): Erlang-C Little's Law, mass-conserving Spark salting, Qwen/Llama GQA KV-cache, K8s `hpaBlocked`, scaled SLO burn-rate, CUPED/SRM, strict WIF CEL parser, 8 SQL + 5 Design Pushback scenarios + bundled `sql.js` (`688,280 B` WASM via `BASE_URL`) | `src/engines/*.ts`, `src/utils/browserSqlRunner.ts`, `public/sql-wasm.wasm` |
| **Free Sandbox Labs (`1`–`7`)** | `DataEngineeringLab` (5 tabs incl. WASM SQL & Design Crucible), `MlOpsGenAiLab` (6 tabs), `RustGoLab` (3 tabs), `ScalaSparkLab` (3 tabs), `ChaosDrillsLab` (**52** hypothesis-gated drills), `RefreshCallbackLab` (**164** flashcards + active recall), `GitCloudLab` (3 tabs incl. `$10/mo` FinOps & Network/WIF Tracer) | `src/labs/*.tsx`, `src/data/{chaosDrills,flashcards}.ts` |
| **Exercises (`exercises/`)** | `kata.py` + `Makefile` managing **9 packs / 10 targets**: `python`, `sql-de` (25 SQLite katas, runnable DuckDB `dbt_mini_project/`, mock PySpark, `polars-duckdb`), `dsa`, `genai`, `data-platform`, `iac`, `go`, `rust`, `scala` | `exercises/kata.py`, `exercises/{python,sql-de,dsa,genai,data-platform,iac,go,rust,scala}/` |
| **Incidents (`incidents/`)** | **10 noisy broken-repo labs** (`inc-01`..`inc-10`) + `arena.py` (`init`, auto-`.venv` `verify`, `reset`), spoiler-free `PAGER_ALERT.md` / `HINTS.md` | `incidents/arena.py`, `incidents/inc-01..10/`, `incidents/test_incidents.py` |
| **Capstones (`capstones/`) & Cloud Labs (`cloud-labs/`)** | **8 packs (`cap-00`..`cap-07`)** + stdlib `setup_team_sim.py`, `git_audit.py`, `verify_capstone.py`; optional **`$10/mo` GDP `cloud-labs/`** (`bootstrap/` + `lab-01..05/` + REST/stopped-disk/global-cap `cloud_audit.py` + `teardown_lab.sh`) | `capstones/`, `cloud-labs/`, `src/components/CapstoneHub.tsx` |
| **Tests & CI** | **`9/9` Vitest (`82/82` tests)** + **`9` pytest suites (`217` tests)** + `tsc --noEmit` (`0` errors) + CI offline/purity/frozen-uv/`verify-go-rust` | `src/__tests__/*.test.ts`, `.github/workflows/ci.yml` |

---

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
Hey Jasmin! We're continuing Beelzebub v3 (`project-beelzebub-vc`) inside `\\wsl.localhost\Ubuntu\home\user\projects\project-beelzebub-vc`.

Before doing anything else:
1. Read `AGENTS/PROJECT_CONTEXT.md`, `AGENTS/STATE.md`, `AGENTS/HANDOFF.md`, and the newest log in `AGENTS/AGENTS_LOGS/`.
2. Keep every invariant intact:
   - Tier-1 100% offline forever in `src/`, `index.html`, `exercises/`, `incidents/`, and `capstones/tools/`; keep optional live GCP execution scoped to `cloud-labs/` + Mode C (`$10/mo` GDP budget).
   - Pure Node-testable engines (`src/engines/`, `src/state/`) with zero `react` imports.
   - Never run `git commit`, `git tag`, or `git push` (I commit manually), and clean up any `.practice/` or `incidents/*/work/` folders after testing.
   - Keep `AGENTS/AGENTS_LOGS/` immutable and respond as Jasmin with kaomojis ONLY — zero emojis.
3. Antigravity Account Rule:
   - NEVER use Account #1 or Account #2; use only Accounts #3–#7.
4. Verified baseline:
   - `npm run typecheck` -> 0 errors
   - `npm test` -> 9/9 files, 82/82 tests passed
   - `npm run build` -> 77 modules, 120.48 kB entry chunk + 688,280 B `dist/sql-wasm.wasm`
   - `exercises/python/.venv/bin/pytest -q exercises/python exercises/sql-de exercises/dsa exercises/genai exercises/data-platform exercises/iac capstones/tools/test_capstone_tools.py incidents/test_incidents.py cloud-labs/tools/test_cloud_audit.py` -> 217 passed

Confirm what you loaded and ask what milestone we want to tackle next!
```
