/**
 * Lazy supplemental practice registry for C2 (Business Analytics & Inherited Code),
 * C3 (Mathematics for Engineering Decisions), and C1 (Optional Local Infrastructure cards).
 * Preserves the original 8 Acts and 54 core chapter IDs untouched.
 */

export type SupplementalSeriesId = 'analytics-c2' | 'math-c3';

export type SupplementalVisualKind =
  | 'analytics-reconciliation'
  | 'math-vectors'
  | 'math-probability'
  | 'math-conditional'
  | 'math-gradients'
  | 'math-sampling'
  | 'math-experiments';

export interface SupplementalHandCheck {
  prompt: string;
  unitLabel: string;
  expectedNumber: number;
  tolerance: number;
  workedExplanation: string;
}

export interface SupplementalTransferQuestion {
  prompt: string;
  options: readonly { id: string; label: string }[];
  correctOptionId: string;
  workedExplanation: string;
}

export interface SupplementalLessonSpec {
  id: string;
  series: SupplementalSeriesId;
  order: number;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  prerequisites: readonly string[];
  linkedChapters: readonly string[];
  linkedCapstones: readonly string[];
  exercisePath: string;
  exerciseCommand: string;
  incidentPath?: string;
  visualKind: SupplementalVisualKind;
  assumptionsAndUnits: string;
  decisionRule: string;
  sections: readonly { heading: string; body: string; bullets?: readonly string[] }[];
  handCheck: SupplementalHandCheck;
  transferQuestion: SupplementalTransferQuestion;
  nextActionLabel: string;
}

export interface LocalLabCardSpec {
  profileId: string;
  title: string;
  linkedChapters: readonly string[];
  summary: string;
  checkCmd: string;
  lifecycleCmd: string;
  offlineAlternative: string;
  ramMb: number;
}

export const OPTIONAL_LOCAL_LAB_CARDS: readonly LocalLabCardSpec[] = [
  {
    profileId: 'postgres',
    title: 'PostgreSQL Query Plan & Lock Contention',
    linkedChapters: ['ch-0-3', 'ch-2-6'],
    summary: 'Reproduce a slow sequential scan and a blocked DDL migration; resolve contention and verify index scan with zero stranded sessions.',
    checkCmd: 'python3 local-labs/labctl.py check --profile postgres --offline',
    lifecycleCmd: 'python3 local-labs/labctl.py verify --profile postgres --report /tmp/lab-postgres.json',
    offlineAlternative: 'Tier-1 SQL Crucible SQLite WASM EXPLAIN QUERY PLAN tab',
    ramMb: 512,
  },
  {
    profileId: 'dbt-core',
    title: 'dbt Core Models, Snapshots & Late Updates',
    linkedChapters: ['ch-1-3', 'ch-1-7'],
    summary: 'Run real dbt models and snapshots against a cached adapter, handle a late correction, and confirm an idempotent second run.',
    checkCmd: 'python3 local-labs/labctl.py check --profile dbt-core --offline',
    lifecycleCmd: 'python3 local-labs/labctl.py verify --profile dbt-core --report /tmp/lab-dbt.json',
    offlineAlternative: 'Tier-1 exercises/sql-de/dbt_mini_project DuckDB Jinja template simulator',
    ramMb: 512,
  },
  {
    profileId: 'airflow',
    title: 'Airflow Failed Partition & Idempotent Backfill',
    linkedChapters: ['ch-1-4'],
    summary: 'Recover a failed daily partition and execute a safe backfill without duplicating gold-table totals.',
    checkCmd: 'python3 local-labs/labctl.py check --profile airflow --offline',
    lifecycleCmd: 'python3 local-labs/labctl.py verify --profile airflow --report /tmp/lab-airflow.json',
    offlineAlternative: 'Tier-1 Data Engineering Lab Airflow Backfill & Flink simulator',
    ramMb: 1536,
  },
  {
    profileId: 'redpanda',
    title: 'Redpanda Mid-Batch Restart & Poison Pill DLQ',
    linkedChapters: ['ch-2-2', 'ch-2-3'],
    summary: 'Restart a consumer mid-batch, deduplicate replayed offsets, route one poison event to DLQ, and drain consumer lag.',
    checkCmd: 'python3 local-labs/labctl.py check --profile redpanda --offline',
    lifecycleCmd: 'python3 local-labs/labctl.py verify --profile redpanda --report /tmp/lab-redpanda.json',
    offlineAlternative: 'Tier-1 Data Engineering Lab Kafka/Redpanda Offset & DLQ Simulator',
    ramMb: 1024,
  },
  {
    profileId: 'spark',
    title: 'Local Spark Skewed Keys & Plan Comparison',
    linkedChapters: ['ch-2-5'],
    summary: 'Run local Spark on skewed merchant keys and compare un-salted vs salted/AQE stage task durations.',
    checkCmd: 'python3 local-labs/labctl.py check --profile spark --offline',
    lifecycleCmd: 'python3 local-labs/labctl.py verify --profile spark --report /tmp/lab-spark.json',
    offlineAlternative: 'Tier-1 Scala & Spark Lab Shuffle Skew & Catalyst Simulator',
    ramMb: 2048,
  },
  {
    profileId: 'kubernetes',
    title: 'Local Kubernetes Unhealthy Release & Rollback',
    linkedChapters: ['ch-5-3'],
    summary: 'Deploy a failing readiness probe release into a disposable local cluster, diagnose pod status, and roll back cleanly.',
    checkCmd: 'python3 local-labs/labctl.py check --profile kubernetes --offline',
    lifecycleCmd: 'python3 local-labs/labctl.py verify --profile kubernetes --report /tmp/lab-k8s.json',
    offlineAlternative: 'Tier-1 Git, GCP & K8s Lab Kubernetes Pod Sizing & Rollout Simulator',
    ramMb: 2048,
  },
  {
    profileId: 'prometheus-grafana',
    title: 'Prometheus & Grafana Saturation-Latency Correlation',
    linkedChapters: ['ch-5-4'],
    summary: 'Correlate worker queue saturation against p95/p99 latency under bounded synthetic load and verify post-mitigation recovery.',
    checkCmd: 'python3 local-labs/labctl.py check --profile prometheus-grafana --offline',
    lifecycleCmd: 'python3 local-labs/labctl.py verify --profile prometheus-grafana --report /tmp/lab-prom.json',
    offlineAlternative: 'Tier-1 MLOps Lab Drift & Latency SLO Simulator',
    ramMb: 1024,
  },
  {
    profileId: 'local-model',
    title: 'User-Supplied Local Model RAG Eval Comparison',
    linkedChapters: ['ch-6-3', 'ch-6-4', 'ch-6-5'],
    summary: 'Benchmark lexical vs hybrid retrieval on held-out documents using your own local licensed model file without cloud keys.',
    checkCmd: 'python3 local-labs/labctl.py check --profile local-model --offline',
    lifecycleCmd: 'python3 local-labs/labctl.py verify --profile local-model --report /tmp/lab-llm.json',
    offlineAlternative: 'Tier-1 MLOps/GenAI Lab Hybrid RAG & Rerank Evaluator',
    ramMb: 4096,
  },
];

export const SUPPLEMENTAL_LESSONS: readonly SupplementalLessonSpec[] = [
  // ======================== C2 · BUSINESS ANALYTICS & INHERITED CODE ========================
  {
    id: 'supp-c2-disputed-metric',
    series: 'analytics-c2',
    order: 1,
    title: 'A Disputed Metric: Grain, Cutoff & Owner',
    subtitle: 'Why Finance and Product report different revenue totals for the exact same day.',
    estimatedMinutes: 15,
    prerequisites: ['ch-1-2', 'ch-1-3'],
    linkedChapters: ['ch-1-2', 'ch-1-3', 'ch-1-7'],
    linkedCapstones: ['cap-01'],
    exercisePath: 'exercises/analytics/',
    exerciseCommand: 'python3 exercises/kata.py test analytics --target practice --report /tmp/analytics-report.json',
    incidentPath: 'incidents/inc-12-revenue-reconciliation/',
    visualKind: 'analytics-reconciliation',
    assumptionsAndUnits:
      'All monetary amounts are exact integer minor units (100 sen = MYR 1.00; 100 cents = SGD 1.00). Unlike currencies are NEVER summed together.',
    decisionRule:
      'Before patching SQL, lock the metric owner, event grain, settlement inclusion rule, timezone cutoff (+08:00 vs UTC), and freshness SLA in writing.',
    sections: [
      {
        heading: 'Clarifying Questions Before Touching Code',
        body: 'When Finance says May 1 revenue was MYR 130.00 and Product says MYR 170.00, both queries may be bug-free under different implicit rules. Every revenue KPI requires five explicit fields:',
        bullets: [
          'Metric owner & decision supported (accounting close vs growth funnel)',
          'Entity grain (one unique event_id per settlement line, never raw webhook rows)',
          'Timezone & reporting cutoff (Asia/Kuala_Lumpur +08:00 midnight vs UTC midnight)',
          'Lifecycle filter (gross orders vs settled orders vs net after refunds and cancellations)',
          'Freshness target & late-arrival restatement window (e.g., 14-day late refund policy)',
        ],
      },
    ],
    handCheck: {
      prompt:
        'Using the interactive ledger below on 2026-05-01 for MYR, compute the absolute minor-unit difference between Product (UTC cutoff) and Finance (Asia/Kuala_Lumpur +08:00 cutoff).',
      unitLabel: 'MYR minor units (sen)',
      expectedNumber: 4000,
      tolerance: 0,
      workedExplanation:
        'Event evt-myr-005 occurred at 2026-05-01T16:30:00Z, which is 2026-05-02 00:30 +08:00. UTC counts its 4,000 minor units in May 1 (net 17,000), while local +08:00 counts it in May 2 (May 1 net 13,000). Difference = 4,000 minor units.',
    },
    transferQuestion: {
      prompt:
        'A merchant operates in both MYR and SGD. An executive asks for "one combined total daily net revenue card" without specifying an FX rate table. What is the correct engineering response?',
      options: [
        { id: 'sum', label: 'Sum raw minor units across MYR and SGD and label it "Units".' },
        { id: 'split', label: 'Display separate MYR and SGD totals by default; only combine if Finance approves a versioned daily FX rate table and base currency.' },
        { id: 'float', label: 'Hardcode 3.3 in the SQL view and cast to FLOAT.' },
      ],
      correctOptionId: 'split',
      workedExplanation:
        'Adding unlike currencies produces meaningless numbers. Keep native-currency integer minor units separate unless converting via an audited, dated FX rate contract.',
    },
    nextActionLabel: 'Continue to Reconciliation Control Totals',
  },
  {
    id: 'supp-c2-reconciliation',
    series: 'analytics-c2',
    order: 2,
    title: 'Raw-to-Report Reconciliation & Control Totals',
    subtitle: 'Accounting for duplicates, partial refunds, cancellations, and late settlement adjustments.',
    estimatedMinutes: 20,
    prerequisites: ['ch-1-2', 'ch-1-3'],
    linkedChapters: ['ch-1-3', 'ch-1-7'],
    linkedCapstones: ['cap-01'],
    exercisePath: 'exercises/analytics/',
    exerciseCommand: 'python3 exercises/kata.py test analytics --target practice --report /tmp/analytics-report.json',
    incidentPath: 'incidents/inc-12-revenue-reconciliation/',
    visualKind: 'analytics-reconciliation',
    assumptionsAndUnits:
      'Control identity per currency: gross_raw_orders - duplicates - cancellations = settled_gross; settled_gross - refunds + late_adjustments = net_settled (exact integer minor units).',
    decisionRule:
      'Every dollar dropped between raw ingestion and gold reports must map to a named residual bucket (duplicate, cancelled, refund, late cutoff) so residual unexplained drift equals exactly 0.',
    sections: [
      {
        heading: 'Closing the Ledger Waterfall',
        body: 'In the C2 merchant ledger for MYR on 2026-05-01 (+08:00): two settled orders (10,000 + 5,000), one duplicate replay (5,000), one excluded cancellation (3,500), and one partial refund (2,000) produce gross raw 23,500 -> settled 15,000 -> net settled 13,000 minor units.',
        bullets: [
          'Deduplicate by immutable event_id before summing amounts.',
          'Keep refunds and cancellations in separate columns rather than silent WHERE drops.',
          'Track late settlement corrections in their own column so restatements stay auditable.',
        ],
      },
    ],
    handCheck: {
      prompt:
        'On 2026-05-01 (Asia/Kuala_Lumpur cutoff), what is the exact MYR net settled total in minor units after excluding duplicates and cancellations and subtracting the partial refund?',
      unitLabel: 'MYR minor units (sen)',
      expectedNumber: 13000,
      tolerance: 0,
      workedExplanation:
        'Settled orders (10,000 + 5,000 = 15,000) minus duplicate excluded (5,000) and cancelled excluded (3,500) already omitted, minus partial refund (2,000) = 13,000 minor units (MYR 130.00).',
    },
    transferQuestion: {
      prompt:
        'If a nightly reconciliation check shows unexplained residual = +5,000 minor units on MYR after an upstream webhook retry storm, which defect is most likely?',
      options: [
        { id: 'dup', label: 'A replayed settled order event_id was summed twice before deduplication.' },
        { id: 'tz', label: 'Rounding error from integer division.' },
        { id: 'zero', label: 'A zero-denominator percentage formula.' },
      ],
      correctOptionId: 'dup',
      workedExplanation:
        'Webhook retry storms create duplicate event_ids. Deduplicating before aggregation keeps residual drift at 0.',
    },
    nextActionLabel: 'Continue to Analytics Delivery',
  },
  {
    id: 'supp-c2-analytics-delivery',
    series: 'analytics-c2',
    order: 3,
    title: 'Offline Analytics Delivery & Reconciled Dashboards',
    subtitle: 'Filters, KPI definitions, empty states, and drill-through that reconcile 1:1 to the ledger.',
    estimatedMinutes: 15,
    prerequisites: ['supp-c2-reconciliation'],
    linkedChapters: ['ch-1-3', 'ch-1-5'],
    linkedCapstones: ['cap-01'],
    exercisePath: 'exercises/analytics/',
    exerciseCommand: 'python3 exercises/kata.py test analytics --target practice --report /tmp/analytics-report.json',
    visualKind: 'analytics-reconciliation',
    assumptionsAndUnits:
      'Every dashboard KPI card must reconcile identically to the filtered drill-through table rows beneath it.',
    decisionRule:
      'Never ship a chart whose filter predicates differ from its underlying ledger drill-through or hide empty-state filter combinations.',
    sections: [
      {
        heading: 'Dashboard Engineering Checklist',
        body: 'Whether using this offline ledger viewer or an optional local BI tool like Metabase, engineers are responsible for numeric parity between top-line KPIs and row-level drill-through.',
        bullets: [
          'Display freshness timestamp, currency tag, and cutoff timezone beside every KPI.',
          'Handle zero-row filter combinations explicitly (e.g., Merchant Kuala Coffee filtered to SGD -> clear empty state, never NaN).',
          'Expose gross, settled, and net bars together so stakeholders see refund and cancellation drag immediately.',
        ],
      },
    ],
    handCheck: {
      prompt:
        'Filter the dashboard below to Currency = SGD and Date = All dates. What is Marina Tea House net settled revenue in SGD minor units?',
      unitLabel: 'SGD minor units (cents)',
      expectedNumber: 12800,
      tolerance: 0,
      workedExplanation:
        'SGD settled orders: 8,000 (May 1) + 6,000 (May 2) = 14,000; minus refund 1,200 = 12,800 minor units (SGD 128.00).',
    },
    transferQuestion: {
      prompt:
        'Filtering the dashboard to Merchant = "Kuala Coffee Roasters" AND Currency = "SGD" matches zero events. What should the UI display?',
      options: [
        { id: 'empty', label: 'An explicit empty-state notice ("0 matching events for current filters") with 0 KPI errors and no NaN.' },
        { id: 'fallback', label: 'Silently ignore the currency filter and show MYR numbers.' },
        { id: 'crash', label: 'Show NaN% refund rate so the user notices.' },
      ],
      correctOptionId: 'empty',
      workedExplanation:
        'Silent filter fallback misleads executives into reading MYR as SGD; empty states and zero-denominator guards keep dashboards trustworthy.',
    },
    nextActionLabel: 'Continue to Stakeholder Handoff & Inherited Code',
  },
  {
    id: 'supp-c2-stakeholder-handoff',
    series: 'analytics-c2',
    order: 4,
    title: 'Stakeholder Handoff & Inherited Code Maintenance',
    subtitle: 'Diagnosing an unfamiliar reporting service, proving a regression test, and writing a plain-language update.',
    estimatedMinutes: 25,
    prerequisites: ['supp-c2-analytics-delivery'],
    linkedChapters: ['ch-0-4', 'ch-1-7'],
    linkedCapstones: ['cap-01'],
    exercisePath: 'incidents/inc-12-revenue-reconciliation/',
    exerciseCommand: 'python3 incidents/arena.py start inc-12-revenue-reconciliation && python3 incidents/arena.py verify inc-12-revenue-reconciliation --target work --report /tmp/inc12-report.json',
    incidentPath: 'incidents/inc-12-revenue-reconciliation/',
    visualKind: 'analytics-reconciliation',
    assumptionsAndUnits:
      'Incident updates state exact impact window, affected currencies/decisions, minimal verified fix, backfill scope, and next owner without jargon.',
    decisionRule:
      'In inherited code, reproduce the disputed figure with a failing regression test FIRST, keep existing reports unbroken, and communicate impact before deploying backfill.',
    sections: [
      {
        heading: 'Four-Part Stakeholder Incident Note',
        body: 'After fixing `incidents/inc-12-revenue-reconciliation/`, your PR summary and stakeholder update must allow a reviewer to reproduce one disputed figure in under 2 minutes:',
        bullets: [
          'Impact window & affected decisions (which dates, currencies, and finance/product reports drifted)',
          'Root cause in plain English (what the inherited code did wrong vs authoritative rule)',
          'Verification & backfill plan (failing-then-passing regression test + idempotent partition rerun)',
          'Next owner & follow-up guardrail (monitoring assertion on raw-to-gold residual == 0)',
        ],
      },
    ],
    handCheck: {
      prompt:
        'On 2026-05-02 (Asia/Kuala_Lumpur cutoff) for MYR, including the late adjustment (-500), what is the exact MYR net settled total in minor units?',
      unitLabel: 'MYR minor units (sen)',
      expectedNumber: 3500,
      tolerance: 0,
      workedExplanation:
        'evt-myr-005 (4,000 minor units, occurring 00:30+08 on May 2) plus evt-myr-006 late adjustment (-500) = 3,500 minor units (MYR 35.00).',
    },
    transferQuestion: {
      prompt:
        'A reviewer asks you to also rewrite an unrelated module while fixing a live Finance reconciliation incident. What is the strongest engineering response?',
      options: [
        { id: 'minimal', label: 'Keep the incident PR minimal with the failing-then-passing regression test and open a separate tracked cleanup PR so rollback stays low-risk.' },
        { id: 'bundle', label: 'Refactor the entire repository inside the hotfix PR to save time.' },
        { id: 'skip-test', label: 'Ship the patch without a regression test and run the backfill manually.' },
      ],
      correctOptionId: 'minimal',
      workedExplanation:
        'Minimal, regression-tested patches isolate blast radius and make rollbacks clean; separate non-urgent refactors into their own PR.',
    },
    nextActionLabel: 'Run incidents/inc-12-revenue-reconciliation in your terminal',
  },

  // ======================== C3 · MATHEMATICS FOR ENGINEERING DECISIONS ========================
  {
    id: 'supp-c3-vectors',
    series: 'math-c3',
    order: 5,
    title: 'Vectors, Norms & Retrieval Similarity',
    subtitle: 'Why dot product, cosine similarity, and Matryoshka truncation re-normalization change RAG rankings.',
    estimatedMinutes: 15,
    prerequisites: ['ch-4-1'],
    linkedChapters: ['ch-4-1', 'ch-6-3'],
    linkedCapstones: ['cap-06'],
    exercisePath: 'exercises/math/',
    exerciseCommand: 'python3 exercises/kata.py test math --target practice --report /tmp/math-report.json',
    visualKind: 'math-vectors',
    assumptionsAndUnits:
      'Vectors live in R^d with Euclidean L2 norm ||v||_2 = sqrt(sum(v_i^2)). Cosine similarity = (a . b) / (||a||_2 ||b||_2), undefined (null) when either vector has zero norm.',
    decisionRule:
      'Use dot product only on unit-normalized embeddings; after truncating Matryoshka (MRL) vectors, L2 re-normalize before indexing or dot-product ranking changes relative order.',
    sections: [
      {
        heading: 'Retrieval Decision Impact',
        body: 'Scaling a document vector by 2x doubles its dot product without changing its angle (cosine similarity stays identical). When truncating embeddings from 1536d to 256d, sub-vectors lose unit norm and must be re-normalized.',
      },
    ],
    handCheck: {
      prompt:
        'Compute the cosine similarity between query a = [3, 4] and document b = [6, 8].',
      unitLabel: 'cosine similarity [-1, 1]',
      expectedNumber: 1,
      tolerance: 0.001,
      workedExplanation:
        'a . b = 3*6 + 4*8 = 50; ||a|| = 5, ||b|| = 10; cosine = 50 / (5 * 10) = 1.0 (parallel vectors).',
    },
    transferQuestion: {
      prompt:
        'Your team truncates 1536-dim embeddings to 256 dims and stores them in a pgvector inner-product (<#>) index without re-normalizing. What happens?',
      options: [
        { id: 'skew', label: 'Chunks with larger residual 256-dim L2 norms get artificially boosted over better-aligned chunks.' },
        { id: 'same', label: 'Inner product and cosine remain identical because the original 1536-dim vectors were normalized.' },
        { id: 'zero', label: 'All dot products become zero.' },
      ],
      correctOptionId: 'skew',
      workedExplanation:
        'Truncating a unit vector produces a sub-vector with norm <= 1 that varies per document, skewing raw inner-product scores until re-normalized.',
    },
    nextActionLabel: 'Continue to Probability & Distributions',
  },
  {
    id: 'supp-c3-probability',
    series: 'math-c3',
    order: 6,
    title: 'Probability, Distributions & Empirical Noise',
    subtitle: 'How prevalence and sample size shape variance in event counts and SLA error budgets.',
    estimatedMinutes: 15,
    prerequisites: ['ch-4-1'],
    linkedChapters: ['ch-4-1', 'ch-4-2'],
    linkedCapstones: ['cap-04'],
    exercisePath: 'exercises/math/',
    exerciseCommand: 'python3 exercises/kata.py test math --target practice --report /tmp/math-report.json',
    visualKind: 'math-probability',
    assumptionsAndUnits:
      'Independent Bernoulli events with prevalence p in [0, 1] over sample size n give Binomial(n, p): E[X] = n*p, SD[X] = sqrt(n*p*(1-p)). Histogram probabilities sum to 1.0.',
    decisionRule:
      'Never declare an incident or model regression on small-n event counts without comparing the observed shift against expected binomial sampling noise sqrt(n*p*(1-p)).',
    sections: [
      {
        heading: 'Separating Signal From Finite-Sample Noise',
        body: 'When a rare 2% event occurs 3 times in a 50-request canary instead of 1 time, the empirical rate jumps from 2% to 6% even though 3 hits is well within normal binomial noise.',
      },
    ],
    handCheck: {
      prompt:
        'For a batch of n = 40 independent events with prevalence p = 0.25, what is the exact expected count E[X]?',
      unitLabel: 'expected events',
      expectedNumber: 10,
      tolerance: 0.001,
      workedExplanation: 'E[X] = n * p = 40 * 0.25 = 10 events (theoretical SD = sqrt(40 * 0.25 * 0.75) ~= 2.74).',
    },
    transferQuestion: {
      prompt:
        'Doubling the canary sample size from n = 100 to n = 400 (at fixed prevalence p) changes the standard error of the observed error rate by what factor?',
      options: [
        { id: 'half', label: 'Cuts standard error in half (factor of 1 / sqrt(4) = 0.5).' },
        { id: 'quarter', label: 'Reduces standard error by 4x.' },
        { id: 'double', label: 'Doubles the standard error.' },
      ],
      correctOptionId: 'half',
      workedExplanation:
        'Rate standard error is sqrt(p*(1-p)/n), so quadrupling n cuts standard error by sqrt(4) = 2x.',
    },
    nextActionLabel: 'Continue to Conditional Probability & Bayes',
  },
  {
    id: 'supp-c3-conditional',
    series: 'math-c3',
    order: 7,
    title: 'Conditional Probability, Base Rates & Precision',
    subtitle: 'Why a 95%-accurate fraud detector still floods ops queues when fraud prevalence is 0.5%.',
    estimatedMinutes: 15,
    prerequisites: ['supp-c3-probability'],
    linkedChapters: ['ch-4-2', 'ch-4-3'],
    linkedCapstones: ['cap-04'],
    exercisePath: 'exercises/math/',
    exerciseCommand: 'python3 exercises/kata.py test math --target practice --report /tmp/math-report.json',
    visualKind: 'math-conditional',
    assumptionsAndUnits:
      'Base rate p = P(fraud), sensitivity = P(alert | fraud), specificity = P(clear | legit). Posterior precision P(fraud | alert) = TP / (TP + FP), returning null when TP + FP = 0.',
    decisionRule:
      'Set decision thresholds using posterior precision and business false-positive vs false-negative cost, never raw accuracy or ROC-AUC alone under class imbalance.',
    sections: [
      {
        heading: 'The Base-Rate Paradox in Production Alerts',
        body: 'In 10,000 transactions with 1% fraud (100 fraud, 9,900 legit), 90% sensitivity catches 90 frauds (TP=90) while 95% specificity still triggers 495 false alarms (FP=495), leaving alert precision at only 15.4%.',
      },
    ],
    handCheck: {
      prompt:
        'In 10,000 transactions with 1% fraud base rate, 90% sensitivity, and 95% specificity, what is the posterior precision P(fraud | alert) in percent (rounded to 1 decimal)?',
      unitLabel: 'percent (%)',
      expectedNumber: 15.4,
      tolerance: 0.2,
      workedExplanation:
        'TP = 100 * 0.90 = 90; FP = 9,900 * 0.05 = 495; Precision = 90 / (90 + 495) = 90 / 585 = 15.38% (~15.4%).',
    },
    transferQuestion: {
      prompt:
        'A fraud model outputs 0 alerts on a test slice (TP = 0, FP = 0). How should your offline evaluator report precision?',
      options: [
        { id: 'null', label: 'Report null / undefined (or explicit 0.0 with zero-predicted-positive warning), never crash with ZeroDivisionError or silently report 100%.' },
        { id: 'one', label: 'Report 100% precision because there were zero false positives.' },
        { id: 'drop', label: 'Delete the slice from the evaluation report.' },
      ],
      correctOptionId: 'null',
      workedExplanation:
        '0/0 is undefined; treating it as 100% hides a dead model that predicts negative for every transaction.',
    },
    nextActionLabel: 'Continue to Optimization & Gradients',
  },
  {
    id: 'supp-c3-gradients',
    series: 'math-c3',
    order: 8,
    title: 'Optimization, Gradients & Learning-Rate Stability',
    subtitle: 'Comparing analytic vs finite-difference gradients and predicting step-size overshoot.',
    estimatedMinutes: 15,
    prerequisites: ['ch-4-7'],
    linkedChapters: ['ch-4-7'],
    linkedCapstones: ['cap-04', 'cap-05'],
    exercisePath: 'exercises/math/',
    exerciseCommand: 'python3 exercises/kata.py test math --target practice --report /tmp/math-report.json',
    visualKind: 'math-gradients',
    assumptionsAndUnits:
      'Quadratic loss L(x) = 0.5 * k * x^2 (curvature k > 0) has analytic gradient dL/dx = k * x and update x_{t+1} = x_t - eta * k * x_t. Converges iff 0 < eta < 2/k.',
    decisionRule:
      'When training loss explodes or oscillates, lower the learning rate below 2/L_max (or clip gradients) and verify custom backward passes against central finite differences.',
    sections: [
      {
        heading: 'Why Step Size > 2/k Diverges',
        body: 'Each gradient step multiplies the error by (1 - eta * k). When |1 - eta * k| >= 1 (i.e., eta >= 2/k), every update overshoots the minimum further than where it started.',
      },
    ],
    handCheck: {
      prompt:
        'For L(x) = 0.5 * k * x^2 with curvature k = 4, what is the critical step size eta_crit = 2 / k above which gradient descent diverges?',
      unitLabel: 'step size eta',
      expectedNumber: 0.5,
      tolerance: 0.001,
      workedExplanation:
        'eta_crit = 2 / k = 2 / 4 = 0.5. Any step size strictly greater than 0.5 causes |1 - 4*eta| > 1 and exponential divergence.',
    },
    transferQuestion: {
      prompt:
        'You implement a custom PyTorch loss layer and want to verify its analytic gradient before running a GPU job. What is the fastest deterministic check?',
      options: [
        { id: 'fd', label: 'Compare analytic gradients against central finite differences (f(x+h)-f(x-h))/(2h) in float64 on a tiny seeded tensor.' },
        { id: 'train', label: 'Train for 10 epochs on GPU and eyeball whether loss goes down.' },
        { id: 'lr', label: 'Set learning rate to 10.0 and check if gradients become NaN.' },
      ],
      correctOptionId: 'fd',
      workedExplanation:
        'Central finite-difference gradient checking catches sign and scaling bugs in milliseconds on CPU before burning GPU compute.',
    },
    nextActionLabel: 'Continue to Sampling & Inference',
  },
  {
    id: 'supp-c3-sampling',
    series: 'math-c3',
    order: 9,
    title: 'Sampling, Bootstrap Intervals & Multiple Testing',
    subtitle: 'Understanding confidence interval coverage and why checking 20 metrics creates false wins.',
    estimatedMinutes: 15,
    prerequisites: ['supp-c3-probability'],
    linkedChapters: ['ch-4-6'],
    linkedCapstones: ['cap-04', 'cap-06'],
    exercisePath: 'exercises/math/',
    exerciseCommand: 'python3 exercises/kata.py test math --target practice --report /tmp/math-report.json',
    visualKind: 'math-sampling',
    assumptionsAndUnits:
      'Bootstrap resampling draws n items with replacement from the observed sample using a fixed seed. Testing m independent null metrics at alpha=0.05 yields FWER = 1 - (1 - 0.05)^m.',
    decisionRule:
      'Pre-register one primary metric or apply Bonferroni/BH correction across multiple metrics; a 95% CI spanning zero does not prove "no effect", only insufficient precision.',
    sections: [
      {
        heading: 'Multiple Testing & Confidence Interpretation',
        body: 'If you evaluate 10 unrelated KPIs at uncorrected alpha = 0.05 when true effect is zero, the chance of seeing at least one spurious "statistically significant" winner jumps to 40.1%.',
      },
    ],
    handCheck: {
      prompt:
        'When testing m = 10 metrics with a family-wise target alpha = 0.05, what is the Bonferroni-adjusted per-metric threshold alpha / m?',
      unitLabel: 'per-metric alpha',
      expectedNumber: 0.005,
      tolerance: 0.0001,
      workedExplanation: 'Bonferroni threshold = 0.05 / 10 = 0.005 per metric.',
    },
    transferQuestion: {
      prompt:
        'An A/B readout shows a 95% bootstrap CI of [-0.4%, +1.8%] for conversion lift. Which conclusion is statistically accurate?',
      options: [
        { id: 'inconclusive', label: 'The data is compatible with effects from -0.4% to +1.8% (including 0); the test is inconclusive at this sample size.' },
        { id: 'zero', label: 'We proved with 95% probability that the true lift is exactly 0%.' },
        { id: 'ship', label: 'Ship immediately because +1.8% is larger than -0.4%.' },
      ],
      correctOptionId: 'inconclusive',
      workedExplanation:
        'A CI containing zero indicates uncertainty, not proof of zero effect; decide based on MDE, risk, and whether more sample is warranted.',
    },
    nextActionLabel: 'Continue to Experimental Design & Power',
  },
  {
    id: 'supp-c3-experiments',
    series: 'math-c3',
    order: 10,
    title: 'Experimental Design, Power & Stopping Rules',
    subtitle: 'Sizing A/B tests, avoiding uneven-split power penalties, peeking inflation, and leakage.',
    estimatedMinutes: 20,
    prerequisites: ['supp-c3-sampling'],
    linkedChapters: ['ch-4-6'],
    linkedCapstones: ['cap-04', 'cap-05'],
    exercisePath: 'exercises/math/',
    exerciseCommand: 'python3 exercises/kata.py test math --target practice --report /tmp/math-report.json',
    visualKind: 'math-experiments',
    assumptionsAndUnits:
      'Two-sample normal approximation: N_total ~= (1/r + 1/(1-r)) * (z_{1-alpha/2} + z_power)^2 * sigma^2 / delta^2, where r is treatment share (optimal at r = 0.5).',
    decisionRule:
      'Compute required N before launch, prefer 50/50 allocation unless risk-capped, audit Sample Ratio Mismatch (SRM), and ban ad-hoc peeking without sequential alpha spending.',
    sections: [
      {
        heading: 'Why 90/10 Splits & Daily Peeking Hurt',
        body: 'Moving from a 50/50 split (variance factor 4.0) to a 90/10 split (variance factor 11.1) requires 2.78x as many total users for the exact same statistical power.',
      },
    ],
    handCheck: {
      prompt:
        'Compare variance factor (1/r + 1/(1-r)) for an unbalanced r = 0.20 (80/20) split versus balanced r = 0.50 (factor = 4.0). What percentage more total users does an 80/20 split require?',
      unitLabel: 'percent (%)',
      expectedNumber: 56,
      tolerance: 1,
      workedExplanation:
        'At r = 0.20: 1/0.20 + 1/0.80 = 5 + 1.25 = 6.25. Relative increase vs 4.0 is (6.25 - 4.0) / 4.0 = 56.25% (~56%).',
    },
    transferQuestion: {
      prompt:
        'Your team randomized at the page-view level instead of the user_id level while measuring 7-day user retention. What bias does this introduce?',
      options: [
        { id: 'leakage', label: 'Cross-arm user leakage (same user sees both control and treatment), diluting and corrupting treatment estimates.' },
        { id: 'more-power', label: 'Free extra statistical power with zero bias.' },
        { id: 'none', label: 'No effect if sample size exceeds 10,000.' },
      ],
      correctOptionId: 'leakage',
      workedExplanation:
        'Randomization unit must match or encompass the analysis unit (user_id / merchant_id) to prevent exposure leakage across arms.',
    },
    nextActionLabel: 'Run exercises/kata.py test math --target practice to verify all 6 Python exercises',
  },
];

export function getSupplementalLessonById(id: string): SupplementalLessonSpec | undefined {
  return SUPPLEMENTAL_LESSONS.find((l) => l.id === id);
}

export function getSupplementalLessonsForChapter(chapterId: string): SupplementalLessonSpec[] {
  return SUPPLEMENTAL_LESSONS.filter((l) => l.linkedChapters.includes(chapterId));
}

export function getLocalLabsForChapter(chapterId: string): LocalLabCardSpec[] {
  return OPTIONAL_LOCAL_LAB_CARDS.filter((c) => c.linkedChapters.includes(chapterId));
}
