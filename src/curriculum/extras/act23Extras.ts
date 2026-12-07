import type { ExtraContentPack } from '../types';

export const ACT_23_EXTRAS: ExtraContentPack = {
  flashcards: [
    {
      id: 'fc-git-07',
      tag: 'git',
      prompt: 'Why prefer `git fetch origin` + `git rebase origin/main` over blind `git pull` on active feature branches?',
      hint: 'Compare inspecting upstream diffs first and keeping linear PR history vs automatic merge commits.',
      answer:
        '`git fetch` updates remote-tracking refs (`origin/main`) without touching your working branch so you can inspect incoming changes first. `git rebase origin/main` replays your feature commits cleanly on top of the latest `main` without polluting history with noisy merge commits.',
      pitfall:
        'Running `git pull` with default merge mode creates tangled "Merge branch main into feat/..." commits, or blindly rebases commits already shared with teammates.',
    },
    {
      id: 'fc-git-08',
      tag: 'git',
      prompt: 'How do you resolve a 3-way conflict (`<<<<<<< HEAD` / `=======` / `>>>>>>>`) safely without dropping a teammate change?',
      hint: 'Check what `HEAD` vs the incoming commit means during a rebase vs a merge.',
      answer:
        'Read both hunks and understand both intents, synthesize a combined implementation that preserves your teammate fix AND your new behavior, remove all conflict markers, run tests, then `git add <file>` and `git rebase --continue` (or `git commit` for merge).',
      pitfall:
        'Running `git checkout --ours` or `--theirs` blindly during rebase silently discards valid upstream schema or safety checks.',
    },
    {
      id: 'fc-git-09',
      tag: 'git',
      prompt: 'After rebasing your own PR branch, why use `git push --force-with-lease` instead of `--force`?',
      hint: 'What happens if a teammate pushed a commit or review fix to that remote branch while you were rebasing?',
      answer:
        '`--force-with-lease` verifies the remote branch tip still matches your local `origin/<branch>` tracking ref before overwriting history; if anyone pushed unseen commits, the push is safely rejected.',
      pitfall:
        'Plain `git push --force` blindly clobbers remote commits you never fetched, erasing teammate work.',
    },
    {
      id: 'fc-gcp-05',
      tag: 'gcp',
      prompt: 'What causes duplicate redelivery loops and failed Dead-Letter Topic routing in GCP Pub/Sub?',
      hint: 'Think `ackDeadlineSeconds` vs batch duration and service-agent IAM permissions.',
      answer:
        'If subscriber processing exceeds `ackDeadlineSeconds` without extending lease deadlines (`modifyAckDeadline`), Pub/Sub redelivers the same message repeatedly. For Dead-Letter Topics to work, the Pub/Sub service agent needs `roles/pubsub.publisher` on the DLT and `roles/pubsub.subscriber` on the source subscription.',
      pitfall:
        'Configuring a Dead-Letter Topic in Terraform/gcloud without granting the Pub/Sub service account IAM permissions silently drops dead-letter forwarding.',
    },
    {
      id: 'fc-gcp-06',
      tag: 'gcp',
      prompt: 'When does enabling GCP Dataflow Streaming Engine cut cost and stabilize latency vs legacy worker shuffle?',
      hint: 'Where do shuffle state and window timers live in Streaming Engine?',
      answer:
        'Streaming Engine offloads window state, shuffle, and timers out of VM worker local disks onto managed Google backend storage, allowing smaller workers (`n2-standard-2` instead of `n2-standard-8` + huge PDs) and faster horizontal autoscaling.',
      pitfall:
        'Leaving a test streaming Dataflow job running overnight without draining (`--max_num_workers=2` and immediate `drain`/`cancel`) burns $300 trial credits continuously.',
    },
    {
      id: 'fc-gcp-07',
      tag: 'gcp',
      prompt: 'Why choose GCP Dataproc Serverless or ephemeral Dataproc on GCS over a long-running Hadoop/HDFS cluster?',
      hint: 'Storage-compute separation and idle cluster billing.',
      answer:
        'Storing Parquet/Iceberg data in GCS lets Dataproc Serverless batches or ephemeral clusters (`--max-idle=10m`) spin up per job and terminate immediately after completion, eliminating 24/7 idle master/worker VM charges and HDFS disk maintenance.',
      pitfall:
        'Treating Dataproc like on-prem Hadoop by writing intermediate tables to local HDFS instead of `gs://` loses data on cluster deletion and wastes idle VM hours.',
    },
    {
      id: 'fc-theory-10',
      tag: 'theory',
      prompt: 'Why are wall clocks (NTP) unsafe for ordering distributed events, and what do monotonic and Lamport clocks solve?',
      hint: 'NTP backward steps vs monotonic uptime vs causal happened-before counters.',
      answer:
        'NTP wall clocks (`CLOCK_REALTIME`) can jump backward or skew across hosts, breaking duration math and naive "last-write-wins" timestamps. Monotonic clocks (`CLOCK_MONOTONIC`) guarantee forward-only elapsed intervals on one host, while Lamport logical clocks (`C = max(C_local, C_msg) + 1`) capture causal happened-before order across nodes.',
      pitfall:
        'Computing TTLs or timeout elapsed durations with `time.time()` / `System.currentTimeMillis()` instead of `time.monotonic()` / `System.nanoTime()`.',
    },
    {
      id: 'fc-theory-11',
      tag: 'theory',
      prompt: 'How do Raft term numbers and majority quorums prevent split-brain writes during a network partition?',
      hint: 'Can two disjoint partitions both hold >= floor(N/2) + 1 votes?',
      answer:
        'Every Raft election increments a monotonic term and requires votes from a majority quorum (`floor(N/2) + 1`). Because any two majorities overlap by at least one node, at most one partition can elect a leader or commit log entries; the isolated minority stalls safely and steps down upon seeing a higher term.',
      pitfall:
        'Allowing reads from an isolated stale leader without ReadIndex/lease confirmation returns stale committed data (split-brain stale reads).',
    },
    {
      id: 'fc-theory-12',
      tag: 'theory',
      prompt: 'Distinguish Linearizability from Eventual Consistency in the context of PACELC.',
      hint: 'Single-object real-time recency vs normal-operation latency (`EL` vs `EC`).',
      answer:
        'Linearizability (`PC/EC` systems like Spanner or Raft quorums) guarantees every read sees the latest completed write in real-time order at the cost of cross-replica coordination latency even when healthy (`EC`). Eventual consistency (`PA/EL` systems like Cassandra/Dynamo defaults) serves local replicas fast (`EL`) and converges asynchronously after partitions.',
      pitfall:
        'Assuming `AP` / `PA/EL` stores provide read-your-own-writes across replicas without quorum reads (`W + R > N`) or session pinning.',
    },
    {
      id: 'fc-theory-13',
      tag: 'theory',
      prompt: 'Why does consistent hashing with virtual nodes beat `hash(key) % S` when scaling from S to S+1 shards?',
      hint: 'Compare fraction of keys relocated: `1/(S+1)` vs `S/(S+1)`.',
      answer:
        'Naive `hash(key) % S` remaps roughly `S/(S+1)` (~80-95%) of all keys whenever `S` changes, triggering massive cache misses and data storms. Consistent hashing with virtual nodes maps keys and nodes onto a ring so adding one shard moves only `~1/(S+1)` of keys and smooths uneven key distribution.',
      pitfall:
        'Using consistent hashing with too few virtual nodes per physical shard creates hot spots; choosing a poor shard key (like low-cardinality tenant_id) still skews one shard.',
    },
    {
      id: 'fc-theory-14',
      tag: 'theory',
      prompt: 'Contrast logical `pg_dump` backups vs physical basebackup + continuous WAL archiving (PITR) for RPO and RTO.',
      hint: 'Snapshot interval vs per-transaction WAL stream and restore replay time.',
      answer:
        '`pg_dump` is a point-in-time SQL export whose RPO equals the full backup interval (e.g., 24h data loss) and whose RTO grows slowly with index rebuilds. Physical basebackup plus continuous WAL archiving achieves near-zero RPO (seconds) and supports Point-In-Time Recovery (PITR) to any exact timestamp before an accidental `DROP TABLE`.',
      pitfall:
        'Assuming a backup works without regularly testing restore + WAL replay to measure actual RTO.',
    },
    {
      id: 'fc-rust-10',
      tag: 'rust',
      prompt: 'Why are Polars, DataFusion, `pydantic-core`, and HuggingFace `tokenizers` built in Rust rather than pure Python or Go?',
      hint: 'Think GIL, memory layout, SIMD vectorization, and deterministic drop without GC stop-the-world.',
      answer:
        'Rust avoids CPython GIL limits and per-`PyObject` heap bloat, operates directly on contiguous cache-friendly Arrow buffers with LLVM SIMD auto-vectorization, and enforces memory safety via ownership/borrowing with deterministic `Drop` and zero garbage-collector tail-latency pauses.',
      pitfall:
        'Calling back into Python row-by-row from a Rust extension re-acquires the GIL on every element and destroys vectorized speedup.',
    },
    {
      id: 'fc-rust-11',
      tag: 'rust',
      prompt: 'How do PyO3 extensions maximize throughput for Python data/ML callers without blocking other Python threads?',
      hint: 'Combine `py.detach` (PyO3 0.26+; legacy `allow_threads`) with Apache Arrow C Data Interface.',
      answer:
        'Extract Rust/Arrow slices first, detach from the GIL inside `py.detach(|| ...)` (called `py.allow_threads(|| ...)` prior to PyO3 0.26) so other Python threads run freely while Rust executes multi-threaded Rayon/Tokio work, and pass tabular data via the zero-copy Arrow C Data Interface instead of copying Python lists.',
      pitfall:
        'Holding the GIL during heavy CPU/IO work inside a Rust PyO3 `#[pyfunction]` freezes the entire FastAPI/Python async event loop.',
    },
    {
      id: 'fc-go-10',
      tag: 'go',
      prompt: 'Why do infrastructure control planes (Kubernetes, Docker, Prometheus, Terraform) overwhelmingly favor Go?',
      hint: 'Think static deployment, compile speed, concurrency primitives, and bounded GC latency.',
      answer:
        'Go compiles in seconds to a single static binary with minimal container footprint, offers cheap CSP-style goroutines + `context` cancellation for thousands of network control loops, and keeps garbage collection pauses sub-millisecond with simple explicit error control flow.',
      pitfall:
        'Using Go for zero-copy multi-GB columnar SIMD kernels without pooling buffers (`sync.Pool`), where GC scan pressure can still hurt tail latency compared to Rust.',
    },
    {
      id: 'fc-go-11',
      tag: 'go',
      prompt: 'Why is `errgroup.WithContext` preferred over raw `sync.WaitGroup` for parallel Go fan-out calls?',
      hint: 'Automatic first-error capture and sibling cancellation.',
      answer:
        '`errgroup.WithContext(ctx)` binds a derived `gctx` to the worker group: the first non-nil error returned by any goroutine cancels `gctx` immediately so remaining in-flight workers abort via `<-gctx.Done()`, and `g.Wait()` returns that first error cleanly.',
      pitfall:
        'Ignoring the derived `gctx` inside worker `select` blocks or forgetting `g.SetLimit(n)` when fanning out over thousands of items.',
    },
    {
      id: 'fc-de-21',
      tag: 'de',
      prompt: 'In DuckDB `ASOF LEFT JOIN`, why must feature TTL staleness checks NOT go in the `WHERE` clause?',
      hint: 'Filtering nullable right-hand columns in `WHERE` turns `LEFT JOIN` into `INNER JOIN`.',
      answer:
        'Putting `WHERE f.feature_ts >= e.event_ts - INTERVAL \'24 hours\'` drops unmatched cold-start rows (and even adding `OR f.feature_ts IS NULL` still drops returning users whose latest feature is stale `>24h`). Enforce TTL inside `SELECT CASE WHEN e.event_ts - f.feature_ts <= INTERVAL \'24 hours\' THEN f.val END` so every left event row is preserved.',
      pitfall:
        'Silently training churn/fraud models without cold-start users because the TTL `WHERE` clause pruned every user lacking prior feature history.',
    },
    {
      id: 'fc-de-22',
      tag: 'de',
      prompt: 'How do you monitor and bound Postgres logical replication slots used by Debezium CDC?',
      hint: 'Inspect `pg_replication_slots`, LSN lag, and `max_slot_wal_keep_size`.',
      answer:
        'Query `SELECT slot_name, active, pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) FROM pg_replication_slots` for inactive slots (`active = false`) pinning WAL, and configure `max_slot_wal_keep_size` so dead slots invalidate before filling primary disk 100%.',
      pitfall:
        'Decommissioning a staging Debezium connector without running `pg_drop_replication_slot(...)`, leaving WAL segments pinned until Postgres crashes.',
    },
    {
      id: 'fc-de-26',
      tag: 'de',
      prompt: 'Which three PostgreSQL DDL practices keep schema migrations zero-downtime under heavy OLTP traffic?',
      hint: 'Bound lock waits, avoid blocking table rewrites on indexes, and validate constraints in two phases.',
      answer:
        '1) Always `SET lock_timeout = \'2s\'` before DDL so waiting `ACCESS EXCLUSIVE` locks abort instead of piling behind long reads. 2) Build indexes with `CREATE INDEX CONCURRENTLY` (no write lock). 3) Add constraints with `NOT VALID` first, then run `ALTER TABLE ... VALIDATE CONSTRAINT` (`SHARE UPDATE EXCLUSIVE`, non-blocking for reads/writes).',
      pitfall:
        'Running plain `ALTER TABLE ... ADD CONSTRAINT CHECK (...)` or `CREATE INDEX` without `lock_timeout`; even a brief waiting DDL blocks EVERY queued `SELECT`/`INSERT` behind an active analytics query.',
    },
    {
      id: 'fc-de-27',
      tag: 'de',
      prompt: 'Compare PgBouncer `transaction` vs `session` pooling, and name the main client trap in `transaction` mode.',
      hint: 'When connections return to the pool and what happens to session-level `SET` or prepared statements.',
      answer:
        'In `session` mode, a server backend stays pinned until the client disconnects (offering little multiplexing). In `transaction` mode, PgBouncer returns the Postgres backend immediately after `COMMIT`/`ROLLBACK`, multiplexing thousands of app connections onto ~25 backend sockets. Avoid session-wide `SET`, `LISTEN`, temp tables, or unconfigured named prepared statements.',
      pitfall:
        'Enabling `pool_mode = transaction` while psycopg/SQLAlchemy leaves client prepared statements enabled without PgBouncer >= 1.21 `max_prepared_statements`, causing `prepared statement "..." does not exist` errors.',
    },
  ],
  drills: [
    {
      id: 'git-rebase-conflict-drop',
      track: 'git',
      severity: 'critical',
      title: 'G3: Blind `git checkout --ours` During Rebase Silently Wipes Your Feature Edits',
      symptom:
        'Developer runs `git pull --rebase origin main` after a teammate merged a `schema_version` partition-key fix, hits a conflict in `src/schema.py`, assumes `--ours` keeps their branch, runs `git checkout --ours src/schema.py`, and pushes--silently wiping their own `feat/aggregator-metrics` schema changes (while blind `--theirs` would have erased the teammate\'s guard).',
      artifactTitle: 'terminal_rebase_log.txt',
      artifactCode: `$ git pull --rebase origin main
CONFLICT (content): Merge conflict in src/schema.py
# Developer guesses: "I want MY changes, so keep --ours!"
$ git checkout --ours src/schema.py
$ git add src/schema.py && git rebase --continue
$ git push --force-with-lease origin feat/aggregator-metrics`,
      question:
        'Why did `git checkout --ours` wipe out your feature branch changes, and what went wrong conceptually during `git rebase`?',
      options: [
        {
          id: 'a',
          label: 'Passing `--force-with-lease` re-applies stale remote ref blobs whenever a rebase resolves file conflicts.',
          explanation:
            '`--force-with-lease` safely guards against unseen remote pushes; the deleted code was dropped earlier during `--ours` conflict resolution.',
        },
        {
          id: 'b',
          label: 'Git rebase cannot perform 3-way line merges on Python files unless `rerere.enabled` is configured.',
          explanation:
            'Git handles 3-way conflict merges identically for all text files; `rerere` merely caches repeated conflict resolutions.',
        },
        {
          id: 'c',
          label: 'During rebase, `--ours` is upstream `main` and `--theirs` is your commit, so blind flags drop code.',
          explanation:
            'Rebase flips `--ours` and `--theirs` relative to merge, and picking either flag wholesale discards the other author\'s changes instead of merging both.',
        },
        {
          id: 'd',
          label: 'Running `git pull --rebase` discards local index state before writing conflict markers to `src/schema.py`.',
          explanation:
            'Conflict markers accurately record both sides (`HEAD` and the replayed commit); blindly choosing `--ours` threw one side away.',
        },
      ],
      correctOptionId: 'c',
      diagnosticKeywords: ['ours', 'theirs', 'rebase', 'conflict', '3-way'],
      rootCause:
        'Resolving a 3-way rebase conflict with a wholesale `--ours`/`--theirs` flag instead of manually combining both upstream (`origin/main`) and feature-branch changes.',
      preventionRule:
        'Always open conflicted files (`<<<<<<< HEAD` / `=======` / `>>>>>>>`), reconcile both authors intents, inspect `git diff origin/main...HEAD`, and run unit tests before `git rebase --continue`.',
    },
    {
      id: 'gcp-pubsub-ack-deadline',
      track: 'gcp',
      severity: 'critical',
      title: 'GCP Pub/Sub Duplicate Redelivery Storm & Silent Dead-Letter Drop',
      symptom:
        'Pull subscriber takes ~45s to enrich a 200-row micro-batch; duplicate deliveries spike 5x in billing metrics while malformed poison messages never land in `events-dlq`.',
      artifactTitle: 'pubsub_sub_config.tf + worker.py',
      artifactCode: `resource "google_pubsub_subscription" "orders_sub" {
  name                 = "orders-enricher-sub"
  topic                = google_pubsub_topic.orders.id
  ack_deadline_seconds = 10
  dead_letter_policy {
    dead_letter_topic     = google_pubsub_topic.orders_dlq.id
    max_delivery_attempts = 5
  }
  # Missing IAM binding for service-<PROJECT_NUM>@gcp-sa-pubsub.iam.gserviceaccount.com!
}
# worker.py pulls batch, sleeps/enriches 45s without modify_ack_deadline, then acks.`,
      question: 'Which pair of failures explains BOTH the 5x duplicate storm and empty DLT?',
      options: [
        {
          id: 'a',
          label: 'Pub/Sub Pull batches cap payloads at 10 KB when dead-letter policies are enabled on a subscription.',
          explanation:
            'Pub/Sub supports up to 10 MB per message regardless of dead-letter policy configuration.',
        },
        {
          id: 'b',
          label: 'Setting `max_delivery_attempts = 5` prevents workers from acking valid batches that exceed 10 seconds.',
          explanation:
            '`max_delivery_attempts` only triggers forwarding to the DLT after repeated failed deliveries; lease expiry caused redeliveries.',
        },
        {
          id: 'c',
          label: 'Cloud Pub/Sub requires a Dataflow pipeline to copy nacked messages into a Dead-Letter Topic.',
          explanation:
            'Managed Pub/Sub natively forwards expired/nacked messages directly to the configured Dead-Letter Topic once IAM bindings are granted.',
        },
        {
          id: 'd',
          label: '45s work exceeds `ack_deadline_seconds=10`, and the Pub/Sub service agent lacks DLT IAM permissions.',
          explanation:
            'At t=10s Pub/Sub assumes worker failure and redelivers; meanwhile missing publisher/subscriber IAM roles on the service agent silently drop DLT routing.',
        },
      ],
      correctOptionId: 'd',
      diagnosticKeywords: ['ack', 'deadline', 'lease', 'dead-letter', 'iam'],
      rootCause:
        'Batch processing outlived the 10-second ack deadline without lease renewal (`modify_ack_deadline`), and the GCP-managed Pub/Sub service agent lacked IAM permissions on the DLT/subscription.',
      preventionRule:
        'Bound batch sizes so processing < `ack_deadline_seconds` (or use streaming pull automatic lease management) AND grant the Pub/Sub service agent `roles/pubsub.publisher` on the DLT plus `roles/pubsub.subscriber` on the source subscription.',
    },
    {
      id: 'de-replica-lag-read-own-writes',
      track: 'de',
      severity: 'important',
      title: 'Async Read-Replica Lag Causes Duplicate Checkout After Successful Primary Commit',
      symptom:
        'User clicks "Confirm Plan", API commits `status = PAID` on Postgres Primary, redirects immediately to `/status`, which queries an async read replica lagging 850ms behind WAL replay--showing `PENDING` and letting the user double-submit.',
      artifactTitle: 'checkout_service.py',
      artifactCode: `def confirm_plan(user_id: str, plan_id: str) -> dict:
    primary_db.execute(
        "UPDATE subscriptions SET status = 'PAID' WHERE user_id = %s",
        (user_id,),
    )
    primary_db.commit()
    return {"ok": True}

def get_plan_status(user_id: str) -> dict:
    # Always routes reads to async read-replica pool!
    row = read_replica_db.fetchone(
        "SELECT status FROM subscriptions WHERE user_id = %s",
        (user_id,),
    )
    return {"status": row["status"]}`,
      question: 'Why did `/status` read `PENDING` right after `primary_db.commit()` succeeded?',
      options: [
        {
          id: 'a',
          label: 'Async WAL lag (850ms) meant the replica had not yet replayed the commit, breaking read-your-own-writes.',
          explanation:
            'Async read replicas scale read throughput by replaying WAL slightly behind primary; routing immediate post-write checks there reads stale `PENDING` rows.',
        },
        {
          id: 'b',
          label: 'PostgreSQL flushes `COMMIT` durability logs lazily on 1-second checkpoints before updating primary pages.',
          explanation:
            'Once `primary_db.commit()` returns, WAL is already fsynced and immediately visible to new snapshots on the primary.',
        },
        {
          id: 'c',
          label: 'Read replicas bypass MVCC row versioning for indexed `WHERE` queries until `ANALYZE` runs.',
          explanation:
            'Replicas enforce full MVCC transaction visibility consistent with their latest replayed WAL LSN regardless of `ANALYZE`.',
        },
        {
          id: 'd',
          label: 'Parameterized `UPDATE` statements require `REPEATABLE READ` isolation to become visible cross-pool.',
          explanation:
            'Default `READ COMMITTED` sees committed changes right away on the primary; cross-node replication lag caused the stale read.',
        },
      ],
      correctOptionId: 'a',
      diagnosticKeywords: ['replica', 'lag', 'wal', 'read-your-own-writes', 'primary'],
      rootCause:
        'Unconditional read-replica routing violated Read-Your-Own-Writes consistency while the async replica lagged 850ms behind the primary WAL.',
      preventionRule:
        'Route critical post-write reads (or any request carrying a recent write cookie / session LSN token) to the primary (or wait until `pg_last_wal_replay_lsn() >= write_lsn`), AND guard mutations with an idempotency key.',
    },
    {
      id: 'de-cassandra-unbound-partition',
      track: 'de',
      severity: 'critical',
      title: 'Unbounded Hot Partition Key Causes SSTable Compaction Storms & Node OOM',
      symptom:
        'An event-ledger cluster handles 10,000 small merchants cleanly, then one mega-merchant hits 200M events--pushing a single partition past 18 GB, triggering tombstone/compaction GC pauses and read timeouts.',
      artifactTitle: 'ledger_schema.cql',
      artifactCode: `CREATE TABLE merchant_events (
    merchant_id text,
    event_ts    timestamp,
    event_id    uuid,
    payload     text,
    PRIMARY KEY ((merchant_id), event_ts, event_id)
) WITH CLUSTERING ORDER BY (event_ts DESC);`,
      question: 'Why did `PRIMARY KEY ((merchant_id), event_ts, event_id)` melt down for one large merchant?',
      options: [
        {
          id: 'a',
          label: '`CLUSTERING ORDER BY (event_ts DESC)` forces sequential cluster-wide table scans across every replica.',
          explanation:
            'Clustering order simply reverses SSTable sort order inside each partition without scanning other partitions.',
        },
        {
          id: 'b',
          label: 'Keying solely by `merchant_id` pins 200M rows onto one replica set, creating an 18 GB hot partition.',
          explanation:
            'Consistent hashing assigns each partition key token to a single replica set; large tenants need a composite time-bucket or salt in the partition key.',
        },
        {
          id: 'c',
          label: 'Including `uuid` in clustering keys forces Cassandra to decompress all payloads during read lookups.',
          explanation:
            'Adding `event_id` as a clustering tie-breaker is standard practice to guarantee uniqueness when timestamps collide.',
        },
        {
          id: 'd',
          label: 'Adding nodes shrinks partitions automatically only after `nodetool repair` splits large SSTable keys.',
          explanation:
            'Adding nodes rebalances distinct partition tokens, never splitting an undivided single partition key onto multiple shards.',
        },
      ],
      correctOptionId: 'b',
      diagnosticKeywords: ['partition', 'unbounded', 'hot', 'bucket', 'compaction'],
      rootCause:
        'Unbounded partition key (`merchant_id` without a time bucket or shard salt) concentrated 100% of one mega-merchant writes and multi-GB history onto one partition token.',
      preventionRule:
        'Keep partitions bounded (< 100 MB target) by incorporating a deterministic time bucket and/or shard salt into the partition key: `PRIMARY KEY ((merchant_id, yyyymm_bucket, shard_id), event_ts, event_id)`.',
    },
    {
      id: 'de-debezium-wal-disk-full',
      track: 'de',
      severity: 'critical',
      title: 'D5: Inactive Postgres Replication Slot Pins WAL Until Primary Disk Hits 100%',
      symptom:
        'A staging Debezium connector stopped running two weeks ago; tonight the primary Postgres database crashes with `PANIC: could not write to file "pg_wal/...": No space left on device`.',
      artifactTitle: 'pg_stat_activity_wal_audit.sql',
      artifactCode: `SELECT slot_name, plugin, active,
       pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)) AS retained_wal
FROM pg_replication_slots;

--   slot_name          | plugin   | active | retained_wal
-- ---------------------+----------+--------+--------------
--  debezium_orders_stg | pgoutput | f      | 142 GB       <-- NEVER DROPPED!
--  debezium_prod       | pgoutput | t      | 48 MB

$ df -h /var/lib/postgresql/data
Filesystem      Size  Used Avail Use% Mounted on
/dev/nvme0n1p1  160G  160G    0B 100% /var/lib/postgresql/data

# /var/log/postgresql/postgresql.log:
PANIC:  could not write to file "pg_wal/xlogtemp.4412": No space left on device`,
      question:
        'Why did PostgreSQL retain 142 GB of `pg_wal` segments and exhaust the primary volume?',
      options: [
        {
          id: 'a',
          label: 'PostgreSQL autovacuum stops recycling old `pg_wal` segments whenever `pgoutput` publications exist.',
          explanation:
            'Publications themselves do not retain WAL; an unconsumed replication slot (`active = f`) forces WAL retention.',
        },
        {
          id: 'b',
          label: 'Inactive slot `debezium_orders_stg` pinned `restart_lsn`, blocking WAL cleanup until disk hit 100%.',
          explanation:
            'Postgres refuses to recycle WAL segments newer than any slot\'s `restart_lsn`; orphaned inactive slots hold WAL indefinitely unless bounded or dropped.',
        },
        {
          id: 'c',
          label: 'Long-running `SELECT` queries on `debezium_prod` prevented checkpoints from flushing dirty shared buffers.',
          explanation:
            'The active prod slot retained only 48 MB; inactive `debezium_orders_stg` (`active = f`) held 142 GB of unconsumed WAL.',
        },
        {
          id: 'd',
          label: 'The `pg_wal_lsn_diff` monitor view locks WAL segments in memory during periodic health check queries.',
          explanation:
            '`pg_wal_lsn_diff` is a read-only arithmetic helper on two LSN values and never retains WAL segments.',
        },
      ],
      correctOptionId: 'b',
      diagnosticKeywords: ['replication slot', 'wal', 'inactive', 'disk', 'debezium'],
      rootCause:
        'An abandoned logical replication slot (`debezium_orders_stg`, `active = f`) pinned `restart_lsn` two weeks back, preventing PostgreSQL from recycling 142 GB of `pg_wal` files.',
      preventionRule:
        'Alert on `active = false` or high `pg_wal_lsn_diff` in `pg_replication_slots`, drop unused slots with `SELECT pg_drop_replication_slot(\'...\')`, and set `max_slot_wal_keep_size` as a hard circuit breaker.',
    },
    {
      id: 'mlops-asof-where-ttl-drop',
      track: 'mlops',
      severity: 'important',
      title: 'M3: DuckDB `ASOF LEFT JOIN` TTL Check in `WHERE` Silently Drops Cold-Start Users',
      symptom:
        'Offline training set suddenly drops 38% of new/first-time user accounts, causing production fraud false positives on new signups while offline metrics look clean.',
      artifactTitle: 'build_pit_features.sql',
      artifactCode: `-- Intended: Left-join latest user velocity feature within 24h TTL,
-- preserving cold-start users as NULL so the model learns cold-start priors.
SELECT
    e.tx_id,
    e.user_id,
    e.event_ts,
    f.tx_count_24h,
    e.is_fraud
FROM tx_events AS e
ASOF LEFT JOIN user_features AS f
  ON e.user_id = f.user_id
 AND e.event_ts >= f.feature_ts
WHERE f.feature_ts >= e.event_ts - INTERVAL '24 hours';

-- Validation count audit:
-- tx_events rows:       500,000
-- joined training rows: 310,000  (190,000 cold-start rows vanished!)`,
      question:
        'Why did 190,000 cold-start users vanish despite using `ASOF LEFT JOIN`?',
      options: [
        {
          id: 'a',
          label: 'DuckDB `ASOF LEFT JOIN` defaults to `INNER JOIN` semantics unless `f.user_id IS NULL` appears in `ON`.',
          explanation:
            '`ASOF LEFT JOIN` preserves unmatched left rows with `NULL` right columns; the `WHERE` predicate filtered them out afterwards.',
        },
        {
          id: 'b',
          label: 'The `e.event_ts >= f.feature_ts` inequality forces DuckDB to drop rows lacking an exact timestamp match.',
          explanation:
            'Inequality matching on `event_ts >= feature_ts` is standard `ASOF` nearest-prior-match syntax and keeps unmatched left rows.',
        },
        {
          id: 'c',
          label: 'Filtering `f.feature_ts` in `WHERE` rejects `NULL` unmatched rows, turning `LEFT JOIN` into `INNER JOIN`.',
          explanation:
            'Since `NULL >= timestamp` evaluates to `UNKNOWN`, putting the 24h TTL filter in `WHERE` silently dropped every cold-start user.',
        },
        {
          id: 'd',
          label: 'Subtracting `INTERVAL \'24 hours\'` from `event_ts` overflows DuckDB nanosecond timestamps on old users.',
          explanation:
            'Timestamp interval arithmetic executes accurately; the `WHERE` filter simply excluded all rows where `f.feature_ts` was `NULL`.',
        },
      ],
      correctOptionId: 'c',
      diagnosticKeywords: ['asof', 'left join', 'where', 'ttl', 'cold-start'],
      rootCause:
        'Applying a feature TTL filter on right-table column `f.feature_ts` inside `WHERE` eliminated all unmatched `NULL` cold-start rows, degenerating `ASOF LEFT JOIN` into an inner join.',
      preventionRule:
        'Enforce feature TTLs strictly via `SELECT CASE WHEN e.event_ts - f.feature_ts <= INTERVAL \'24 hours\' THEN f.val END` (never in `WHERE`, which drops stale-TTL returning users even with `OR f.feature_ts IS NULL`), and assert `COUNT(*) == COUNT(tx_events)` in CI.',
    },
    {
      id: 'de-pg-migration-access-exclusive-lock',
      track: 'de',
      severity: 'critical',
      title: 'D7: Blocking DDL Lock Queue Freezes OLTP Postgres Behind One Slow Analytics SELECT',
      symptom:
        'A routine deployment runs `ALTER TABLE orders ADD CONSTRAINT chk_pos CHECK (amount_cents > 0);` and within 12 seconds all checkout API pods time out with `PgBouncer pooler connection timeout` while CPU sits at 8%.',
      artifactTitle: 'migrations/019_add_check.sql + pg_stat_activity.txt',
      artifactCode: `-- Migration executed during deploy WITHOUT lock_timeout or NOT VALID:
ALTER TABLE orders ADD CONSTRAINT chk_pos CHECK (amount_cents > 0);

-- pg_stat_activity snapshot at outage t+10s:
-- pid 4102 | active (4m12s) | SELECT SUM(amount_cents) FROM orders ...  [holds ACCESS SHARE]
-- pid 4889 | waiting        | ALTER TABLE orders ADD CONSTRAINT ...    [requests ACCESS EXCLUSIVE]
-- pid 4901..5120 | waiting  | INSERT INTO orders ... / SELECT ...      [blocked behind pid 4889!]`,
      question:
        'Why did one background `SELECT` and one `ALTER TABLE` stall all 220 OLTP checkout connections?',
      options: [
        {
          id: 'a',
          label: 'Running CREATE INDEX without CONCURRENTLY drops active PgBouncer transaction pool sockets across clients.',
          explanation:
            'PgBouncer sockets remain open; queries block inside PostgreSQL lock queues until the app pool times out.',
        },
        {
          id: 'b',
          label: 'PostgreSQL CHECK constraints force synchronous WAL replay pauses on async replicas before primary locks.',
          explanation:
            'Primary DDL locking is local to primary lock queues; the outage occurred because `ACCESS EXCLUSIVE` blocked primary queries.',
        },
        {
          id: 'c',
          label: 'PgBouncer transaction pooling forbids ALTER TABLE DDL unless every backend uses prepared statements.',
          explanation:
            'Migration runners normally connect directly or via session mode, and prepared statements are unrelated to DDL lock queues.',
        },
        {
          id: 'd',
          label: 'Waiting ACCESS EXCLUSIVE DDL queued behind a long SELECT, blocking all subsequent OLTP traffic.',
          explanation:
            'PostgreSQL lock queues respect FIFO ordering: while `ALTER TABLE` waits for `ACCESS EXCLUSIVE` behind pid 4102, every later `SELECT`/`INSERT` queues behind `ALTER TABLE`.',
        },
      ],
      correctOptionId: 'd',
      diagnosticKeywords: ['lock_timeout', 'access exclusive', 'concurrently', 'not valid', 'expand-contract'],
      rootCause:
        'Unbounded `ALTER TABLE ADD CONSTRAINT` requested `ACCESS EXCLUSIVE` without `SET lock_timeout` or `NOT VALID`, queuing behind an active reporting `SELECT` and stalling every subsequent OLTP query in the lock queue.',
      preventionRule:
        'Always `SET lock_timeout = \'2s\'` with retry backoff before DDL, use Expand-Contract across rolling app deploys, add constraints in two steps (`NOT VALID` then `VALIDATE CONSTRAINT`), build indexes with `CREATE INDEX CONCURRENTLY`, and isolate analytics from OLTP.',
    },
  ],
};
