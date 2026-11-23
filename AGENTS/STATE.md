# AGENTS/STATE.md — `project-beelzebub-vc` (`beelzebub-sandbox`)

## Current Bookmark
- **Phase:** **Beelzebub v2 Wave 1 + Wave 2 + Wave 2.1 UI Polish Complete, Verified & Final Critique Recorded (`23 -> 29 -> 31 / 40 Good`, `0` P0)** — ready for Jeremie's manual `git commit` on `main` (1 non-blocking `P1` split-screen Focus Mode CSS specificity item + 3 `P2` polish items documented in optional post-commit backlog)
- **Last Updated:** 2026-11-24T01:16:00+08:00
- **Last Active Agent:** Jasmin (Gemini, main coordinator on Account #7)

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
1. Review `git status` and create your manual commit on `main` (e.g., Beelzebub v2 Academy + Visual Engine + Capstone Studio).
2. Open `\\wsl.localhost\Ubuntu\home\user\projects\project-beelzebub-vc` as its own dedicated T3 Code project using `AGENTS/HANDOFF.md` and the ready-to-paste Handoff Prompt.
