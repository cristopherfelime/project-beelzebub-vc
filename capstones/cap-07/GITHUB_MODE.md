# Capstone 07 Mode B: Private GitHub PR & CI Workflow (`cap-07`)

If you prefer practicing against real GitHub Pull Requests, Branch Protection Rulesets, and GitHub Actions CI instead of the local bare-remote simulator, follow this guide.

> **Safety Reminder:** Always create a **private** GitHub repository (`cap-07-staff-platform`). Never commit real GCP service account JSON files, API tokens, real customer MyKad/emails, or `.env` files.

---

## 1. Repository & Branch Protection Setup

1. Create a new **private** repository on GitHub with default branch `main`.
2. Seed `main` with an initial commit containing `.gitignore`, `README.md`, and `PR_BOARD.md`, then enable **Branch Protection / Ruleset** on `main`:
   - Require a pull request before merging.
   - Require at least `1` approval (from a human peer, secondary account, or PR review check).
   - Require status checks to pass before merging (`offline-tests-and-eval-gate`, `git-hygiene-audit`).
   - Block force pushes (`Allow force pushes: OFF`) and block branch deletions.

---

## 2. Automated CI Workflow (`.github/workflows/ci-deploy.yml`)

Configure GitHub Actions to run 100% offline tests + the Eval CI Gate on every PR, and optionally authenticate to GCP via **keyless OIDC Workload Identity Federation** on `main` tags:

```yaml
name: Staff Platform CI
on:
  pull_request:
    branches: [main]
  push:
    branches: [main]
    tags: ["v*"]

permissions:
  contents: read
  id-token: write

jobs:
  offline-tests-and-eval-gate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - name: Install offline dependencies
        run: pip install -r requirements.txt
      - name: Run unit, PII, manifest & guardrail tests
        run: pytest -v
      - name: Run Golden Eval Regression CI Gate
        run: python -m src.eval_gate
      - name: Verify Git & Secret Hygiene (Self-Contained)
        run: |
          python3 - <<'PY'
          import re, subprocess, sys
          from pathlib import Path

          tracked = subprocess.check_output(["git", "ls-files", "-z"]).decode("utf-8", "replace").split("\0")
          bad_files = [
              p for p in tracked
              if p and (
                  Path(p).name.lower() in {".env", ".envrc", "service-account.json", "credentials.json"}
                  or (Path(p).name.lower().startswith((".env.", ".envrc."))
                      and Path(p).name.lower() not in {".env.example", ".env.sample", ".env.template", ".env.dist", ".env.schema"})
              )
          ]
          if bad_files:
              print(f"Forbidden tracked secret/env files: {bad_files}", file=sys.stderr)
              sys.exit(1)

          patterns = [
              re.compile(r"-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----"),
              re.compile(r'"type"\s*:\s*"service_account"'),
              re.compile(r"\broles/owner\b"),
              re.compile(r"(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis)://[^:\s/\"']+:[^@\s/\"']+@"),
          ]
          for p in tracked:
              if not p or Path(p).is_dir() or p.startswith("tests/"):
                  continue
              text = Path(p).read_text(encoding="utf-8", errors="replace")
              for pat in patterns:
                  if pat.search(text):
                      print(f"Forbidden pattern in {p}", file=sys.stderr)
                      sys.exit(1)

          subjects = subprocess.check_output(["git", "log", "--no-merges", "--format=%s", "-n", "30"]).decode("utf-8", "replace").splitlines()
          conv_re = re.compile(r"^(feat|fix|chore|docs|refactor|test|ci|perf|build|style|revert)(\([a-zA-Z0-9_./-]+\))?(!)?:\s+\S")
          if subjects:
              rate = sum(1 for s in subjects if conv_re.match(s)) / len(subjects)
              if rate < 0.80:
                  print(f"Conventional commit rate {rate:.2f} below 0.80", file=sys.stderr)
                  sys.exit(1)
          print("Self-contained Git & secret hygiene check passed.")
          PY

  # Optional GCP deployment (only if WIF variables are configured in repo settings):
  # deploy-cloudrun:
  #   needs: offline-tests-and-eval-gate
  #   if: startsWith(github.ref, 'refs/tags/v') && vars.GCP_WIF_PROVIDER != ''
  #   runs-on: ubuntu-latest
  #   steps:
  #     - uses: google-github-actions/auth@v2
  #       with:
  #         workload_identity_provider: ${{ vars.GCP_WIF_PROVIDER }}
  #         service_account: ${{ vars.GCP_DEPLOY_SA }}
```

---

## 3. Multi-PR & 2-Role Review Workflow on GitHub

Mirror the exact `cap-07` Staff leadership loop using GitHub PRs:

1. **PR #1 (`feat/platform-core`)**:
   - Implement `src/` (DE Parquet/DuckDB ingestion, PIT features, Hybrid BM25+MRL retrieval, PII scrubber, API w/ cache & circuit breaker) plus `docs/CAPACITY_SHEET.md` and `docs/ADR-001-platform-architecture.md`.
   - Open PR #1 -> verify CI passes -> merge via GitHub **Create a merge commit** (`--no-ff` semantics preserve multi-parent PR history!).
2. **PR #2 (`feat/eval-and-deploy-adapter` — Teammate / Defect Remediation)**:
   - Have an AI coding agent (or teammate account) open PR #2 modifying `config/platform.yaml` and introducing the 3 realistic security/eval/FinOps defects outlined in `TEAMMATE_PROMPT.md` (using a distinct git author/committer identity for `multi_author: true`).
   - Review PR #2 in GitHub PR comments: flag every defect with `[BLOCKER]`, resolve the `config/platform.yaml` merge conflict cleanly, push fix commits + tests, answer all **5 Staff ADR stress-test questions** directly in the PR thread (and commit updates to `docs/`), and merge after CI turns green.
3. **PR #3 + Safe Revert PR (`fix/cache-bypass` -> `revert/cache-bypass`)**:
   - Merge a faulty hotfix PR (`fix/cache-bypass`), then remediate it via a clean GitHub **Revert** PR (`git revert -m 1 <merge-sha>`) targeting `main`—never disable branch protection or force-push `main`.
4. **Release Tag (`v1.0.0`)**:
   ```bash
   git checkout main
   git pull --ff-only origin main
   git tag -a v1.0.0 -m "capstone 7 staff platform submission"
   git push origin v1.0.0
   ```

---

## 4. Local Audit & Grading Submission

1. Pull full Git history locally (`git fetch --all --tags`) and run `git_audit.py` and `verify_capstone.py` from your `project-beelzebub-vc` checkout against your local clone:
   ```bash
   python3 /path/to/project-beelzebub-vc/capstones/tools/git_audit.py /path/to/local/cap-07-staff-platform --json --require-tag --require-revert --max-direct-main 0 > GIT_AUDIT.json
   python3 /path/to/project-beelzebub-vc/capstones/tools/verify_capstone.py --capstone cap-07 --repo /path/to/local/cap-07-staff-platform --json > VERIFY_REPORT.json
   ```
2. Export or save PR review threads (including your 5 Staff ADR stress-test defenses) to `PR_BOARD.md` or `PR_REVIEW_EXPORT.md` alongside GitHub Actions run status.
3. Submit `GIT_AUDIT.json`, PR thread notes, and repository files to the AI Grader with `capstones/cap-07/GRADER_PROMPT.md`, ensuring `"mode": "collab-github"` is set in `GRADE_REPORT.json`.
4. Import `GRADE_REPORT.json` in **Beelzebub -> Academy Roadmap -> Capstone Hub -> Import GRADE_REPORT.json**.
