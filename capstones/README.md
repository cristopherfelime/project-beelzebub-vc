# Beelzebub v2 Capstones & Git Team Simulator

Every Beelzebub v2 Act finishes with a hands-on Capstone mission graded on both **technical engineering deliverables** and **Git collaboration hygiene** (clean branching, Conventional Commits, pull-request reviews, safe reverts, release tags, and zero leaked secrets).

All Capstone tooling in `capstones/tools/` runs **100% offline** using the **Python 3.12 standard library only** (`git` CLI required on `PATH`).

---

## Solo AI-Grader Workflow

Regardless of whether you build solo or in team simulation mode, grading follows the same 4-step loop:

1. **Build and commit cleanly** inside your capstone repository (using feature branches, Conventional Commits, tests, and tags).
2. **Run the deterministic Git & Hygiene Auditor**:
   ```bash
   python3 capstones/tools/git_audit.py /path/to/your/repo --json > GIT_AUDIT.json
   ```
   Optional strict flags:
   - `--require-tag` — fail policy check if no Git tag exists.
   - `--require-revert` — fail policy check if no `revert:` or `Revert "..."` commit exists.
   - `--max-direct-main N` — fail policy check if more than `N` single-parent commits were pushed straight to `main`.
3. **Feed `GIT_AUDIT.json` + the Capstone `GRADER_PROMPT.md` to your local/offline or CLI AI Grader** (e.g., Claude / Codex / Gemini CLI) to produce `GRADE_REPORT.json` matching the `CapstoneGradeRecord` schema.
4. **Import `GRADE_REPORT.json` into the Beelzebub UI**: open **Academy Roadmap -> Capstone Hub -> Import GRADE_REPORT.json** and paste the JSON to persist your rubric breakdown and mark the capstone passed.

### Expected `GRADE_REPORT.json` Contract

```json
{
  "capstoneId": "cap-01-git-basics",
  "mode": "solo",
  "graderAgent": "Ezra Reviewer",
  "totalScore": 92,
  "maxScore": 100,
  "passed": true,
  "summary": "Clean multi-branch history, passing test suite, and zero secret leaks.",
  "rubricScores": [
    {
      "criterionId": "git-hygiene",
      "label": "Git Workflow & Hygiene",
      "score": 25,
      "maxScore": 25,
      "passed": true,
      "notes": "All commits follow Conventional Commits; branch protection respected."
    }
  ],
  "gitHygieneNotes": ["Conventional commit rate: 100%", "Clean working tree"],
  "revisionRequests": [],
  "gradedAt": 1763900000000
}
```

---

## Mode A: Offline Local Bare-Remote Team Simulator

Use `capstones/tools/setup_team_sim.py` when you want realistic GitHub-style branch protection, multi-author PR workflows, merge conflicts, and code review **without touching GitHub or the internet**.

### 1. Provision the Simulation

1-teammate mode (You + Ezra Sim):

```bash
python3 capstones/tools/setup_team_sim.py \
  --capstone cap-02-git-branching \
  --out /tmp/beelzebub-sim-cap02 \
  --teammates 1 \
  --your-name "Jeremie" \
  --your-email "jeremie@sim.local"
```

2-teammate mode (You + Ezra Sim + Jasmin Reviewer):

```bash
python3 capstones/tools/setup_team_sim.py \
  --capstone cap-04-mlops-collab \
  --out /tmp/beelzebub-sim-cap04 \
  --teammates 2 \
  --your-name "Jeremie" \
  --your-email "jeremie@sim.local"
```

### 2. What `setup_team_sim.py` Creates

```text
<out>/
├── origin.git/                  # Bare central remote with protected main hook
│   └── hooks/pre-receive        # Rejects direct pushes to refs/heads/main
├── workspace-you/               # Your clone (user.name / user.email configured)
├── workspace-teammate/          # Teammate AI clone (Ezra Sim <ezra@sim.local>)
├── workspace-reviewer/          # Optional 2nd AI clone (--teammates 2: Jasmin Reviewer)
└── PR_BOARD.md                  # Shared offline PR review checklist & instructions
```

### 3. Simulated Pull-Request Loop

1. **Try pushing directly to `main` (verifies branch protection)**:
   `git push origin main` inside `workspace-you/` is rejected by `origin.git/hooks/pre-receive` with `[protected-branch]`.
2. **Work on a feature branch in `workspace-you/`**:
   ```bash
   cd /tmp/beelzebub-sim-cap02/workspace-you
   git switch -c feat/pipeline-fix
   # make edits, commit with Conventional Commits
   git push -u origin feat/pipeline-fix
   ```
3. **Teammate review or parallel branch in `workspace-teammate/`**:
   Point an AI coding agent at `workspace-teammate/` (or `workspace-reviewer/`), have it `git fetch origin`, inspect `origin/feat/pipeline-fix`, log feedback in `PR_BOARD.md`, or push competing commits so you resolve a real rebase/merge conflict.
4. **Maintainer merge onto `main`**:
   Once approved on `PR_BOARD.md`, the maintainer merges `--no-ff` onto `main` using the explicit admin override flag:
   ```bash
   git checkout main
   git pull origin main
   git merge --no-ff origin/feat/pipeline-fix -m "merge: accept feat/pipeline-fix (#1)"
   BEELZEBUB_SIM_ADMIN=1 git push origin main
   ```
5. **Audit the finished repository**:
   ```bash
   python3 capstones/tools/git_audit.py /tmp/beelzebub-sim-cap02/origin.git --json --require-tag
   ```

---

## Mode B: Optional Private GitHub PR Workflow

If you prefer practicing against real GitHub infrastructure instead of the local bare remote:

1. Create a **private** repository on GitHub (never commit real credentials, tokens, or company data).
2. Enable Branch Protection on `main`:
   - Require a pull request before merging.
   - Require status checks to pass (e.g., local CI / test run).
   - Block force pushes and direct pushes to `main`.
3. Create feature branches locally (`feat/...`, `fix/...`), push to `origin`, open Pull Requests, and request a review from your AI CLI or peer.
4. Tag milestones (`git tag -a v0.1.0 -m "capstone submission"`), pull `main` locally, and run `git_audit.py` on your local clone before submitting to the AI Grader.

---

## Running Capstone Tool Tests Offline

```bash
exercises/python/.venv/bin/pytest capstones/tools/test_capstone_tools.py -v
```
