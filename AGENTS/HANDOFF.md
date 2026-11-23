# `project-beelzebub-vc` — Maintainer Handoff Brief

Welcome, future maintainer (Jasmin on **Antigravity** / **Antigravity - 2** or Ezra)! Read `AGENTS/PROJECT_CONTEXT.md` and `AGENTS/STATE.md` first, then check the newest log in `AGENTS/AGENTS_LOGS/`.

---

## Quick Orientation
- **What this repo is:** Jeremie's offline interactive learning sandbox (`beelzebub-sandbox`, Vite + React 19 + strict TypeScript + Vitest) plus real runnable coding katas (`exercises/{python,rust,go,scala}`).
- **Repository boundary:** Independent standalone repo under `~/projects/project-beelzebub-vc`. Companion starter scaffolder lives at `~/projects/project-asmodeus-vc`.
- **Who commits:** Jeremie performs all `git commit`, `git tag`, and `git push` actions manually.

---

## Current Architecture Checklist
1. **Zero external network dependencies:** `index.html`, `src/styles/theme.css`, and all `src/` modules operate completely offline.
2. **Node-environment tests:** `vitest` runs under Node (`environment: 'node'`), so `progressStore.ts` guards `window`/`localStorage` access. Always keep pure domain simulation logic in `src/engines/`.
3. **Polyglot toolchain status:**
   - Python (`uv`) and Node.js (`npm`) are available in WSL2 Ubuntu right away.
   - Rust (`cargo`/`rustc`), Go (`go`), and Java/Scala (`sbt`) may require installation via `../project-asmodeus-vc/docs/TOOLCHAINS.md` before executing those respective `exercises/` suites locally.

---

## When You Finish a Working Session
1. Run `npm run typecheck && npm test && npm run build` (plus `uv --directory exercises/python run pytest -q` if Python exercises changed).
2. Update `AGENTS/STATE.md` with exact observed test counts and modified paths.
3. Write a new immutable working log at `AGENTS/AGENTS_LOGS/LOG_YYYYMMDD_HHMMSS_<AGENT>.md` (gitignored).
4. Leave the working tree clean of temp files/secrets and let Jeremie review and commit.
