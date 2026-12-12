# C · Practice that transfers to work

[Work ledger](README.md) · [Portfolio](04_PORTFOLIO.md)

Keep the original eight Acts and 54 chapter IDs. Proposed approach for C2 and C3 is a lazy supplemental lesson registry under `src/curriculum/` with stable practice IDs, prerequisites, estimated duration, visual and exercise references, checkpoint and next action. Link from `lessonGuides.ts`, relevant reader steps, roadmap Resources and capstones. Give these lessons the same reading controls as core lessons. Track them separately from historical chapter completion. If choosing full chapters instead, update Act data, slim index, filters, role maps, integrity counts, quiz balance, navigation and migration together.

## C1 · Optional local infrastructure

**Goal** — Learn to operate actual local software while keeping every existing offline path available.

1. Inventory `capstones/cap-{01,02,05,06,07}/docker-compose.yml`, the devcontainer and existing fixtures. Reuse services, data and terminology. Propose `local-labs/` for shared launchers, profiles and runbooks. Keep independent profiles with a documented low-memory sequential route. Pin compatible versions and record actual CPU, disk, memory and runtime requirements after measurement.
2. Supply a local preflight for Docker/Compose, cached images, packages, ports, RAM and optional model files. List missing prerequisites before starting. Respect offline mode with no pulls, downloads or implicit builds. Keep any separate provisioning instructions clearly optional. Use loopback-only ports, isolated networks, disposable project-scoped volumes, synthetic data and no real credentials. No privileged host access or global cleanup.
3. Each lab needs a one-page brief, architecture sketch, deterministic seed, start, readiness check, baseline measurement, controlled failure, learner task, machine check, explanation and scoped teardown. Provide equivalent CLI operations such as `check`, `up`, `seed`, `fault`, `verify` and `down` in a documented launcher. Restrict mutations to this lab's disposable resources. Refuse to reuse an unrelated existing project. Keep a recoverable failure log.
4. Roll out one profile at a time in this order. Include exact commands for the pinned tools, expected outputs and a before/after comparison.

| Profile and lesson link | Learner experience | Pass evidence |
| --- | --- | --- |
| PostgreSQL · 0.3, 2.6 | Reproduce a slow report and a blocked migration. Inspect plans and resolve contention | Correct results, useful index plan, transaction completes, no stranded sessions |
| dbt Core · 1.3, 1.7 | Build real models, snapshots and incremental changes with a cached adapter | Actual build and tests, corrected late update, stable second run |
| Airflow · 1.4 | Recover a failed partition and backfill without duplicate output | Successful task history, complete partitions and reconciled totals |
| Redpanda · 2.2, 2.3 | Restart a consumer mid-batch and handle duplicates and a malformed event | Final offsets, unique rows, quarantined record and drained lag |
| Spark · 2.5 | Run local Spark on skewed keys and compare two plans using its UI | Same aggregates, plan and measured task imbalance before and after |
| Kubernetes · 5.3 | Use a disposable local cluster with a deliberately unhealthy release | Correct context, readiness, successful rollback and bounded error measurements |
| Prometheus and Grafana · 5.4 | Correlate saturation with latency under bounded synthetic load | Reproducible dashboard, recorded latency percentiles and recovery |
| Local model · 6.3–6.5 | Compare retrieval strategies on held-out documents with a user-supplied, licensed local model | Model identifier and settings, retrieval metrics, grounded answers, latency and failure examples |

5. Integrate as contextual optional lab cards with copyable commands and report import. Browsers never control Docker or initiate network connections. Record simulation, local execution and optional cloud evidence separately. No requirement to activate GCP, a GPU, GitHub or a model provider.

**Exit** — For each available profile run from clean state through failure and recovery twice, then verify scoped teardown. Test missing images, port conflict, interruption and no Docker. Mark unavailable services untested. Include manifest validation and fixture tests in lightweight CI, with actual runtime checks separately selectable.

## C2 · Business analytics and inherited code

Use a synthetic merchant payments case shared with cap-01. Supply four short lessons, an executable exercise pack and one multi-file maintenance incident. New files could live under `exercises/analytics/` and `incidents/inc-12-revenue-reconciliation/`. Wire their registries, fixture tests, starter/work flows, help text and explicit practice commands. Update CI and documentation counts deliberately.

| Lesson | Work product | Acceptance example |
| --- | --- | --- |
| A disputed metric | Clarifying questions, metric definition, owner, grain, timezone, reporting cutoff and freshness target | Finance and product totals differ for an explainable reason |
| Reconciliation | SQL model with raw-to-report control totals, duplicates, partial refunds, cancellations and late settlement | Exact totals in integer minor units, residual explained by category and currency |
| Analytics delivery | Offline dashboard with date/merchant filters, KPI definitions, trend, breakdown, freshness and drill-through | Filtering reconciles to the ledger, empty states and accessible table work |
| Stakeholder handoff | Plain-language incident update, impact window, affected decisions and proposed fix | A reviewer can reproduce one disputed figure and identify the next owner |

- Include two currencies. Never add unlike currencies into a single monetary total. Provide the authoritative rule after initial requirements discovery. Example fixture for one currency has two settled orders of 10,000 and 5,000 minor units, a duplicate of the latter, a partial refund of 2,000 and one excluded cancellation. Net settled total is 13,000. Add a separate late correction and a local-midnight boundary case.
- Require the learner to construct queries and dashboard bindings. Provide an offline starter with a local table/chart alternative to optional Metabase. Compare underlying data numerically and review the explanation separately. Include an illustrative visualization of the difference between gross, settled and net.
- Set the incident in an unfamiliar small application containing ingestion, transformations, reporting and tests. Give an ambiguous ticket and noisy evidence. Require reproduction, a failing regression test, minimal patch, backfill plan, PR summary and response to one reviewer change. Hide the diagnosis until submission. Ensure plausible incorrect fixes fail and existing reports keep working.

**Exit** — A learner can trace a dashboard discrepancy back to raw records and explain it to a stakeholder. Use held-out cases and a review rubric for clarity, assumptions and audience.

## C3 · Mathematics for engineering decisions

Add six supplemental lessons with a visual experiment, a hand calculation, a small independent Python implementation, worked feedback after submission and a transfer question each. Keep examples tied to existing work. Suggested `src/engines/mathPractice.ts`, lazy React visual components, `exercises/math/` and tests. Reuse current formula and diagram primitives where appropriate.

| Concept | Visualization and intervention | Verification |
| --- | --- | --- |
| Vectors and linear algebra | Rotate two vectors, change magnitude, compare dot product and cosine in retrieval | Known orthogonal, parallel, zero-norm and truncated vector cases |
| Probability and distributions | Change prevalence and sample size in a seeded event histogram | Normalization, expected value and empirical variation |
| Conditional probability | Move fraud base rate with fixed sensitivity and specificity | Confusion counts, posterior probability and zero-denominator handling |
| Optimization and gradients | Change step size on a small loss surface, predict overshoot | Analytic versus finite difference gradient, convergence and divergence |
| Sampling and inference | Resample estimates and compare interval coverage and hypothesis tests | Fixed seed, null case, confidence interpretation and multiple-testing caution |
| Experimental design | Adjust effect size and variance, allocate groups, inspect stopping rules | Power calculation, imbalance warning, leakage and bias explanation |

Link vectors to Acts 4 and 6, probability and calibration to 4.1–4.3, experimentation to 4.6 and gradients to 4.7. Explicitly state assumptions and units. Give controls numeric inputs, readable axes, keyboard support, textual equivalents, reset and reduced motion. Verify independent known answers with numeric tolerances and finite outputs. Avoid requiring heavy scientific packages for baseline tasks.

**Exit** — Each lesson has an executable exercise and an unfamiliar application. A learner can explain the decision that changes when an input changes. Confirm lazy loading, mobile readability and lesson resume.
