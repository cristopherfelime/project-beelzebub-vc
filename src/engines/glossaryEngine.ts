import type { ProfessionTag } from '../curriculum/types';
import { tokenizeInlineMarkdown } from './inlineMarkdown';

export interface GlossaryEntry {
  id: string;
  term: string;
  aliases?: string[];
  oneLiner: string;
  intuition: string;
  domain: ProfessionTag;
  seeChapterId?: string;
}

export type GlossaryInlineToken =
  | { kind: 'text'; value: string }
  | { kind: 'code'; value: string }
  | { kind: 'strong'; value: string }
  | { kind: 'glossary'; value: string; termId: string };

export const GLOSSARY_REGISTRY: GlossaryEntry[] = [
  // Foundations (Act 0 & Cross-cutting SQL/Sizing/ADRs)
  {
    id: 'cgroup',
    term: 'cgroup',
    aliases: ['cgroups', 'MemoryMax', 'MemoryHigh', 'memory.max', 'memory.current'],
    oneLiner:
      'Linux kernel Control Groups accounting and capping RAM, CPU, and I/O per container or systemd slice.',
    intuition:
      'Think of separate bank sub-accounts for each worker process: when a worker hits memory.max, the kernel kills only that container instead of stalling the whole host.',
    domain: 'foundations',
    seeChapterId: 'ch-0-1',
  },
  {
    id: 'oom-killer',
    term: 'OOM killer',
    aliases: ['OOMKilled', 'Exit 137', 'OOMScoreAdjust', 'oom_score_adj'],
    oneLiner:
      'Kernel out-of-memory reaper that terminates the highest-scoring process with SIGKILL (128 + 9 = 137) when RAM or cgroup limit is exhausted.',
    intuition:
      'Emergency circuit breaker: it does not ask politely via SIGTERM — it pulls the power plug instantly, leaving uncommitted writes and half-flushed state behind.',
    domain: 'foundations',
    seeChapterId: 'ch-0-1',
  },
  {
    id: 'sigterm',
    term: 'SIGTERM',
    aliases: ['SIGKILL'],
    oneLiner:
      'Catchable shutdown signal (15) allowing graceful drain before the kernel sends uncatchable SIGKILL (9).',
    intuition:
      'SIGTERM is the closing-time bell giving your worker 15-30s to commit Kafka offsets and close sockets; SIGKILL is the bouncer cutting the power.',
    domain: 'foundations',
    seeChapterId: 'ch-0-1',
  },
  {
    id: 'tls',
    term: 'TLS',
    aliases: ['mTLS', 'strict-ssl', 'CA bundle', 'SSL_CERT_FILE'],
    oneLiner:
      'Transport Layer Security verifying server identity via X.509 certificate chains and encrypting traffic in transit.',
    intuition:
      'Instead of turning off lock verification behind a corporate proxy, install the proxy root CA certificate into your trust store so every connection stays verified.',
    domain: 'foundations',
    seeChapterId: 'ch-0-1',
  },
  {
    id: 'pydantic',
    term: 'Pydantic',
    aliases: ['BaseModel', 'StrictStr', 'uv'],
    oneLiner:
      'Runtime Python schema validator enforcing field types, numeric bounds, and coercions at system boundaries.',
    intuition:
      'A strict customs desk at the edge of your service: reject or parse malformed money/timestamp inputs once at entry rather than crashing 4 functions deep.',
    domain: 'foundations',
    seeChapterId: 'ch-0-2',
  },
  {
    id: 'hexagonal-architecture',
    term: 'Hexagonal Architecture',
    aliases: ['ports and adapters'],
    oneLiner:
      'Software boundary separating pure domain business logic from databases, HTTP frameworks, and SDK adapters via typed ports.',
    intuition:
      'Your pure domain math knows nothing about Postgres or Kafka — you can test business rules in 5ms without spinning up Docker.',
    domain: 'foundations',
    seeChapterId: 'ch-0-2',
  },
  {
    id: 'mvcc',
    term: 'MVCC',
    aliases: ['Multi-Version Concurrency Control', 'xmin', 'xmax', 'snapshot isolation'],
    oneLiner:
      'Postgres row-versioning model keeping old and new tuple copies so readers take consistent snapshots without blocking writers.',
    intuition:
      'Readers look at an immutable photograph taken when their transaction began; writers stamp new versions beside it rather than erasing history in place.',
    domain: 'foundations',
    seeChapterId: 'ch-0-3',
  },
  {
    id: 'sargable',
    term: 'SARGable',
    aliases: ['Search ARGument ABLE', 'Index Seek', 'Seq Scan', 'EXPLAIN ANALYZE'],
    oneLiner:
      'SQL predicates that leave indexed columns unwrapped on the left side so the B-Tree index can seek directly instead of scanning every row.',
    intuition:
      'Wrapping created_at in DATE(created_at) forces Postgres to read the whole phonebook page by page; a half-open range jump lets it open straight to the exact letter.',
    domain: 'foundations',
    seeChapterId: 'ch-0-3',
  },
  {
    id: 'covering-index',
    term: 'covering index',
    aliases: ['INCLUDE', 'Index Only Scan'],
    oneLiner:
      'B-Tree index carrying extra non-key payload columns at leaf pages so queries satisfy SELECT fields without fetching main heap pages.',
    intuition:
      'Put the lookup summary right on the index card so the database never walks back to the main warehouse shelf.',
    domain: 'foundations',
    seeChapterId: 'ch-0-3',
  },
  {
    id: 'jwt',
    term: 'JWT',
    aliases: ['OAuth2', 'OIDC', 'JWKS'],
    oneLiner:
      'Signed JSON Web Token (`header.payload.sig`) proving caller identity and claims cryptographically without hitting a session DB on every request.',
    intuition:
      'Anyone can base64-decode the middle payload (never put secrets inside!), but only an asymmetrically signed token lets any microservice verify it offline via public JWKS keys.',
    domain: 'foundations',
    seeChapterId: 'ch-0-6',
  },
  {
    id: 'wal',
    term: 'WAL',
    aliases: ['Write-Ahead Log', 'WAL segment'],
    oneLiner:
      'Append-only durability journal where database changes are flushed sequentially before modifying B-Tree data pages in place.',
    intuition:
      'Write every order on an immutable receipt tape before rearranging the warehouse shelves so crash recovery can replay committed writes safely.',
    domain: 'foundations',
    seeChapterId: 'ch-0-3',
  },
  {
    id: 'pgbouncer',
    term: 'PgBouncer',
    aliases: ['transaction pooling', 'connection pooling'],
    oneLiner:
      'Lightweight Postgres connection multiplexer pooling thousands of client TCP sockets onto a small fixed set of active backend processes.',
    intuition:
      'Instead of hiring 2,000 idle waiters at ~10 MB RAM each, a shared pool of 25 waiters serves diners one transaction at a time.',
    domain: 'foundations',
    seeChapterId: 'ch-1-6',
  },
  {
    id: 'lock-timeout',
    term: 'lock_timeout',
    aliases: ['AccessExclusiveLock', 'statement_timeout'],
    oneLiner:
      'Postgres session guard aborting DDL or queries that wait longer than a bounded millisecond threshold for table locks, preventing queue pileups.',
    intuition:
      'A `ALTER TABLE` waiting forever behind one slow report blocks every `SELECT` behind it unless `lock_timeout` tells it to step out of line in 2 seconds.',
    domain: 'foundations',
    seeChapterId: 'ch-1-6',
  },
  {
    id: 'deadlock',
    term: 'deadlock',
    aliases: ['lock ordering', 'FOR UPDATE SKIP LOCKED'],
    oneLiner:
      'Circular lock wait where Transaction A holds row X waiting for Y while Transaction B holds Y waiting for X until the engine aborts one.',
    intuition:
      'Always lock account IDs in ascending order (or use `SKIP LOCKED` for job queues) so two workers never face each other on a one-lane bridge.',
    domain: 'foundations',
    seeChapterId: 'ch-0-3',
  },
  {
    id: 'cte',
    term: 'CTE',
    aliases: ['Common Table Expression', 'recursive CTE'],
    oneLiner:
      'Named `WITH` query block decomposing complex multi-step SQL pipelines cleanly, inlined by Postgres 12+ unless explicitly `MATERIALIZED`.',
    intuition:
      'Readable temporary stages inside a single query: let the planner push filters through by default, or add `MATERIALIZED` only when you want an optimization fence.',
    domain: 'foundations',
    seeChapterId: 'ch-0-3',
  },
  {
    id: 'window-function',
    term: 'window function',
    aliases: ['window functions', 'ROW_NUMBER', 'DENSE_RANK'],
    oneLiner:
      'Analytical SQL expression (`OVER (PARTITION BY ... ORDER BY ...)`) computing rankings, running totals, and lags without collapsing rows.',
    intuition:
      'Unlike `GROUP BY` which squashes a team into one summary row, a window function lets every player keep their row while seeing their rank on the squad.',
    domain: 'foundations',
    seeChapterId: 'ch-0-3',
  },
  {
    id: 'vacuum',
    term: 'VACUUM',
    aliases: ['autovacuum', 'dead tuples', 'table bloat'],
    oneLiner:
      'Postgres background MVCC garbage collector reclaiming obsolete tuple slots and freezing transaction IDs before XID wraparound.',
    intuition:
      'Updates in MVCC leave old row versions behind like scratched-out ledger lines; autovacuum sweeps space back for reuse before scans wade through dead pages.',
    domain: 'foundations',
    seeChapterId: 'ch-0-3',
  },
  {
    id: 'btree',
    term: 'B-Tree',
    aliases: ['B+Tree', 'index leaf page'],
    oneLiner:
      'Balanced self-sorting search tree storing sorted keys in internal router pages and data pointers at leaf pages for O(log N) range lookups.',
    intuition:
      'A multi-level dictionary thumb index keeping lookups to 3-4 page hops even across hundreds of millions of sorted rows.',
    domain: 'foundations',
    seeChapterId: 'ch-1-1',
  },
  {
    id: 'p99-latency',
    term: 'p99',
    aliases: ['tail latency', 'p95', 'p50'],
    oneLiner:
      '99th percentile latency bound meaning 99% of requests finish within this duration while the slowest 1% experience tail spikes.',
    intuition:
      'Averages hide pain: if a page fans out to 20 microservices, a 1% tail hiccup hits nearly 1 in 5 user requests.',
    domain: 'foundations',
    seeChapterId: 'ch-5-2',
  },
  {
    id: 'back-of-envelope',
    term: 'back-of-the-envelope',
    aliases: ['capacity estimation', 'Peak QPS'],
    oneLiner:
      'First-principles order-of-magnitude math converting DAU into average/peak QPS, daily storage bytes, and network bandwidth before drawing boxes.',
    intuition:
      'Dividing `DAU * actions` by `86,400` seconds/day and multiplying by `3x-5x` peak tells you in 30 seconds whether a single Postgres node or 20 shards are needed.',
    domain: 'foundations',
    seeChapterId: 'ch-7-1',
  },
  {
    id: 'adr-rfc',
    term: 'ADR',
    aliases: ['RFC', 'Architecture Decision Record'],
    oneLiner:
      'Short immutable engineering document recording context, considered alternatives, chosen trade-offs, and reversible consequences of a system decision.',
    intuition:
      'Future engineers ask "why did we pick Postgres over Dynamo here?" — an ADR captures the exact constraints and rejected paths at decision time.',
    domain: 'foundations',
    seeChapterId: 'ch-7-4',
  },

  // Git (Acts 0, 2, 5)
  {
    id: 'git-rebase',
    term: 'git rebase',
    aliases: ['rebase', 'git rebase -i'],
    oneLiner:
      'Replays local branch commits linearly on top of a new base commit, rewriting SHAs cleanly before merging a PR.',
    intuition:
      'Lifting your uncommitted stack of bricks off yesterday’s foundation and setting them cleanly onto today’s latest main — never rebase commits already shared by teammates.',
    domain: 'git',
    seeChapterId: 'ch-0-5',
  },
  {
    id: 'git-bisect',
    term: 'git bisect',
    aliases: ['bisect'],
    oneLiner:
      'Binary-searches Git commit history in O(log2 N) steps to pinpoint the exact commit that introduced a regression.',
    intuition:
      'Testing 1,000 suspicious commits one by one takes 1,000 runs; bisect finds the culprit in 10 jumps.',
    domain: 'git',
    seeChapterId: 'ch-0-5',
  },
  {
    id: 'reflog',
    term: 'reflog',
    aliases: ['git reflog'],
    oneLiner:
      'Local Git safety journal recording every HEAD and branch tip movement for ~90 days even after destructive resets or rebases.',
    intuition:
      'Your local time machine inside `.git/logs`: if you accidentally `git reset --hard`, your "lost" commits are still sitting safely in reflog.',
    domain: 'git',
    seeChapterId: 'ch-0-4',
  },
  {
    id: 'git-worktree',
    term: 'worktree',
    aliases: ['git worktree'],
    oneLiner:
      'Multiple simultaneous working directories linked to a single shared `.git` object database so branches compile side by side.',
    intuition:
      'Checking out an emergency hotfix without touching, stashing, or rebuilding your active feature branch workspace.',
    domain: 'git',
    seeChapterId: 'ch-0-5',
  },
  {
    id: 'git-revert',
    term: 'git revert',
    aliases: ['revert -m 1'],
    oneLiner:
      'Creates a brand-new forward commit undoing an earlier commit or merge (`-m 1` selects mainline parent 1) without rewriting shared history.',
    intuition:
      'Auditors and teammates trust an explicit ledger reversal entry far more than tearing pages out of main with `git reset --hard`.',
    domain: 'git',
    seeChapterId: 'ch-5-5',
  },
  {
    id: 'conventional-commits',
    term: 'Conventional Commits',
    aliases: ['feat:', 'fix:', 'revert:'],
    oneLiner:
      'Structured commit prefix convention (`feat:`, `fix:`, `refactor:`, `revert:`) enabling automated SemVer changelogs and release checks.',
    intuition:
      'Turning messy "wip/fix" git logs into machine-parseable release notes.',
    domain: 'git',
    seeChapterId: 'ch-0-4',
  },
  {
    id: 'cherry-pick',
    term: 'git cherry-pick',
    aliases: ['cherry-pick', 'hotfix backport'],
    oneLiner:
      'Applies the diff of a specific commit from another branch as a new commit onto your current branch, ideal for targeted release hotfix backports.',
    intuition:
      'Plucking one surgical bugfix commit from main onto `release/v2.4` without dragging along three weeks of unfinished feature work.',
    domain: 'git',
    seeChapterId: 'ch-5-5',
  },
  {
    id: 'merge-vs-rebase',
    term: 'fast-forward merge',
    aliases: ['squash merge', 'merge commit', 'three-way merge'],
    oneLiner:
      'Branch integration modes trading off linear bisectable history (squash or fast-forward) against preserving granular branch topology (`--no-ff` merge commit).',
    intuition:
      'Squash merge turns 14 noisy WIP commits on a feature branch into 1 crisp commit on main; merge commits keep branch edges explicit for `revert -m 1`.',
    domain: 'git',
    seeChapterId: 'ch-2-7',
  },
  {
    id: 'stacked-branches',
    term: 'stacked branches',
    aliases: ['stacked PR', 'stacked PRs', 'rebase onto'],
    oneLiner:
      'Chaining small dependent feature branches (`B` atop `A` atop `main`) and advancing downstream branches cleanly with `git rebase --onto`.',
    intuition:
      'Shipping 3 reviewable 150-line PRs while continuing work on Layer 3 instead of burying reviewers in one 1,200-line monolith.',
    domain: 'git',
    seeChapterId: 'ch-5-5',
  },
  {
    id: 'git-object-model',
    term: 'content-addressable',
    aliases: ['git blob', 'git tree', 'detached HEAD'],
    oneLiner:
      'Git immutable storage graph hashing file contents (`blob`), directories (`tree`), and history nodes (`commit`) by SHA so every reference is tamper-evident.',
    intuition:
      'Every commit points upward to its snapshot tree and parent commit hashes; `HEAD` is just a tiny pointer file naming either a branch ref or a raw SHA (detached HEAD).',
    domain: 'git',
    seeChapterId: 'ch-0-4',
  },

  // Data Engineering & Distributed Systems (Acts 1 & 2)
  {
    id: 'parquet',
    term: 'Parquet',
    aliases: ['row group', 'zonemap', 'columnar'],
    oneLiner:
      'Compressed columnar file format organized into row groups with per-column min/max statistics (zonemaps) enabling column & predicate pushdown.',
    intuition:
      'Instead of reading every column of every row like CSV, Parquet lets engines read just 3 needed columns and skip entire 100 MB chunks whose min/max miss your filter.',
    domain: 'de',
    seeChapterId: 'ch-1-1',
  },
  {
    id: 'apache-arrow',
    term: 'Apache Arrow',
    aliases: ['Arrow', 'zero-copy', 'Arrow IPC'],
    oneLiner:
      'Standardized in-memory columnar array layout allowing Python, Rust, Polars, and DuckDB to exchange tables with zero serialization copies.',
    intuition:
      'Same byte layout in RAM across every engine: handing off a 10 GB column buffer is passing a single pointer instead of re-parsing row objects.',
    domain: 'de',
    seeChapterId: 'ch-1-1',
  },
  {
    id: 'lsm-tree',
    term: 'LSM-Tree',
    aliases: ['MemTable', 'SSTable', 'compaction'],
    oneLiner:
      'Log-Structured Merge storage engine converting random writes into sequential append-only MemTable flushes plus background SSTable compaction.',
    intuition:
      'High-speed notebook journaling (append fast, tidy pages later asynchronously) vs updating a sorted filing cabinet in place (B-Tree).',
    domain: 'de',
    seeChapterId: 'ch-1-1',
  },
  {
    id: 'scd-type-2',
    term: 'SCD Type 2',
    aliases: ['SCD-2', 'valid_from', 'valid_to', 'Slowly Changing Dimension'],
    oneLiner:
      'Historical dimension modeling storing versioned effective time ranges `[valid_from, valid_to)` so historical facts join against the state true at that moment.',
    intuition:
      'Remembering every merchant tier change with start/end timestamps instead of overwriting past truth with today’s status.',
    domain: 'de',
    seeChapterId: 'ch-1-2',
  },
  {
    id: 'idempotency',
    term: 'idempotency',
    aliases: ['idempotent', 'MERGE INTO', 'upsert', 'deduplication'],
    oneLiner:
      'Property guaranteeing running the exact same pipeline, backfill, or API call N times produces the exact same end state as running it once.',
    intuition:
      'Partitioned overwrite (`DELETE + INSERT` inside one atomic transaction) or deterministic `MERGE` so retrying a failed Airflow backfill never doubles revenue.',
    domain: 'de',
    seeChapterId: 'ch-1-4',
  },
  {
    id: 'apache-iceberg',
    term: 'Apache Iceberg',
    aliases: ['Iceberg', 'time travel', 'hidden partitioning', 'Iceberg snapshot'],
    oneLiner:
      'Open lakehouse table format tracking atomic metadata manifests over Parquet files in object storage, giving warehouses ACID snapshots and time travel.',
    intuition:
      'Git-like atomic commits over GCS Parquet files so readers never observe half-written jobs.',
    domain: 'de',
    seeChapterId: 'ch-1-5',
  },
  {
    id: 'dbt',
    term: 'dbt',
    aliases: ['is_incremental', 'unique_key', 'dbt model'],
    oneLiner:
      'SQL transformation framework managing modular DAG models, schema tests, documentation, and incremental partition merges in warehouses.',
    intuition:
      'Bringing software-engineering testing, lineage, and modular DRY code to warehouse SQL.',
    domain: 'de',
    seeChapterId: 'ch-1-7',
  },
  {
    id: 'cdc',
    term: 'CDC',
    aliases: ['Debezium', 'replication slot', 'logical replication'],
    oneLiner:
      'Change Data Capture streaming committed Postgres WAL row mutations out to Kafka/Redpanda without polling source tables.',
    intuition:
      'Subscribing to the database’s append-only transaction log (`WAL`) instead of hammering production queries with `SELECT * WHERE updated_at > ...`.',
    domain: 'de',
    seeChapterId: 'ch-1-7',
  },
  {
    id: 'dlq',
    term: 'DLQ',
    aliases: ['Dead Letter Queue', 'poison pill'],
    oneLiner:
      'Side-channel queue capturing unparseable or failing "poison pill" events with error metadata so consumers commit offsets and keep draining healthy traffic.',
    intuition:
      'Moving a broken parcel off the main conveyor belt onto an inspection cart so one malformed message never freezes 100,000 healthy orders behind it.',
    domain: 'de',
    seeChapterId: 'ch-2-2',
  },
  {
    id: 'watermark',
    term: 'watermark',
    aliases: ['event time', 'processing time', 'allowed lateness'],
    oneLiner:
      'Monotonic event-time clock heuristic in Flink/Beam declaring no older events are expected before closing and emitting a time window.',
    intuition:
      'Waiting 2 minutes at the finish line before handing out race medals; tardy runners arriving afterward either take a late-data side output or update via allowed lateness.',
    domain: 'de',
    seeChapterId: 'ch-2-3',
  },
  {
    id: 'aqe',
    term: 'AQE',
    aliases: ['Adaptive Query Execution', 'shuffle skew', 'salting', 'BroadcastHashJoin'],
    oneLiner:
      'Spark runtime optimizer dynamically splitting skewed shuffle partitions, coalescing tiny files, and switching Sort-Merge Joins to Broadcast Joins mid-query.',
    intuition:
      'Re-routing highway lanes live during rush hour instead of guessing traffic volume blindly before departure.',
    domain: 'de',
    seeChapterId: 'ch-2-5',
  },
  {
    id: 'consistent-hashing',
    term: 'Consistent Hashing',
    aliases: ['hash ring', 'virtual nodes', 'vnodes'],
    oneLiner:
      'Maps nodes and keys onto a circular `[0, 2^32)` ring so adding or dropping 1 shard moves only `~1/(S+1)` keys rather than shuffling almost everything.',
    intuition:
      'Seating a new guest at a round table: only the people sitting immediately next to the empty seat shift over, instead of moving everyone in the restaurant.',
    domain: 'de',
    seeChapterId: 'ch-2-6',
  },
  {
    id: 'quorum',
    term: 'quorum',
    aliases: ['W + R > N', 'PACELC', 'Raft', 'CAP'],
    oneLiner:
      'Minimum replica votes (`W + R > N` in Dynamo-style or `floor(N/2)+1` in Raft) guaranteeing reads intersect at least one up-to-date writer.',
    intuition:
      'In a 3-notebook cluster, writing to 2 and reading from 2 forces at least 1 notebook to overlap and hold the latest version.',
    domain: 'de',
    seeChapterId: 'ch-2-1',
  },
  {
    id: 'pitr',
    term: 'PITR',
    aliases: ['RPO', 'RTO', 'basebackup'],
    oneLiner:
      'Point-In-Time Recovery replaying archived WAL segments atop a base snapshot to restore a database to the exact second before accidental data deletion.',
    intuition:
      'Sunday’s full backup plus Monday’s continuous journal log lets you rewind cleanly to `14:02:59` right before the bad `DROP TABLE`.',
    domain: 'de',
    seeChapterId: 'ch-2-6',
  },
  {
    id: 'medallion',
    term: 'Medallion',
    aliases: ['Bronze/Silver/Gold', 'Bronze layer', 'Gold layer'],
    oneLiner:
      'Layered lakehouse architecture organizing immutable raw ingestion (`Bronze`), conformed deduplicated entities (`Silver`), and business aggregates (`Gold`).',
    intuition:
      'Keep raw untouched receipts in Bronze so you can always fix a Silver cleaning bug and replay downstream Gold KPIs deterministically.',
    domain: 'de',
    seeChapterId: 'ch-1-2',
  },
  {
    id: 'polars',
    term: 'Polars',
    aliases: ['LazyFrame', 'scan_parquet', 'predicate pushdown'],
    oneLiner:
      'Rust-backed columnar DataFrame engine using Apache Arrow memory, SIMD vectorization, and LazyFrame query optimization to crush multi-GB data on one box.',
    intuition:
      'Calling `scan_parquet().filter().select().collect()` builds a logical plan first so Polars pushes filters into Parquet row groups instead of loading whole CSVs into RAM.',
    domain: 'de',
    seeChapterId: 'ch-1-3',
  },
  {
    id: 'duckdb',
    term: 'DuckDB',
    aliases: ['vectorized OLAP', 'in-process OLAP'],
    oneLiner:
      'Embeddable in-process vectorized SQL OLAP database querying local Parquet, Iceberg, or Arrow buffers directly with zero cluster startup.',
    intuition:
      'SQLite for analytics: if your filtered slice is 20 GB on NVMe, DuckDB finishes in seconds before Spark finishes booting executors.',
    domain: 'de',
    seeChapterId: 'ch-1-3',
  },
  {
    id: 'airflow',
    term: 'Airflow',
    aliases: ['Cloud Composer', 'Airflow DAG', 'deferrable operator'],
    oneLiner:
      'Python workflow orchestrator scheduling directed acyclic graphs (`DAGs`) over logical data intervals with retries, pools, and async Triggerer deferral.',
    intuition:
      'Airflow coordinates *when* and in *what order* tasks run via `logical_date`; keep heavy compute out of Python worker memory and inside SQL/Spark/Cloud Run.',
    domain: 'de',
    seeChapterId: 'ch-1-4',
  },
  {
    id: 'sql-sensor',
    term: 'SQLSensor',
    aliases: ['ExternalTaskSensor', 'poke mode', 'reschedule mode'],
    oneLiner:
      'Airflow wait operator polling upstream readiness that must use `reschedule` or deferrable async triggers rather than blocking worker slots in `poke` mode.',
    intuition:
      'Thirty sensors holding worker slots in `poke` mode cause a complete slot deadlock; `reschedule` frees the worker between checks and `deferrable` uses one async loop.',
    domain: 'de',
    seeChapterId: 'ch-1-4',
  },
  {
    id: 'backfill',
    term: 'backfill',
    aliases: ['backfills', 'catchup', 'logical_date'],
    oneLiner:
      'Re-running historical DAG intervals for a bounded `[start, end]` range using explicit `logical_date` filters rather than `NOW()` so history replays cleanly.',
    intuition:
      'If your SQL uses `CURRENT_DATE()` instead of `{{ ds }}`, re-running last Tuesday’s failed task silently corrupts today’s partition.',
    domain: 'de',
    seeChapterId: 'ch-1-4',
  },
  {
    id: 'bigquery-partitioning',
    term: 'partition pruning',
    aliases: ['clustering key', 'require_partition_filter', 'BigQuery partitioning'],
    oneLiner:
      'Co-locating warehouse rows by date partition and clustering columns so queries skip non-matching storage blocks and charge only for scanned columns.',
    intuition:
      'Combining `require_partition_filter = true` with `CLUSTER BY merchant_id` turns a $60 full-table scan into a few megabytes.',
    domain: 'de',
    seeChapterId: 'ch-1-5',
  },
  {
    id: 'schema-registry',
    term: 'Schema Registry',
    aliases: ['Protobuf', 'Avro', 'BACKWARD compatibility'],
    oneLiner:
      'Central contract catalog versioning Kafka/PubSub event schemas by ID and enforcing compatibility (`BACKWARD`/`FULL`) before producers ship breaking payloads.',
    intuition:
      'Stop producers from renaming `amount_cents` to `amount` overnight: Schema Registry rejects non-backward-compatible schemas in CI.',
    domain: 'de',
    seeChapterId: 'ch-1-7',
  },
  {
    id: 'semantic-layer',
    term: 'Semantic Layer',
    aliases: ['MetricFlow', 'governed metrics'],
    oneLiner:
      'Single version-controlled metric definition tier compiling canonical KPIs (`net_revenue`, `active_users`) consistently across BI dashboards, notebooks, and AI agents.',
    intuition:
      'Prevents Finance and Marketing from presenting conflicting "monthly revenue" numbers built from two slightly different SQL filters.',
    domain: 'de',
    seeChapterId: 'ch-1-8',
  },
  {
    id: 'data-contract',
    term: 'Data Contract',
    aliases: ['data contracts', 'schema enforcement', 'SLA freshness'],
    oneLiner:
      'Explicit producer-consumer agreement specifying column types, nullability, semantic invariants, and freshness SLOs enforced automatically at ingestion.',
    intuition:
      'Treating upstream tables and event streams like versioned public APIs instead of silent dumping grounds.',
    domain: 'de',
    seeChapterId: 'ch-1-8',
  },
  {
    id: 'redpanda',
    term: 'Redpanda',
    aliases: ['Kafka broker', 'topic partition', 'advertised.listeners'],
    oneLiner:
      'Kafka-API-compatible C++ streaming engine storing ordered immutable logs across topic partitions without JVM GC pauses or ZooKeeper.',
    intuition:
      'Every Kafka client speaks the same binary protocol to Redpanda, and misconfigured `advertised.listeners` is the #1 reason Docker clients hang after initial metadata.',
    domain: 'de',
    seeChapterId: 'ch-2-2',
  },
  {
    id: 'consumer-lag',
    term: 'consumer lag',
    aliases: ['offset lag', 'rebalance storm', 'consumer group'],
    oneLiner:
      'Gap (`log_end_offset - committed_offset`) measuring how many unread messages sit behind a consumer group before SLA breach or retention expiry.',
    intuition:
      'When consumers take longer per batch than `max.poll.interval.ms`, the group triggers an endless rebalance storm and lag climbs straight up.',
    domain: 'de',
    seeChapterId: 'ch-2-2',
  },
  {
    id: 'exactly-once',
    term: 'exactly-once',
    aliases: ['at-least-once', 'at-most-once', 'two-phase commit'],
    oneLiner:
      'End-to-end effective delivery guarantee achieved via at-least-once transport paired with idempotent transactional sinks or Kafka EOS.',
    intuition:
      'Networks can always drop an ACK after the receiver processed a packet; pairing retryable delivery with idempotent writes makes duplicates harmless.',
    domain: 'de',
    seeChapterId: 'ch-2-1',
  },
  {
    id: 'catalyst',
    term: 'Catalyst',
    aliases: ['Catalyst optimizer', 'logical plan', 'physical plan'],
    oneLiner:
      'Spark SQL extensible tree optimizer rewriting DataFrame expressions via rule-based pushdowns and cost-based physical join selection.',
    intuition:
      'Catalyst optimizes declarative DataFrame columns automatically, whereas opaque Python UDFs act like black boxes blocking pushdowns and vectorization.',
    domain: 'de',
    seeChapterId: 'ch-2-5',
  },
  {
    id: 'sharding',
    term: 'sharding',
    aliases: ['horizontal partitioning', 'shard key', 'hot shard'],
    oneLiner:
      'Splitting rows horizontally across independent database instances by a shard key when write QPS or storage outgrows a single primary node.',
    intuition:
      'Choose a high-cardinality shard key (never `country` or monotonic timestamp) or one whale tenant pins 90% of traffic onto a single hot shard.',
    domain: 'de',
    seeChapterId: 'ch-2-6',
  },
  {
    id: 'read-replica',
    term: 'read replica',
    aliases: ['read replicas', 'replication lag', 'read-your-writes'],
    oneLiner:
      'Asynchronous follower node scaling read QPS via streamed WAL changes while introducing bounded replication lag on fresh writes.',
    intuition:
      'Route heavy analytics and dashboards to replicas, but keep critical post-checkout "read-your-writes" checks on the primary.',
    domain: 'de',
    seeChapterId: 'ch-2-6',
  },
  {
    id: 'outbox-pattern',
    term: 'Transactional Outbox',
    aliases: ['outbox', 'outbox table', 'dual-write'],
    oneLiner:
      'Reliability pattern writing business state and outbound event rows in the same local DB ACID transaction, then relaying the outbox table asynchronously via CDC.',
    intuition:
      'Eliminates the split-brain dual-write bug where Postgres commits an order but the subsequent Kafka publish crashes before leaving memory.',
    domain: 'de',
    seeChapterId: 'ch-1-7',
  },

  // Systems: Go, Rust, Scala/JVM (Acts 2 & 3)
  {
    id: 'gmp-scheduler',
    term: 'GMP Scheduler',
    aliases: ['goroutine', 'work stealing'],
    oneLiner:
      'Go M:N runtime scheduling millions of lightweight Goroutines (G) across logical Processors (P) backed by OS threads (M) with work-stealing queues.',
    intuition:
      'Each CPU core runs a fast local task queue; idle cores silently steal queued goroutines from busy neighbors without hitting heavy OS context switches.',
    domain: 'systems',
    seeChapterId: 'ch-3-3',
  },
  {
    id: 'go-race-detector',
    term: '-race',
    aliases: ['data race', 'happens-before', 'atomic', 'sync.Mutex'],
    oneLiner:
      'Go dynamic ThreadSanitizer detector catching concurrent unsynchronized shared-memory reads/writes during test runs (`go test -race ./...`).',
    intuition:
      'Catches subtle memory corruption under real goroutine interleavings that unit tests on single runs silently miss.',
    domain: 'systems',
    seeChapterId: 'ch-3-3',
  },
  {
    id: 'rust-ownership',
    term: 'ownership',
    aliases: ['borrow checker', 'lifetimes', '&mut', 'Arc'],
    oneLiner:
      'Rust compile-time memory rule: every value has one owner and allows either many shared readers (`&T`) OR one exclusive writer (`&mut T`), never both.',
    intuition:
      'Turns use-after-free and data races into compile-time errors at build time with zero garbage-collector pause overhead at runtime.',
    domain: 'systems',
    seeChapterId: 'ch-3-4',
  },
  {
    id: 'tokio',
    term: 'Tokio',
    aliases: ['spawn_blocking', 'cancellation safety', 'select!'],
    oneLiner:
      'Cooperative Rust async executor where blocking calls must move to `spawn_blocking` so worker threads never starve hundreds of other awaiting tasks.',
    intuition:
      'One worker holding the single checkout register to fold laundry freezes the whole store unless sent to the blocking backroom pool.',
    domain: 'systems',
    seeChapterId: 'ch-3-5',
  },
  {
    id: 'g1gc',
    term: 'G1GC',
    aliases: ['JVM heap', 'GC pause', 'Unified Memory', 'Tungsten'],
    oneLiner:
      'Region-based Java/Scala garbage collector dividing heap into incremental regions while bounding pause targets (`-XX:MaxGCPauseMillis`) against Spark off-heap overhead.',
    intuition:
      'Packing small heaps of millions of tiny JVM String objects creates long stop-the-world sweeps; packed columnar/Tungsten bytes starve GC of pointers.',
    domain: 'systems',
    seeChapterId: 'ch-2-4',
  },
  {
    id: 'serde',
    term: 'Serde',
    aliases: ['zero-copy deserialization', 'serde_json'],
    oneLiner:
      'Compile-time Rust serialization framework generating zero-reflection parsers and zero-copy `&str` borrows directly over incoming byte buffers.',
    intuition:
      'Instead of allocating thousands of heap `String` copies per JSON line, borrowed `&str` fields point right inside the input packet slice.',
    domain: 'systems',
    seeChapterId: 'ch-3-4',
  },
  {
    id: 'pyo3',
    term: 'PyO3',
    aliases: ['maturin', 'GIL release', 'Rust FFI'],
    oneLiner:
      'Rust-to-CPython FFI binding toolkit exposing compiled native extensions (`py.allow_threads`) and zero-copy Arrow arrays directly to Python.',
    intuition:
      'Write ergonomic orchestration in Python while dropping hot loops into multi-core Rust extensions that release the GIL.',
    domain: 'systems',
    seeChapterId: 'ch-3-5',
  },
  {
    id: 'channel-backpressure',
    term: 'backpressure',
    aliases: ['buffered channel', 'bounded channel', 'worker pool'],
    oneLiner:
      'Flow-control boundary using fixed-capacity channels or semaphores so slow downstream sinks throttle upstream producers before queues exhaust RAM.',
    intuition:
      'Unbounded queues hide slowness until the pod OOMs; a bounded channel forces producers to slow down or shed load safely.',
    domain: 'systems',
    seeChapterId: 'ch-3-3',
  },
  {
    id: 'pprof',
    term: 'pprof',
    aliases: ['flamegraph', 'escape analysis', 'goroutine leak'],
    oneLiner:
      'Built-in Go sampling profiler capturing live CPU flamegraphs, heap allocations, mutex contention, and leaked goroutine stacks with minimal overhead.',
    intuition:
      'Never guess why latency spiked or RSS climbed: one `/debug/pprof/goroutine` dump shows the exact line holding 50,000 blocked routines.',
    domain: 'systems',
    seeChapterId: 'ch-3-2',
  },
  {
    id: 'adt',
    term: 'ADT',
    aliases: ['Algebraic Data Type', 'sealed trait', 'Option/Either'],
    oneLiner:
      'Closed sum and product type hierarchy (`sealed trait` / Rust `enum`) enabling exhaustive compiler checks for every domain state and failure branch.',
    intuition:
      'Replacing nullable fields and ad-hoc magic strings with an explicit `Result` or `sealed trait` forces the compiler to catch unhandled error states.',
    domain: 'systems',
    seeChapterId: 'ch-2-4',
  },

  // MLOps (Acts 4 & 5)
  {
    id: 'pit-leakage',
    term: 'Point-in-Time',
    aliases: ['PIT join', 'ASOF JOIN', 'temporal leakage', 'TTL', 'Feast'],
    oneLiner:
      'Strict `feature.ts <= event.ts` backward-only join with bounded staleness (`TTL`) ensuring training models never peek at future outcomes.',
    intuition:
      'Checking what balance a customer held *5 minutes before* a transaction happened, never using yesterday’s end-of-day batch snapshot that includes the fraud chargeback itself.',
    domain: 'mlops',
    seeChapterId: 'ch-4-4',
  },
  {
    id: 'pr-auc',
    term: 'PR-AUC',
    aliases: ['Precision-Recall', 'F1', 'accuracy paradox', 'Brier score'],
    oneLiner:
      'Precision-Recall curve area evaluating rare-class classifiers cleanly where 99% accuracy from predicting all-negatives hides 0% fraud recall.',
    intuition:
      'When fraud is 1% of traffic, accuracy can look 99% while catching zero thieves; Precision-Recall measures real alert quality and catch rate.',
    domain: 'mlops',
    seeChapterId: 'ch-4-3',
  },
  {
    id: 'calibration',
    term: 'calibration',
    aliases: ['Platt scaling', 'isotonic regression', 'expected loss'],
    oneLiner:
      'Mapping raw model scores to true empirical probabilities so `p = 0.20` genuinely turns positive 20% of the time and drives cost-optimal thresholds.',
    intuition:
      'Un-calibrated tree scores only rank order; calibrated probabilities let you multiply directly by `$FP` and `$FN` dollar losses.',
    domain: 'mlops',
    seeChapterId: 'ch-4-3',
  },
  {
    id: 'cuped',
    term: 'CUPED',
    aliases: ['variance reduction', 'pre-period covariate'],
    oneLiner:
      'Controlled-experiment pre-period covariate adjustment shrinking A/B outcome variance by `1 - rho^2` cleanly whenever pre-metrics are pre-randomization.',
    intuition:
      'Accounting for each user’s baseline spending *before* the experiment started lets you spot smaller real lifts days sooner with the exact same sample size.',
    domain: 'mlops',
    seeChapterId: 'ch-4-6',
  },
  {
    id: 'srm',
    term: 'SRM',
    aliases: ['Sample Ratio Mismatch', 'chi-square'],
    oneLiner:
      'Statistical alarm (`chi-square p < 0.001`) firing when observed Control vs Treatment traffic splits deviate systematically from configured allocation.',
    intuition:
      'If a 50/50 split lands 51.2k vs 48.8k users, telemetry drop-offs or logging bugs have biased the groups — stop reading conversion lifts immediately.',
    domain: 'mlops',
    seeChapterId: 'ch-4-6',
  },
  {
    id: 'zero-offload',
    term: 'ZeRO',
    aliases: ['FSDP', 'ZeRO-3', 'BF16', 'mixed precision'],
    oneLiner:
      'DeepSpeed/FSDP sharding strategy partitioning Optimizer states, Gradients, and Parameters across `N` GPUs (`16P/N`) instead of replicating 16 bytes/param everywhere.',
    intuition:
      'Splitting a giant encyclopedic set of training state buffers cleanly across 8 GPUs rather than forcing every GPU to store an identical full copy.',
    domain: 'mlops',
    seeChapterId: 'ch-4-7',
  },
  {
    id: 'littles-law',
    term: "Little's Law",
    aliases: ['utilization', 'queueing', 'M/M/1', 'concurrency'],
    oneLiner:
      'Queueing conservation law (`L = lambda * W`) proving average in-flight items equal arrival rate times wait time — driving knee blowup as utilization approaches 100%.',
    intuition:
      'Once customers arrive faster than baristas clear orders, waiting line length does not level off — latency marches linearly toward infinite backlog.',
    domain: 'mlops',
    seeChapterId: 'ch-5-2',
  },
  {
    id: 'psi',
    term: 'PSI',
    aliases: ['Population Stability Index', 'KS test', 'concept drift', 'covariate shift'],
    oneLiner:
      'Bin-wise distribution shift metric flagging moderate (`>= 0.10`) or severe (`>= 0.25`) input feature drift before ground-truth labels even arrive.',
    intuition:
      'Comparing today’s incoming histogram against training baseline histograms catches upstream broken currency units or missing nulls within minutes.',
    domain: 'mlops',
    seeChapterId: 'ch-5-4',
  },
  {
    id: 'burn-rate',
    term: 'burn rate',
    aliases: ['error budget', 'SLO', 'multi-window alert'],
    oneLiner:
      'Ratio of current error rate to SLO-allowed error rate (e.g., `14.4x` consumes 2% of a 30-day budget in 1 hour), gated across short + long windows to cut false pages.',
    intuition:
      'Alerting on how fast you are draining your monthly reliability budget across both 1h AND 5m windows eliminates 3 AM flukes.',
    domain: 'mlops',
    seeChapterId: 'ch-5-4',
  },
  {
    id: 'gbdt',
    term: 'GBDT',
    aliases: ['XGBoost', 'LightGBM', 'CatBoost'],
    oneLiner:
      'Gradient Boosted Decision Trees fitting sequential residual-correcting shallow trees, dominating structured tabular ML with deterministic seed control.',
    intuition:
      'Each new tree fixes the prediction errors left behind by the previous ensemble; set fixed seeds and `max_depth` (`<= 2^depth` leaves) to avoid memorizing noise.',
    domain: 'mlops',
    seeChapterId: 'ch-4-2',
  },
  {
    id: 'early-stopping',
    term: 'early stopping',
    aliases: ['validation loss', 'overfitting'],
    oneLiner:
      'Halting iterative model training once out-of-sample validation loss stops improving for `patience` rounds, while locking the test split completely untouched.',
    intuition:
      'Using the final test set to trigger early stopping leaks test evaluation into tree count; keep a distinct temporal validation slice for stopping.',
    domain: 'mlops',
    seeChapterId: 'ch-4-2',
  },
  {
    id: 'target-encoding',
    term: 'target encoding',
    aliases: ['out-of-fold', 'm-estimate smoothing'],
    oneLiner:
      'Encoding high-cardinality categories by smoothed label averages computed strictly out-of-fold (`(sum_y + m*prior)/(cnt + m)`) so rows never encode their own label.',
    intuition:
      'Pulls noisy 2-sample categories back toward the global average while keeping popular categories informative without leaking target answers.',
    domain: 'mlops',
    seeChapterId: 'ch-4-1',
  },
  {
    id: 'shap',
    term: 'SHAP',
    aliases: ['Shapley values', 'TreeSHAP', 'feature attribution'],
    oneLiner:
      'Game-theoretic local explanation attributing each feature’s marginal additive shift from baseline prediction (`TreeSHAP` runs exact in polynomial time on trees).',
    intuition:
      'Fairly splits credit among features for why one loan applicant scored 0.82 instead of the 0.15 population average.',
    domain: 'mlops',
    seeChapterId: 'ch-4-6',
  },
  {
    id: 'mlflow',
    term: 'MLflow',
    aliases: ['Model Registry', 'experiment tracking', 'artifact lineage'],
    oneLiner:
      'Open-source ML lifecycle store logging hyper-parameters, metrics, immutable dataset hashes, and signed model versions (`@champion` / `@challenger`).',
    intuition:
      'Git for trained binaries: every production model alias traces back cleanly to its exact commit SHA, feature snapshot, and training metrics.',
    domain: 'mlops',
    seeChapterId: 'ch-4-5',
  },
  {
    id: 'kfp',
    term: 'KFP',
    aliases: ['Kubeflow Pipelines', 'Vertex AI Pipelines', 'KFP v2'],
    oneLiner:
      'Containerized DAG orchestrator (`kfp.dsl`) passing typed artifacts (`Dataset`, `Model`, `Metrics`) between isolated training and evaluation steps.',
    intuition:
      'Each ML stage runs in its own pinned container with automatic lineage wiring so retraining pipelines are reproducible across laptop and Vertex AI.',
    domain: 'mlops',
    seeChapterId: 'ch-4-5',
  },
  {
    id: 'onnx',
    term: 'ONNX',
    aliases: ['ONNX Runtime', 'graph optimization', 'INT8 quantization'],
    oneLiner:
      'Cross-framework inference graph format enabling C++/Rust ONNX Runtime operator fusion and INT8 quantization outside heavy Python training frameworks.',
    intuition:
      'Export the trained model to a slim compiled computation graph so serving containers run 3-10x faster with a tiny RAM footprint.',
    domain: 'mlops',
    seeChapterId: 'ch-5-2',
  },
  {
    id: 'triton-vllm',
    term: 'vLLM',
    aliases: ['Triton Inference Server', 'continuous batching', 'dynamic batching'],
    oneLiner:
      'High-throughput model serving engines grouping concurrent requests at iteration or micro-batch boundaries to saturate GPU tensor cores.',
    intuition:
      'Instead of stalling new requests until the longest prompt finishes, continuous batching slots fresh tokens into GPU computation every decode step.',
    domain: 'mlops',
    seeChapterId: 'ch-5-2',
  },
  {
    id: 'prometheus',
    term: 'Prometheus',
    aliases: ['PromQL', 'histogram_quantile', 'OpenTelemetry'],
    oneLiner:
      'Pull-based time-series monitoring engine scraping `/metrics` counters and exponential/bucket histograms for PromQL latency quantiles and burn-rate alerts.',
    intuition:
      'Never average pre-computed p99s across pods: aggregate raw histogram `_bucket` counters with `sum(rate(...))` before calling `histogram_quantile`.',
    domain: 'mlops',
    seeChapterId: 'ch-5-4',
  },
  {
    id: 'cardinality',
    term: 'cardinality explosion',
    aliases: ['high cardinality', 'TSDB series', 'active series'],
    oneLiner:
      'Unbounded label combinations (`user_id`, `request_id`, raw URLs) multiplying time-series count until TSDB head memory crashes with OOM.',
    intuition:
      'Ten metrics with a `user_id` label across 100k users create 1,000,000 active series (~4 GB TSDB RAM) — keep high-ID fields in structured logs/traces, never metric labels.',
    domain: 'mlops',
    seeChapterId: 'ch-5-4',
  },

  // K8s & Containers (Act 5 & Act 2 DNS)
  {
    id: 'k8s-qos',
    term: 'QoS',
    aliases: ['Guaranteed', 'Burstable', 'BestEffort', 'requests.cpu'],
    oneLiner:
      'Kubernetes Pod scheduling priority tier derived from resource requests and limits (`Guaranteed` when `requests == limits` on both CPU & memory).',
    intuition:
      'Under node RAM pressure, BestEffort pods get evicted first, Burstable above request next, and Guaranteed pods are shielded longest.',
    domain: 'k8s',
    seeChapterId: 'ch-5-3',
  },
  {
    id: 'hpa',
    term: 'HPA',
    aliases: ['HorizontalPodAutoscaler', 'desiredReplicas'],
    oneLiner:
      'Kubernetes autoscaler resizing replicas (`ceil(curr * ratio)`) cleanly only when `requests.cpu > 0` exists and `readinessProbe` + `preStop` prevent 502 deploy drops.',
    intuition:
      'Without `requests.cpu`, percentage CPU math divides by undefined zero and HPA stalls; without `preStop`, kube-proxy still routes traffic into a dying pod.',
    domain: 'k8s',
    seeChapterId: 'ch-5-3',
  },
  {
    id: 'prestop',
    term: 'preStop',
    aliases: ['graceful shutdown', 'terminationGracePeriodSeconds', 'kube-proxy'],
    oneLiner:
      'Kubernetes lifecycle hook pausing pod termination (`sleep 5`) asynchronously in parallel with EndpointSlice propagation so kube-proxy stops sending new requests first.',
    intuition:
      'Removing a pod from load balancer tables takes a moment across nodes; `preStop` keeps the listening socket open for 5s so in-flight requests avoid 502 resets.',
    domain: 'k8s',
    seeChapterId: 'ch-5-3',
  },
  {
    id: 'docker-dns',
    term: 'split-listener DNS',
    aliases: ['Docker DNS', 'CoreDNS', 'bridge network'],
    oneLiner:
      'Separating internal container-network service names (`redpanda:9092`) from host-loopback listeners (`localhost:19092`) across Docker and K8s DNS namespaces.',
    intuition:
      'Inside a container, `localhost` refers to the container itself — not your laptop or neighbor pod — so Kafka advertised listeners and Postgres DSNs must match network context.',
    domain: 'k8s',
    seeChapterId: 'ch-2-2',
  },
  {
    id: 'probes',
    term: 'livenessProbe',
    aliases: ['readinessProbe', 'startupProbe', 'health probe'],
    oneLiner:
      'Kubernetes pod health checks separating traffic admission (`readinessProbe`), slow model warmups (`startupProbe`), and deadlock restarts (`livenessProbe`).',
    intuition:
      'Never include downstream DB outages in `livenessProbe` or a brief Postgres hiccup makes Kubernetes restart-loop every healthy API pod at once.',
    domain: 'k8s',
    seeChapterId: 'ch-5-3',
  },
  {
    id: 'pod-disruption-budget',
    term: 'PodDisruptionBudget',
    aliases: ['PDB', 'rolling update', 'maxUnavailable'],
    oneLiner:
      'Kubernetes policy (`minAvailable` / `maxUnavailable`) capping voluntary node drains and cluster upgrades so quorum services stay online.',
    intuition:
      'Prevents an enthusiastic cluster autoscaler or GKE node upgrade from evicting all 3 API replicas simultaneously.',
    domain: 'k8s',
    seeChapterId: 'ch-5-3',
  },
  {
    id: 'distroless',
    term: 'distroless',
    aliases: ['multi-stage build', 'non-root container', 'USER 1000'],
    oneLiner:
      'Minimal runtime container images stripping shells, package managers, and build toolchains after compiling in a builder stage, running as a non-root UID.',
    intuition:
      'Shipping a 25 MB runtime binary with no `/bin/sh` or `curl` shrinks attack surface, pull latency, and CVE counts dramatically.',
    domain: 'k8s',
    seeChapterId: 'ch-5-1',
  },

  // GCP Security, Networking, IaC & FinOps (Acts 5 & 7)
  {
    id: 'wif',
    term: 'WIF',
    aliases: ['Workload Identity Federation', 'GitHub OIDC', 'CEL'],
    oneLiner:
      'Keyless federation exchanging short-lived GitHub Actions or AWS/K8s OIDC JWTs for scoped GCP credentials guarded by strict CEL conditions — zero JSON key files.',
    intuition:
      'Instead of downloading a forever-valid JSON key that can leak in git history, GitHub proves its exact repo claim per CI job to mint a 1-hour token.',
    domain: 'gcp',
    seeChapterId: 'ch-7-3',
  },
  {
    id: 'cmek',
    term: 'CMEK',
    aliases: ['KMS', 'envelope encryption', 'DEK', 'KEK'],
    oneLiner:
      'Customer-Managed Encryption Keys wrapping fast local AES data encryption keys (DEKs) inside Cloud KMS so access revocations are instant and keys stay under 64 KiB API limits.',
    intuition:
      'Locking data in a fast local safe (DEK) and storing only that safe’s key inside Cloud KMS (KEK).',
    domain: 'gcp',
    seeChapterId: 'ch-5-7',
  },
  {
    id: 'finops',
    term: 'FinOps',
    aliases: ['scale-to-zero', 'minScale', 'EXCLUDE_ALL_CREDITS', 'Autopilot'],
    oneLiner:
      'Architectural cost engineering eliminating idle fixed hourly bleed (Cloud NAT, 24/7 Cloud SQL, `minScale >= 1`) and tracking real pre-credit burn rates.',
    intuition:
      'Serverless Cloud Run `minScale=0` + partitioned BigQuery costs $0 while you sleep; one forgotten NAT Gateway or GKE Standard control plane burns a `$10/mo` credit alone.',
    domain: 'gcp',
    seeChapterId: 'ch-7-2',
  },
  {
    id: 'private-service-connect',
    term: 'Private Service Connect',
    aliases: ['PSC', 'private endpoint', 'VPC peering'],
    oneLiner:
      'Non-transitive private IP endpoint projecting Google managed services (Cloud SQL, Vertex AI, GCS) directly into a VPC subnet without public internet egress.',
    intuition:
      'Gives your private workloads a local VPC mailbox for Cloud SQL without managing overlapping CIDR peering meshes.',
    domain: 'gcp',
    seeChapterId: 'ch-5-7',
  },
  {
    id: 'iap',
    term: 'IAP',
    aliases: ['Identity-Aware Proxy', 'IAP tunnel', 'BeyondCorp'],
    oneLiner:
      'Zero-trust GCP edge proxy authenticating IAM user identity and device context before tunneling SSH/HTTPS into private VMs with zero public IPs.',
    intuition:
      'Eliminate `0.0.0.0/0` SSH bastion ports completely by routing `gcloud compute ssh --tunnel-through-iap` through IAM-verified tunnels.',
    domain: 'gcp',
    seeChapterId: 'ch-5-7',
  },
  {
    id: 'terraform-state',
    term: 'Terraform state',
    aliases: ['OpenTofu', 'remote backend', 'state locking'],
    oneLiner:
      'Encrypted remote JSON map (`terraform.tfstate` in GCS with object locking) tracking real cloud resource IDs against declarative HCL configs.',
    intuition:
      'Never commit `.tfstate` to Git (it contains secrets!) and always enable GCS locking so two concurrent CI runs cannot corrupt infrastructure.',
    domain: 'gcp',
    seeChapterId: 'ch-5-6',
  },
  {
    id: 'vpc-cidr',
    term: 'CIDR',
    aliases: ['VPC subnet', 'Cloud NAT', 'RFC 1918'],
    oneLiner:
      'Classless IP block notation (`10.20.0.0/24` yields `2^8 - 4 = 252` usable GCP subnet IPs) sizing private subnets, secondary Pod ranges, and NAT port pools.',
    intuition:
      'GCP reserves 4 special addresses per subnet; sizing `/28` too small leaves zero room for Cloud Run Direct VPC or GKE secondary Pod IPs.',
    domain: 'gcp',
    seeChapterId: 'ch-5-7',
  },
  {
    id: 'cloud-run',
    term: 'Cloud Run',
    aliases: ['cold start', 'serverless container', 'Cloud Run Jobs'],
    oneLiner:
      'Managed serverless container runtime auto-scaling HTTP services down to 0 instances (`minScale=0`) and executing finite batch scripts via Cloud Run Jobs.',
    intuition:
      'Pay strictly per active CPU-second when requests arrive; keep images slim so cold starts finish under a second.',
    domain: 'gcp',
    seeChapterId: 'ch-7-2',
  },
  {
    id: 'iam-least-privilege',
    term: 'least privilege',
    aliases: ['IAM binding', 'service account impersonation', 'VPC Service Controls'],
    oneLiner:
      'Granting each workload identity only the narrowest resource-scoped IAM role (`roles/bigquery.jobUser` + dataset ACL) rather than project-wide `Owner`/`Editor`.',
    intuition:
      'A compromised scraper container with only write access to `bronze-raw` cannot read PII tables or delete production Cloud SQL backups.',
    domain: 'gcp',
    seeChapterId: 'ch-7-3',
  },

  // GenAI (Act 6)
  {
    id: 'kv-cache',
    term: 'KV-Cache',
    aliases: ['prefill', 'decode'],
    oneLiner:
      'Stored Key and Value projection tensors across context tokens during autoregressive decoding (`2 * L * n_kv * d_head * T * B * bytes`), trading GPU VRAM to skip quadratic recompute.',
    intuition:
      'Writing notes in a notebook as you read the prompt (prefill) so every generated word reads your notes instead of re-reading the entire book word for word (decode).',
    domain: 'genai',
    seeChapterId: 'ch-6-1',
  },
  {
    id: 'qlora',
    term: 'QLoRA',
    aliases: ['LoRA', 'NF4', 'FP8', 'quantization'],
    oneLiner:
      'Parameter-efficient fine-tuning keeping frozen base weights quantized in 4-bit NF4 while updating tiny low-rank adapter matrices (`A, B`) in BF16.',
    intuition:
      'Keeping the 14 GB encyclopedia compressed cleanly on an 8 GB RTX 4070 while attaching small sticky-note adapter layers for domain skill.',
    domain: 'genai',
    seeChapterId: 'ch-6-2',
  },
  {
    id: 'rrf',
    term: 'RRF',
    aliases: ['Reciprocal Rank Fusion', 'BM25', 'Hybrid RAG'],
    oneLiner:
      'Score-scale-free fusion (`sum(w / (k + rank))`) merging dense vector similarity ranks with exact keyword BM25 ranks without calibrating incompatible raw scores.',
    intuition:
      'Combining a semantic librarian ("concepts close to settlement failure") and an exact index grepper ("match FPX-504 verbatim") cleanly by rank order.',
    domain: 'genai',
    seeChapterId: 'ch-6-3',
  },
  {
    id: 'mrl',
    term: 'MRL',
    aliases: ['Matryoshka', 'L2 normalize'],
    oneLiner:
      'Matryoshka Representation Learning packing coarse semantics into early embedding dimensions so slicing `[0:512]` and re-normalizing L2 cuts index RAM/I/O ~3x cleanly.',
    intuition:
      'Like nesting dolls: the first 256-512 dimensions already hold the rough shape, as long as you re-normalize unit vector length after slicing before cosine search.',
    domain: 'genai',
    seeChapterId: 'ch-6-3',
  },
  {
    id: 'mcp',
    term: 'MCP',
    aliases: ['Model Context Protocol', 'JSON Schema', 'tool calling'],
    oneLiner:
      'Standardized typed protocol connecting LLM agents to read/action tools with explicit JSON schemas, least-privilege allowlists, and human-in-the-loop confirmation.',
    intuition:
      'A strict typed USB-C port for AI tools: define explicit inputs, sandbox side effects, and never expose arbitrary `exec_shell` to untrusted prompt text.',
    domain: 'genai',
    seeChapterId: 'ch-6-4',
  },
  {
    id: 'prompt-injection',
    term: 'prompt injection',
    aliases: ['indirect injection', 'RAG injection'],
    oneLiner:
      'Attack hiding hostile instructions inside retrieved docs, tickets, or emails to hijack agent tool calls or exfiltrate system secrets.',
    intuition:
      'Treating retrieved text like untrusted user SQL strings: escape XML context envelopes, strip control tokens, and enforce hard tool allowlists outside the LLM.',
    domain: 'genai',
    seeChapterId: 'ch-6-6',
  },
  {
    id: 'rag-eval',
    term: 'Recall@k',
    aliases: ['MRR', 'NDCG', 'pass^k'],
    oneLiner:
      'Deterministic retrieval and reliability metrics proving relevant ground-truth chunks rank at the top before judging prose style, plus multi-run `pass^k` consistency.',
    intuition:
      'If retrieval misses the right runbook (`Recall@5 = 0`), the smartest generator in the world can only hallucinate nicely.',
    domain: 'genai',
    seeChapterId: 'ch-6-5',
  },
  {
    id: 'streaming-llm',
    term: 'TTFT',
    aliases: ['ITL', 'Time to First Token', 'Inter-Token Latency'],
    oneLiner:
      'Streaming LLM UX metrics splitting prompt prefill compute wait (`TTFT`) from memory-bandwidth-bound per-token decode speed (`ITL`).',
    intuition:
      'Users forgive a 150-token answer if the first word appears in 250ms (`TTFT`), whereas waiting 4s in silence feels broken.',
    domain: 'genai',
    seeChapterId: 'ch-6-1',
  },
  {
    id: 'paged-attention',
    term: 'PagedAttention',
    aliases: ['KV fragmentation', 'block table', 'prefix caching'],
    oneLiner:
      'Virtual-memory-inspired KV-cache allocator storing non-contiguous fixed-size token blocks via a block table, eliminating pre-allocated VRAM waste.',
    intuition:
      'Like OS virtual memory pages for transformer prompts: allocate KV blocks on demand as tokens generate and share system-prompt prefix blocks across requests.',
    domain: 'genai',
    seeChapterId: 'ch-6-1',
  },
  {
    id: 'gqa',
    term: 'GQA',
    aliases: ['Grouped Query Attention', 'MQA', 'Multi-Head Attention'],
    oneLiner:
      'Attention architecture sharing each Key/Value head across a group of Query heads, cutting KV-Cache VRAM and decode memory bandwidth 4x-8x with negligible quality loss.',
    intuition:
      'Instead of giving 32 query readers 32 separate notebooks, groups of 4-8 query heads share 1 KV notebook cleanly.',
    domain: 'genai',
    seeChapterId: 'ch-6-1',
  },
  {
    id: 'dpo-grpo',
    term: 'GRPO',
    aliases: ['DPO', 'SFT', 'RLHF'],
    oneLiner:
      'Post-training alignment sequence progressing from Supervised Fine-Tuning (`SFT`) to preference optimization (`DPO`) and critic-free verifiable group rewards (`GRPO`).',
    intuition:
      'GRPO drops the expensive critic model by scoring a group of `G` sampled rollouts against deterministic verifiers (unit tests, math answers) and normalizing relative advantages.',
    domain: 'genai',
    seeChapterId: 'ch-6-6',
  },
  {
    id: 'owasp-llm',
    term: 'OWASP LLM',
    aliases: ['OWASP Top 10 for LLM', 'data exfiltration', 'output sanitization'],
    oneLiner:
      'Security threat taxonomy for AI systems covering prompt injection, insecure output handling, excessive agency, sensitive info disclosure, and supply-chain poisoning.',
    intuition:
      'Treat every LLM response as untrusted external HTML/SQL before rendering markdown links or executing downstream mutations.',
    domain: 'genai',
    seeChapterId: 'ch-6-6',
  },
  {
    id: 'golden-dataset',
    term: 'golden dataset',
    aliases: ['eval harness', 'regression suite', 'ground truth'],
    oneLiner:
      'Curated, versioned suite of production edge cases with expected retrieval chunk IDs, tool arguments, and deterministic invariants run on every prompt or model diff.',
    intuition:
      'Unit tests for AI behavior: never promote a new prompt or embedding model on "vibes" across 3 cherry-picked examples.',
    domain: 'genai',
    seeChapterId: 'ch-6-5',
  },
  {
    id: 'llm-as-judge',
    term: 'LLM-as-Judge',
    aliases: ['pairwise rubric', 'position bias', 'Cohen kappa'],
    oneLiner:
      'Automated grading pattern pairing an explicit rubric-grounded judge model with swapped-order A/B checks and human Cohen-kappa calibration.',
    intuition:
      'Swapping Candidate A and B positions removes order bias, while comparing judge verdicts to human labels (`kappa >= 0.7`) proves the rubric holds.',
    domain: 'genai',
    seeChapterId: 'ch-6-5',
  },
  {
    id: 'structured-outputs',
    term: 'Structured Outputs',
    aliases: ['constrained decoding', 'grammar-guided', 'strict JSON schema'],
    oneLiner:
      'Finite-state token masking during LLM decoding guaranteeing emitted output conforms 100% syntactically to a target JSON Schema or Pydantic model.',
    intuition:
      'Instead of begging the model "please reply only in JSON" and writing regex retry loops, mask illegal next tokens right at logit sampling.',
    domain: 'genai',
    seeChapterId: 'ch-6-4',
  },
  {
    id: 'hnsw',
    term: 'HNSW',
    aliases: ['ef_search', 'ANN index', 'Hierarchical Navigable Small World'],
    oneLiner:
      'Multi-layer proximity graph index enabling sub-10ms approximate nearest-neighbor vector search at the cost of ~1.35x RAM overhead for link pointers.',
    intuition:
      'An express-highway-to-side-street skip list for vectors: coarse hops jump across embedding clusters before fine neighborhood steps refine top-k.',
    domain: 'genai',
    seeChapterId: 'ch-6-3',
  },
  {
    id: 'pgvector',
    term: 'pgvector',
    aliases: ['IVFFlat', 'vector index', 'cosine distance'],
    oneLiner:
      'PostgreSQL extension storing embeddings alongside relational ACID metadata so pre-filtered hybrid SQL + HNSW/BM25 queries run in one database.',
    intuition:
      'Keeping tenant ACLs, timestamps, and vector similarity inside Postgres avoids syncing a separate vector SaaS unless scale demands billions of vectors.',
    domain: 'genai',
    seeChapterId: 'ch-6-3',
  },

  // Data Privacy Laws & Privacy-by-Design (Act 1 & Act 7)
  {
    id: 'uu-pdp',
    term: 'UU PDP',
    aliases: ['Law No. 27/2022', 'Badan PDP', 'Indonesia PDP'],
    oneLiner:
      'Indonesia Personal Data Protection Law (Law No. 27/2022) mandating 6 lawful bases, 3x24h breach notices, DPIAs, and fines up to 2% of annual revenue.',
    intuition:
      'Indonesia own GDPR-grade privacy statute: treat NIK, biometrics, and payment data as regulated assets with strict 72h breach clocks and criminal penalties for misuse.',
    domain: 'gcp',
    seeChapterId: 'ch-7-7',
  },
  {
    id: 'pp-33-2026',
    term: 'PP 33/2026',
    aliases: ['PP 71/2019', 'Komdigi PDP'],
    oneLiner:
      'Implementing Government Regulation for Indonesia UU PDP promulgated Jul 16, 2026 (full effect Jan 16, 2027), detailing DPO, DPIA, cross-border safeguards, and 3x24h breach workflows alongside PP 71/2019 PSE localization.',
    intuition:
      'Turns UU PDP legal principles into concrete engineering deadlines and operational audits -- especially regional residency for Public PSE and OJK/BI fintech systems.',
    domain: 'gcp',
    seeChapterId: 'ch-7-7',
  },
  {
    id: 'my-pdpa-2024',
    term: 'Malaysia PDPA 2024',
    aliases: ['PDPA Amendment 2024', 'JPDP'],
    oneLiner:
      'Malaysia Personal Data Protection Amendment Act 2024 introducing 72h breach notices, locally resident DPOs, biometric sensitivity, direct processor liability, TIAs, and RM 1M / 3-year penalties.',
    intuition:
      'Upgrades Malaysia privacy enforcement from controller-only notices to active JPDP audits where eKYC face templates are sensitive data and cloud processors share direct statutory liability.',
    domain: 'gcp',
    seeChapterId: 'ch-7-7',
  },
  {
    id: 'gdpr',
    term: 'GDPR',
    aliases: ['EU GDPR', 'Right to Erasure', 'Art. 17'],
    oneLiner:
      'European Union General Data Protection Regulation establishing 72h breach notices, Art. 17 Right to Erasure, Art. 22 automated-decision limits, SCCs+TIA transfers, and fines up to 4% of global annual turnover.',
    intuition:
      'The architectural template behind modern SEA and global privacy laws: design storage, logging, and AI pipelines for GDPR rigor once and regional compliance becomes far easier.',
    domain: 'gcp',
    seeChapterId: 'ch-7-7',
  },
  {
    id: 'sg-pdpa',
    term: 'Singapore PDPA',
    aliases: ['PDPC', 'Transfer Limitation Obligation'],
    oneLiner:
      'Singapore Personal Data Protection Act enforced by PDPC requiring universal DPO designation, 3-calendar-day breach notices (>= 500 individuals or significant harm), comparable cross-border protection, and fines up to 10% SG turnover.',
    intuition:
      'Regional SEA hub standard centered on practical accountability: appoint a DPO from day one, minimize NRIC collection, and contractually enforce comparable protection on cross-border APIs.',
    domain: 'gcp',
    seeChapterId: 'ch-7-7',
  },
  {
    id: 'ccpa-cpra',
    term: 'CCPA/CPRA',
    aliases: ['CPPA', 'Global Privacy Control', 'Sec-GPC'],
    oneLiner:
      'California Consumer Privacy Act / Rights Act enforcing opt-out of sale or sharing, automated Global Privacy Control (Sec-GPC: 1) honoring, Sensitive Personal Information limits, and consumer deletion rights.',
    intuition:
      'Treat browser Sec-GPC headers like an automated Do Not Sell/Share toggle at your API gateway and bind analytics vendors strictly as Service Providers.',
    domain: 'gcp',
    seeChapterId: 'ch-7-7',
  },
  {
    id: 'eu-ai-act',
    term: 'EU AI Act',
    aliases: ['EU AI Office', 'high-risk AI'],
    oneLiner:
      'Risk-tiered European AI governance regulation banning unacceptable practices (up to 7% global turnover) and requiring dataset lineage, human oversight, and incident logging for high-risk AI systems.',
    intuition:
      'Brings regulated safety-engineering rigor to ML and GenAI: prove what training data entered a model, keep a human override in the loop, and block prohibited biometric profiling in CI.',
    domain: 'genai',
    seeChapterId: 'ch-7-7',
  },
  {
    id: 'crypto-shredding',
    term: 'Crypto-Shredding',
    aliases: ['per-subject DEK', 'envelope shredding'],
    oneLiner:
      'Envelope encryption pattern assigning each data subject a dedicated Data Encryption Key (DEK) so destroying that key renders historical Parquet, Iceberg, and WORM backup copies unreadable in O(1) time.',
    intuition:
      'Instead of rewriting 400 immutable Parquet files and cracking open cold backups to delete one user, lock their data with a personal key and melt the key on DSAR erasure.',
    domain: 'de',
    seeChapterId: 'ch-1-9',
  },
  {
    id: 'dsar',
    term: 'DSAR',
    aliases: ['Data Subject Access Request', 'DSAR erasure'],
    oneLiner:
      'Formal statutory request by an individual to access, export, correct, or erase their personal data across OLTP tables, lakehouse snapshots, event streams, backups, and RAG vector indexes.',
    intuition:
      'A full-stack distributed systems test of data lineage: if SQL DELETE leaves copies in Kafka, Parquet, and pgvector, the DSAR audit fails.',
    domain: 'de',
    seeChapterId: 'ch-1-9',
  },
  {
    id: 'dpia',
    term: 'DPIA',
    aliases: ['Data Protection Impact Assessment', 'Transfer Impact Assessment'],
    oneLiner:
      'Structured pre-launch privacy risk assessment required before high-risk processing (AI scoring, biometric eKYC, large-scale profiling) or cross-border transfers (TIA) under UU PDP, MY PDPA 2024, and GDPR.',
    intuition:
      'Like a security threat model for personal data: map every field, region hop, retention window, and mitigation before shipping the feature to production.',
    domain: 'systems',
    seeChapterId: 'ch-7-7',
  },
  {
    id: 'dpo',
    term: 'Data Protection Officer',
    aliases: ['Pejabat PDP', 'Privacy Officer'],
    oneLiner:
      'Independent compliance officer mandated under UU PDP (Pejabat PDP), Malaysia PDPA 2024 (locally resident JPDP-registered), Singapore PDPA (all orgs), and GDPR Art. 37 to oversee DPIAs, audits, and 72h breach filings.',
    intuition:
      'The organization statutory privacy point of contact: engineering owns breach telemetry and erasure pipelines while the DPO owns regulatory filings and independent audit sign-off.',
    domain: 'systems',
    seeChapterId: 'ch-7-7',
  },
  {
    id: 'data-residency',
    term: 'Data Residency',
    aliases: ['resourceLocations', 'data localization'],
    oneLiner:
      'Cloud infrastructure control pinning storage, compute, and KMS keys to approved geographic regions (such as asia-southeast2 Jakarta or europe-west1) via Org Policy constraints/gcp.resourceLocations.',
    intuition:
      'Enforce region boundaries in Terraform and GCP Org Policies at deploy time so no developer accidentally creates a us-central1 bucket holding regulated Indonesian or EU PII.',
    domain: 'gcp',
    seeChapterId: 'ch-1-9',
  },
];

export const GLOSSARY_BY_ID: Record<string, GlossaryEntry> = Object.fromEntries(
  GLOSSARY_REGISTRY.map((entry) => [entry.id, entry]),
);

export function getGlossaryEntry(id: string): GlossaryEntry | undefined {
  return GLOSSARY_BY_ID[id];
}

interface CompiledMatcher {
  termId: string;
  needle: string;
  needleLower: string;
  caseSensitive: boolean;
  regex: RegExp;
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const COMPILED_MATCHERS: CompiledMatcher[] = (() => {
  const candidates: { termId: string; needle: string }[] = [];
  for (const entry of GLOSSARY_REGISTRY) {
    candidates.push({ termId: entry.id, needle: entry.term });
    for (const alias of entry.aliases ?? []) {
      if (alias.trim().length >= 3) {
        candidates.push({ termId: entry.id, needle: alias });
      }
    }
  }
  candidates.sort((a, b) => b.needle.length - a.needle.length);

  return candidates.map(({ termId, needle }) => {
    const escaped = escapeRegExp(needle);
    // Short uppercase acronyms (TLS, WAL, SIGTERM, SIGKILL, INCLUDE, VACUUM, etc.) and sensitive tokens (QoS, Arc) match case-sensitively.
    const caseSensitive =
      /^[A-Z0-9-]{2,7}$/.test(needle) || needle === 'QoS' || needle === 'Arc';
    return {
      termId,
      needle,
      needleLower: needle.toLowerCase(),
      caseSensitive,
      regex: new RegExp(
        `(?<![A-Za-z0-9_./-])${escaped}(?![A-Za-z0-9_/-]|\\.[A-Za-z0-9_])`,
        caseSensitive ? 'g' : 'gi',
      ),
    };
  });
})();

const MATCHERS_BY_LOWER = (() => {
  const map = new Map<string, CompiledMatcher[]>();
  for (const matcher of COMPILED_MATCHERS) {
    const list = map.get(matcher.needleLower);
    if (list) {
      list.push(matcher);
    } else {
      map.set(matcher.needleLower, [matcher]);
    }
  }
  return map;
})();

const MASTER_PATTERN = (() => {
  const seenNeedles = new Set<string>();
  const uniqueNeedles: string[] = [];
  for (const matcher of COMPILED_MATCHERS) {
    if (!seenNeedles.has(matcher.needleLower)) {
      seenNeedles.add(matcher.needleLower);
      uniqueNeedles.push(matcher.needle);
    }
  }
  uniqueNeedles.sort((a, b) => b.length - a.length);
  const alternation = uniqueNeedles.map(escapeRegExp).join('|');
  return new RegExp(
    `(?<![A-Za-z0-9_./-])(?:${alternation})(?![A-Za-z0-9_/-]|\\.[A-Za-z0-9_])`,
    'gi',
  );
})();

function matchGlossaryTermId(slice: string): string | undefined {
  const matchers = MATCHERS_BY_LOWER.get(slice.toLowerCase());
  if (!matchers) {
    return undefined;
  }
  for (const matcher of matchers) {
    matcher.regex.lastIndex = 0;
    if (matcher.regex.test(slice)) {
      return matcher.termId;
    }
  }
  return undefined;
}

export interface TokenizeGlossaryOptions {
  seenTermIds?: Set<string>;
  maxMentionsPerTerm?: number;
}

export function tokenizeWithGlossary(
  input: string,
  options: TokenizeGlossaryOptions = {},
): GlossaryInlineToken[] {
  const baseTokens = tokenizeInlineMarkdown(input);
  if (baseTokens.length === 0) {
    return [];
  }

  const seen = options.seenTermIds ?? new Set<string>();
  const preSeen = new Set<string>(seen);
  const maxMentions = options.maxMentionsPerTerm ?? 1;
  const localCounts = new Map<string, number>();
  const result: GlossaryInlineToken[] = [];

  for (const tok of baseTokens) {
    if (tok.kind !== 'text') {
      result.push(tok);
      continue;
    }

    const text = tok.value;
    MASTER_PATTERN.lastIndex = 0;
    let cursor = 0;
    let match: RegExpExecArray | null;

    while ((match = MASTER_PATTERN.exec(text)) !== null) {
      const matchedStr = match[0];
      const termId = matchGlossaryTermId(matchedStr);
      if (!termId) {
        continue;
      }

      const prevCount =
        (preSeen.has(termId) ? 1 : 0) + (localCounts.get(termId) ?? 0);
      if (prevCount >= maxMentions) {
        continue;
      }

      if (match.index > cursor) {
        result.push({ kind: 'text', value: text.slice(cursor, match.index) });
      }
      result.push({ kind: 'glossary', value: matchedStr, termId });
      seen.add(termId);
      localCounts.set(termId, (localCounts.get(termId) ?? 0) + 1);
      cursor = match.index + matchedStr.length;
    }

    if (cursor < text.length) {
      result.push({ kind: 'text', value: text.slice(cursor) });
    }
  }

  return result;
}

export function detectChapterGlossaryIds(
  texts: readonly string[],
  limit = 6,
): string[] {
  const scores = new Map<string, number>();

  for (const raw of texts) {
    const tokens = tokenizeInlineMarkdown(raw);
    for (const tok of tokens) {
      if (tok.kind !== 'text' && tok.kind !== 'strong') {
        continue;
      }
      MASTER_PATTERN.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = MASTER_PATTERN.exec(tok.value)) !== null) {
        const termId = matchGlossaryTermId(match[0]);
        if (termId) {
          scores.set(termId, (scores.get(termId) ?? 0) + 1);
        }
      }
    }
  }

  return Array.from(scores.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, Math.max(0, limit))
    .map(([id]) => id);
}
