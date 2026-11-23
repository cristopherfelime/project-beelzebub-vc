# Capstone 07 Specification: Grand Staff Platform (DE -> MLOps -> GenAI + Capacity Sheet & ADR)

- **Capstone ID:** `cap-07`
- **Act:** Act 7 — Staff System Design, Cloud FinOps, Security & Tech Leadership
- **Mode:** `collab-2` (2 AI Teammates: Feature Dev `Ezra Sim` + Staff Reviewer `Jasmin Reviewer`)
- **Difficulty:** `staff`
- **Estimated Effort:** 10-16 hours

---

## 1. Mission Brief

Unite every engineering discipline from Acts 0-7 into one **100% offline-testable, cloud-deployable AI & Data Engineering Platform**, then defend its 1x and 10x architecture through a multi-agent PR review workflow.

Your repository must integrate:
1. **DE Lakehouse Tier**: Polars / DuckDB batch ingestion from raw JSONL/CSV into partitioned Parquet with deterministic idempotency keys, Decimal monetary types, and schema validation.
2. **MLOps Feature & Vector Tier**: Point-in-time (`feature_ts <= event_ts`) feature retrieval + Hybrid BM25 + L2-normalized MRL Dense Vector Store (with `pgvector` `halfvec` SQL DDL + offline runnable adapter).
3. **GenAI Serving API Tier**: FastAPI (or WSGI/ASGI HTTP service) exposing RAG resolution + feature lookup, protected by **ingress PII scrubbing**, **Redis-compatible exact/safe-semantic caching**, **circuit breaker graceful degradation**, **Pydantic v2 structured output**, and **indirect prompt-injection defense**.
4. **Cloud Deployment, IAM & FinOps Manifests**:
   - Kubernetes Deployment + HPA YAML (explicit CPU/memory requests & limits avoiding BestEffort eviction and Exit 137).
   - Cloud Run service YAML (`autoscaling.knative.dev/minScale: "0"`).
   - GitHub Actions CI/CD workflow using **OIDC Workload Identity Federation** (zero static JSON Service Account keys, immutable SHA256 image digest pinning).
5. **Eval CI Regression Gate**: Offline `ci_gate` verifying `Recall@5`, `MRR`, `InjectionBlockRate`, `SchemaPassRate`, and order-swapped debiased pairwise comparison.
6. **System Analysis & Staff Architecture Artifacts**:
   - `docs/CAPACITY_SHEET.md` — full step-by-step back-of-the-envelope capacity math at 1x and 10x.
   - `docs/ADR-001-platform-architecture.md` — Staff ADR defending trade-offs, door reversibility, and explicit supersede triggers.

---

## 2. Repository Structure

```text
cap-07-staff-platform/
├── .gitignore
├── README.md
├── config/
│   └── platform.yaml                         # Shared config (intentional conflict target in sim)
├── docs/
│   ├── CAPACITY_SHEET.md                     # DAU -> QPS -> BW -> 3yr disk -> Redis -> Shards -> HNSW -> RPO/RTO
│   └── ADR-001-platform-architecture.md      # Context / Decision / Options / Consequences / Doors / Triggers
├── deploy/
│   ├── k8s-serving.yaml                      # Deployment (requests/limits, probes) + HPA
│   ├── cloudrun-service.yaml                 # Scale-to-zero Cloud Run (minScale: "0")
│   └── sql/001_schema_pgvector.sql           # OLTP Outbox + PIT features + halfvec/MRL pgvector HNSW
├── .github/workflows/
│   └── ci-deploy.yml                         # Offline tests + Eval CI Gate + OIDC WIF deploy template
├── src/
│   ├── de_ingest.py                          # Polars/DuckDB Parquet pipeline + Decimal + deterministic keys
│   ├── feature_vector_store.py               # ASOF PIT join + BM25 + MRL L2-norm + RRF fusion
│   ├── pii_security.py                       # Pre-log / pre-embed / pre-LLM PII redactor
│   ├── serving_api.py                        # FastAPI/service + cache + circuit breaker + Pydantic guardrails
│   └── eval_gate.py                          # Decoupled Recall@k + debiased order-swapped judge + exit(1) gate
└── tests/
    ├── test_de_and_pit.py
    ├── test_pii_and_guardrails.py
    ├── test_serving_and_manifests.py         # Validates K8s QoS, Cloud Run minScale=0, zero SA JSON keys
    └── test_eval_gate.py
```

---

## 3. System Analysis Artifacts (Mandatory Content)

### A. `docs/CAPACITY_SHEET.md`
Must show every intermediate formula step for BOTH **1x Baseline** (e.g., 200k DAU) and **10x Scale** (e.g., 2M DAU):
1. **Traffic**: `DAU -> avg read/write QPS -> peak QPS (3x-5x diurnal factor)`.
2. **Bandwidth**: Ingress + egress MB/s at average payload size.
3. **3-Year Storage**: `daily_gb * 365 * 3 * index_overhead * replication_factor` (separating hot OLTP vs cold GCS Parquet).
4. **Redis Hot-Set RAM**: 20% daily working set + metadata overhead + cache TTL policy.
5. **Sharding & Read Replicas**: Consistent-hashed shard count (`total_tb / max_tb_per_shard` and write QPS per primary) + read replica fan-out (`peak_read_qps * cache_miss_rate / replica_capacity`).
6. **Vector Index Memory**: `N_chunks * (D * bytes_per_dim + HNSW_M * 8) * 1.4` comparing `vector(1024)` vs `halfvec(1024)`.
7. **Backup & DR Table**: Continuous WAL archiving + snapshots specifying concrete **RPO** and **RTO** targets.

### B. `docs/ADR-001-platform-architecture.md`
Must rigorously compare and defend:
1. **Postgres (`pgvector halfvec` / MRL `vector`) vs Vertex AI Vector Search / Qdrant** — quantified RAM, $ cost, tenant ACL filtering, and crossover vector count/latency triggers.
2. **DuckDB + Polars vs Managed Dataproc / Spark** — dataset size, runtime, JVM overhead, and $/run crossover triggers.
3. **Cloud Run (`minScale=0`) vs GKE Autopilot** — bursty vs steady-state CPU/GPU utilization and $300 trial credit survival.
4. **Reversible ("Two-Way Door") vs Irreversible ("One-Way Door") Decisions** — adapter interfaces isolating vendor lock-in, shard key & schema commitments, and rollback plan.
5. **FinOps & Security Commitments** — Redis caching, tiered model routing, circuit breakers, OIDC WIF, and ingress PII scrubbing.

---

## 4. Mode A: 2-Teammate Local Simulation Workflow

Provision the offline bare-remote simulation with `Ezra Sim` (`workspace-teammate`) and `Jasmin Reviewer` (`workspace-reviewer`):

```bash
python3 capstones/tools/setup_team_sim.py --capstone cap-07 --out ~/beelzebub-capstones/cap-07 --teammates 2
```

Follow `capstones/cap-07/TEAMMATE_PROMPT.md` step-by-step:
1. Build PR #1 (`feat/platform-core` + `docs/CAPACITY_SHEET.md` + `docs/ADR-001-platform-architecture.md`) in `workspace-you/` and push to `origin`.
2. Run **Agent 1 (`Ezra Sim` in `workspace-teammate/`)** to open PR #2 (`feat/eval-and-deploy-adapter`), intentionally planting **3 production defects** (exported `roles/editor` JSON key + raw PII logs, biased unswapped LLM judge omitting `Recall@5`, Cloud Run `minScale: "2"` + unbounded K8s limits) and modifying `config/platform.yaml` for a real merge conflict.
3. Run **Agent 2 (`Jasmin Reviewer` in `workspace-reviewer/`)** to audit PR #1 and PR #2 in `PR_BOARD.md`, block merge until you identify and fix all 3 defects + resolve the merge conflict cleanly, and pose **5 quantitative Staff ADR stress-test questions**.
4. Answer all 5 questions in `PR_BOARD.md` / `docs/ADR-001-platform-architecture.md` & `docs/CAPACITY_SHEET.md`, push fixes, and merge via `--no-ff` onto `main` (`BEELZEBUB_SIM_ADMIN=1 git push origin main`).
5. Have `Ezra Sim` merge a faulty hotfix PR (`fix/cache-bypass`) onto `main`, then practice a **safe forward `git revert -m 1 <merge-sha>` PR** (never `git reset --hard` / `--force` on `main`!).
6. Tag the verified final commit on `main`:
   ```bash
   git tag -a v1.0.0 -m "capstone 7 staff platform release"
   BEELZEBUB_SIM_ADMIN=1 git push origin main --tags
   ```
7. Audit `origin.git`:
   ```bash
   python3 capstones/tools/git_audit.py ~/beelzebub-capstones/cap-07/origin.git --json --require-tag --require-revert --max-direct-main 0 > GIT_AUDIT.json
   ```

(Prefer real GitHub? Follow `capstones/cap-07/GITHUB_MODE.md` for Mode B.)

---

## 5. Grading & Submission

1. Run your complete offline test suite (`pytest -v`) and `eval_gate`.
2. Pass `GIT_AUDIT.json`, `PR_BOARD.md` (or GitHub PR exports), your repository, and `capstones/cap-07/GRADER_PROMPT.md` to your AI Grader to emit `GRADE_REPORT.json` (`"mode": "collab-local"` or `"collab-github"`).
3. Import `GRADE_REPORT.json` in the Beelzebub UI under **Academy Roadmap -> Capstone Hub -> Import GRADE_REPORT.json**.
