import type {
  ActDefinition,
  CapstoneCloudLabMode,
  CapstoneDefinition,
  ChapterDefinition,
  ChapterQuizQuestion,
  ChapterSection,
  ProfessionTag,
  VisualSpec,
} from './types';
import type { RoleTrackId, TrackId } from '../types/sandbox';

export interface ChapterIndexEntry {
  id: string;
  actId: string;
  number: string;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  professions: ProfessionTag[];
  painFirst: {
    headline: string;
  };
  sectionsCount: number;
  visualsCount: number;
  quizCount: number;
  unlocksFlashcardIds: string[];
  relatedDrillIds: string[];
  relatedLabTrack?: TrackId;
  relatedLabTab?: string;
  relatedExercisePath?: string;
  relatedIncidentPaths?: string[];
  relatedDsaKatas?: string[];
  roleCoreTracks?: Exclude<RoleTrackId, 'full-staff'>[];
}

export interface ActIndexEntry {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  accent: string;
  professions: ProfessionTag[];
  summary: string;
  prerequisites: string[];
  capstoneId: string;
  chapters: ChapterIndexEntry[];
}

export interface CapstoneIndexEntry {
  id: string;
  actId: string;
  title: string;
  mode: CapstoneDefinition['mode'];
  difficulty: CapstoneDefinition['difficulty'];
  estimatedHours: string;
  summary: string;
  passingScore?: number;
  specPath: string;
  localSimCommand?: string;
  verifierCmd?: string;
  asmodeusScaffoldCmd?: string;
  cloudLabMode?: CapstoneCloudLabMode;
}

export interface LoadedActModule {
  act: ActDefinition;
  capstone: CapstoneDefinition;
}

export const ACT_INDEX: ActIndexEntry[] = [
  {
    "id": "act-0",
    "number": 0,
    "title": "Engineering Bedrock & Solo Craft",
    "subtitle": "Linux processes & TLS networking, strict Hexagonal Python, deep SQL internals, solo Git mastery, and HTTP/Auth/testing craft",
    "accent": "#38bdf8",
    "professions": [
      "foundations",
      "git",
      "de",
      "systems"
    ],
    "summary": "Build rock-solid systems intuition before touching distributed pipelines: diagnose Linux OOM kills and TLS corporate proxy errors, enforce strict mypy + Pydantic v2 hexagonal contracts, read PostgreSQL EXPLAIN (ANALYZE, BUFFERS) plans with Window/MVCC fluency, master Git objects/reflog/rebase/bisect/worktrees, and ship tested HTTP/OAuth2 services using live Linux diagnostics.",
    "prerequisites": [
      "Basic terminal comfort",
      "Python 3.12+ and Git CLI installed locally"
    ],
    "capstoneId": "cap-00",
    "chapters": [
      {
        "id": "ch-0-1",
        "actId": "act-0",
        "number": "0.1",
        "title": "Linux, WSL2 Processes, Memory/OOM & TLS/Networking",
        "subtitle": "Signals, RSS vs virtual memory, cgroup OOM killer, TCP/DNS boundaries & certificate chains",
        "estimatedMinutes": 30,
        "professions": [
          "foundations",
          "systems"
        ],
        "painFirst": {
          "headline": "WSL2 worker freezes for 4 minutes, Postgres dies instead, and npm/pip fails with UNABLE_TO_VERIFY_LEAF_SIGNATURE"
        },
        "sectionsCount": 3,
        "visualsCount": 2,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-de-01",
          "fc-de-07",
          "fc-gcp-01",
          "fc-theory-16"
        ],
        "relatedDrillIds": [
          "vm-systemd-memoryhigh-oomscore",
          "de-load-dotenv-override"
        ],
        "relatedLabTrack": "de",
        "relatedLabTab": "dns",
        "relatedIncidentPaths": [
          "incidents/inc-01-oom-exit137"
        ],
        "relatedDsaKatas": [
          "CircularRingBuffer"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-0-2",
        "actId": "act-0",
        "number": "0.2",
        "title": "Modern Python, uv, Strict Typing, Pydantic v2 & Hexagonal Architecture",
        "subtitle": "Reproducible uv lockfiles, mypy --strict, frozen Decimal contracts & Ports/Adapters isolation",
        "estimatedMinutes": 35,
        "professions": [
          "foundations",
          "de",
          "systems"
        ],
        "painFirst": {
          "headline": "Silent $0.01 ledger drift + untyped dict soup turns a tiny schema tweak into a 3-hour prod outage"
        },
        "sectionsCount": 3,
        "visualsCount": 1,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-de-04",
          "fc-de-06"
        ],
        "relatedDrillIds": [
          "de-postgres-uuid-mock-drift",
          "de-load-dotenv-override"
        ],
        "relatedLabTrack": "de",
        "relatedLabTab": "kafka",
        "relatedExercisePath": "exercises/python",
        "relatedDsaKatas": [
          "BoundedTTLCache",
          "SlidingWindowRateLimiter"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-0-3",
        "actId": "act-0",
        "number": "0.3",
        "title": "Deep SQL Internals -- Execution Plans, Indexes, Window Functions & MVCC",
        "subtitle": "EXPLAIN (ANALYZE, BUFFERS), leftmost-prefix B-Trees, window analytics & ON CONFLICT traps",
        "estimatedMinutes": 35,
        "professions": [
          "foundations",
          "de"
        ],
        "painFirst": {
          "headline": "Adding an index leaves queries scanning 18M rows, and ON CONFLICT DO NOTHING silently drops backfill fixes"
        },
        "sectionsCount": 3,
        "visualsCount": 2,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-de-03",
          "fc-de-10",
          "fc-de-11",
          "fc-de-16",
          "fc-de-17"
        ],
        "relatedDrillIds": [
          "de-uuid5-do-nothing-starvation",
          "de-postgres-uuid-mock-drift"
        ],
        "relatedLabTrack": "de",
        "relatedLabTab": "crucible",
        "relatedExercisePath": "exercises/sql-de",
        "relatedIncidentPaths": [
          "incidents/inc-02-sql-seqscan-scd2"
        ],
        "relatedDsaKatas": [
          "asof_binary_search",
          "merge_session_intervals"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-0-4",
        "actId": "act-0",
        "number": "0.4",
        "title": "Git Part I (Solo) -- Content-Addressable Object Model & Clean Commits",
        "subtitle": "Blobs, trees, commits, symbolic HEAD vs detached HEAD, git add -p, Conventional Commits & reflog",
        "estimatedMinutes": 30,
        "professions": [
          "foundations",
          "git"
        ],
        "painFirst": {
          "headline": "Detached HEAD \"loses\" 3 hours of work, and a 900-line \"wip fixes\" commit hides a regression"
        },
        "sectionsCount": 3,
        "visualsCount": 2,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-git-01",
          "fc-git-02",
          "fc-git-03"
        ],
        "relatedDrillIds": [
          "git-force-push-recovery"
        ],
        "relatedLabTrack": "git-cloud",
        "relatedLabTab": "git",
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-0-5",
        "actId": "act-0",
        "number": "0.5",
        "title": "Git Part I (Advanced Solo) -- rebase -i, git bisect, Stash & Worktrees",
        "subtitle": "Squashing WIP noise cleanly, automated git bisect run, parallel worktrees & secret hygiene",
        "estimatedMinutes": 35,
        "professions": [
          "foundations",
          "git"
        ],
        "painFirst": {
          "headline": "A secret `.env` slips into commit #3, rebase --force wipes a teammate's fix, and manual regression hunting wastes an afternoon"
        },
        "sectionsCount": 3,
        "visualsCount": 1,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-git-04",
          "fc-git-05",
          "fc-git-06"
        ],
        "relatedDrillIds": [
          "git-force-push-recovery"
        ],
        "relatedLabTrack": "git-cloud",
        "relatedLabTab": "git",
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-0-6",
        "actId": "act-0",
        "number": "0.6",
        "title": "Testing Discipline, HTTP/REST & Auth (OAuth2/JWT) and Live Linux Diagnostics",
        "subtitle": "pytest fixtures/Hypothesis/Testcontainers fidelity, HTTP timeouts/idempotency/JWT JWKS & strace/ss/lsof/tcpdump/Bash safety",
        "estimatedMinutes": 35,
        "professions": [
          "foundations",
          "systems",
          "de"
        ],
        "painFirst": {
          "headline": "SQLite Mocks Hide Postgres Failures, Retries Double-Bill Without Idempotency-Key & Unquoted Bash Wipes Data"
        },
        "sectionsCount": 3,
        "visualsCount": 2,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-de-04",
          "fc-de-07",
          "fc-de-23",
          "fc-gcp-14",
          "fc-theory-15",
          "fc-theory-16"
        ],
        "relatedDrillIds": [
          "de-postgres-uuid-mock-drift",
          "vm-systemd-memoryhigh-oomscore"
        ],
        "relatedLabTrack": "de",
        "relatedLabTab": "dns",
        "relatedExercisePath": "exercises/python",
        "relatedIncidentPaths": [
          "incidents/inc-01-oom-exit137"
        ],
        "relatedDsaKatas": [
          "PrefixRouteTrie",
          "SlidingWindowRateLimiter"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      }
    ]
  },
  {
    "id": "act-1",
    "number": 1,
    "title": "Data Engineering & Polyglot Storage Foundations",
    "subtitle": "Columnar Parquet & Arrow, Medallion SCD-2, DuckDB/Polars, Airflow/Dagster, BigQuery, Polyglot Storage, Data Contracts & Semantic Layer",
    "accent": "#f97316",
    "professions": [
      "de",
      "gcp",
      "systems"
    ],
    "summary": "Master modern batch and analytical engineering from storage physics upward: understand Parquet/Arrow vs B-Tree/LSM engines, model Bronze/Silver/Gold Medallion tables with SCD Type 2 history, crush 1-100 GB workloads with single-node DuckDB/Polars lazy pushdown, orchestrate with Airflow vs Dagster/Prefect without Cloud Composer bill shocks, tame BigQuery partitioning ($6.25/TiB guardrails), pick cleanly between Postgres/Redis/Cassandra/DuckDB/BigQuery (plus Expand-Contract & PgBouncer), operate production dbt & Debezium pgoutput CDC, and enforce YAML Data Contracts, DQ/OpenLineage observability, and a Semantic Layer.",
    "prerequisites": [
      "Act 0 (Linux/TLS, Strict Python, SQL EXPLAIN & Solo Git)"
    ],
    "capstoneId": "cap-01",
    "chapters": [
      {
        "id": "ch-1-1",
        "actId": "act-1",
        "number": "1.1",
        "title": "Storage Engines & Columnar Internals -- Parquet, Arrow, B-Tree vs LSM",
        "subtitle": "Row vs columnar layout, Dictionary/RLE compression, min/max zonemaps, zero-copy Arrow & LSM compaction",
        "estimatedMinutes": 35,
        "professions": [
          "de",
          "systems"
        ],
        "painFirst": {
          "headline": "A 12 GB CSV analytics script OOMs at 42 GB RAM while Spark spends 45s just booting JVM executors"
        },
        "sectionsCount": 3,
        "visualsCount": 3,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-de-09",
          "fc-de-12"
        ],
        "relatedDrillIds": [
          "de-duckdb-polars-oom-collect"
        ],
        "relatedLabTrack": "de",
        "relatedLabTab": "lakehouse",
        "relatedExercisePath": "exercises/data-platform",
        "relatedDsaKatas": [
          "k_way_merge_sorted_runs",
          "SimpleBloomFilter"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-1-2",
        "actId": "act-1",
        "number": "1.2",
        "title": "Dimensional Modeling, SCD Type 2, Medallion & Data Contracts",
        "subtitle": "Fact grain, Star Schema, Bronze/Silver/Gold isolation, uuid5 contracts & SCD-2 time accuracy",
        "estimatedMinutes": 35,
        "professions": [
          "de"
        ],
        "painFirst": {
          "headline": "Updating a merchant's fee tier in place rewrites last year's historical revenue audit"
        },
        "sectionsCount": 3,
        "visualsCount": 2,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-de-02",
          "fc-de-13",
          "fc-de-18"
        ],
        "relatedDrillIds": [
          "de-uuid5-do-nothing-starvation",
          "de-postgres-uuid-mock-drift",
          "de-scd2-duplicate-current"
        ],
        "relatedLabTrack": "de",
        "relatedLabTab": "crucible",
        "relatedExercisePath": "exercises/sql-de",
        "relatedIncidentPaths": [
          "incidents/inc-02-sql-seqscan-scd2"
        ],
        "relatedDsaKatas": [
          "entity_resolution_clusters",
          "merge_session_intervals"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai"
        ]
      },
      {
        "id": "ch-1-3",
        "actId": "act-1",
        "number": "1.3",
        "title": "Modern Single-Node Pipelines -- DuckDB, Polars LazyFrames & dbt",
        "subtitle": "10-50x faster vectorized single-node analytics, lazy pushdown vs eager .collect() OOM & dbt MERGE",
        "estimatedMinutes": 35,
        "professions": [
          "de",
          "gcp"
        ],
        "painFirst": {
          "headline": "Calling .collect() before .filter() OOMs a 16 GB laptop, while a Spark cluster wastes 4 minutes on 18 GB"
        },
        "sectionsCount": 3,
        "visualsCount": 1,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-de-14",
          "fc-de-17",
          "fc-de-21"
        ],
        "relatedDrillIds": [
          "de-duckdb-polars-oom-collect",
          "de-uuid5-do-nothing-starvation",
          "mlops-asof-where-ttl-drop"
        ],
        "relatedLabTrack": "de",
        "relatedLabTab": "lakehouse",
        "relatedExercisePath": "exercises/sql-de/polars_duckdb",
        "relatedDsaKatas": [
          "asof_binary_search",
          "top_k_frequent_keys"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-1-4",
        "actId": "act-1",
        "number": "1.4",
        "title": "Workflow Orchestration -- Airflow, Cloud Composer, Backfills & Sensors",
        "subtitle": "DAG idempotency (data_interval_start), poke deadlock vs reschedule/deferrable & Cloud Composer $300 trap",
        "estimatedMinutes": 30,
        "professions": [
          "de",
          "gcp"
        ],
        "painFirst": {
          "headline": "16 Airflow sensors deadlock every worker slot, AND an idle Cloud Composer cluster burns your $300 GCP trial in 3 weeks"
        },
        "sectionsCount": 3,
        "visualsCount": 2,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-de-05",
          "fc-gcp-02"
        ],
        "relatedDrillIds": [
          "de-airflow-poke-starvation"
        ],
        "relatedLabTrack": "de",
        "relatedLabTab": "airflow-flink",
        "relatedExercisePath": "exercises/data-platform",
        "relatedIncidentPaths": [
          "incidents/inc-08-airflow-backfill-idempotency"
        ],
        "relatedDsaKatas": [
          "dag_topological_sort",
          "schedule_max_profit_jobs"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai"
        ]
      },
      {
        "id": "ch-1-5",
        "actId": "act-1",
        "number": "1.5",
        "title": "Lakehouse Formats & GCP Cloud Warehouse -- Iceberg & BigQuery + GCS",
        "subtitle": "Atomic snapshots, time travel, manifest compaction, BigQuery PARTITION/CLUSTER pruning & $6.25/TiB guards",
        "estimatedMinutes": 35,
        "professions": [
          "de",
          "gcp"
        ],
        "painFirst": {
          "headline": "Raw Parquet overwrites leak half-written files AND a single `SELECT *` loop drains $300 BigQuery credits"
        },
        "sectionsCount": 3,
        "visualsCount": 4,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-de-08",
          "fc-gcp-03"
        ],
        "relatedDrillIds": [
          "gcp-bq-unpartitioned-scan"
        ],
        "relatedLabTrack": "de",
        "relatedLabTab": "lakehouse",
        "relatedExercisePath": "exercises/data-platform",
        "relatedDsaKatas": [
          "SimpleBloomFilter",
          "k_way_merge_sorted_runs"
        ],
        "roleCoreTracks": [
          "data-engineer"
        ]
      },
      {
        "id": "ch-1-6",
        "actId": "act-1",
        "number": "1.6",
        "title": "System Analysis & Polyglot Storage Selection -- Postgres, Redis, Cassandra, DuckDB & BigQuery",
        "subtitle": "First-principles workload analysis: OLTP ACID vs sub-ms Redis stampede locks vs Cassandra wide-column LSM vs Lakehouse analytics",
        "estimatedMinutes": 40,
        "professions": [
          "de",
          "gcp",
          "systems"
        ],
        "painFirst": {
          "headline": "Using one database for everything: Postgres chokes on session spikes, Redis stampedes DB, and Cassandra OOMs on `ALLOW FILTERING`"
        },
        "sectionsCount": 4,
        "visualsCount": 1,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-de-15",
          "fc-de-26",
          "fc-de-27",
          "fc-gcp-04",
          "fc-theory-01",
          "fc-theory-02",
          "fc-theory-21"
        ],
        "relatedDrillIds": [
          "de-redis-cache-stampede",
          "de-pg-migration-access-exclusive-lock",
          "gcp-bq-unpartitioned-scan",
          "de-duckdb-polars-oom-collect"
        ],
        "relatedLabTrack": "de",
        "relatedLabTab": "crucible",
        "relatedExercisePath": "exercises/data-platform",
        "relatedIncidentPaths": [
          "incidents/inc-09-db-deadlock-migration-lock"
        ],
        "relatedDsaKatas": [
          "BoundedTTLCache",
          "ConsistentHashRing",
          "detect_deadlock_wait_graph"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "platform-sre"
        ]
      },
      {
        "id": "ch-1-7",
        "actId": "act-1",
        "number": "1.7",
        "title": "Production dbt, Debezium CDC, Schema Registry & Data Governance",
        "subtitle": "is_incremental() merge/delete+insert, dbt snapshot SCD-2, Slim CI, pgoutput WAL exhaustion, Outbox, Avro/Protobuf & OpenLineage",
        "estimatedMinutes": 40,
        "professions": [
          "de",
          "gcp"
        ],
        "painFirst": {
          "headline": "Abandoned pgoutput Slot Fills Postgres Disk Overnight, Incremental dbt Duplicates Late Rows & Unchecked Avro Rename Breaks Consumers"
        },
        "sectionsCount": 3,
        "visualsCount": 1,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-de-02",
          "fc-de-13",
          "fc-de-19",
          "fc-de-20",
          "fc-de-22",
          "fc-theory-05",
          "fc-theory-07"
        ],
        "relatedDrillIds": [
          "de-cdc-unkeyed-out-of-order",
          "de-uuid5-do-nothing-starvation",
          "de-scd2-duplicate-current",
          "de-dbt-incremental-full-scan",
          "de-debezium-wal-disk-full"
        ],
        "relatedLabTrack": "de",
        "relatedLabTab": "kafka",
        "relatedExercisePath": "exercises/sql-de",
        "relatedDsaKatas": [
          "dag_topological_sort",
          "entity_resolution_clusters"
        ],
        "roleCoreTracks": [
          "data-engineer"
        ]
      },
      {
        "id": "ch-1-8",
        "actId": "act-1",
        "number": "1.8",
        "title": "Data Quality, Data Contracts, Observability & Semantic Layer",
        "subtitle": "Great Expectations, Soda & Elementary DQ gates, YAML Data Contracts, OpenLineage, MetricFlow/Cube Semantic Layer & Airflow vs Dagster/Prefect",
        "estimatedMinutes": 40,
        "professions": [
          "de",
          "mlops",
          "gcp"
        ],
        "painFirst": {
          "headline": "An upstream column rename passes Airflow green, poisons 18 dashboards, and splits revenue math across BI tools"
        },
        "sectionsCount": 4,
        "visualsCount": 1,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-de-24",
          "fc-de-25"
        ],
        "relatedDrillIds": [
          "de-data-contract-breaking-drop",
          "de-airflow-poke-starvation"
        ],
        "relatedLabTrack": "de",
        "relatedLabTab": "airflow-flink",
        "relatedExercisePath": "exercises/data-platform",
        "relatedIncidentPaths": [
          "incidents/inc-08-airflow-backfill-idempotency"
        ],
        "relatedDsaKatas": [
          "dag_topological_sort",
          "RunningMedian"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops"
        ]
      },
      {
        "id": "ch-1-9",
        "actId": "act-1",
        "number": "1.9",
        "title": "Lakehouse Data Governance, Crypto-Shredding, DSAR Erasure & Cross-Border Residency",
        "subtitle": "Per-subject DEK envelope encryption across immutable Parquet/Iceberg & backups, Kafka/RAG tombstoning, retention-vs-erasure decoupling, and regional cloud pinning (ID/MY/EU)",
        "estimatedMinutes": 35,
        "professions": [
          "de",
          "gcp",
          "systems"
        ],
        "painFirst": {
          "headline": "A fintech runs DELETE FROM users for a DSAR erasure, yet raw NIK/MyKad PII survives across 400 Parquet snapshots, Kafka, RAG vectors, and US backups"
        },
        "sectionsCount": 4,
        "visualsCount": 3,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-priv-01",
          "fc-priv-02",
          "fc-priv-03",
          "fc-priv-04"
        ],
        "relatedDrillIds": [
          "priv-lakehouse-crypto-shredding",
          "priv-cross-border-residency-leak"
        ],
        "relatedLabTrack": "git-cloud",
        "relatedLabTab": "privacy",
        "relatedExercisePath": "exercises/privacy",
        "relatedIncidentPaths": [
          "incidents/inc-11-privacy-pii-erasure-leak"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      }
    ]
  },
  {
    "id": "act-2",
    "number": 2,
    "title": "Distributed Systems, Streaming, Spark & Database Scaling",
    "subtitle": "PACELC, Raft consensus, Kafka/PubSub DLQs, Flink/Dataflow watermarks, Scala/Spark DataFrames, sharded DR & Git Part II",
    "accent": "#a855f7",
    "professions": [
      "de",
      "gcp",
      "git",
      "systems"
    ],
    "summary": "Move from single-node pipelines to fault-tolerant distributed streaming, modern Spark DataFrame/AQE execution plans, consistent-hash sharding, read-replica consistency, continuous WAL PITR recovery, and collaborative Git PR topology, rebase conflict resolution, and code review craft.",
    "prerequisites": [
      "Act 0: Engineering Foundations & Git Part I",
      "Act 1: Storage, Lakehouse & Orchestration"
    ],
    "capstoneId": "cap-02",
    "chapters": [
      {
        "id": "ch-2-1",
        "actId": "act-2",
        "number": "2.1",
        "title": "Distributed Systems Theory -- CAP, PACELC, Raft Consensus, Clocks & Delivery Guarantees",
        "subtitle": "Network partitions vs healthy-state latency, quorum split-brain prevention, monotonic vs Lamport clocks, and idempotent sinks",
        "estimatedMinutes": 30,
        "professions": [
          "de",
          "systems",
          "gcp"
        ],
        "painFirst": {
          "headline": "Silent Split-Brain Double Billing After a 12-Second Cross-AZ Network Blip"
        },
        "sectionsCount": 4,
        "visualsCount": 3,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-theory-04",
          "fc-theory-06",
          "fc-theory-10",
          "fc-theory-11",
          "fc-theory-12"
        ],
        "relatedDrillIds": [
          "de-cdc-unkeyed-out-of-order"
        ],
        "relatedLabTrack": "scala-spark",
        "relatedLabTab": "theory",
        "relatedExercisePath": "exercises/python",
        "relatedDsaKatas": [
          "ConsistentHashRing",
          "detect_deadlock_wait_graph"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "platform-sre"
        ]
      },
      {
        "id": "ch-2-2",
        "actId": "act-2",
        "number": "2.2",
        "title": "Event Streaming -- Kafka, Redpanda, GCP Pub/Sub, DLQ & Split-Listener DNS",
        "subtitle": "Partition ordering keys, rebalance storms, poison-pill DLQs, Docker INTERNAL/EXTERNAL listeners & Pub/Sub ack deadlines",
        "estimatedMinutes": 35,
        "professions": [
          "de",
          "gcp",
          "systems"
        ],
        "painFirst": {
          "headline": "One Corrupt JSON Payload Freezes 400k Healthy Orders Behind an Endless Consumer Rewind"
        },
        "sectionsCount": 4,
        "visualsCount": 3,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-theory-05",
          "fc-theory-07",
          "fc-de-06",
          "fc-gcp-05"
        ],
        "relatedDrillIds": [
          "de-kafka-advertised-listeners",
          "de-consumer-rewind-poison-pill",
          "de-cdc-unkeyed-out-of-order",
          "gcp-pubsub-ack-deadline"
        ],
        "relatedLabTrack": "de",
        "relatedLabTab": "kafka",
        "relatedExercisePath": "exercises/python",
        "relatedIncidentPaths": [
          "incidents/inc-03-kafka-poison-dlq",
          "incidents/inc-10-docker-dns-split-listener"
        ],
        "relatedDsaKatas": [
          "CircularRingBuffer",
          "ConsistentHashRing"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "platform-sre"
        ]
      },
      {
        "id": "ch-2-3",
        "actId": "act-2",
        "number": "2.3",
        "title": "Stream Processing -- Apache Flink, GCP Dataflow (Apache Beam), Windows & Watermarks",
        "subtitle": "Event time vs processing time, watermark heuristics, allowed lateness, late panes vs Flink side outputs, RocksDB checkpoints & Dataflow Engine",
        "estimatedMinutes": 30,
        "professions": [
          "de",
          "gcp"
        ],
        "painFirst": {
          "headline": "Mobile App Offline Events Corrupt Yesterday Hourly Revenue & OOM RocksDB"
        },
        "sectionsCount": 3,
        "visualsCount": 3,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-scala-07",
          "fc-theory-03",
          "fc-gcp-06"
        ],
        "relatedDrillIds": [
          "de-consumer-rewind-poison-pill",
          "gcp-pubsub-ack-deadline"
        ],
        "relatedLabTrack": "de",
        "relatedLabTab": "airflow-flink",
        "relatedExercisePath": "exercises/scala",
        "relatedIncidentPaths": [
          "incidents/inc-03-kafka-poison-dlq"
        ],
        "relatedDsaKatas": [
          "merge_session_intervals",
          "RunningMedian",
          "reservoir_sample"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "platform-sre"
        ]
      },
      {
        "id": "ch-2-4",
        "actId": "act-2",
        "number": "2.4",
        "title": "Scala 2.13/3 & JVM Foundations -- ADTs, Option/Either & G1GC Tuning",
        "subtitle": "Sealed Algebraic Data Types, pure transforms vs SparkSession side effects, closure serialization traps & JVM G1GC sizing",
        "estimatedMinutes": 30,
        "professions": [
          "de",
          "systems"
        ],
        "painFirst": {
          "headline": "Spark Driver Throws NotSerializableException Before Stage 1 & Executors Freeze in Full GC"
        },
        "sectionsCount": 3,
        "visualsCount": 2,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-scala-01",
          "fc-scala-02",
          "fc-scala-05",
          "fc-scala-06"
        ],
        "relatedDrillIds": [
          "scala-spark-not-serializable"
        ],
        "relatedLabTrack": "scala-spark",
        "relatedLabTab": "scala",
        "relatedExercisePath": "exercises/scala",
        "roleCoreTracks": [
          "data-engineer"
        ]
      },
      {
        "id": "ch-2-5",
        "actId": "act-2",
        "number": "2.5",
        "title": "Modern Apache Spark (PySpark & Scala DataFrames), AQE & GCP Dataproc",
        "subtitle": "Catalyst plans, DataFrame/Window API, broadcast() joins, AQE skew splitting, salted dimension explosion, explain(\"formatted\") & executor sizing",
        "estimatedMinutes": 35,
        "professions": [
          "de",
          "gcp",
          "systems"
        ],
        "painFirst": {
          "headline": "Executor 199/200 Spills 38 GB & OOMs on Skewed Join While Wrong Executor Sizing Wastes Cluster Cores"
        },
        "sectionsCount": 3,
        "visualsCount": 4,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-scala-03",
          "fc-scala-04",
          "fc-scala-08",
          "fc-scala-09",
          "fc-gcp-07"
        ],
        "relatedDrillIds": [
          "de-spark-groupbykey-oom",
          "scala-spark-not-serializable"
        ],
        "relatedLabTrack": "scala-spark",
        "relatedLabTab": "spark",
        "relatedExercisePath": "exercises/sql-de",
        "relatedDsaKatas": [
          "top_k_frequent_keys",
          "k_way_merge_sorted_runs"
        ],
        "roleCoreTracks": [
          "data-engineer"
        ]
      },
      {
        "id": "ch-2-6",
        "actId": "act-2",
        "number": "2.6",
        "title": "Database Scaling, Sharding, Read Replicas & Backup/DR (RPO/RTO)",
        "subtitle": "Consistent hashing with virtual nodes, hot-key shard skew, replica lag read-your-own-writes, W+R>N quorums & WAL PITR failover",
        "estimatedMinutes": 35,
        "professions": [
          "de",
          "systems",
          "gcp"
        ],
        "painFirst": {
          "headline": "Modulo Resharding Floods 88% of Keys Across the Network While Replica Lag Double-Charges Users"
        },
        "sectionsCount": 4,
        "visualsCount": 3,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-de-26",
          "fc-de-27",
          "fc-theory-08",
          "fc-theory-09",
          "fc-theory-13",
          "fc-theory-14",
          "fc-theory-21"
        ],
        "relatedDrillIds": [
          "de-replica-lag-read-own-writes",
          "de-cassandra-unbound-partition",
          "de-pg-migration-access-exclusive-lock"
        ],
        "relatedLabTrack": "de",
        "relatedLabTab": "crucible",
        "relatedExercisePath": "exercises/python",
        "relatedIncidentPaths": [
          "incidents/inc-09-db-deadlock-migration-lock"
        ],
        "relatedDsaKatas": [
          "ConsistentHashRing",
          "detect_deadlock_wait_graph",
          "SimpleBloomFilter"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "platform-sre"
        ]
      },
      {
        "id": "ch-2-7",
        "actId": "act-2",
        "number": "2.7",
        "title": "Git Part II (Team Collaboration) -- PR Topology, Rebase Conflicts & Code Review Craft",
        "subtitle": "fetch + rebase, 3-way conflict polarity (--ours vs --theirs flip), stacked small PRs, atomic commits, git rerere & concurrency/data-loss review",
        "estimatedMinutes": 35,
        "professions": [
          "git",
          "foundations",
          "de"
        ],
        "painFirst": {
          "headline": "A Blind Rebase `--ours` Wipes Out Your Watermark Feature Edits While a 1,400-Line PR Hides Two Data-Loss Bugs"
        },
        "sectionsCount": 3,
        "visualsCount": 1,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-git-07",
          "fc-git-08",
          "fc-git-09"
        ],
        "relatedDrillIds": [
          "git-rebase-conflict-drop",
          "git-force-push-recovery",
          "git-revert-merge-commit"
        ],
        "relatedLabTrack": "git-cloud",
        "relatedLabTab": "git",
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      }
    ]
  },
  {
    "id": "act-3",
    "number": 3,
    "title": "Go & Rust Systems Engineering for Data & AI Infrastructure",
    "subtitle": "Bypassing Python GIL & GC tail latency with Go GMP worker pools, Rust ownership/NLL, Tokio & zero-copy Arrow/PyO3",
    "accent": "#f59e0b",
    "professions": [
      "systems",
      "de",
      "mlops"
    ],
    "summary": "Understand why modern data engines (Polars, DataFusion, Tokenizers) run on Rust while cloud control planes (Kubernetes, Docker, Terraform, Prometheus) run on Go, then master cancellation-safe Go concurrency, Rust borrow checking, and async Tokio + PyO3 GIL release.",
    "prerequisites": [
      "Act 0: Engineering Foundations & Linux/CLI",
      "Act 2: Distributed Systems, Streaming & Concurrency Trade-offs"
    ],
    "capstoneId": "cap-03",
    "chapters": [
      {
        "id": "ch-3-1",
        "actId": "act-3",
        "number": "3.1",
        "title": "Why Go & Rust Power Modern DE, MLOps & AI Infrastructure",
        "subtitle": "CPython GIL ceilings, PyObject memory bloat, GC stop-the-world tail latency & why engines choose Rust while control planes choose Go",
        "estimatedMinutes": 25,
        "professions": [
          "systems",
          "de",
          "mlops"
        ],
        "painFirst": {
          "headline": "Pure-Python Log & Token Pipeline Saturates 1 Core at 100% CPU While 15 Cores Sit Idle"
        },
        "sectionsCount": 3,
        "visualsCount": 2,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-go-10",
          "fc-rust-10"
        ],
        "relatedDrillIds": [
          "go-unbuffered-deadlock",
          "rust-use-after-move-loop"
        ],
        "relatedLabTrack": "rust-go",
        "relatedLabTab": "memory",
        "relatedExercisePath": "exercises/rust",
        "roleCoreTracks": [
          "platform-sre"
        ]
      },
      {
        "id": "ch-3-2",
        "actId": "act-3",
        "number": "3.2",
        "title": "Go Cloud-Native Engineering -- Interfaces, Explicit Errors, HTTP Timeouts & pprof",
        "subtitle": "Implicit structural interfaces, %w error chains with errors.Is/As, typed-nil interface traps, http.Server timeouts, graceful shutdown & pprof",
        "estimatedMinutes": 35,
        "professions": [
          "systems",
          "de"
        ],
        "painFirst": {
          "headline": "Slowloris Clients Pin Open Sockets Forever, Rolling Deploys Drop Writes & Public pprof Leaks Heap Profiles"
        },
        "sectionsCount": 3,
        "visualsCount": 1,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-go-04",
          "fc-go-05",
          "fc-go-06",
          "fc-go-09"
        ],
        "relatedDrillIds": [
          "go-missing-ctx-done-leak"
        ],
        "relatedLabTrack": "rust-go",
        "relatedLabTab": "go",
        "relatedExercisePath": "exercises/go",
        "relatedDsaKatas": [
          "WeightedRouter",
          "SlidingWindowRateLimiter"
        ],
        "roleCoreTracks": [
          "platform-sre"
        ]
      },
      {
        "id": "ch-3-3",
        "actId": "act-3",
        "number": "3.3",
        "title": "Go Concurrency -- GMP Scheduler, Buffered Channels, Worker Pools & `-race`",
        "subtitle": "Work-stealing M:N scheduling, unbuffered deadlocks, ctx.Done leak prevention, errgroup.SetLimit & race detection",
        "estimatedMinutes": 35,
        "professions": [
          "systems",
          "de"
        ],
        "painFirst": {
          "headline": "All Goroutines Are Asleep Deadlock at Startup -- Followed by 14,000 Leaked Workers in Prod"
        },
        "sectionsCount": 3,
        "visualsCount": 3,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-go-01",
          "fc-go-02",
          "fc-go-03",
          "fc-go-07",
          "fc-go-08",
          "fc-go-11"
        ],
        "relatedDrillIds": [
          "go-unbuffered-deadlock",
          "go-missing-ctx-done-leak"
        ],
        "relatedLabTrack": "rust-go",
        "relatedLabTab": "go",
        "relatedExercisePath": "exercises/go",
        "relatedDsaKatas": [
          "CircularRingBuffer",
          "detect_deadlock_wait_graph"
        ],
        "roleCoreTracks": [
          "platform-sre"
        ]
      },
      {
        "id": "ch-3-4",
        "actId": "act-3",
        "number": "3.4",
        "title": "Rust Ownership, Borrowing, Traits, Serde Zero-Copy & Explicit Errors",
        "subtitle": "Stack vs heap moves, std::thread::scope, NLL borrow rules, impl vs dyn Trait, thiserror, #[serde(borrow)] & zero-cost iterators",
        "estimatedMinutes": 35,
        "professions": [
          "systems",
          "de",
          "mlops"
        ],
        "painFirst": {
          "headline": "Fighting `E0382` UseAfterMove & `E0502` MutWhileShared Without Reflexive `.clone()` or Heap Copies"
        },
        "sectionsCount": 3,
        "visualsCount": 2,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-rust-01",
          "fc-rust-02",
          "fc-rust-03",
          "fc-rust-05",
          "fc-rust-07",
          "fc-rust-09"
        ],
        "relatedDrillIds": [
          "rust-use-after-move-loop"
        ],
        "relatedLabTrack": "rust-go",
        "relatedLabTab": "rust",
        "relatedExercisePath": "exercises/rust",
        "relatedDsaKatas": [
          "PrefixRouteTrie",
          "SimpleBloomFilter"
        ],
        "roleCoreTracks": [
          "platform-sre"
        ]
      },
      {
        "id": "ch-3-5",
        "actId": "act-3",
        "number": "3.5",
        "title": "Async Rust (Tokio) & High-Throughput Arrow / Polars / PyO3 Extensions",
        "subtitle": "Work-stealing Send futures, MutexGuard across .await, tokio::select! cancel safety, PyO3 0.26+ py.detach & zero-copy Arrow",
        "estimatedMinutes": 35,
        "professions": [
          "systems",
          "de",
          "mlops",
          "genai"
        ],
        "painFirst": {
          "headline": "Holding `MutexGuard` Across `.await` Deadlocks Tokio, `select!` Drops Partial Lines & PyO3 Freezes FastAPI"
        },
        "sectionsCount": 3,
        "visualsCount": 2,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-rust-04",
          "fc-rust-06",
          "fc-rust-08",
          "fc-rust-11"
        ],
        "relatedDrillIds": [
          "rust-mutexguard-across-await"
        ],
        "relatedLabTrack": "rust-go",
        "relatedLabTab": "rust",
        "relatedExercisePath": "exercises/rust",
        "relatedDsaKatas": [
          "k_way_merge_sorted_runs",
          "CircularRingBuffer"
        ],
        "roleCoreTracks": [
          "platform-sre"
        ]
      }
    ]
  },
  {
    "id": "act-4",
    "number": 4,
    "title": "Production ML, Feature Stores & Experiment Lineage",
    "subtitle": "Leakage-free temporal splits, deterministic GBDTs, cost-weighted evaluation, point-in-time feature joins, MLflow/Vertex lineage, A/B experimentation & SHAP governance, and PyTorch/FSDP distributed training",
    "accent": "#3b82f6",
    "professions": [
      "mlops",
      "de",
      "gcp"
    ],
    "summary": "Acts 4-6 focus on Tabular MLE, MLOps, and Applied GenAI Systems: turn offline notebook experiments into leak-free, calibrated, reproducible production pipelines backed by sklearn Pipelines, DuckDB/Feast, ONNX, MLflow, Vertex AI, CUPED A/B gates, TreeSHAP governance, and the PyTorch/HuggingFace + DDP/FSDP training bridge.",
    "prerequisites": [
      "Act 0: Engineering Bedrock & Solo Craft",
      "Act 1: Data Engineering & Polyglot Storage Foundations",
      "Act 2: Distributed Systems, Streaming, Spark & Database Scaling"
    ],
    "capstoneId": "cap-04",
    "chapters": [
      {
        "id": "ch-4-1",
        "actId": "act-4",
        "number": "4.1",
        "title": "Production ML Framing, Temporal Splits & Data Leakage Traps",
        "subtitle": "Tabular MLE scope, why random train_test_split cheats on event streams, pre-split imputation bugs, mixed-type ColumnTransformer Pipelines, and delayed-label embargoes",
        "estimatedMinutes": 25,
        "professions": [
          "mlops",
          "de"
        ],
        "painFirst": {
          "headline": "0.98 Validation AUC Collapses to 0.53 in Production Week 1"
        },
        "sectionsCount": 3,
        "visualsCount": 1,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-mlops-07"
        ],
        "relatedDrillIds": [
          "mlops-feast-pit-leakage"
        ],
        "relatedLabTrack": "mlops",
        "relatedLabTab": "eval-pit",
        "relatedExercisePath": "exercises/python",
        "relatedIncidentPaths": [
          "incidents/inc-04-pit-leakage-ttl"
        ],
        "relatedDsaKatas": [
          "asof_binary_search"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-4-2",
        "actId": "act-4",
        "number": "4.2",
        "title": "Tabular GBDTs & Deterministic Reproducibility — XGBoost, LightGBM, CatBoost",
        "subtitle": "Level-wise vs leaf-wise vs oblivious growth, native categoricals, temporal early stopping, seeds, and ONNX parity",
        "estimatedMinutes": 25,
        "professions": [
          "mlops",
          "de"
        ],
        "painFirst": {
          "headline": "Same Dataset, Same Hyperparams — Yet Re-Training Shifts Production Scores & Breaks ONNX Export"
        },
        "sectionsCount": 3,
        "visualsCount": 1,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-mlops-08",
          "fc-mlops-12"
        ],
        "relatedDrillIds": [
          "mlops-onnx-zipmap-typeerror",
          "mlops-feast-pit-leakage"
        ],
        "relatedLabTrack": "mlops",
        "relatedLabTab": "eval-pit",
        "relatedExercisePath": "exercises/python",
        "relatedDsaKatas": [
          "RunningMedian"
        ],
        "roleCoreTracks": [
          "mlops"
        ]
      },
      {
        "id": "ch-4-3",
        "actId": "act-4",
        "number": "4.3",
        "title": "Imbalanced Classification, Calibration & Cost-Weighted Thresholds",
        "subtitle": "Why 98% accuracy fails on 1-2% fraud, PR-AUC vs ROC-AUC, Macro-F1 Manglish traps, and calibrated Bayes thresholds",
        "estimatedMinutes": 30,
        "professions": [
          "mlops",
          "genai"
        ],
        "painFirst": {
          "headline": "98.5% Accuracy Model Approved by CI Misses 87% of Fraud & Manglish Scam Tickets"
        },
        "sectionsCount": 3,
        "visualsCount": 3,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-mlops-02",
          "fc-mlops-09"
        ],
        "relatedDrillIds": [
          "mlops-manglish-macro-f1"
        ],
        "relatedLabTrack": "mlops",
        "relatedLabTab": "eval-pit",
        "relatedExercisePath": "exercises/python",
        "relatedDsaKatas": [
          "RunningMedian"
        ],
        "roleCoreTracks": [
          "mlops",
          "applied-genai"
        ]
      },
      {
        "id": "ch-4-4",
        "actId": "act-4",
        "number": "4.4",
        "title": "Feature Stores & Point-in-Time Joins — Feast & Vertex AI Feature Store",
        "subtitle": "ASOF JOIN temporal semantics, eliminating offline/online training-serving skew, and local Feast vs Vertex AI Feature Store",
        "estimatedMinutes": 25,
        "professions": [
          "mlops",
          "de",
          "gcp"
        ],
        "painFirst": {
          "headline": "Python Training Script Uses Pandas Merge; Java/Go API Computes Different Rolling Windows Live"
        },
        "sectionsCount": 3,
        "visualsCount": 2,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-mlops-01",
          "fc-mlops-03",
          "fc-gcp-08"
        ],
        "relatedDrillIds": [
          "mlops-feast-pit-leakage",
          "mlops-asof-where-ttl-drop"
        ],
        "relatedLabTrack": "mlops",
        "relatedLabTab": "eval-pit",
        "relatedExercisePath": "exercises/python",
        "relatedIncidentPaths": [
          "incidents/inc-04-pit-leakage-ttl"
        ],
        "relatedDsaKatas": [
          "asof_binary_search"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-4-5",
        "actId": "act-4",
        "number": "4.5",
        "title": "Experiment Tracking, Data Lineage & Registries — MLflow & Vertex AI Pipelines (KFP v2)",
        "subtitle": "Immutable git-SHA + dataset-hash lineage, model signatures, alias promotion, and KFP v2 caching discipline",
        "estimatedMinutes": 25,
        "professions": [
          "mlops",
          "gcp",
          "git"
        ],
        "painFirst": {
          "headline": "Friday’s Production Model Regresses — Nobody Knows Which CSV Snapshot or Commit Built It"
        },
        "sectionsCount": 3,
        "visualsCount": 1,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-mlops-06",
          "fc-gcp-09"
        ],
        "relatedDrillIds": [
          "mlops-feast-pit-leakage",
          "gcp-vertex-idle-l4-burn"
        ],
        "relatedLabTrack": "mlops",
        "relatedLabTab": "drift-slo",
        "relatedExercisePath": "exercises/python",
        "roleCoreTracks": [
          "mlops",
          "data-engineer"
        ]
      },
      {
        "id": "ch-4-6",
        "actId": "act-4",
        "number": "4.6",
        "title": "Online Experimentation (A/B Testing, Power, SRM, CUPED), SHAP & Model Governance",
        "subtitle": "Statistical power & MDE sizing, Sample Ratio Mismatch chi-square checks, peeking inflation, CUPED variance reduction, TreeSHAP attribution, and model governance",
        "estimatedMinutes": 30,
        "professions": [
          "mlops",
          "de",
          "gcp"
        ],
        "painFirst": {
          "headline": "Day-2 Early Peek Ships a Challenger With 53/47 Sample Ratio Mismatch & Proxy Bias"
        },
        "sectionsCount": 4,
        "visualsCount": 3,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-mlops-04",
          "fc-mlops-09",
          "fc-mlops-10",
          "fc-mlops-11",
          "fc-theory-10"
        ],
        "relatedDrillIds": [
          "mlops-ab-test-srm",
          "mlops-manglish-macro-f1",
          "mlops-feast-pit-leakage"
        ],
        "relatedLabTrack": "mlops",
        "relatedLabTab": "ab-cuped",
        "relatedExercisePath": "exercises/data-platform",
        "relatedDsaKatas": [
          "WeightedRouter",
          "RunningMedian"
        ],
        "roleCoreTracks": [
          "mlops",
          "data-engineer"
        ]
      },
      {
        "id": "ch-4-7",
        "actId": "act-4",
        "number": "4.7",
        "title": "PyTorch, HuggingFace & Distributed Training Bridge",
        "subtitle": "nn.Module lifecycle, DataLoader num_workers/pin_memory bottlenecks, torch.amp BF16 vs FP16 GradScaler, model.eval()/inference_mode, and DDP vs FSDP/ZeRO sharding",
        "estimatedMinutes": 35,
        "professions": [
          "mlops",
          "genai",
          "systems",
          "gcp"
        ],
        "painFirst": {
          "headline": "PyTorch API Returns Random Dropout Scores, Leaks VRAM & Starves GPU at 18% Utilization"
        },
        "sectionsCount": 4,
        "visualsCount": 2,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-mlops-17"
        ],
        "relatedDrillIds": [
          "mlops-pytorch-eval-mode-dropout-drift",
          "gcp-vertex-idle-l4-burn"
        ],
        "relatedLabTrack": "mlops",
        "relatedLabTab": "vram",
        "relatedExercisePath": "exercises/python",
        "roleCoreTracks": [
          "mlops",
          "applied-genai"
        ]
      }
    ]
  },
  {
    "id": "act-5",
    "number": 5,
    "title": "Serving, Kubernetes/GKE, Observability, IaC & Git Release Ops",
    "subtitle": "Hardened multi-stage containers, Little's Law serving concurrency, Kubernetes/GKE probes & QoS, Prometheus cardinality & OTel tail-sampling, Terraform/OpenTofu IaC, VPC/PSC/DNS/KMS networking, and Git release rollbacks",
    "accent": "#14b8a6",
    "professions": [
      "mlops",
      "k8s",
      "gcp",
      "git",
      "systems"
    ],
    "summary": "Ship hardened non-root containers onto systemd hosts, Cloud Run, and Kubernetes/GKE without OOMKilled Exit 137 crashes or rollout 502s; prevent Prometheus high-cardinality OOMs with PromQL RED/USE and OTel tail-sampling; design VPC/CIDR, Private Service Connect, split-horizon DNS, mTLS, and KMS/CMEK secrets within $10/mo GDP & $300 Trial guardrails; manage Terraform/OpenTofu IaC + ArgoCD GitOps; and execute safe team Git rollbacks.",
    "prerequisites": [
      "Act 0: Engineering Bedrock & Solo Craft",
      "Act 4: Production ML, Feature Stores & Experiment Lineage"
    ],
    "capstoneId": "cap-05",
    "chapters": [
      {
        "id": "ch-5-1",
        "actId": "act-5",
        "number": "5.1",
        "title": "Production Containers, Security Hygiene & Tight-RAM Linux Ops",
        "subtitle": "Multi-stage uv BuildKit builds, non-root USER 10001, .dockerignore, multi-arch & Trivy CVE scanning, systemd cgroup v2 guards, and Artifact Registry / Cloud Run",
        "estimatedMinutes": 25,
        "professions": [
          "mlops",
          "gcp",
          "systems"
        ],
        "painFirst": {
          "headline": "2.8 GB Root Docker Image Leaks `.env`, Fails CVE Scan & OOM-Kills Postgres on 1 GB Host"
        },
        "sectionsCount": 3,
        "visualsCount": 1,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-gcp-10",
          "fc-k8s-13"
        ],
        "relatedDrillIds": [
          "vm-systemd-memoryhigh-oomscore"
        ],
        "relatedLabTrack": "git-cloud",
        "relatedLabTab": "gcp",
        "relatedExercisePath": "exercises/python",
        "relatedIncidentPaths": [
          "incidents/inc-01-oom-exit137",
          "incidents/inc-10-docker-dns-split-listener"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-5-2",
        "actId": "act-5",
        "number": "5.2",
        "title": "Model Serving, Queueing & Latency — Little's Law, FastAPI/ONNX/vLLM & Vertex AI Endpoints",
        "subtitle": "Sync vs async queues, micro-batching trade-offs, Little's Law (L = lambda * W) instability at rho >= 0.8, and GPU endpoint billing traps",
        "estimatedMinutes": 30,
        "professions": [
          "mlops",
          "gcp",
          "systems"
        ],
        "painFirst": {
          "headline": "API Hits 90% CPU and P99 Latency Jumps 15x While Idle Vertex L4 Endpoint Burns $500+"
        },
        "sectionsCount": 3,
        "visualsCount": 3,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-gcp-11"
        ],
        "relatedDrillIds": [
          "gcp-vertex-idle-l4-burn"
        ],
        "relatedLabTrack": "git-cloud",
        "relatedLabTab": "gcp",
        "relatedExercisePath": "exercises/python",
        "relatedIncidentPaths": [
          "incidents/inc-06-k8s-rolling-502"
        ],
        "relatedDsaKatas": [
          "SlidingWindowRateLimiter",
          "WeightedRouter"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-5-3",
        "actId": "act-5",
        "number": "5.3",
        "title": "Kubernetes & GKE Deep Dive — Pods, QoS, OOMKilled Exit 137, Probes, HPA & GPU Scheduling",
        "subtitle": "Control plane vs kubelet, QoS eviction rules, Linux cgroup Exit 137, CFS CPU throttling, probes, HPA math, GPU taints, and GKE Autopilot vs Standard",
        "estimatedMinutes": 35,
        "professions": [
          "k8s",
          "mlops",
          "gcp",
          "systems"
        ],
        "painFirst": {
          "headline": "Canary Deployment Drops 502s, Restarts Every 20s, Then Dies with OOMKilled Exit 137"
        },
        "sectionsCount": 4,
        "visualsCount": 3,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-k8s-01",
          "fc-k8s-02",
          "fc-k8s-03",
          "fc-k8s-04",
          "fc-k8s-05",
          "fc-k8s-06",
          "fc-k8s-09",
          "fc-k8s-10",
          "fc-k8s-11"
        ],
        "relatedDrillIds": [
          "k8s-oomkilled-137",
          "k8s-missing-readiness-502",
          "k8s-rolling-502-prestop"
        ],
        "relatedLabTrack": "git-cloud",
        "relatedLabTab": "gcp",
        "relatedExercisePath": "exercises/iac",
        "relatedIncidentPaths": [
          "incidents/inc-01-oom-exit137",
          "incidents/inc-06-k8s-rolling-502"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-5-4",
        "actId": "act-5",
        "number": "5.4",
        "title": "CI/CD/CT, Drift Detection & Observability — PSI/KS, Prometheus & Vertex AI Model Monitoring",
        "subtitle": "Training vs serving feature skew, PSI and KS tests, shadow vs 90/10 canary rollouts, OpenTelemetry/Prometheus, and GCP billing budgets",
        "estimatedMinutes": 25,
        "professions": [
          "mlops",
          "gcp",
          "k8s"
        ],
        "painFirst": {
          "headline": "API Returns 200 OK in <15ms While Model Drift Quietly Halves Fraud Catch Rate"
        },
        "sectionsCount": 4,
        "visualsCount": 3,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-mlops-04",
          "fc-mlops-05",
          "fc-mlops-13",
          "fc-mlops-14",
          "fc-mlops-15",
          "fc-mlops-16"
        ],
        "relatedDrillIds": [
          "mlops-prometheus-cardinality-oom",
          "mlops-otel-async-context-drop",
          "mlops-manglish-macro-f1",
          "gcp-vertex-idle-l4-burn"
        ],
        "relatedLabTrack": "mlops",
        "relatedLabTab": "drift-slo",
        "relatedExercisePath": "exercises/python",
        "relatedDsaKatas": [
          "RunningMedian",
          "SlidingWindowRateLimiter"
        ],
        "roleCoreTracks": [
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-5-5",
        "actId": "act-5",
        "number": "5.5",
        "title": "Git Part III (Team Release Operations) — Stacked Branches, Safe git revert, Hotfix Tags & Postmortems",
        "subtitle": "Why force-reset breaks teams, reverting merge commits with -m 1, the revert-the-revert trap, SemVer annotated tags, and blameless postmortems",
        "estimatedMinutes": 30,
        "professions": [
          "git",
          "k8s",
          "mlops"
        ],
        "painFirst": {
          "headline": "Bad Canary Merge Breaks Staging — Teammate Force-Resets main & Re-Merge Silently Drops Code"
        },
        "sectionsCount": 3,
        "visualsCount": 1,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-git-10",
          "fc-git-11",
          "fc-git-12",
          "fc-git-13"
        ],
        "relatedDrillIds": [
          "git-revert-merge-commit"
        ],
        "relatedLabTrack": "git-cloud",
        "relatedLabTab": "git",
        "relatedExercisePath": "capstones/cap-05",
        "roleCoreTracks": [
          "platform-sre",
          "mlops",
          "data-engineer",
          "applied-genai"
        ]
      },
      {
        "id": "ch-5-6",
        "actId": "act-5",
        "number": "5.6",
        "title": "Infrastructure as Code (Terraform/OpenTofu), CI/CD Pipelines & K8s Platform Core",
        "subtitle": "HCL modules, remote state locking & drift, plan/apply gates, K8s Services/Gateway API/NetworkPolicies/RBAC/Secrets/PDBs, Helm/ArgoCD GitOps, and BuildKit+Trivy+Cosign CI/CD",
        "estimatedMinutes": 35,
        "professions": [
          "k8s",
          "gcp",
          "git",
          "mlops"
        ],
        "painFirst": {
          "headline": "Unlocked Local `terraform.tfstate` Clobbers Prod VPC While Node Upgrade Drains All Pods"
        },
        "sectionsCount": 4,
        "visualsCount": 1,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-k8s-07",
          "fc-k8s-08",
          "fc-k8s-12",
          "fc-k8s-14",
          "fc-gcp-14"
        ],
        "relatedDrillIds": [
          "iac-terraform-state-lock",
          "k8s-networkpolicy-dns-drop",
          "k8s-missing-readiness-502",
          "gcp-iam-overprivileged-sa"
        ],
        "relatedLabTrack": "git-cloud",
        "relatedLabTab": "gcp",
        "relatedExercisePath": "exercises/iac",
        "relatedIncidentPaths": [
          "incidents/inc-07-iac-wif-drift"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-5-7",
        "actId": "act-5",
        "number": "5.7",
        "title": "Cloud Networking, VPC/CIDR, Private Service Connect, DNS & KMS Secrets",
        "subtitle": "VPC subnet CIDR design, Private Service Connect vs Cloud NAT egress traps, split-horizon DNS, L4/L7 TLS/mTLS & cert-manager, and KMS/CMEK envelope encryption & secret rotation",
        "estimatedMinutes": 35,
        "professions": [
          "gcp",
          "k8s",
          "systems",
          "mlops"
        ],
        "painFirst": {
          "headline": "Hub-Spoke VPC Peering Drops DB Packets While Unused NAT & Load Balancer Burn $54/mo"
        },
        "sectionsCount": 4,
        "visualsCount": 2,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-gcp-16",
          "fc-gcp-17"
        ],
        "relatedDrillIds": [
          "gcp-nat-port-exhaustion-vpc-peering",
          "k8s-networkpolicy-dns-drop",
          "gcp-iam-sa-impersonation-chain"
        ],
        "relatedLabTrack": "git-cloud",
        "relatedLabTab": "net-iam",
        "relatedExercisePath": "exercises/iac",
        "relatedIncidentPaths": [
          "incidents/inc-07-iac-wif-drift",
          "incidents/inc-10-docker-dns-split-listener"
        ],
        "relatedDsaKatas": [
          "PrefixRouteTrie",
          "SlidingWindowRateLimiter"
        ],
        "roleCoreTracks": [
          "platform-sre",
          "mlops",
          "data-engineer"
        ]
      }
    ]
  },
  {
    "id": "act-6",
    "number": 6,
    "title": "GenAI Internals, Hybrid RAG, Agents, Post-Training & Evals",
    "subtitle": "KV-cache inference math, QLoRA GPU budgeting, Hybrid BM25+MRL+HyDE RAG, FastMCP guardrails, SFT/DPO/GRPO, multimodal gateways, and trajectory/CI eval gates",
    "accent": "#22c55e",
    "professions": [
      "genai",
      "mlops",
      "gcp"
    ],
    "summary": "Move past prompt wrappers into production LLM systems: calculate exact KV-cache memory under GQA and PagedAttention, fit QLoRA on 8 GB RTX 4070 vs Vertex AI Spot L4, fuse BM25 + L2-normalized Matryoshka vectors + Query Transformation/GraphRAG trade-offs, lock down FastMCP tool calls, curate document parsing & multimodal PDF vision token budgets, align SFT/DPO/GRPO, operate LLM gateways, and gate releases on trajectory pass^k, Cohen kappa, and debiased golden evals.",
    "prerequisites": [
      "Act 4: Production ML, Feature Stores & Experiment Lineage",
      "Act 5: Serving, Kubernetes/GKE, Observability & Git Release Ops"
    ],
    "capstoneId": "cap-06",
    "chapters": [
      {
        "id": "ch-6-1",
        "actId": "act-6",
        "number": "6.1",
        "title": "Transformer Architecture & LLM Inference Internals - Prefill, Decode & KV-Cache Math",
        "subtitle": "Subword BPE tokenization traps, compute-bound prefill vs bandwidth-bound decode, GQA, PagedAttention, vLLM vs llama.cpp GGUF, and exact KV-cache byte budgeting",
        "estimatedMinutes": 30,
        "professions": [
          "genai",
          "mlops",
          "systems"
        ],
        "painFirst": {
          "headline": "8B 4-Bit Model Loads at 5.2 GB VRAM, Then Crashes Under 4 Concurrent Requests"
        },
        "sectionsCount": 4,
        "visualsCount": 3,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-genai-01",
          "fc-genai-10",
          "fc-genai-11",
          "fc-genai-19"
        ],
        "relatedDrillIds": [
          "genai-rtx4070-kv-cache-oom"
        ],
        "relatedLabTrack": "mlops",
        "relatedLabTab": "vram",
        "relatedExercisePath": "exercises/genai",
        "relatedDsaKatas": [
          "BoundedTTLCache"
        ],
        "roleCoreTracks": [
          "applied-genai",
          "mlops"
        ]
      },
      {
        "id": "ch-6-2",
        "actId": "act-6",
        "number": "6.2",
        "title": "Quantization, LoRA/QLoRA & GPU Budgeting - RTX 4070 (8 GB) vs Vertex AI L4 (24 GB)",
        "subtitle": "FP16 vs BF16 vs INT8 vs NF4 / GGUF Q4_K_M, LoRA rank/alpha, k-bit training prep & non-reentrant checkpointing, paged optimizers, and Vertex AI Spot L4",
        "estimatedMinutes": 30,
        "professions": [
          "genai",
          "mlops",
          "gcp"
        ],
        "painFirst": {
          "headline": "Full Fine-Tuning a 7B Model Needs ~112 GB VRAM -- And Naive QLoRA Still OOMs an 8 GB Laptop"
        },
        "sectionsCount": 3,
        "visualsCount": 3,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-genai-07",
          "fc-genai-12"
        ],
        "relatedDrillIds": [
          "genai-rtx4070-kv-cache-oom"
        ],
        "relatedLabTrack": "mlops",
        "relatedLabTab": "vram",
        "relatedExercisePath": "exercises/genai",
        "relatedDsaKatas": [
          "BoundedTTLCache"
        ],
        "roleCoreTracks": [
          "applied-genai",
          "mlops"
        ]
      },
      {
        "id": "ch-6-3",
        "actId": "act-6",
        "number": "6.3",
        "title": "Hybrid RAG & Vector Search — BM25, Dense, RRF, MRL, pgvector HNSW vs Vertex AI Vector Search",
        "subtitle": "Why dense vectors miss exact codes, Reciprocal Rank Fusion, Matryoshka L2 re-normalization, pgvector 2k/4k HNSW bounds, cross-encoder reranking, Query Transformation (HyDE, multi-query, metadata routing), and GraphRAG vs Agentic RAG",
        "estimatedMinutes": 35,
        "professions": [
          "genai",
          "mlops",
          "de",
          "gcp"
        ],
        "painFirst": {
          "headline": "PG Migration Crashes Above 2,000 Dims, Naive MRL Slice Tanks Recall, and Dense Search Misses \"FPX-504\""
        },
        "sectionsCount": 5,
        "visualsCount": 4,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-genai-02",
          "fc-genai-03",
          "fc-genai-04",
          "fc-genai-06",
          "fc-genai-21"
        ],
        "relatedDrillIds": [
          "genai-pgvector-hnsw-2000-mrl"
        ],
        "relatedLabTrack": "mlops",
        "relatedLabTab": "rag",
        "relatedExercisePath": "exercises/genai",
        "relatedIncidentPaths": [
          "incidents/inc-05-rag-injection-mrl"
        ],
        "relatedDsaKatas": [
          "MiniBM25Index",
          "reciprocal_rank_fusion"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-6-4",
        "actId": "act-6",
        "number": "6.4",
        "title": "Structured Outputs, Tool Calling, MCP & Agent Guardrails",
        "subtitle": "Constrained JSON logit masking, Pydantic retry bounds, ReAct loop budgets, MCP tool contracts, memory tiers, and Indirect Prompt Injection defense",
        "estimatedMinutes": 30,
        "professions": [
          "genai",
          "mlops",
          "systems"
        ],
        "painFirst": {
          "headline": "A Poisoned Support Ticket Tricks Your Agent Into Calling `issue_refund(4500.0)` With Valid JSON"
        },
        "sectionsCount": 3,
        "visualsCount": 1,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-genai-08",
          "fc-genai-09",
          "fc-genai-13",
          "fc-genai-16",
          "fc-genai-17",
          "fc-genai-18"
        ],
        "relatedDrillIds": [
          "genai-prompt-injection-tool-call",
          "genai-mcp-tool-poisoning"
        ],
        "relatedLabTrack": "mlops",
        "relatedLabTab": "rag-eval",
        "relatedExercisePath": "exercises/genai",
        "relatedIncidentPaths": [
          "incidents/inc-05-rag-injection-mrl"
        ],
        "relatedDsaKatas": [
          "SlidingWindowRateLimiter"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-6-5",
        "actId": "act-6",
        "number": "6.5",
        "title": "Eval-Driven AI Engineering — Golden Datasets, Retrieval Metrics, LLM-as-Judge & Vertex AI GenAI Eval",
        "subtitle": "Decoupling Recall@k/MRR/NDCG from faithfulness, preventing judge position & verbosity bias, Agent Trajectory pass^k & Cohen kappa calibration, CI regression gates, and Vertex AI GenAI Eval",
        "estimatedMinutes": 35,
        "professions": [
          "genai",
          "mlops",
          "gcp"
        ],
        "painFirst": {
          "headline": "\"Looks Good to Me\" Prompt Edits Ship a 29% Retrieval Collapse Past a Biased LLM Judge"
        },
        "sectionsCount": 4,
        "visualsCount": 2,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-genai-05",
          "fc-genai-14",
          "fc-genai-15",
          "fc-genai-22"
        ],
        "relatedDrillIds": [
          "genai-eval-judge-bias",
          "genai-agent-passk-collapse"
        ],
        "relatedLabTrack": "mlops",
        "relatedLabTab": "eval-pit",
        "relatedExercisePath": "exercises/genai",
        "relatedIncidentPaths": [
          "incidents/inc-05-rag-injection-mrl"
        ],
        "relatedDsaKatas": [
          "MiniBM25Index",
          "reciprocal_rank_fusion"
        ],
        "roleCoreTracks": [
          "applied-genai",
          "mlops"
        ]
      },
      {
        "id": "ch-6-6",
        "actId": "act-6",
        "number": "6.6",
        "title": "Document Parsing & Chunking, Post-Training (SFT/DPO/GRPO), Durable Agents & OWASP LLM",
        "subtitle": "Layout-aware PDF/table extraction, multimodal PDF/Vision token cost math, LLM Gateways (fallback routing, per-tenant token budgets, semantic caching), SFT/DPO/GRPO, durable agents, and OWASP LLM defense",
        "estimatedMinutes": 35,
        "professions": [
          "genai",
          "mlops",
          "systems",
          "gcp"
        ],
        "painFirst": {
          "headline": "Broken PDF Tables, Premature DPO, Replayed Agent Side Effects & Poisoned MCP Tool Schemas"
        },
        "sectionsCount": 5,
        "visualsCount": 2,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-genai-09",
          "fc-genai-13",
          "fc-genai-15",
          "fc-genai-16",
          "fc-genai-17",
          "fc-genai-19",
          "fc-genai-20",
          "fc-genai-23"
        ],
        "relatedDrillIds": [
          "genai-prompt-injection-tool-call",
          "genai-eval-judge-bias",
          "genai-mcp-tool-poisoning",
          "genai-agent-passk-collapse",
          "genai-llm-gateway-retry-storm"
        ],
        "relatedLabTrack": "mlops",
        "relatedLabTab": "rag-eval",
        "relatedExercisePath": "exercises/genai",
        "relatedIncidentPaths": [
          "incidents/inc-05-rag-injection-mrl"
        ],
        "relatedDsaKatas": [
          "BoundedTTLCache",
          "SlidingWindowRateLimiter",
          "WeightedRouter"
        ],
        "roleCoreTracks": [
          "applied-genai",
          "mlops"
        ]
      }
    ]
  },
  {
    "id": "act-7",
    "number": 7,
    "title": "Staff System Design, Cloud FinOps, Security, Tech Leadership & Interview Playbook",
    "subtitle": "Back-of-the-envelope capacity math (binary GiB/TiB), FinOps circuit breakers & graceful degradation, Workload Identity & PII hygiene, Staff ADRs, distributed primitives, interview playbook, and Global & SEA Data Privacy Laws (ID UU PDP / PP 33/2026, MY PDPA 2024, EU GDPR)",
    "accent": "#ec4899",
    "professions": [
      "systems",
      "gcp",
      "k8s",
      "de",
      "mlops",
      "genai",
      "git"
    ],
    "summary": "Tie every earlier layer together into production-ready Staff engineering: derive QPS, storage, Redis read working-set RAM, shards, and vector index sizing in consistent binary units; protect cloud budgets with FinOps circuit breakers and tiered routing; eliminate static JSON keys via Workload Identity Federation and Luhn/MyKad PII scrubbing; defend 10x trade-offs in ADRs; master rate limiters, outbox/sagas, L4 vs L7 load balancing, idempotency, and burn-rate incident command; execute crisp 45-minute Staff system designs, STAR+M behavioral stories, and live SQL/DSA sprints; and architect Global & SEA Privacy-by-Design systems compliant with Indonesia UU PDP / PP 33/2026, Malaysia PDPA 2024, and EU GDPR.",
    "prerequisites": [
      "Act 6: GenAI Internals, Hybrid RAG, Agents & Evals"
    ],
    "capstoneId": "cap-07",
    "chapters": [
      {
        "id": "ch-7-1",
        "actId": "act-7",
        "number": "7.1",
        "title": "System Analysis, Requirements & Back-of-the-Envelope Capacity Design",
        "subtitle": "NFR targets (QPS, p99, 99.9% SLO, RPO/RTO), DAU -> QPS -> binary GiB/TiB Storage -> Redis read working set -> Shard -> HNSW sizing, and end-to-end multi-tier dataflow",
        "estimatedMinutes": 35,
        "professions": [
          "systems",
          "de",
          "mlops",
          "genai",
          "gcp"
        ],
        "painFirst": {
          "headline": "System Designed Without Capacity Math Collapses at 10x Spike While Billing 6x Over-Provisioned VMs"
        },
        "sectionsCount": 3,
        "visualsCount": 4,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-gcp-12",
          "fc-theory-07",
          "fc-theory-08",
          "fc-theory-17",
          "fc-theory-18"
        ],
        "relatedDrillIds": [
          "genai-pgvector-hnsw-2000-mrl"
        ],
        "relatedLabTrack": "git-cloud",
        "relatedLabTab": "gcp",
        "relatedExercisePath": "exercises/dsa",
        "relatedDsaKatas": [
          "ConsistentHashRing",
          "asof_binary_search"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-7-2",
        "actId": "act-7",
        "number": "7.2",
        "title": "Cloud FinOps, Cost Guardrails & Graceful Degradation",
        "subtitle": "Scale-to-zero vs idle cost traps, unit economics & cost-allocation labels, Redis exact/semantic caching, tiered model routing, and circuit breakers",
        "estimatedMinutes": 30,
        "professions": [
          "gcp",
          "systems",
          "genai",
          "mlops"
        ],
        "painFirst": {
          "headline": "An Unbounded Retry Storm + Idle Staging GPUs Burns Monthly Runway in 11 Days"
        },
        "sectionsCount": 3,
        "visualsCount": 3,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-gcp-13",
          "fc-theory-06",
          "fc-genai-20",
          "fc-genai-23",
          "fc-theory-19"
        ],
        "relatedDrillIds": [
          "gcp-iam-overprivileged-sa",
          "genai-rtx4070-kv-cache-oom",
          "genai-llm-gateway-retry-storm"
        ],
        "relatedLabTrack": "git-cloud",
        "relatedLabTab": "gcp",
        "relatedExercisePath": "cloud-labs",
        "relatedIncidentPaths": [
          "incidents/inc-07-iac-wif-drift"
        ],
        "relatedDsaKatas": [
          "BoundedTTLCache",
          "SlidingWindowRateLimiter",
          "WeightedRouter"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-7-3",
        "actId": "act-7",
        "number": "7.3",
        "title": "Security, GCP IAM / Workload Identity, PII Hygiene & Data/AI Provenance",
        "subtitle": "Least-privilege IAM vs Editor/Owner keys, keyless Workload Identity Federation, pre-embedding PII redaction, and immutable commit/model provenance",
        "estimatedMinutes": 30,
        "professions": [
          "gcp",
          "systems",
          "genai",
          "de",
          "git"
        ],
        "painFirst": {
          "headline": "An Exported `roles/owner` JSON Key Leaks in CI Logs While Raw MyKad Numbers Land Inside Vector Embeddings"
        },
        "sectionsCount": 3,
        "visualsCount": 2,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-gcp-14",
          "fc-gcp-15",
          "fc-theory-20"
        ],
        "relatedDrillIds": [
          "gcp-iam-overprivileged-sa",
          "gcp-iam-sa-impersonation-chain",
          "genai-prompt-injection-tool-call"
        ],
        "relatedLabTrack": "git-cloud",
        "relatedLabTab": "net-iam",
        "relatedExercisePath": "exercises/iac",
        "relatedIncidentPaths": [
          "incidents/inc-07-iac-wif-drift"
        ],
        "relatedDsaKatas": [
          "SlidingWindowRateLimiter"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-7-4",
        "actId": "act-7",
        "number": "7.4",
        "title": "Writing Staff-Level ADRs & RFCs — Defending 10x Trade-offs",
        "subtitle": "Context / Decision / Considered Options / Quantified Consequences, Postgres+pgvector vs Vertex Vector Search, DuckDB+Polars vs Dataproc, Cloud Run vs GKE Autopilot, and one-way vs two-way doors",
        "estimatedMinutes": 30,
        "professions": [
          "systems",
          "gcp",
          "k8s",
          "de",
          "mlops",
          "genai"
        ],
        "painFirst": {
          "headline": "\"We Chose Microservices + Managed Spark + Dedicated Vector DB Because Industry Best Practice\" — And Blew $1,800/mo for 5 QPS"
        },
        "sectionsCount": 3,
        "visualsCount": 1,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-k8s-07",
          "fc-theory-17",
          "fc-theory-18",
          "fc-theory-19"
        ],
        "relatedDrillIds": [
          "genai-pgvector-hnsw-2000-mrl",
          "gcp-iam-overprivileged-sa"
        ],
        "relatedLabTrack": "git-cloud",
        "relatedLabTab": "gcp",
        "relatedDsaKatas": [
          "ConsistentHashRing",
          "WeightedRouter"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-7-5",
        "actId": "act-7",
        "number": "7.5",
        "title": "Staff System Design Primitives & Production Triage Under Pressure",
        "subtitle": "Atomic Redis rate limiting, Transactional Outbox + Saga workflows, L4 vs L7 load balancing & Idempotency Keys, OTel burn-rate incident command, and 45-min Staff design",
        "estimatedMinutes": 35,
        "professions": [
          "systems",
          "git",
          "de",
          "mlops",
          "genai",
          "k8s"
        ],
        "painFirst": {
          "headline": "Fixed-Window Burst, Dual-Write Loss, L4 gRPC Hotspot & Duplicate Debits Hit During a P1 Spike"
        },
        "sectionsCount": 4,
        "visualsCount": 1,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-k8s-08",
          "fc-theory-09",
          "fc-theory-15",
          "fc-theory-16",
          "fc-theory-21"
        ],
        "relatedDrillIds": [
          "de-redis-cache-stampede",
          "de-cdc-unkeyed-out-of-order"
        ],
        "relatedLabTrack": "git-cloud",
        "relatedLabTab": "gcp",
        "relatedExercisePath": "exercises/python",
        "relatedIncidentPaths": [
          "incidents/inc-01-oom-exit137",
          "incidents/inc-09-db-deadlock-migration-lock",
          "incidents/inc-10-docker-dns-split-listener"
        ],
        "relatedDsaKatas": [
          "SlidingWindowRateLimiter",
          "ConsistentHashRing",
          "WeightedRouter",
          "BoundedTTLCache"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-7-6",
        "actId": "act-7",
        "number": "7.6",
        "title": "Engineering Interview & Staff Communication Playbook",
        "subtitle": "STAR Behavioral Bank, 45-Minute Whiteboard Scoping Rubric, Live SQL/DSA Sprints & Defending Trade-Offs Under Pressure",
        "estimatedMinutes": 35,
        "professions": [
          "systems",
          "de",
          "mlops",
          "genai",
          "gcp",
          "git"
        ],
        "painFirst": {
          "headline": "Deep Technical Builders Still Fail Staff Loops When They Ramble Without Scoping, Ownership Metrics, or Pacing"
        },
        "sectionsCount": 4,
        "visualsCount": 1,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-theory-staff-01",
          "fc-theory-21",
          "fc-theory-20"
        ],
        "relatedDrillIds": [
          "genai-llm-gateway-retry-storm",
          "gcp-iam-sa-impersonation-chain"
        ],
        "relatedLabTrack": "de",
        "relatedLabTab": "crucible",
        "relatedExercisePath": "exercises/dsa",
        "relatedIncidentPaths": [
          "incidents/inc-07-iac-wif-drift",
          "incidents/inc-09-db-deadlock-migration-lock"
        ],
        "relatedDsaKatas": [
          "ConsistentHashRing",
          "SlidingWindowRateLimiter",
          "WeightedRouter",
          "asof_binary_search"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      },
      {
        "id": "ch-7-7",
        "actId": "act-7",
        "number": "7.7",
        "title": "Global & SEA Data Privacy Laws -- Indonesia UU PDP / PP 33/2026, Malaysia PDPA 2024, GDPR & AI Governance",
        "subtitle": "Indonesia UU PDP (Law 27/2022) + PP 33/2026 (eff. Jan 16, 2027), Malaysia PDPA Amendment 2024, EU GDPR, Singapore PDPA, US CCPA/CPRA, HIPAA, EU AI Act & Privacy-by-Design Engineering",
        "estimatedMinutes": 40,
        "professions": [
          "systems",
          "gcp",
          "de",
          "mlops",
          "genai"
        ],
        "painFirst": {
          "headline": "An 11-Day Unreported Bucket Leak & PII-Contaminated LLM Fine-Tune Triggers Simultaneous Exposure Under Indonesia PP 33/2026, Malaysia PDPA 2024 & EU GDPR"
        },
        "sectionsCount": 4,
        "visualsCount": 4,
        "quizCount": 5,
        "unlocksFlashcardIds": [
          "fc-priv-05",
          "fc-priv-06",
          "fc-priv-07",
          "fc-priv-08",
          "fc-priv-09",
          "fc-priv-10"
        ],
        "relatedDrillIds": [
          "priv-id-pp33-72h-breach-triage",
          "priv-my-pdpa-biometric-dpo"
        ],
        "relatedLabTrack": "git-cloud",
        "relatedLabTab": "privacy",
        "relatedExercisePath": "exercises/privacy",
        "relatedIncidentPaths": [
          "incidents/inc-11-privacy-pii-erasure-leak"
        ],
        "roleCoreTracks": [
          "data-engineer",
          "mlops",
          "applied-genai",
          "platform-sre"
        ]
      }
    ]
  }
];

export const CAPSTONE_INDEX: CapstoneIndexEntry[] = [
  {
    "id": "cap-00",
    "actId": "act-0",
    "title": "Hexagonal Data Contract Validator CLI & git bisect Proof",
    "mode": "solo",
    "difficulty": "foundation",
    "estimatedHours": "3-5 hours",
    "summary": "Build a strict, offline Hexagonal Python CLI validating CSV/JSONL financial events with frozen Pydantic v2 + Decimal money contracts, quarantine JSONL routing, mypy --strict, pytest, automated git bisect proof, and clean Git hygiene.",
    "passingScore": 80,
    "specPath": "capstones/cap-00/SPEC.md",
    "localSimCommand": "mkdir -p /tmp/beelzebub-cap-00 && git -C /tmp/beelzebub-cap-00 init -b main",
    "verifierCmd": "python3 capstones/tools/verify_capstone.py --capstone cap-00 --repo /tmp/beelzebub-cap-00 --json --out VERIFY_REPORT.json",
    "asmodeusScaffoldCmd": "mkdir -p /tmp/beelzebub-cap-00 && cd /tmp/beelzebub-cap-00 && git init -b main && uv init --python 3.12 && uv add pydantic && uv add --dev pytest mypy"
  },
  {
    "id": "cap-01",
    "actId": "act-1",
    "title": "Idempotent DuckDB + Polars Medallion SCD-2 Lakehouse",
    "mode": "solo",
    "difficulty": "intermediate",
    "estimatedHours": "4-6 hours",
    "summary": "Build an offline Bronze-Silver-Gold Medallion lakehouse using Polars LazyFrame pushdown and DuckDB vectorized SQL, featuring Quarantine Parquet routing, SCD Type 2 history with replay idempotency, EXPLAIN pruning proofs, and optional BigQuery partition guardrails.",
    "passingScore": 80,
    "specPath": "capstones/cap-01/SPEC.md",
    "localSimCommand": "mkdir -p ~/beelzebub-capstones/cap-01 && git -C ~/beelzebub-capstones/cap-01 init -b main",
    "verifierCmd": "python3 capstones/tools/verify_capstone.py --capstone cap-01 --repo ~/beelzebub-capstones/cap-01 --json --out VERIFY_REPORT.json",
    "cloudLabMode": {
      "labId": "lab-01-lakehouse-bq",
      "labPath": "cloud-labs/lab-01-lakehouse-bq",
      "title": "Tier-2 GCP Cloud Lab: Bounded BigQuery & US-Regional GCS Lakehouse ($0 Idle)",
      "estMonthlyUsd": "$0.00/mo (Always Free in us-central1)",
      "deployCmd": "terraform -chdir=cloud-labs/lab-01-lakehouse-bq init -backend-config=\"bucket=${PROJECT_ID}-tf-state\" -backend-config=\"prefix=cloud-labs/lab-01-lakehouse-bq\" && terraform -chdir=cloud-labs/lab-01-lakehouse-bq apply -var=\"project_id=${PROJECT_ID}\"",
      "auditCmd": "python3 cloud-labs/tools/cloud_audit.py --project \"${PROJECT_ID}\" --lab-id lab-01-lakehouse-bq --json --strict-exit > CLOUD_AUDIT.json",
      "teardownCmd": "bash cloud-labs/tools/teardown_lab.sh cloud-labs/lab-01-lakehouse-bq \"${PROJECT_ID}\" lab-01-lakehouse-bq",
      "guardrails": [
        "Pin GCS landing bucket to us-central1 (5 GB/mo Always Free) with a 7-day auto-delete lifecycle rule.",
        "Enforce require_partition_filter = true, 100 GiB/day IAM query quota, and --maximum_bytes_billed=104857600 on BigQuery runs.",
        "Authenticate keyless via gcloud auth application-default login and run teardown_lab.sh + cloud_audit.py so $10/mo GDP and $300 Trial stay $0 idle."
      ]
    }
  },
  {
    "id": "cap-02",
    "actId": "act-2",
    "title": "Shard-Keyed Idempotent Stream Processor & Team Git Collaboration",
    "mode": "collab-1",
    "difficulty": "intermediate",
    "estimatedHours": "4-6 hours",
    "summary": "Build a consistent-hash shard router, monotonic version-guarded idempotent aggregator, event-time watermark window + late side output, and poison-pill DLQ while resolving an authentic 3-way rebase conflict and catching 2 planted bugs in AI teammate Ezra Sim PR.",
    "passingScore": 80,
    "specPath": "capstones/cap-02/SPEC.md",
    "localSimCommand": "python3 capstones/tools/setup_team_sim.py --capstone cap-02 --out ~/beelzebub-capstones/cap-02 --teammates 1",
    "verifierCmd": "python3 capstones/tools/verify_capstone.py --capstone cap-02 --repo ~/beelzebub-capstones/cap-02/workspace-you --json --out VERIFY_REPORT.json",
    "asmodeusScaffoldCmd": "python3 capstones/tools/setup_team_sim.py --capstone cap-02 --out ~/beelzebub-capstones/cap-02 --teammates 1",
    "cloudLabMode": {
      "labId": "lab-02-pubsub-run",
      "labPath": "cloud-labs/lab-02-pubsub-run",
      "title": "Tier-2 GCP Cloud Lab: Event-Driven Pub/Sub + DLQ + Scale-to-Zero Cloud Run v2 ($0 Idle)",
      "estMonthlyUsd": "$0.00/mo (Pub/Sub + Cloud Run min=0)",
      "deployCmd": "terraform -chdir=cloud-labs/lab-02-pubsub-run init -backend-config=\"bucket=${PROJECT_ID}-tf-state\" -backend-config=\"prefix=cloud-labs/lab-02-pubsub-run\" && terraform -chdir=cloud-labs/lab-02-pubsub-run apply -var=\"project_id=${PROJECT_ID}\"",
      "auditCmd": "python3 cloud-labs/tools/cloud_audit.py --project \"${PROJECT_ID}\" --lab-id lab-02-pubsub-run --json --strict-exit > CLOUD_AUDIT.json",
      "teardownCmd": "bash cloud-labs/tools/teardown_lab.sh cloud-labs/lab-02-pubsub-run \"${PROJECT_ID}\" lab-02-pubsub-run",
      "guardrails": [
        "Cloud Run v2 uses min_instance_count = 0, cpu_idle = true, and INGRESS_TRAFFIC_ALL + IAM roles/run.invoker ($0/mo LB vs $18+/mo Internal LB).",
        "Explicitly grant Pub/Sub Service Agent roles/iam.serviceAccountTokenCreator, roles/pubsub.subscriber, and DLT roles/pubsub.publisher.",
        "Deploy in us-central1 within 10 GB/mo free Pub/Sub volume and verify $0 idle via teardown_lab.sh + cloud_audit.py for $10/mo GDP & $300 Trial."
      ]
    }
  },
  {
    "id": "cap-03",
    "actId": "act-3",
    "title": "Systems Concurrency & Memory-Safe Data Processor (Go or Rust)",
    "mode": "solo",
    "difficulty": "advanced",
    "estimatedHours": "4-6 hours",
    "summary": "Choose Track A (Go bounded worker pool verified with `go test -race ./...`) or Track B (Rust zero-copy partitioned log/Parquet processor verified with `cargo test`) to build a cancellation-safe, leak-free, panic-free high-throughput engine audited with `git_audit.py`.",
    "passingScore": 80,
    "specPath": "capstones/cap-03/SPEC.md",
    "localSimCommand": "mkdir -p ~/beelzebub-capstones/cap-03 && git -C ~/beelzebub-capstones/cap-03 init -b main",
    "verifierCmd": "python3 capstones/tools/verify_capstone.py --capstone cap-03 --repo ~/beelzebub-capstones/cap-03 --json --out VERIFY_REPORT.json",
    "asmodeusScaffoldCmd": "mkdir -p ~/beelzebub-capstones/cap-03 && cd ~/beelzebub-capstones/cap-03 && git init -b main"
  },
  {
    "id": "cap-04",
    "actId": "act-4",
    "title": "Capstone 4: Leakage-Free PIT Pipeline, Calibrated GBDT & Lineage Bundle",
    "mode": "solo",
    "difficulty": "advanced",
    "estimatedHours": "6-8 hours",
    "summary": "Build a 100% offline reproducible ML pipeline: DuckDB/Feast Point-in-Time ASOF feature joins with temporal embargo splits, deterministic LightGBM/XGBoost training + ONNX parity tests, probability calibration + cost-weighted thresholds, and MLflow/Vertex-ready lineage artifacts.",
    "passingScore": 80,
    "specPath": "capstones/cap-04/SPEC.md",
    "localSimCommand": "mkdir -p ~/beelzebub-capstones/cap-04 && git -C ~/beelzebub-capstones/cap-04 init -b main",
    "verifierCmd": "python3 capstones/tools/verify_capstone.py --capstone cap-04 --repo ~/beelzebub-capstones/cap-04 --json --out VERIFY_REPORT.json",
    "asmodeusScaffoldCmd": "mkdir -p ~/beelzebub-capstones/cap-04 && cd ~/beelzebub-capstones/cap-04 && git init -b main && uv init --package --python 3.12 --vcs none",
    "cloudLabMode": {
      "labId": "lab-05-ephemeral-burst",
      "labPath": "cloud-labs/lab-05-ephemeral-burst/vertex-kfp",
      "title": "Tier-2 Cloud Lab: Cached CPU Vertex AI Pipelines (KFP v2) Burst",
      "estMonthlyUsd": "$0.10-$0.40 per cached CPU KFP v2 run ($0 idle)",
      "deployCmd": "python3 cloud-labs/lab-05-ephemeral-burst/vertex-kfp/run_cpu_pipeline.py --dry-run && (gcloud storage buckets describe \"gs://${PROJECT_ID}-vertex-staging\" >/dev/null 2>&1 || gcloud storage buckets create \"gs://${PROJECT_ID}-vertex-staging\" --project=\"${PROJECT_ID}\" --location=us-central1 --uniform-bucket-level-access) && python3 cloud-labs/lab-05-ephemeral-burst/vertex-kfp/run_cpu_pipeline.py --project \"${PROJECT_ID}\" --staging-bucket \"gs://${PROJECT_ID}-vertex-staging\" --submit",
      "auditCmd": "python3 cloud-labs/tools/cloud_audit.py --project \"${PROJECT_ID}\" --lab-id lab-05-ephemeral-burst --json --strict-exit > CLOUD_AUDIT.json",
      "teardownCmd": "(gcloud storage rm -r \"gs://${PROJECT_ID}-vertex-staging/kfp-root\" 2>/dev/null || true) && bash cloud-labs/tools/teardown_lab.sh cloud-labs/lab-05-ephemeral-burst/vertex-kfp \"${PROJECT_ID}\" lab-05-ephemeral-burst",
      "guardrails": [
        "Run --dry-run offline ($0) first to confirm enable_caching=True and CPU-only e2-standard-4 machine specs.",
        "Pin region us-central1 to protect both $10/mo GDP recurring credits and $300 Trial.",
        "Never leave a Vertex Feature Store online serving node (~$95+/mo) or 24/7 GPU Endpoint (~$540+/mo) deployed.",
        "Run cloud_audit.py --strict-exit after every burst and verify zeroBillableIdle: true."
      ]
    }
  },
  {
    "id": "cap-05",
    "actId": "act-5",
    "title": "Capstone 5: Production Model Serving, Kubernetes Canary Incident, Safe Git Revert & Postmortem",
    "mode": "collab-2",
    "difficulty": "staff",
    "estimatedHours": "8-10 hours",
    "summary": "Choreographed 2-AI-teammate sprint: build a multi-stage FastAPI/ONNX serving container with Prometheus metrics + Cloud Run / K8s Deployment + HPA manifests, survive an intentional broken canary push via safe `git revert -m 1` on `main`, ship a reviewed hotfix with annotated tag `v1.0.1`, and publish a blameless postmortem.",
    "passingScore": 80,
    "specPath": "capstones/cap-05/SPEC.md",
    "localSimCommand": "python3 capstones/tools/setup_team_sim.py --capstone cap-05 --out ~/beelzebub-capstones/cap-05 --teammates 2",
    "verifierCmd": "python3 capstones/tools/verify_capstone.py --capstone cap-05 --repo ~/beelzebub-capstones/cap-05/workspace-you --json --out VERIFY_REPORT.json",
    "asmodeusScaffoldCmd": "python3 capstones/tools/setup_team_sim.py --capstone cap-05 --out ~/beelzebub-capstones/cap-05 --teammates 2 && cd ~/beelzebub-capstones/cap-05/workspace-you && uv init --package --python 3.12 --vcs none",
    "cloudLabMode": {
      "labId": "lab-03-ml-serving",
      "labPath": "cloud-labs/lab-03-ml-serving",
      "title": "Tier-2 Cloud Lab: Cloud Run v2 ONNX Serving, 90/10 Canary & Optional <2h GKE Burst",
      "estMonthlyUsd": "$0.00-$0.35/mo (Cloud Run min=0 + IAM invoker + optional <2h GKE burst)",
      "deployCmd": "terraform -chdir=cloud-labs/lab-03-ml-serving init -backend-config=\"bucket=${PROJECT_ID}-tf-state\" -backend-config=\"prefix=cloud-labs/lab-03-ml-serving\" && terraform -chdir=cloud-labs/lab-03-ml-serving apply -var=\"project_id=${PROJECT_ID}\" -var=\"invoker_members=[\\\"user:$(gcloud config get-value account)\\\"]\"",
      "auditCmd": "python3 cloud-labs/tools/cloud_audit.py --project \"${PROJECT_ID}\" --lab-id lab-03-ml-serving --json --strict-exit > CLOUD_AUDIT.json",
      "teardownCmd": "bash cloud-labs/tools/teardown_lab.sh cloud-labs/lab-03-ml-serving \"${PROJECT_ID}\" lab-03-ml-serving",
      "guardrails": [
        "Keep min_instance_count=0 and cpu_idle=true in us-central1 so Cloud Run stays $0 idle on $10/mo GDP and $300 Trial.",
        "Use INGRESS_TRAFFIC_ALL + IAM roles/run.invoker instead of a $18+/mo Cloud Load Balancer or $15-$36/mo NAT/VPC Connector.",
        "Pin OMP_NUM_THREADS=1 and ORT_INTRA_OP_NUM_THREADS=1, keep Secret Manager active versions <= 6 (Always Free), and deploy @sha256 digests.",
        "If running the optional GKE Autopilot burst (lab-05-ephemeral-burst/gke), verify via ClusterIP + kubectl port-forward and destroy in <2h."
      ]
    }
  },
  {
    "id": "cap-06",
    "actId": "act-6",
    "title": "Offline Hybrid RAG + Structured Agent Guardrails + Golden Eval CI Gate",
    "mode": "solo",
    "difficulty": "advanced",
    "estimatedHours": "6-9 hours",
    "summary": "Build an offline-testable Hybrid RAG assistant combining BM25 + L2-normalized MRL dense embeddings + Reciprocal Rank Fusion, strict Pydantic structured output & indirect prompt-injection defense, and an automated Golden Eval CI Gate (Recall@k, MRR, schema/citation validity, debiased judge interface) with an optional Vertex AI / Cloud Run adapter.",
    "passingScore": 80,
    "specPath": "capstones/cap-06/SPEC.md",
    "localSimCommand": "mkdir -p ~/beelzebub-capstones/cap-06 && git -C ~/beelzebub-capstones/cap-06 init -b main",
    "verifierCmd": "python3 capstones/tools/verify_capstone.py --capstone cap-06 --repo ~/beelzebub-capstones/cap-06 --json --out VERIFY_REPORT.json",
    "cloudLabMode": {
      "labId": "lab-04-genai-eval",
      "labPath": "cloud-labs/lab-04-genai-eval",
      "title": "Tier-2 Live GCP Lab: Bounded Vertex AI Gemini + Embeddings Eval ($0 Idle)",
      "estMonthlyUsd": "$0.10-$1.20/mo (pay-per-token, $0 idle)",
      "deployCmd": "terraform -chdir=cloud-labs/lab-04-genai-eval init -backend-config=\"bucket=${PROJECT_ID}-tf-state\" -backend-config=\"prefix=cloud-labs/lab-04-genai-eval\" && terraform -chdir=cloud-labs/lab-04-genai-eval apply -var=\"project_id=${PROJECT_ID}\" && python3 cloud-labs/lab-04-genai-eval/run_bounded_eval.py --project \"${PROJECT_ID}\" --region us-central1 --live --max-queries 20 --max-output-tokens 256 --max-cost-usd 0.25 --include-embeddings --output eval_report.json",
      "auditCmd": "python3 cloud-labs/tools/cloud_audit.py --project \"${PROJECT_ID}\" --lab-id lab-04-genai-eval --json --strict-exit > CLOUD_AUDIT.json",
      "teardownCmd": "bash cloud-labs/tools/teardown_lab.sh cloud-labs/lab-04-genai-eval \"${PROJECT_ID}\" lab-04-genai-eval",
      "guardrails": [
        "Runs exclusively on pay-per-token `gemini-2.5-flash` and `gemini-embedding-001` in `us-central1` ($0.00 idle, zero 24/7 Vertex GPU or Vector Search endpoints).",
        "Hard client caps in `run_bounded_eval.py` (`--max-queries <= 20`, `--max-output-tokens <= 512`, `--max-cost-usd <= 1.00`) keep runs well inside `$10/mo GDP` recurring credits and `$300 Trial` runway.",
        "Uses keyless Application Default Credentials (`gcloud auth application-default login`) and verifies `zeroBillableIdle: true` via `cloud_audit.py`."
      ]
    }
  },
  {
    "id": "cap-07",
    "actId": "act-7",
    "title": "Grand Staff Platform: DE -> MLOps -> GenAI + Capacity Sheet, ADR & 2-Teammate Remediation",
    "mode": "collab-2",
    "difficulty": "staff",
    "estimatedHours": "10-16 hours",
    "summary": "Architect, build, stress-test, and defend a full offline-runnable end-to-end platform uniting DE ingestion (Polars/DuckDB Parquet lakehouse) -> PIT features + Hybrid BM25/MRL Vector Store -> Guardrailed GenAI Serving API -> K8s/Cloud Run/WIF manifests -> Eval CI Gate, alongside a formal Back-of-the-Envelope Capacity Sheet (`docs/CAPACITY_SHEET.md`) and Staff ADR (`docs/ADR-001-platform-architecture.md`) reviewed by 2 AI teammates.",
    "passingScore": 80,
    "specPath": "capstones/cap-07/SPEC.md",
    "localSimCommand": "python3 capstones/tools/setup_team_sim.py --capstone cap-07 --out ~/beelzebub-capstones/cap-07 --teammates 2",
    "verifierCmd": "python3 capstones/tools/verify_capstone.py --capstone cap-07 --repo ~/beelzebub-capstones/cap-07/workspace-you --json --out VERIFY_REPORT.json",
    "cloudLabMode": {
      "labId": "lab-07-staff-platform",
      "labPath": "cloud-labs/bootstrap",
      "title": "Tier-2 Live GCP Platform: Bootstrap WIF/$10 Budget + Labs 1, 3 & 4 ($0 Idle)",
      "estMonthlyUsd": "$0.50-$2.00/mo (Bootstrap + Labs 1, 3 & 4, $0 idle)",
      "deployCmd": "# Prereq: create gs://${PROJECT_ID}-tf-state (cloud-labs/bootstrap/README.md) & cloud-labs/bootstrap/terraform.tfvars (project_id, billing_account_id, state_bucket_name, github_org, github_repo)\nterraform -chdir=cloud-labs/bootstrap init -backend-config=\"bucket=${PROJECT_ID}-tf-state\" -backend-config=\"prefix=cloud-labs/bootstrap\" && terraform -chdir=cloud-labs/bootstrap apply -var-file=terraform.tfvars && terraform -chdir=cloud-labs/lab-03-ml-serving init -backend-config=\"bucket=${PROJECT_ID}-tf-state\" -backend-config=\"prefix=cloud-labs/lab-03-ml-serving\" && terraform -chdir=cloud-labs/lab-03-ml-serving apply -var=\"project_id=${PROJECT_ID}\" -var=\"invoker_members=[\\\"user:$(gcloud config get-value account)\\\"]\"",
      "auditCmd": "python3 cloud-labs/tools/cloud_audit.py --project \"${PROJECT_ID}\" --lab-id lab-07-staff-platform --json --strict-exit > CLOUD_AUDIT.json",
      "teardownCmd": "bash cloud-labs/tools/teardown_lab.sh cloud-labs/lab-03-ml-serving \"${PROJECT_ID}\" lab-07-staff-platform",
      "guardrails": [
        "Create `gs://${PROJECT_ID}-tf-state` and populate `cloud-labs/bootstrap/terraform.tfvars` (`project_id`, `billing_account_id`, `state_bucket_name`, `github_org`, `github_repo`) before running `terraform apply -var-file=terraform.tfvars`.",
        "Provisions `$10/mo` `EXCLUDE_ALL_CREDITS` gross-spend budget alerts (`20%/50%/80%/95%`), Artifact Registry `keep-2` cleanup, and branch-pinned GitHub OIDC WIF in `cloud-labs/bootstrap`.",
        "Keeps all compute in `us-central1` Always Free tiers (`min_instance_count=0` Cloud Run, US GCS `5 GB`, partitioned BigQuery with `100 GiB/day` quota cap, pay-per-token Gemini) matching both `$10/mo GDP` and `$300 Trial` rules.",
        "Forbids 24/7 Vertex L4 GPUs, Cloud Composer, Cloud NAT, and `$18/mo` load balancers; validates `zeroBillableIdle: true` via `cloud_audit.py --strict-exit`."
      ]
    }
  }
];

export const ALL_CHAPTER_INDEX: ChapterIndexEntry[] = ACT_INDEX.flatMap(
  (act) => act.chapters,
);

export function getActIndexById(actId: string): ActIndexEntry | undefined {
  return ACT_INDEX.find((act) => act.id === actId);
}

export function getChapterIndexById(
  chapterId: string,
): { act: ActIndexEntry; chapter: ChapterIndexEntry } | undefined {
  for (const act of ACT_INDEX) {
    const chapter = act.chapters.find((item) => item.id === chapterId);
    if (chapter) {
      return { act, chapter };
    }
  }
  return undefined;
}

export function getCapstoneIndexById(capstoneId: string): CapstoneIndexEntry | undefined {
  return CAPSTONE_INDEX.find((cap) => cap.id === capstoneId);
}

export function getUnlockedFlashcardIdsFromIndex(
  completedChapters: readonly string[],
): Set<string> {
  const completedSet = new Set(completedChapters);
  const unlocked = new Set<string>();
  for (const chapter of ALL_CHAPTER_INDEX) {
    if (!completedSet.has(chapter.id)) {
      continue;
    }
    for (const cardId of chapter.unlocksFlashcardIds) {
      unlocked.add(cardId);
    }
  }
  return unlocked;
}

export function toActDefinitionStubs(
  acts: readonly ActIndexEntry[] = ACT_INDEX,
): ActDefinition[] {
  return acts.map((act) => ({
    id: act.id,
    number: act.number,
    title: act.title,
    subtitle: act.subtitle,
    accent: act.accent,
    professions: act.professions,
    summary: act.summary,
    prerequisites: act.prerequisites,
    capstoneId: act.capstoneId,
    chapters: act.chapters.map((ch): ChapterDefinition => ({
      id: ch.id,
      actId: ch.actId,
      number: ch.number,
      title: ch.title,
      subtitle: ch.subtitle,
      estimatedMinutes: ch.estimatedMinutes,
      professions: ch.professions,
      painFirst: {
        headline: ch.painFirst.headline,
        scenario: '',
        failureCost: '',
      },
      sections: Array.from(
        { length: ch.sectionsCount },
        (): ChapterSection => ({ heading: '', paragraphs: [] }),
      ),
      visuals: Array.from(
        { length: ch.visualsCount },
        (): VisualSpec => ({
          kind: 'formula-explorer',
          id: '',
          formulaId: 'bigquery-scan-cost',
          title: '',
          subtitle: '',
        }),
      ),
      codeComparisons: [],
      internalsCallouts: [],
      quiz: Array.from(
        { length: ch.quizCount },
        (): ChapterQuizQuestion => ({
          id: '',
          question: '',
          options: [],
          correctOptionId: '',
        }),
      ),
      unlocksFlashcardIds: ch.unlocksFlashcardIds,
      relatedDrillIds: ch.relatedDrillIds,
      ...(ch.relatedExercisePath !== undefined
        ? { relatedExercisePath: ch.relatedExercisePath }
        : {}),
      ...(ch.relatedIncidentPaths !== undefined
        ? { relatedIncidentPaths: ch.relatedIncidentPaths }
        : {}),
      ...(ch.relatedDsaKatas !== undefined ? { relatedDsaKatas: ch.relatedDsaKatas } : {}),
      ...(ch.roleCoreTracks !== undefined ? { roleCoreTracks: ch.roleCoreTracks } : {}),
      ...(ch.relatedLabTrack !== undefined ? { relatedLabTrack: ch.relatedLabTrack } : {}),
      ...(ch.relatedLabTab !== undefined ? { relatedLabTab: ch.relatedLabTab } : {}),
    })),
  }));
}

export function toCapstoneDefinitionStubs(
  capstones: readonly CapstoneIndexEntry[] = CAPSTONE_INDEX,
): CapstoneDefinition[] {
  return capstones.map((cap) => ({
    id: cap.id,
    actId: cap.actId,
    title: cap.title,
    mode: cap.mode,
    difficulty: cap.difficulty,
    estimatedHours: cap.estimatedHours,
    summary: cap.summary,
    ...(cap.passingScore !== undefined ? { passingScore: cap.passingScore } : {}),
    ...(cap.localSimCommand !== undefined ? { localSimCommand: cap.localSimCommand } : {}),
    ...(cap.verifierCmd !== undefined ? { verifierCmd: cap.verifierCmd } : {}),
    ...(cap.asmodeusScaffoldCmd !== undefined
      ? { asmodeusScaffoldCmd: cap.asmodeusScaffoldCmd }
      : {}),
    ...(cap.cloudLabMode !== undefined ? { cloudLabMode: cap.cloudLabMode } : {}),
    gitRequirements: [],
    acceptanceCriteria: [],
    rubric: [],
    githubModeSteps: [],
    graderPrompt: '',
    specPath: cap.specPath,
  }));
}

const actModuleCache = new Map<string, Promise<LoadedActModule>>();

function importActById(actId: string): Promise<LoadedActModule> {
  switch (actId) {
    case 'act-0':
      return import('./acts/act0').then((m) => ({ act: m.ACT_0, capstone: m.CAPSTONE_0 }));
    case 'act-1':
      return import('./acts/act1').then((m) => ({ act: m.ACT_1, capstone: m.CAPSTONE_1 }));
    case 'act-2':
      return import('./acts/act2').then((m) => ({ act: m.ACT_2, capstone: m.CAPSTONE_2 }));
    case 'act-3':
      return import('./acts/act3').then((m) => ({ act: m.ACT_3, capstone: m.CAPSTONE_3 }));
    case 'act-4':
      return import('./acts/act4').then((m) => ({ act: m.ACT_4, capstone: m.CAPSTONE_4 }));
    case 'act-5':
      return import('./acts/act5').then((m) => ({ act: m.ACT_5, capstone: m.CAPSTONE_5 }));
    case 'act-6':
      return import('./acts/act6').then((m) => ({ act: m.ACT_6, capstone: m.CAPSTONE_6 }));
    case 'act-7':
      return import('./acts/act7').then((m) => ({ act: m.ACT_7, capstone: m.CAPSTONE_7 }));
    default:
      return Promise.reject(new Error(`Unknown curriculum actId: ${actId}`));
  }
}

export function loadActModule(actId: string): Promise<LoadedActModule> {
  const cached = actModuleCache.get(actId);
  if (cached) {
    return cached;
  }
  const pending = importActById(actId).catch((err) => {
    actModuleCache.delete(actId);
    throw err;
  });
  actModuleCache.set(actId, pending);
  return pending;
}

const ALL_ACT_IDS = [
  'act-0',
  'act-1',
  'act-2',
  'act-3',
  'act-4',
  'act-5',
  'act-6',
  'act-7',
] as const;

export async function loadAllCapstones(): Promise<CapstoneDefinition[]> {
  const modules = await Promise.all(ALL_ACT_IDS.map((id) => loadActModule(id)));
  return modules.map((mod) => mod.capstone);
}
