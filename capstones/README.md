# Beelzebub v3 Capstones, Starter Datasets & Verifier Tools

Every Beelzebub v3 Act finishes with a hands-on Capstone mission graded on both **technical engineering deliverables** and **Git collaboration hygiene** (clean branching, Conventional Commits, pull-request reviews, safe reverts, release tags, and zero leaked secrets).

All Capstone tooling in `capstones/tools/` runs **100% offline** using the **Python 3.12 standard library only** (`git` CLI required on `PATH`, plus optional `pytest` when running test suites).

---

## Bundled Starter Datasets (`capstones/datasets/`)

Realistic, compact (`< 25 KB`), deterministic dirty datasets are bundled under `capstones/datasets/` so you can test edge cases immediately offline:

- `capstones/datasets/cap-00/`:
  - `orders_dirty.csv` (UTF-8 BOM `\ufeff`, `0.10`/`0.20` float-precision traps, negative/NaN/Infinity amounts, excess decimals, missing currency)
  - `events_dirty.jsonl` (truncated/corrupt poison-pill JSON lines, wrong types, duplicate natural keys)
- `capstones/datasets/cap-01/`:
  - `day1_orders.jsonl`, `day2_orders.jsonl` (multi-day orders, quarantine rows, day-2 correction backfill)
  - `merchants_day1.csv`, `merchants_day2_multichange.csv` (multiple chronological updates for the same `merchant_id` within a single backfill batch)
- `capstones/datasets/cap-02/`:
  - `cdc_stream_out_of_order.jsonl` (out-of-order `version=3` arriving before `version=1`, poison pills, ultra-late watermark event, skewed hot merchant key)
- `capstones/datasets/cap-03/`:
  - `generate_events.py` (stdlib deterministic NDJSON/CSV generator producing 50,000 skewed merchant rows + poison pills for Go/Rust benchmarking)
- `capstones/datasets/cap-04/`:
  - `fraud_labels.csv` (200 chronological events with 3% fraud, regional code-switched slice, and cold-start users)
  - `feature_history.csv` (valid `< 24h` historical rows plus intentionally injected `feature_ts > event_ts` future leak rows and `> 24h` stale TTL rows)
- `capstones/datasets/cap-05/`:
  - `baseline_features.csv` and `drifted_features.csv` (compact 120-row reference & drifted distributions triggering `compute_psi > 0.25` + feature nulls)
- `capstones/datasets/cap-06/`:
  - `runbooks_corpus.jsonl` (20 fintech/ops runbooks with exact error codes, regional terms, and 2 indirect prompt-injection chunks)
  - `golden_v1.jsonl` (20 stratified golden queries across `exact_code`, `semantic_paraphrase`, `regional_terms`, and `prompt_injection`)
- `capstones/datasets/cap-07/`:
  - `README.md`, `sample_events.jsonl`, and `sample_runbooks.jsonl` (integrated mini-bundle referencing upstream capstone packs and seeding multi-tenant PII/RAG fixtures)

---

## Solo & Team AI-Grader Workflow

Regardless of whether you build solo or in team simulation mode, grading follows the same 4-step loop:

1. **Build and commit cleanly** inside your capstone repository (using feature branches, Conventional Commits, tests, and annotated tags).
2. **Run the deterministic Git & Hygiene Auditor (`git_audit.py`) and Capstone Verifier (`verify_capstone.py`)**:
   ```bash
   python3 capstones/tools/git_audit.py /path/to/your/repo --json --require-tag > GIT_AUDIT.json
   python3 capstones/tools/verify_capstone.py --capstone cap-00 --repo /path/to/your/repo --json --out VERIFY_REPORT.json
   ```
   Key `git_audit.py` policy flags & checks:
   - `--require-tag` — fail policy check if no annotated Git tag exists (`annotated_tag_count >= 1`).
   - `--require-revert` — fail policy check unless at least one `revert:` / `Revert "..."` commit exists **with a non-empty file diff** (`real_revert_commits >= 1`; `--allow-empty` fakes are rejected).
   - `--max-direct-main N` — fail policy check if more than `N` single-parent commits were pushed straight to `main`.
   - `--min-conventional-rate R` — minimum Conventional Commit rate (default `0.80`; set `0.0` to disable). Emits `"conventional-commits"` inside `policy_checks` and affects `audit_passed`.
   - **Expanded Secret & File Hygiene:** Scans current `HEAD` and all reachable Git history for `.env`, `.envrc`, key files, private key headers, cloud/Git/Slack tokens, DB/cache URI credentials (`postgres://`, `mysql://`, `mongodb://`, `redis://`), `password`/`client_secret` assignments, JWTs, and tightened placeholder rules (high-entropy or `>= 24`-char secrets are never bypassed).
   - **`audit_digest`:** Emits a deterministic SHA-256 digest over core audit metrics (`head_sha`, `audit_passed`, `conventional_commit_rate`, `real_revert_commits`, `direct_main_commits`, `hygiene_clean`, `annotated_tag_count`).

   Key `verify_capstone.py` capabilities (`--capstone cap-00..cap-07`, `--repo`, `--json`, `--out`, `--skip-pytest`):
   - Loads `capstones/<cap-id>/GRADING_RUBRIC.json` (unified `passingScore: 80` / `maxScore: 100`).
   - Runs `git_audit.py` with per-capstone policy defaults (`--require-tag`, plus `--require-revert` for `cap-05`/`cap-07`).
   - On `cap-00`, verifies commit SHAs cited inside `BISECT_REPORT.md` exist in `git rev-list --all`.
   - Validates required files per capstone (including `deploy/sql/*.sql`/`sql/*.sql` and `HorizontalPodAutoscaler` YAML on `cap-07`), inspects `cap-05`/`cap-07` Kubernetes `Deployment` manifests (`spec.selector`, `template.metadata.labels`, `readinessProbe`, `livenessProbe`, `lifecycle.preStop`, `limits.memory >= 256Mi`), Cloud Run `minScale: "0"`, non-root `Dockerfile`, and zero static `"type": "service_account"` JSON keys or `roles/owner` grants using pure Python 3.12 stdlib.
   - Auto-detects `<repo>/.venv/bin/pytest`, `<repo>/venv/bin/pytest`, or offline `uv run pytest` before falling back to `sys.executable -m pytest`; executes `go test -race ./...` or `cargo test` on `cap-03` when `go`/`cargo` exists on `PATH` (only skipping when absent).
   - Computes rubric criterion deductions in `suggested_grade_skeleton` (`max_achievable_score`) across all failing checks for `cap-00`..`cap-07`.

3. **Feed `GIT_AUDIT.json`, `VERIFY_REPORT.json`, and the Capstone `GRADER_PROMPT.md` to your local/offline or CLI AI Grader** (e.g., Claude / Codex / Gemini CLI) to produce `GRADE_REPORT.json` matching the `CapstoneGradeRecord` schema.
4. **Import `GRADE_REPORT.json` into the Beelzebub UI**: open **Academy Roadmap -> Capstone Hub -> Import GRADE_REPORT.json** and paste the JSON to persist your rubric breakdown and mark the capstone passed (`>= 80` and `audit_passed: true`).

### Expected `GRADE_REPORT.json` Contract

```json
{
  "capstoneId": "cap-01",
  "mode": "solo",
  "graderAgent": "Ezra Reviewer",
  "totalScore": 92,
  "maxScore": 100,
  "passed": true,
  "summary": "Clean multi-branch history, passing test suite, and zero secret leaks.",
  "rubricScores": [
    {
      "criterionId": "medallion-lazy-pipeline",
      "label": "Bronze-Silver-Gold Lazy Pushdown Pipeline",
      "score": 25,
      "maxScore": 25,
      "passed": true,
      "notes": "Polars scan_parquet pushdown and Hive partitions verified."
    }
  ],
  "gitHygieneNotes": ["Conventional commit rate: 100%", "Clean working tree"],
  "revisionRequests": [],
  "gradedAt": 1763900000000
}
```

---

## Local Offline Docker Compose Tracks (`cap-01`, `cap-02`, `cap-05`, `cap-06`, `cap-07`)

- **`cap-01` (`capstones/cap-01/docker-compose.yml`)**: Local MinIO object storage (`9000`/`9001`) + Postgres (`5432`) lakehouse simulation.
- **`cap-02` (`capstones/cap-02/docker-compose.yml`)**: Single-node Redpanda (`redpanda:9092` internal, `localhost:19092` external) + Postgres (`5432`).
- **`cap-05` (`capstones/cap-05/docker-compose.yml` + `prometheus.yml`)**: Run the FastAPI + ONNX serving container alongside a local Prometheus scraper (`api:8000/metrics`) at `$0` local cost.
- **`cap-06` (`capstones/cap-06/docker-compose.yml`)**: Optional local `pgvector/pgvector:pg16` (auto-loading `sql/001_pgvector_hybrid.sql`) + `redis:7-alpine` stack for live SQL/cache verification once images are cached, while deterministic unit and CI gate tests continue to pass 100% without Docker.
- **`cap-07` (`capstones/cap-07/docker-compose.yml` + `prometheus.yml`)**: Local `pgvector/pgvector:pg16` (mounting `./deploy/sql/001_schema_pgvector.sql`) + `redis:7-alpine` + Prometheus scraper stack.

---

## Mode A: Offline Local Bare-Remote Team Simulator

Use `capstones/tools/setup_team_sim.py` when you want realistic GitHub-style branch protection, multi-author PR workflows, merge conflicts, and code review **without touching GitHub or the internet**. Supports `--teammates 0..N` (0 = solo protected-`main`), repeatable `--member "Name <email>:role"`, `--seed-datasets`, and `--strict-hooks`.

### 1. Provision the Simulation

Solo protected-`main` or 1-teammate mode (You + Ezra Sim):

```bash
python3 capstones/tools/setup_team_sim.py \
  --capstone cap-02 \
  --out /tmp/beelzebub-sim-cap02 \
  --teammates 1 \
  --seed-datasets \
  --strict-hooks \
  --your-name "Jeremie" \
  --your-email "jeremie@sim.local"
```

Multi-agent custom cast mode (`--teammates 3` with repeatable `--member`):

```bash
python3 capstones/tools/setup_team_sim.py \
  --capstone cap-05 \
  --out /tmp/beelzebub-sim-cap05 \
  --teammates 3 \
  --member "Ezra Sim <ezra@sim.local>:developer" \
  --member "Jasmin Reviewer <jasmin@sim.local>:reviewer" \
  --member "Codex Auditor <codex@sim.local>:reviewer" \
  --seed-datasets \
  --strict-hooks
```

### 2. What `setup_team_sim.py` Creates

```text
<out>/
├── origin.git/                  # Bare central remote with protected main hook
│   └── hooks/pre-receive        # Rejects direct main pushes (+ deletes/force/secrets with --strict-hooks)
├── workspace-you/               # Your clone (tracks PR_BOARD.md + optional data/ in Git)
├── workspace-teammate/          # Slot 1 AI clone (when --teammates >= 1)
├── workspace-reviewer/          # Slot 2 AI clone (when --teammates >= 2)
└── workspace-agent-3/           # Slot 3+ AI clones (when --teammates >= 3)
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
5. **Audit and verify the finished repository**:
   ```bash
   python3 capstones/tools/git_audit.py /tmp/beelzebub-sim-cap02/origin.git --json --require-tag
   python3 capstones/tools/verify_capstone.py --capstone cap-02 --repo /tmp/beelzebub-sim-cap02/workspace-you --json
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
4. Tag milestones (`git tag -a v0.1.0 -m "capstone submission"`), pull `main` locally, and run `git_audit.py` and `verify_capstone.py` from `project-beelzebub-vc` against your local clone before submitting to the AI Grader.

---

## Running Capstone Tool Tests Offline

```bash
exercises/python/.venv/bin/pytest capstones/tools/test_capstone_tools.py -v
```
