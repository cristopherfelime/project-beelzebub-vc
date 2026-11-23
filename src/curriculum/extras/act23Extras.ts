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
      hint: 'Combine `py.allow_threads` with Apache Arrow C Data Interface.',
      answer:
        'Extract Rust/Arrow slices first, drop/detach from `Python<\'py>` inside `py.allow_threads(|| ...)` so other Python threads run freely while Rust executes multi-threaded Rayon/Tokio work, and pass tabular data via the zero-copy Arrow C Data Interface instead of copying Python lists.',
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
  ],
  drills: [
    {
      id: 'git-rebase-conflict-drop',
      track: 'git',
      severity: 'critical',
      title: 'G3: Blind `git checkout --ours` During Rebase Silently Deletes Teammate Guard',
      symptom:
        'Developer runs `git pull --rebase origin main` after a teammate merged a `schema_version` partition-key fix, hits a conflict in `src/schema.py`, runs `git checkout --ours src/schema.py`, and pushes—reintroducing production out-of-order overwrites.',
      artifactTitle: 'terminal_rebase_log.txt',
      artifactCode: `$ git pull --rebase origin main
CONFLICT (content): Merge conflict in src/schema.py
# Developer guesses: "I want MY changes, so keep --ours!"
$ git checkout --ours src/schema.py
$ git add src/schema.py && git rebase --continue
$ git push --force-with-lease origin feat/aggregator-metrics`,
      question:
        'Why did `git checkout --ours` wipe out the teammate commit on `main`, and what went wrong conceptually during `git rebase`?',
      options: [
        {
          id: 'a',
          label: 'During `git rebase`, `HEAD` (`--ours`) is the upstream `main` commit being replayed onto—Wait no, `--ours` keeps `main` and drops the feature!',
          explanation:
            'Be careful with rebase polarity: during `git rebase`, `HEAD` is actually the target base (`origin/main`) while `--theirs` is your replayed commit—either way, `--ours` or `--theirs` discards half the work! Here `--theirs` vs `--ours` blind selection drops one side completely instead of performing a true 3-way merge.',
        },
        {
          id: 'b',
          label: 'Blindly choosing `--ours` or `--theirs` on a shared file overwrites one author hunk entirely; in rebase `--ours` is the upstream base and `--theirs` is your commit, so blind flags discard critical code either way.',
          explanation:
            'Correct! Rebase flips `--ours` (upstream base being replayed onto) and `--theirs` (your commit being replayed), and choosing EITHER flag wholesale drops the other engineer change. You must inspect both hunks (`HEAD` and incoming), preserve both edits, and run the test suite before `--continue`.',
        },
        {
          id: 'c',
          label: '`--force-with-lease` corrupts the index during a rebase.',
          explanation:
            'Incorrect: `--force-with-lease` safely checks remote branch tracking before pushing; the damage happened during conflict resolution.',
        },
        {
          id: 'd',
          label: 'Git rebase cannot resolve conflicts in Python files without a merge commit.',
          explanation:
            'Incorrect: Git resolves 3-way conflicts identically across all text files once both edits are manually reconciled and staged.',
        },
      ],
      correctOptionId: 'b',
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
          label: 'Processing (45s) exceeds `ack_deadline_seconds=10` without lease extension, AND the Pub/Sub service agent lacks publisher/subscriber IAM roles to forward to `orders_dlq`.',
          explanation:
            'Correct! At t=10s Pub/Sub assumes the worker crashed and redelivers the batch (exhausting attempts); meanwhile without `roles/pubsub.publisher` on the DLT and `roles/pubsub.subscriber` on the subscription for the GCP Pub/Sub service agent, dead-letter forwarding silently fails.',
        },
        {
          id: 'b',
          label: 'Pub/Sub Pull subscriptions cap messages at 10 bytes when dead-letter policies are attached.',
          explanation:
            'Incorrect: Pub/Sub message size limit is 10 MB regardless of dead-letter policies.',
        },
        {
          id: 'c',
          label: 'Setting `max_delivery_attempts = 5` disables acknowledgment for valid messages.',
          explanation:
            'Incorrect: `max_delivery_attempts` only governs when failing/nacked messages route to the DLT.',
        },
        {
          id: 'd',
          label: 'Cloud Pub/Sub requires Cloud Dataflow to send messages to a Dead-Letter Topic.',
          explanation:
            'Incorrect: native Pub/Sub subscriptions forward to dead-letter topics directly once service-agent IAM bindings are granted.',
        },
      ],
      correctOptionId: 'a',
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
        'User clicks "Confirm Plan", API commits `status = PAID` on Postgres Primary, redirects immediately to `/status`, which queries an async read replica lagging 850ms behind WAL replay—showing `PENDING` and letting the user double-submit.',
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
          label: 'PostgreSQL commits transactions lazily in background cron jobs.',
          explanation:
            'Incorrect: once `primary_db.commit()` returns, the WAL record is flushed and visible on the primary immediately.',
        },
        {
          id: 'b',
          label: 'Async replication streams WAL to read replicas after primary commit; under 850ms replication lag, the replica has not yet replayed the new WAL LSN (Read-Your-Own-Writes violation).',
          explanation:
            'Correct! Read replicas trade freshness for horizontal read scaling. Immediately routing a writer back to a lagging replica breaks read-your-own-writes consistency.',
        },
        {
          id: 'c',
          label: 'Read replicas ignore `WHERE` clauses during WAL replay.',
          explanation:
            'Incorrect: replicas execute consistent MVCC snapshots as of their replayed WAL position.',
        },
        {
          id: 'd',
          label: 'MVCC prevents `SELECT` from seeing committed `UPDATE` rows on any Postgres node.',
          explanation:
            'Incorrect: new transactions on the primary immediately see committed changes.',
        },
      ],
      correctOptionId: 'b',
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
        'An event-ledger cluster handles 10,000 small merchants cleanly, then one mega-merchant hits 200M events—pushing a single partition past 18 GB, triggering tombstone/compaction GC pauses and read timeouts.',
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
          label: 'Using `merchant_id` alone as the partition key pins EVERY historical event for that merchant onto the same replica nodes forever, creating an unbounded multi-GB hot partition.',
          explanation:
            'Correct! In wide-column / hash-sharded stores (Cassandra, Bigtable, DynamoDB), a single partition key cannot span multiple shards; high-volume tenants require a composite time-bucket or salt suffix such as `((merchant_id, day_bucket), event_ts, event_id)`.',
        },
        {
          id: 'b',
          label: '`CLUSTERING ORDER BY (event_ts DESC)` forces full table scans on every insert.',
          explanation:
            'Incorrect: clustering order sets on-disk SSTable sort order inside each partition, not a table scan.',
        },
        {
          id: 'c',
          label: 'UUID columns cannot participate in clustering keys.',
          explanation:
            'Incorrect: adding `event_id` as a clustering tie-breaker is standard and valid.',
        },
        {
          id: 'd',
          label: 'Adding more nodes automatically splits a single partition key across machines.',
          explanation:
            'Incorrect: consistent hashing assigns each distinct partition key token to a single primary replica set—adding nodes cannot split an undivided partition key.',
        },
      ],
      correctOptionId: 'a',
      rootCause:
        'Unbounded partition key (`merchant_id` without a time bucket or shard salt) concentrated 100% of one mega-merchant writes and multi-GB history onto one partition token.',
      preventionRule:
        'Keep partitions bounded (< 100 MB target) by incorporating a deterministic time bucket and/or shard salt into the partition key: `PRIMARY KEY ((merchant_id, yyyymm_bucket, shard_id), event_ts, event_id)`.',
    },
  ],
};
