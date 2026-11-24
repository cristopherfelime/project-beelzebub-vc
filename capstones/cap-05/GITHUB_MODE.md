# Capstone 5 — Optional Mode B: Private GitHub PR Workflow (`cap-05`)

If you prefer executing Capstone 5 against real private GitHub infrastructure instead of (or after) the offline bare-remote simulator (`setup_team_sim.py`), follow this equivalent workflow so every `git_audit.py` and rubric check still passes identically.

---

## 1. Private Repository & Branch Protection Setup

1. Create a **private** GitHub repository named `cap-05-k8s-ml-ops` (never push real company credentials, tokens, `.env` files, or customer datasets).
2. Configure **Branch Protection Rules** on `main`:
   - Require a pull request before merging (`>= 1` approval when collaborating with a peer or AI review bot).
   - Require status checks to pass (`pytest -v` running serving probes, K8s manifest assertions, and PSI drift tests).
   - Disable force pushes (`Allow force pushes`: OFF) and branch deletions (`Allow deletions`: OFF).
3. Configure two Git identities or use GitHub PR review comments / an AI CLI reviewer (`claude` / `codex` / `gemini` posting review summaries onto `PR_BOARD.md` or GitHub PR threads) so `multi_author` review discipline is preserved.

---

## 2. Sprint PR Sequence on GitHub

1. **PR #1 (`feat/serving-api`)** — FastAPI + ONNX `/live`, `/ready`, `/predict`, `/metrics`, multi-stage non-root `Dockerfile`, `.dockerignore`, `deploy/scorer.service`, and `drift.py`. Merge via **Create a merge commit (`--no-ff`)** after CI passes.
2. **PR #2 (`feat/k8s-manifests`)** — `k8s/deployment.yaml`, `k8s/service.yaml`, `k8s/hpa.yaml`, `cloudrun/service.yaml`, and `tests/test_k8s_manifests.py`. Merge `--no-ff` onto `main` and push initial baseline tag:
   ```bash
   git checkout main && git pull origin main
   git tag -a v1.0.0 -m "release(v1.0.0): initial serving stack"
   git push origin v1.0.0
   ```
3. **PR #3 (`feat/canary-v2-broken`)** — Simulate the canary deployment regression on a feature branch using the intentionally degraded rollout manifest (before your unit guardrails are hardened), merge `--no-ff` onto `main`, and observe the simulated outage.
4. **PR #4 (`revert/canary-rollback`)** — Execute safe forward rollback via `git revert -m 1`:
   ```bash
   git switch -c revert/canary-rollback origin/main
   git revert -m 1 --no-commit <bad-merge-sha>
   git commit -m "revert(canary): rollback broken canary manifest (#3)"
   git push -u origin revert/canary-rollback
   ```
   Open PR #4 on GitHub, verify CI passes again, and merge `--no-ff` onto `main` (do **NOT** use Squash-and-Merge or Force Push, which collapses merge topology and breaks `-m 1` traceability).
5. **PR #5 (`hotfix/canary-remediation`)** — Remediate all diagnosed canary root causes, strengthen `tests/test_k8s_manifests.py` with automated regression guardrails, add `POSTMORTEM.md`, merge `--no-ff`, and tag `v1.0.1`:
   ```bash
   git checkout main && git pull origin main
   git tag -a v1.0.1 -m "release(v1.0.1): remediate canary regression and add manifest guardrails"
   git push origin v1.0.1
   ```

---

## 3. Audit & Grade Submission

Fetch all refs locally and run `git_audit.py` on your local clone:

```bash
git fetch origin --tags
python3 /path/to/project-beelzebub-vc/capstones/tools/git_audit.py . --json --require-tag --require-revert --max-direct-main 2 > GIT_AUDIT.json
python3 /path/to/project-beelzebub-vc/capstones/tools/verify_capstone.py --capstone cap-05 --repo . --json --out VERIFY_REPORT.json
```

Pass `GIT_AUDIT.json` + [GRADER_PROMPT.md](./GRADER_PROMPT.md) (updating `"mode": "collab-github"`) to your AI Grader, then import `GRADE_REPORT.json` in **Beelzebub UI -> Capstone Hub**.
