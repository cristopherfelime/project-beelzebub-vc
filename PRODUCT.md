# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary user:** Jeremie (single-learner personal mastery workstation).
- **Situation & job:** Building deep production engineering intuition, interview and role readiness across Data Engineering, MLOps, GenAI Engineering, Distributed Systems, Rust/Go, Scala/Spark, GCP/Kubernetes, and Git workflows, and completing hands-on local coding and Git-audited capstone reps completely offline.
- **Other audiences:** None confirmed (personal workstation scope; external or team distribution is deliberately undecided).

## Product Purpose

**Beelzebub** (`beelzebub-sandbox`) is a 100% offline interactive engineering academy, deterministic visual simulator sandbox, Chaos Drill production incident arena, SM-2 spaced-repetition (`[Refresh Callback]`) trainer, and AI-graded Capstone Studio.

It exists so Jeremie can learn from realistic production failures first, test architectural math and failure modes in live deterministic simulators, retain concepts via progressively unlocked spaced repetition, and practice real local polyglot katas and Git team workflows without requiring internet access, external accounts, or cloud spend. Success means sustained, distraction-free study sessions that build real systems intuition and verifiable deliverables.

## Positioning

A local-first, 100% offline dual-mode engineering mastery workbench that pairs:
- A calm, Duolingo-inspired winding S-curve Academy Roadmap (8 Units / 42 Chapters / 8 Capstones) with non-blocking freedom to jump directly into any of 7 interactive Free Sandbox tracks (`1`–`7`) or `Unlock All` flashcards.
- Visual-first semantic architecture diagrams built from recognizable pure-SVG silhouettes (not generic boxes) alongside 9 interactive engineering formula visualizers.
- Honest production pedagogy — pain-first failure hooks, real capacity/cost math (including GCP `$300` Free-Trial credit traps), local bare-remote Git `pre-receive` hook team simulation (`setup_team_sim.py`), full-history Git secret/hygiene auditing (`git_audit.py`), and validated `GRADE_REPORT.json` import.

## Operating Context

- **Primary environment:** Desktop/laptop web browser running alongside a WSL2 Ubuntu terminal and IDE (reading chapters and experimenting in simulators, then switching to local `exercises/` katas and `capstones/` Git repos and importing AI Grader `GRADE_REPORT.json` results back into Capstone Hub).
- **Secondary viewports:** Clean responsive tablet and phone fallback (`768px` compact split-screen through `1280px+` desktop, remaining usable at `200%` browser zoom).
- **Local state & backup ritual:** All progress persists locally in `localStorage` (`beelzebub.sandbox.progress.v1`) with backward-compatible `v1 -> v2` migration, strict schema/bounds/prototype-key validation, and full JSON Export/Import backup plus guarded two-step reset.
- **Dev workflow:** Vite dev server (`npm run dev`, shell `index.html`) with live-mode support configured in `.impeccable/live/config.json`.

## Capabilities and Constraints

### Confirmed Capabilities
- **Dual Workspace Modes (`src/App.tsx`):** `Academy Roadmap` (default) and `Free Sandbox` (7 tracks via keyboard shortcuts `1`–`7`).
- **Curriculum (`src/curriculum/`):** 8 Acts / Units (`act0.ts`..`act7.ts`), 42 Chapters with 4-step study stepper (`1. Story & Concepts`, `2. Visuals & Labs`, `3. Code & Internals`, `4. Quiz & Unlock`, plus `Full Scroll` toggle), Focus Mode (`Hide/Show Sidebar`), quiz mastery gates unlocking flashcards, and 8 Capstones (`CAPSTONE_0`..`CAPSTONE_7`).
- **Interactive Simulators & Labs (`src/engines/`, `src/labs/`):** Data Engineering, MLOps & GenAI, Rust & Go Systems, Scala/Spark/JVM, Chaos Drills (33 drills), Refresh Callback (120 SM-2 flashcards), and Git/GCP/K8s (live Git DAG + reflog + 11-service GCP topology + `$300` credit estimator), plus 9 interactive Formula Visualizers (`src/engines/formulaEngine.ts`, `src/components/VisualDiagrams.tsx`).
- **Offline Capstones & Katas (`capstones/`, `exercises/`):** 8 on-disk capstone packs (`cap-00/`..`cap-07/`), Python 3.12 stdlib `setup_team_sim.py` and `git_audit.py`, and 4 local exercise packs (`python`, `rust`, `go`, `scala`).

### Binding Technical & Product Constraints
1. **100% Offline-First, Forever:** Zero external runtime requests — no CDN stylesheets/scripts, no Google Fonts, no external image hotlinks, no telemetry, and no remote API calls. Every visual asset (inline SVG or locally bundled via Vite, e.g., `src/assets/`), simulation engine, and capstone script must run completely offline.
2. **Strict Pure-Engine / UI Separation:** Simulation, math, and state logic (`src/engines/`, `src/state/`) must never import `react` and must stay safe in Node (`window`/`localStorage`-guarded).
3. **Local-First Data Safety:** Preserve backward-compatible `localStorage` migrations (`v1 -> v2 -> ...`), strict bounds/prototype-key validation, and JSON Export/Import backup.
4. **Non-Blocking Dual-Mode Freedom:** Never gate Free Sandbox tracks (`1`–`7`) or the `Unlock All` flashcard override behind forced linear lockouts.
5. **Zero-Regression Verification & Git Hygiene:** All changes must keep `npm run typecheck`, `npm test`, `npm run build`, and `exercises/python/.venv/bin/pytest -q exercises/python capstones/tools/test_capstone_tools.py` passing; Jeremie handles all `git commit`/`git tag`/`git push` manually; zero secrets in working tree or Git history.
6. **Deliberately Undecided:** Multi-user sync, cloud deployment, public sharing/open-source distribution, and team cohort features are out of scope unless explicitly requested later.

## Brand Commitments

- **Name & Core Terminology:** **Beelzebub** (`beelzebub-sandbox`), **Academy Roadmap**, **Free Sandbox**, **Chaos Drills**, **Refresh Callback**, **Capstone Hub**.
- **Voice & Pedagogy:** Strictly technical, grounded, pain-first production postmortem pedagogy with honest failure modes, real math, and candid cloud cost guardrails — zero marketing fluff.
- **Explicitly Binding Visual & Asset Constraints (user-specified):**
  - **Calm, anti-clutter study UX:** Landing focused on the Duolingo-inspired winding S-curve Unit Path with minimal non-sticky header chrome and collapsed unit/filter drawers; progressive chapter reading with Focus Mode, 4-step stepper (plus Full Scroll), generous negative space, and comfortable `~72–78ch` prose measure.
  - **Visual-first semantic diagrams:** Architecture diagrams, system flowcharts, formulas, charts, and UI chrome stay crisp interactive inline SVG/React using recognizable silhouettes (3D database cylinders, cloud object buckets, regional/CDN domes, partitioned stream drums, K8s hex pods, security shields, neural silicon dies, etc.) rather than uniform boxes, with zero clipped edge labels or text-on-border collisions.
  - **Selective offline-bundled illustrative imagery only:** Generated raster artwork is reserved strictly for atmospheric/illustrative accents (hero/showcase vignettes, Capstone trophy emblems, Duolingo-style side-track anchors, conceptual metaphors) — never for architecture flowcharts, labeled diagrams, formulas, charts, or UI chrome. Any generated asset must contain **zero baked-in text**, match Beelzebub's dark slate/ember/cyan palette (`#0b0e14`, `#121722`, `#f97316`, `#38bdf8`) with transparent or seamlessly dark-matched backgrounds, be bundled locally in-repo (e.g., `src/assets/` via Vite, never external URLs), be visually inspected before shipping, include accurate `alt` text (or `alt=""` if purely decorative), and never push primary learning actions or the Unit Path below the fold.

## Evidence on Hand

- **Curriculum & Content:** `src/curriculum/acts/act0.ts`..`act7.ts` (8 Acts, 42 Chapters), `src/curriculum/registry.ts`, `src/data/chaosDrills.ts` (33 drills), `src/data/flashcards.ts` (120 SM-2 cards).
- **Pure Engines & Visuals:** `src/engines/` (7 engines, 9 interactive formulas), `src/state/progressStore.ts`, `src/components/ArchNodeGraphics.tsx` (10 semantic SVG node silhouettes), `src/components/VisualDiagrams.tsx`.
- **Capstone Packs & Tools:** `capstones/cap-00/`..`cap-07/` (`SPEC.md`, `GRADING_RUBRIC.json`, `GRADER_PROMPT.md`, plus collaborative `TEAMMATE_PROMPT.md` / `GITHUB_MODE.md`), `capstones/tools/setup_team_sim.py`, `capstones/tools/git_audit.py`.
- **Polyglot Exercises & Tests:** `exercises/python/`, `exercises/rust/`, `exercises/go/`, `exercises/scala/`; automated Vitest suite (`src/__tests__/*.test.ts`, 7 files / 52 tests) and pytest suite (`exercises/python` + `capstones/tools/test_capstone_tools.py`, 13 tests).
- **Absences (do not fabricate):** No external user testimonials, customer logos, user counts, usage analytics/telemetry, commercial pricing tiers, SaaS login flows, or third-party cloud integrations exist. Future work must never invent them.

## Product Principles

1. **Offline Sovereignty:** Every lesson, diagram, simulator, asset, and verification script works identically with zero network access.
2. **Calm Comprehension Over Dashboard Noise:** Favor progressive disclosure, focused reading, and clear visual hierarchy over dense status walls.
3. **Interactive Clarity Over Static Boxes:** Teach complex systems through recognizable semantic visual forms and live deterministic feedback loops.
4. **Honest Production Realism:** Lead with real failure modes, real formulas, real Git discipline, and real cost boundaries rather than toy abstractions.
5. **Guided Path Without Lock-In:** Support structured progression and spaced-repetition mastery while keeping every sandbox lab and review override immediately reachable.

## Accessibility & Inclusion

Required standard: **WCAG 2.1 AA** plus visual and cognitive study guardrails:

1. **Contrast & Non-Color Encoding:** At least **4.5:1** contrast for body text, monospace code, captions, and SVG labels on dark surfaces, and **3:1** for large headings, borders, active SVG strokes, and UI controls. Never convey meaning by color alone (passed/failed, quorum-safe/unsafe, OOM/healthy, active/inactive) — always pair color with distinct shape/silhouette, icon glyph, or explicit text badge.
2. **Full Keyboard Operability & Focus Visibility:** Every interactive surface — including SVG diagram nodes, Git DAG commits, GCP topology nodes, S-curve roadmap nodes, tabs, drawers, and modals — must be `Tab`-reachable, activatable via `Enter`/`Space`, and show an unmistakable `:focus-visible` indicator. Modal dialogs must dismiss on `Escape` from any focused child element (including `<input>` and `<textarea>`).
3. **Strict ARIA & Semantic HTML:** Use `role="tablist"` + `role="tab"` + `aria-selected` on tab strips; `aria-expanded` + `role="region"` for inline disclosure popovers; `aria-pressed` for toggles/filters/quiz choices; `aria-current="page"` for active navigation items. Every `<input>`, range slider, and `<select>` requires a programmatic `<label>` or `aria-label` (never `<label htmlFor>` pointing to non-labelable elements like `<pre>`). Informative `<svg>` visuals require `role="img"` and descriptive `aria-label`; decorative paths/glyphs use `aria-hidden="true"`.
4. **Motion & Cognitive Safety:** Respect `@media (prefers-reduced-motion: reduce)` across all CSS keyframes and SVG animations; never auto-play flow animations on load (default paused with explicit Play/Pause/Prev/Next controls). Prevent cognitive overload via progressive disclosure (stepper panes, collapsible internals/guidebooks, Focus Mode).
5. **Responsive & Zoom Integrity:** Maintain zero horizontal page overflow (`scrollWidth <= clientWidth`) from `768px` through `1280px+` and stay usable at `200%` zoom; wide architecture diagrams stay contained inside horizontally scrollable frames with edge labels clamped inside the SVG `viewBox`.
