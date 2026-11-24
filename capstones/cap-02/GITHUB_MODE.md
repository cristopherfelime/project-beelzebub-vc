# Capstone 02 — Mode B: Private GitHub PR Workflow (`cap-02`)

If you want to practice `cap-02` against real GitHub Pull Requests and branch protection instead of the local bare-remote simulator (`setup_team_sim.py`), follow this guide.

## 1. Repository & Branch Protection Setup

1. Create a **private** GitHub repository (e.g., `beelzebub-cap-02`) — never store real credentials, API keys, or production data inside it.
2. Enable **Branch Protection / Rulesets** on `main`:
   - Require a Pull Request before merging.
   - Block direct pushes and force pushes to `main`.
   - Require conversation resolution before merging.
   - (Optional) Add an offline-style GitHub Actions `pytest` workflow or run `pytest -v` locally before each approval.

## 2. Two-Clone Simulation Against GitHub

You can still pair with an AI teammate cleanly by maintaining two local clones or worktrees (or opening PRs from a second branch):

- **Your clone:** `~/beelzebub-capstones/cap-02-gh/you`
- **Teammate clone:** `~/beelzebub-capstones/cap-02-gh/teammate` (configure local repo `git config user.name "Ezra Sim"` and `git config user.email "ezra@sim.local"` so `git_audit.py` still verifies `multi_author: true`).

## 3. Execute the Exact Same Collaboration Choreography

1. **Seed Skeleton PR:** Push `feat/base-aggregator-skeleton`, open PR #1 on GitHub, and merge (`Create a merge commit` / `--no-ff`, NOT squash-only if you want merge commits tracked, or `--no-ff` merge locally/via GitHub merge commit).
2. **Phase 1 (3-Way Rebase Conflict):**
   - Start `feat/you-watermark-metrics` locally and edit `src/schema.py`.
   - Have Ezra push `feat/ezra-partition-schema-v2` modifying `src/schema.py`, open PR #2, and merge PR #2 onto `main`.
   - Run `git fetch origin && git rebase origin/main`, resolve the 3-way `<<<<<<< HEAD` conflict preserving BOTH edits, verify `pytest -v`, push with `--force-with-lease`, and merge PR #3.
3. **Phase 2 (Reviewing Teammate's 2 Planted Bugs):**
   - Have Ezra open PR #4 (`feat/ezra-cdc-relay`) containing the two planted bugs from [TEAMMATE_PROMPT.md](./TEAMMATE_PROMPT.md).
   - Leave line-level GitHub PR review comments requesting changes for **both** bugs before approving merge.
   - Export or mirror the PR review summary into `PR_BOARD.md` (or give the AI Grader a copy of the GitHub PR review thread) so the grader can verify both bugs were caught before merge.
   - Have Ezra push the fix commit, resolve both review threads, verify `pytest -v`, and merge PR #4.

## 4. Tag & Audit Locally

```bash
git checkout main
git pull origin main
git tag -a v0.1.0 -m "cap-02 release: idempotent sharded processor"
git push origin v0.1.0
python3 /path/to/project-beelzebub-vc/capstones/tools/git_audit.py . --json --require-tag --max-direct-main 0 > GIT_AUDIT.json
python3 /path/to/project-beelzebub-vc/capstones/tools/verify_capstone.py --capstone cap-02 --repo . --json --out VERIFY_REPORT.json
```

Submit `GIT_AUDIT.json` + exported PR review notes to `GRADER_PROMPT.md` with `"mode": "collab-github"`.
