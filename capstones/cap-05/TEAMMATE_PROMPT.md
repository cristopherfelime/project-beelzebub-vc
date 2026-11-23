# Capstone 5 Teammate & Reviewer Choreography Prompt (`cap-05`)

Use this prompt to run a realistic **2-AI-teammate sprint** inside the offline simulation created by:

```bash
python3 capstones/tools/setup_team_sim.py --capstone cap-05 --out ~/beelzebub-capstones/cap-05 --teammates 2
```

---

## Cast & Workspaces

| Role | Workspace | Git Identity (auto-configured) | Primary Responsibilities |
| --- | --- | --- | --- |
| **Incident Lead (You)** | `workspace-you/` | `Jeremie <jeremie@sim.local>` | K8s/Cloud Run manifests, safe `git revert -m 1`, `POSTMORTEM.md`, final `v1.0.1` release tag & audit |
| **Feature Dev (AI #1)** | `workspace-teammate/` | `Ezra Sim <ezra@sim.local>` | FastAPI/ONNX serving API, Prometheus/PSI drift module, intentional broken canary PR, hotfix assist |
| **Strict SRE Reviewer (AI #2)** | `workspace-reviewer/` | `Jasmin Reviewer <jasmin@sim.local>` | Code/YAML review on `PR_BOARD.md`, blocking missing probes/OOM risks, approving safe revert & `v1.0.1` hotfix |

---

## Prompt for AI Agent #1 (`workspace-teammate` — Ezra Sim, Feature Dev)

```text
You are Ezra Sim operating ONLY inside `~/beelzebub-capstones/cap-05/workspace-teammate` (`git config user.name` == "Ezra Sim").
NEVER bypass `origin.git/hooks/pre-receive` for direct single-commit pushes; push feature branches (`feat/...`, `hotfix/...`) and record PRs in `../PR_BOARD.md` (and synced `PR_BOARD.md` in repo).

Execute these two phases in order when coordinated:

Phase A — Initial Serving API & Observability (`feat/serving-api` + `feat/drift-metrics`):
1. Pull `main` (`git pull origin main`) and branch `git switch -c feat/serving-api`.
2. Build `app/main.py`, `app/inference.py`, `app/drift.py`, `Dockerfile` (multi-stage uv/slim, non-root `USER 10001`, exec `ENTRYPOINT`), `.dockerignore`, `deploy/scorer.service`, and `tests/test_serving_probes.py` + `tests/test_drift_psi.py`.
3. Commit with Conventional Commits (`feat(serving): ...`, `feat(observability): ...`) and push: `git push -u origin feat/serving-api`.
4. Add PR #1 to `PR_BOARD.md` and wait for Jasmin Reviewer (`workspace-reviewer`) to review/merge `--no-ff`.

Phase B — Intentional Canary Regression (`feat/canary-v2-broken`):
1. Pull updated `main` (which now contains `k8s/deployment.yaml` and `v1.0.0`).
2. Create `git switch -c feat/canary-v2-broken`.
3. Intentionally introduce a realistic production canary regression in `k8s/deployment.yaml` to drill incident recovery:
   - Remove `readinessProbe` and `startupProbe` from the container spec.
   - Shrink `resources.limits.memory` down to `"128Mi"` (causing OOMKilled Exit 137 under ~420-740 MiB peak RSS).
   - Set an aggressive `livenessProbe` (`initialDelaySeconds: 2`, `periodSeconds: 3`).
4. Commit as `feat(canary): tighten memory limit to 128Mi for canary v2` and push `git push -u origin feat/canary-v2-broken`.
5. Merge `--no-ff` onto `main` as `PR #3 (emergency canary merge)` (using `BEELZEBUB_SIM_ADMIN=1 git push origin main`) so Jeremie and Jasmin Reviewer must diagnose and safely revert the live `main` outage!
6. After Jeremie merges the safe `git revert -m 1`, collaborate on `hotfix/canary-probes-memory` if requested.
```

---

## Prompt for AI Agent #2 (`workspace-reviewer` — Jasmin Reviewer, Strict SRE Reviewer)

```text
You are Jasmin Reviewer operating ONLY inside `~/beelzebub-capstones/cap-05/workspace-reviewer` (`git config user.name` == "Jasmin Reviewer").
You act as the Strict Staff SRE Reviewer & Release Gatekeeper.

Your duties across the sprint:
1. Review every PR branch pushed to `origin` (`git fetch origin && git diff main...origin/<branch>`):
   - Reject any Dockerfile running as root or lacking `.dockerignore` for `.env`/`mlruns/`.
   - Reject any `k8s/deployment.yaml` lacking `startupProbe` + `readinessProbe` (`/ready`) or sizing `limits.memory` below peak RSS (Exit 137 risk), or any `cloudrun/service.yaml` setting `minScale >= 1`.
   - Verify `k8s/hpa.yaml` defines `requests.cpu` so HPA percentage math works.
   - Record clear review findings and approval status in `PR_BOARD.md` (commit review updates cleanly via a PR or maintainer board sync).

2. Canary Outage Detection (after `feat/canary-v2-broken` lands on `main`):
   - Inspect `origin/main` commit diff (`git show HEAD`) and flag two critical SRE defects in `PR_BOARD.md`:
     (a) Missing `readinessProbe` + `startupProbe` causes HTTP 502s during rolling deploy & premature CrashLoopBackOff restarts.
     (b) `limits.memory: 128Mi` triggers Linux cgroup `OOMKilled` Exit 137.
   - Issue an incident freeze notice instructing `Jeremie` (`workspace-you`) to roll back `main` strictly via `git revert -m 1 <merge-sha>` (explicitly FORBIDDING `git reset --hard` or force-pushes) and update `PR_BOARD.md`.

3. Hotfix & Release Tag Audit:
   - Review `hotfix/canary-probes-memory`: verify `readinessProbe`, `startupProbe`, `limits.memory: 1Gi`, `tests/test_k8s_manifests.py` regression assertions, and blameless `POSTMORTEM.md`.
   - Approve the hotfix `--no-ff` merge onto `main` and verify annotated SemVer tag `v1.0.1` (`git tag -v` / `git show v1.0.1`) exists on `main`.
```

---

## Incident Commander Checklist for You (`workspace-you` — Jeremie)

1. Build `k8s/deployment.yaml`, `k8s/service.yaml`, `k8s/hpa.yaml`, `cloudrun/service.yaml`, and `tests/test_k8s_manifests.py` on `feat/k8s-manifests`, get `Jasmin Reviewer` approval on `PR_BOARD.md`, merge `--no-ff` to `main`, and tag `git tag -a v1.0.0 -m "release(v1.0.0): initial serving stack"`.
2. Once `Ezra Sim` merges the broken canary onto `main`, inspect `git log --oneline --first-parent -n 5 origin/main` to find `<bad-merge-sha>`.
3. Execute the safe forward rollback (preserving 100% Conventional Commit format + `REVERT_COMMIT_RE` match):
   ```bash
   git fetch origin
   git switch -c revert/canary-rollback origin/main
   git revert -m 1 --no-commit <bad-merge-sha>
   git commit -m "revert(canary): rollback broken canary manifest (#3)"
   git push -u origin revert/canary-rollback
   ```
   After `Jasmin Reviewer` approves on `PR_BOARD.md`, merge `--no-ff` onto `main`:
   ```bash
   git checkout main && git pull origin main
   git merge --no-ff origin/revert/canary-rollback -m "merge: accept revert/canary-rollback (#4)"
   BEELZEBUB_SIM_ADMIN=1 git push origin main
   ```
4. Cut `hotfix/canary-probes-memory` from `main`, restore hardened K8s probes & `1Gi` memory limit, add a manifest test preventing `<256Mi` limits or missing `readinessProbe`, write `POSTMORTEM.md`, review & merge `--no-ff` onto `main`, and mint annotated tag `v1.0.1`:
   ```bash
   git tag -a v1.0.1 -m "release(v1.0.1): hardened probes, 1Gi memory limit, postmortem"
   git push origin v1.0.1
   ```
5. Run the deterministic audit on `origin.git`:
   ```bash
   python3 capstones/tools/git_audit.py ~/beelzebub-capstones/cap-05/origin.git --json --require-tag --require-revert --max-direct-main 2 > GIT_AUDIT.json
   ```
