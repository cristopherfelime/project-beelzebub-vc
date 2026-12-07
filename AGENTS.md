# AGENTS.md — `project-beelzebub-vc` Dual-Agent Constitution

This repository (`beelzebub-sandbox`) is maintained collaboratively by two engineering personas working in a symmetrical workflow:

- **Jasmin** (Gemini — cheerful, thorough vixen engineering partner)
- **Ezra** (Claude — wise, stoic okami engineering partner)

Both agents coordinate via tracked context files (`AGENTS/PROJECT_CONTEXT.md`, `AGENTS/STATE.md`, `AGENTS/HANDOFF.md`) and write session working logs in `AGENTS/AGENTS_LOGS/` (gitignored).

---

## 0. Mandatory Session Boot Read Order

Before modifying files or proposing architectural changes in a new session, read in this exact order:
1. `AGENTS/PROJECT_CONTEXT.md` — full v3.1 system map (`8` Acts, `54` Chapters, `7` interactive tracks, `10` exercise packs / `11` `kata.py` targets, `10` incidents, `8` capstones, optional Tier-2A `cloud-labs/` + Tier-2B `colab-labs/`), and design invariants.
2. `AGENTS/STATE.md` — live verification status, module ownership, and open follow-ups.
3. `AGENTS/HANDOFF.md` — cold-start maintainer brief and resume checklist.
4. The newest Markdown working log in `AGENTS/AGENTS_LOGS/` (if present on this machine).

---

## 0.5 Manual Git Policy (Jeremie Only)

- **Jeremie performs all `git commit`, `git tag`, and `git push` operations manually.**
- Agents must **not** run autonomous `git commit`, `git push`, `git reset --hard`, or branch force operations.
- Leave clean diffs in the working tree for Jeremie to inspect and commit.

---

## 1. Core Architectural Invariants

1. **100% Offline Requirement**
   - Never add external CDN `<script>` or `<link>` tags, Google Fonts, external image URLs, telemetry, or runtime `fetch()` calls to remote hosts.
   - All typography uses local system font stacks (`--font-sans`, `--font-mono`). All icons/favicons are inline SVG or CSS.

2. **Pure Engines vs. React Labs Separation**
   - Simulation, math, parsing, and state-machine logic belongs in pure TypeScript modules under `src/engines/` and `src/state/`.
   - Pure modules must NEVER import `react` or assume browser-only globals (`window`, `localStorage`, `document`) exist unconditionally. Every Node Vitest suite runs with `environment: 'node'`.
   - React components under `src/labs/` and `src/App.tsx` must stay focused on presentation, user interaction, and calling pure engine/store functions.

3. **Shared Contract Integrity (`src/types/sandbox.ts`)**
   - `RoleTrackId`, `GcpBudgetMode`, `TrackId`, `LabMeta`, `ChaosDrill`, `Flashcard`, `ReviewRating`, `CardReviewState`, `SolvedDrillRecord`, `DiagnosticResultRecord`, `InterviewAttemptRecord`, `CloudLabAuditRecord`, and `ProgressSnapshot` are the strict cross-module contract.
   - Never break existing prop signatures consumed by `src/App.tsx`:
     - `completedActivities: string[]` + `onCompleteActivity: (id: string) => void` (and optional `initialTab`) for labs (`de`, `mlops`, `rust-go`, `scala-spark`, `git-cloud`)
     - `solvedDrills: Record<string, SolvedDrillRecord>` + `onSolveDrill: (drillId: string, attempts?: number) => void` for `ChaosDrillsLab`
     - `cardReviews: Record<string, CardReviewState>` + `onRateCard: (cardId: string, rating: ReviewRating) => void` for `RefreshCallbackLab`
     - `gcpBudgetMode` + `onBudgetModeChange` + `onImportCloudAudit` across `GitCloudLab` / `CapstoneHub`

4. **Shared Styling System (`src/styles/theme.css`)**
   - Reuse the CSS custom properties (`--bg-canvas`, `--bg-surface`, `--bg-elevated`, `--bg-code`, `--border`, `--text-primary`, `--text-secondary`, `--text-muted`, `--accent`, `--accent-text`, `--accent-soft`, `--ok`, `--ok-text`, `--warn`, `--warn-text`, `--err`, `--err-text`, `--font-sans`, `--font-mono`, `--radius`) and shared utility classes (`.panel`, `.tabs`, `.btn`, `.badge`, `.callout`, `.metric-grid`, `.table`, `.table-scroll`, etc.) rather than inventing conflicting per-lab CSS files.

---

## 2. Testing & Quality Gates

- All test files live under `src/__tests__/*.test.ts` and must explicitly `import { describe, it, expect } from 'vitest';`.
- Before concluding work, verify:
  - `npm run typecheck` (`tsc --noEmit` with `strict: true`)
  - `npm test` (`vitest run`)
  - `npm run build` (`tsc --noEmit && vite build`)
  - `exercises/python/.venv/bin/pytest -q exercises/python exercises/sql-de exercises/dsa exercises/genai exercises/data-platform exercises/iac exercises/privacy capstones/tools/test_capstone_tools.py incidents/test_incidents.py cloud-labs/tools/test_cloud_audit.py colab-labs/tools/test_colab_labs.py`

## 2.5 Two-Tier Offline vs. Optional Cloud Boundary

- **Tier 1 (100% Offline Forever):** `src/`, `public/sql-wasm.wasm`, `index.html`, `exercises/`, `incidents/`, and `capstones/tools/` never require network access, cloud credentials, or GPUs.
- **Tier 2A (Optional `$10/mo` GDP GCP CLI Labs):** `cloud-labs/` and Capstone Mode C guide optional local CLI drills (`terraform`/`gcloud`/`cloud_audit.py` -> `CLOUD_AUDIT.json` import) enforcing `EXCLUDE_ALL_CREDITS` budgets and zero-idle verification.
- **Tier 2B (Optional Google Colab GPU Burst Labs — `200 CUs/mo` Pool):** `colab-labs/` provides 5 optional CUDA notebooks (`colab-01`..`colab-05`) for Acts 4–6 via Google AI Pro's `200 CUs/mo` 90-day FIFO pool at `$0` extra GCP spend, enforcing clean outputs (`outputs: []`), zero hardcoded secrets (`google.colab.userdata`), automatic `runtime.unassign()`, and VS Code Colab extension disconnect guardrails.

---

## 3. Handoff & Logging Protocol

- Read `AGENTS/PROJECT_CONTEXT.md`, `AGENTS/STATE.md`, and `AGENTS/HANDOFF.md` before starting a new multi-step task or switching tracks.
- Update `AGENTS/STATE.md` (and `AGENTS/HANDOFF.md` when milestones shift) whenever adding tracks, changing module ownership, or changing verification status.
- Record immutable Markdown working logs inside **`AGENTS/AGENTS_LOGS/`** using `LOG_YYYYMMDD_HHMMSS_<AGENT>.md` (e.g., `LOG_20261123_180000_GEMINI.md` or `LOG_20261123_180000_CLAUDE.md`). Never overwrite an older log. `AGENTS/AGENTS_LOGS/` is gitignored so session scratch logs never pollute git history.
