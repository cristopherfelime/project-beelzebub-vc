import type { ExtraContentPack } from '../types';

export const ACT_01_EXTRAS: ExtraContentPack = {
  flashcards: [
    // ======================== GIT (6 cards) ========================
    {
      id: 'fc-git-01',
      tag: 'git',
      prompt: 'What are the four core object types in Git\'s content-addressable object database?',
      hint: 'Think file contents, directories, history pointers, and signed releases.',
      answer:
        'Blob (raw file bytes, no filename), Tree (directory listing mapping names and modes to blob/tree SHAs), Commit (root tree SHA, parent SHA(s), author/committer timestamps, and message), and Annotated Tag (signed/annotated pointer to a commit).',
      pitfall:
        'Assuming Git stores line-by-line diffs per commit; every commit points to a complete immutable snapshot tree, and packfiles compute deltas later only for disk/network compression.',
    },
    {
      id: 'fc-git-02',
      tag: 'git',
      prompt: 'What is Detached HEAD in Git, and how does `git reflog` rescue commits made while detached?',
      hint: 'Compare `HEAD -> refs/heads/main` against `HEAD -> <40-hex-sha>`.',
      answer:
        'Normally `HEAD` is a symbolic ref pointing to a branch ref (`ref: refs/heads/feat/x`). Checking out a raw commit SHA or tag points `HEAD` directly to a commit. Any new commits created there are not on a branch, so switching away orphans them visually -- yet `git reflog` records every `HEAD` movement locally (typically 90 days) so `git switch -c rescue <sha>` recovers them instantly.',
      pitfall:
        'Panicking or running `git gc --prune=now` before inspecting `git reflog`; unreachable commits stay recoverable in the local reflog until GC expires them.',
    },
    {
      id: 'fc-git-03',
      tag: 'git',
      prompt: 'Why combine `git add -p` with Conventional Commits instead of `git add . && git commit -m "wip"`?',
      hint: 'Separate unrelated edits into reviewable, bisectable, machine-parsable snapshots.',
      answer:
        '`git add -p` stages individual diff hunks interactively so unrelated debug prints or separate bug fixes do not pollute a feature commit. Pairing atomic commits with Conventional Commits (`feat(scope): ...`, `fix(scope): ...`) enables deterministic changelogs, semantic versioning, and automated policy checks like `git_audit.py`.',
      pitfall:
        'Bundling formatting changes, refactorings, and bug fixes into a giant commit makes `git revert` and `git bisect` painfully coarse.',
    },
    {
      id: 'fc-git-04',
      tag: 'git',
      prompt: 'When is `git rebase -i` safe (`squash`/`fixup`/`reword`), and what is the Golden Rule of Rebasing?',
      hint: 'Rebasing creates brand-new commit SHA hashes.',
      answer:
        'Interactive rebase (`git rebase -i main`) rewrites commit history by replaying patches onto a new base, producing brand-new SHA hashes. Use it freely to clean up noisy local WIP commits before PR review, and NEVER rebase commits already pushed to a shared branch (`main` or a teammate\'s branch).',
      pitfall:
        'Running `git push --force` after rebasing a shared branch overwrites teammates\' history; use `--force-with-lease` strictly on private feature branches.',
    },
    {
      id: 'fc-git-05',
      tag: 'git',
      prompt: 'How does `git bisect run pytest` locate a regression commit, and what do exit codes `0`, `1`, and `125` mean?',
      hint: 'Binary search takes O(log2 N) steps instead of O(N) manual checkouts.',
      answer:
        '`git bisect` performs binary search across commits between a `good` ancestor and `bad` descendant. For each checked-out commit, `git bisect run <cmd>` marks `0` as good, `1..127` (except `125`) as bad, and `125` as untestable/skip (for example, broken syntax or missing dependency unrelated to the bug).',
      pitfall:
        'Leaving untracked files or a failing pre-existing import error unskipped (`exit 125`) steers the binary search into blaming an unrelated commit.',
    },
    {
      id: 'fc-git-06',
      tag: 'git',
      prompt: 'Why is `git worktree add` superior to `git stash` for parallel tasks, and why is `git rm .env` alone insufficient for leaked secrets?',
      hint: 'Think concurrent working directories vs immutable ancestor commits.',
      answer:
        '`git worktree add ../hotfix main` checks out another branch in a separate directory sharing the same `.git` object store, so you can run tests or review PRs without stashing or cancelling long builds. Meanwhile, `git rm .env` only deletes `.env` from the next commit while leaving the secret inside earlier Git commit blobs forever; you must rotate the credential immediately and purge history with `git filter-repo` if leaked.',
      pitfall:
        'Forgetting `.env`, `*.pem`, `*.key`, and `__pycache__/` in `.gitignore` before the first `git add`; `git_audit.py` inspects `HEAD` AND commit history for exposed secrets.',
    },

    // ======================== GCP (4 cards) ========================
    {
      id: 'fc-gcp-01',
      tag: 'gcp',
      prompt: 'What 3 billing guardrails protect a $300 GCP Free-Trial account during solo engineering?',
      hint: 'Alerts, query byte caps, and avoiding static service account JSON keys.',
      answer:
        '1) Set Cloud Billing budgets and Pub/Sub alerts at 10%, 25%, 50%, and 80% ($30/$75/$150/$240). 2) Enforce `bq query --dry_run` and `maximum_bytes_billed` on BigQuery jobs plus Cloud Monitoring idle-VM/Cloud SQL teardown checks. 3) Authenticate locally via `gcloud auth application-default login` (ADC) and Workload Identity in cloud workloads instead of downloading static `service-account.json` keys.',
      pitfall:
        'Assuming billing alerts auto-stop running services; budgets only notify unless you explicitly hook a Cloud Function or stop idle compute/SQL resources.',
    },
    {
      id: 'fc-gcp-02',
      tag: 'gcp',
      prompt: 'Why does GCP Cloud Composer burn ~$300+/month even when zero DAGs run, and what is the low-cost alternative?',
      hint: 'What infrastructure stays provisioned underneath Managed Airflow?',
      answer:
        'Cloud Composer provisions a persistent GKE cluster, Cloud SQL metadata database, Redis/Celery or KubernetesExecutor control plane, and Airflow Scheduler/Triggerer/Webserver pods 24/7 (~$280-$400+/month minimum). For lightweight daily/hourly batch jobs on a $300 budget, use Cloud Scheduler + Cloud Run Jobs (scale-to-zero containers billed only for active execution seconds).',
      pitfall:
        'Spinning up a Cloud Composer environment for a weekend portfolio project and exhausting the entire $300 credit allowance in under a month while idle.',
    },
    {
      id: 'fc-gcp-03',
      tag: 'gcp',
      prompt: 'How do BigQuery `PARTITION BY`, `CLUSTER BY`, `require_partition_filter`, and avoiding `SELECT *` cut $6.25/TiB costs?',
      hint: 'Columnar Capacitor storage + sargable partition pruning + dry-run byte estimation.',
      answer:
        'BigQuery charges on-demand queries at ~$6.25/TiB scanned (after 1 TiB/month free tier). Selecting only needed columns slashes bytes read in columnar Capacitor files. `PARTITION BY DATE(event_ts)` with `require_partition_filter = true` prunes unrelated date directories, and `CLUSTER BY tenant_id, status` co-locates sorted blocks inside partitions. Always run `bq query --dry_run` first.',
      pitfall:
        'Wrapping the partition column in a function like `WHERE FORMAT_DATE("%Y-%m", event_ts) = "2026-11"` prevents partition pruning and triggers a full multi-TB table scan.',
    },
    {
      id: 'fc-gcp-04',
      tag: 'gcp',
      prompt: 'Which GCP storage services incur hourly always-on charges versus scale-to-zero storage/query billing?',
      hint: 'Compare managed relational/cache servers against object storage and serverless warehouses.',
      answer:
        'Cloud SQL (PostgreSQL) and Memorystore (Redis) reserve dedicated VM instances and bill continuously per hour until stopped or deleted. GCS (~$0.02/GB-month) + local/Cloud Run DuckDB/Polars and BigQuery on-demand (1 TiB free query/mo, 10 GB free storage/mo) scale to zero compute cost when no job runs.',
      pitfall:
        'Leaving a multi-vCPU Cloud SQL instance or Memorystore cluster provisioned between study sessions silently drains credits overnight.',
    },

    // ======================== DE (6 cards) ========================
    {
      id: 'fc-de-10',
      tag: 'de',
      prompt: 'What do `actual time`, `rows`, and `Buffers: shared hit=... read=...` reveal in PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)`?',
      hint: 'Compare planner estimates against real execution and RAM vs disk page reads.',
      answer:
        '`EXPLAIN (ANALYZE, BUFFERS)` actually executes the query (wrap DML inside `BEGIN; ... ROLLBACK;`). Compare estimated `rows` vs `actual rows` to spot stale `ANALYZE` statistics; check `Buffers: shared hit` (pages found in Postgres shared_buffers RAM) vs `shared read` (pages fetched from OS cache or disk) to measure real I/O.',
      pitfall:
        'Running `EXPLAIN ANALYZE DELETE/UPDATE ...` outside a `BEGIN; ... ROLLBACK;` block mutates production data; plain `EXPLAIN` (without `ANALYZE`) only shows planner estimates.',
    },
    {
      id: 'fc-de-11',
      tag: 'de',
      prompt: 'Explain the composite B-Tree index leftmost-prefix rule and column order for `WHERE tenant_id = ? AND created_at >= ?`.',
      hint: 'Equality predicates constrain the tree before range scans or sort orders.',
      answer:
        'A composite B-Tree index on `(tenant_id, created_at DESC)` sorts entries by `tenant_id` first, then `created_at` within each tenant. Queries filtering on `tenant_id` alone or `(tenant_id, created_at)` seek directly via the index. Put equality columns (`=`) FIRST and range (`>=`, `BETWEEN`) or `ORDER BY` columns LAST.',
      pitfall:
        'Indexing `(created_at, tenant_id)` forces scanning every tenant inside the date window, and querying `WHERE created_at >= ...` against `(tenant_id, created_at)` usually degrades to a Seq Scan.',
    },
    {
      id: 'fc-de-12',
      tag: 'de',
      prompt: 'How do Parquet Row Group statistics, Dictionary/RLE encoding, and Apache Arrow enable zero-copy analytical speed?',
      hint: 'Contrast disk pruning metadata against standardized in-memory columnar buffers.',
      answer:
        'Parquet partitions rows into Row Groups (~128 MB uncompressed) containing per-column chunks compressed with Dictionary + RLE encoding, plus min/max zonemaps in the file footer so engines skip entire non-matching row groups and unread columns. Apache Arrow standardizes columnar memory buffers in RAM so DuckDB, Polars, and PyArrow exchange tables via C Data Interface pointers with zero serialization copy.',
      pitfall:
        'Storing millions of tiny 50-KB Parquet files defeats row-group pruning and turns object-store reads into footer/LIST latency bottlenecks.',
    },
    {
      id: 'fc-de-13',
      tag: 'de',
      prompt: 'How do SCD Type 2 tables preserve point-in-time dimension history, and how do Bronze/Silver/Gold Medallion layers isolate failures?',
      hint: 'Think effective timestamps + current flag + immutable raw replay.',
      answer:
        'SCD Type 2 tracks attribute changes by closing the previous active row (`valid_to = change_ts`, `is_current = false`) and inserting a new version row (`valid_from = change_ts`, `valid_to = 9999-12-31`, `is_current = true`, plus `row_hash` for change detection). Medallion separates immutable raw landing (Bronze), validated/typed/quarantined entities (Silver), and business-ready dimensional marts (Gold) so schema fixes replay cleanly from Bronze.',
      pitfall:
        'Overwriting customer tier in-place (SCD Type 1) destroys historical revenue attribution when joining old fact orders to current dimension rows.',
    },
    {
      id: 'fc-de-14',
      tag: 'de',
      prompt: 'Why do DuckDB and Polars LazyFrames crush Spark on 1-50 GB datasets, and how does `.collect()` defeat lazy execution?',
      hint: 'Cluster boot/JVM shuffle overhead vs vectorized single-node projection pushdown.',
      answer:
        'DuckDB and Polars execute multi-threaded vectorized SIMD kernels over Arrow/Parquet with zero JVM startup, network shuffle, or cluster provisioning tax -- routinely beating Spark by 10x-50x on single-node NVMe hardware (1-100 GB). Calling `pl.scan_parquet(...).filter(...).select(...).collect(streaming=True)` pushes filters and column selection down to the Parquet reader before materializing RAM.',
      pitfall:
        'Calling `pl.read_parquet()` eagerly or placing `.collect()` BEFORE `.filter().select()` loads every column and row into memory and triggers OOM (`Exit 137`).',
    },
    {
      id: 'fc-de-15',
      tag: 'de',
      prompt: 'How do Redis cache stampede defenses work, and why do multi-partition Cassandra queries fail at scale?',
      hint: 'Compare TTL expiration storms against wide-partition vs scatter-gather reads.',
      answer:
        'When a hot Redis cache-aside key expires at fixed TTL, thousands of concurrent misses stampede PostgreSQL; mitigate with randomized TTL jitter, single-flight distributed lock (`SET lock:<k> <token> NX PX 5000`), or stale-while-revalidate. In Cassandra (masterless AP LSM-Tree), rows hash by `partition_key` and sort within that partition by `clustering_key` -- queries missing the partition key trigger cluster-wide scatter-gather scans that collapse p99 latency.',
      pitfall:
        'Using `ALLOW FILTERING` in Cassandra or letting one partition accumulate millions of rows (unbounded partition growth) causes tombstone/heap OOMs.',
    },
  ],
  drills: [
    {
      id: 'git-force-push-recovery',
      track: 'git',
      severity: 'critical',
      title: 'G1: Rebase + Blind `git push --force` Overwrites Teammate Commits',
      symptom:
        'After squashing local commits with `git rebase -i`, an engineer runs `git push --force origin feat/payments`, wiping two validation commits a teammate had just pushed to that branch (and accidentally dropping a local commit during rebase).',
      artifactTitle: 'terminal_history.log',
      artifactCode: `$ git log --oneline -n 3 origin/feat/payments
8a1c902 fix(schema): add Decimal precision check   # pushed by teammate 4m ago
3f0d114 test(contract): cover negative fee edge case # pushed by teammate 6m ago

$ git rebase -i HEAD~4
$ git push --force origin feat/payments
 + 8a1c902...d92b401 feat/payments -> feat/payments (forced update)  # wiped 8a1c902 & 3f0d114!`,
      question:
        'Which flag prevents silently clobbering unseen remote commits on push, and how do you recover lost local pre-rebase commits?',
      options: [
        {
          id: 'a',
          label:
            'Use `git push --force-with-lease` (aborts if remote tracking ref moved) and recover pre-rebase SHAs via `git reflog` / `git reset` or `git cherry-pick`.',
          explanation:
            'Correct! `--force-with-lease` verifies the remote ref still matches your last fetched tracking branch before updating, and local `git reflog` records every pre-rebase HEAD SHA.',
        },
        {
          id: 'b',
          label:
            'Use `git push --tags --force` because tags automatically merge divergent remote commits.',
          explanation:
            'Incorrect: `--force` still overwrites remote branch pointers unconditionally.',
        },
        {
          id: 'c',
          label:
            'Run `git clean -fdx` immediately to restore deleted commits from `.git/objects`.',
          explanation:
            'Incorrect: `git clean -fdx` permanently deletes untracked files in your working tree and does not restore branch refs.',
        },
        {
          id: 'd',
          label:
            'Rebase commits cannot be recovered once `git rebase` finishes because Git deletes old blobs instantly.',
          explanation:
            'Incorrect: Git keeps unreachable pre-rebase commits in `.git/objects` indexed by `git reflog` until garbage collection expires them.',
        },
      ],
      correctOptionId: 'a',
      rootCause:
        'Blind `git push --force` overwrote remote commits that had not been fetched locally, and lack of reflog inspection made the rewrite appear irreversible.',
      preventionRule:
        'Never force-push `main`; on feature branches always run `git fetch` + `git push --force-with-lease`, and rely on `git reflog` (or `ORIG_HEAD`) before running destructive resets.',
    },
    {
      id: 'de-duckdb-polars-oom-collect',
      track: 'de',
      severity: 'critical',
      title: 'D2: Eager `.collect()` Before Filter/Select OOM-Kills 16 GB WSL2 Pipeline',
      symptom:
        'A Polars ETL script reading 48 GB of partitioned Parquet event files (60 columns) crashes with Linux Exit 137 (`Killed`) on a 16 GB WSL2 laptop.',
      artifactTitle: 'silver_transform.py',
      artifactCode: `import polars as pl

# Crashes inside WSL2 with Exit 137 after consuming >14 GB RAM:
df = (
    pl.scan_parquet("data/bronze/events/*.parquet")
    .collect()
    .filter(pl.col("event_date") == "2026-11-20")
    .select(["event_id", "tenant_id", "amount_cents"])
)`,
      question:
        'Why did `scan_parquet()` still consume >14 GB RAM and trigger OOM `Exit 137`?',
      options: [
        {
          id: 'a',
          label: 'Parquet files cannot be filtered without decompressing every string column into Python dicts.',
          explanation:
            'Incorrect: Parquet footer statistics and column chunks enable Polars/DuckDB to skip entire row groups and unread columns.',
        },
        {
          id: 'b',
          label:
            'Calling `.collect()` immediately after `scan_parquet()` materialized all 60 columns and 48 GB of rows in RAM BEFORE `.filter()` and `.select()` could push down.',
          explanation:
            'Correct! `.collect()` breaks the lazy query plan barrier; moving `.filter().select()` BEFORE `.collect(streaming=True)` enables projection + predicate pushdown plus streaming execution.',
        },
        {
          id: 'c',
          label: 'Polars only runs single-threaded unless `n_threads=64` is passed.',
          explanation:
            'Incorrect: Polars executes multi-threaded across all cores by default; eager materialization caused the RAM spike.',
        },
        {
          id: 'd',
          label: 'Using `event_date` in `.filter()` disables Parquet compression.',
          explanation:
            'Incorrect: filtering on a partition/date column actually accelerates scans when kept in the lazy plan.',
        },
      ],
      correctOptionId: 'b',
      rootCause:
        'Early `.collect()` forced full eager materialization of the entire 48 GB x 60-column table prior to predicate and projection pushdown.',
      preventionRule:
        'Keep the entire pipeline as a `LazyFrame` (`scan_parquet().filter().select()`), inspect `.explain()` for `PROJECT` and `SELECTION` pushdown, and sink via `.sink_parquet()` or `.collect(streaming=True)`.',
    },
    {
      id: 'gcp-bq-unpartitioned-scan',
      track: 'gcp',
      severity: 'critical',
      title: 'C2: Unpartitioned `SELECT *` + Non-Sargable Date Function Burns $300 GCP Credits',
      symptom:
        'A scheduled dashboard script executes 50 BigQuery queries/hour over a 14 TB `events` table; within 36 hours the $300 GCP Free-Trial credit budget alert trips at 100%.',
      artifactTitle: 'daily_kpi_query.sql',
      artifactCode: `-- Table is partitioned by DATE(event_ts) and clustered by merchant_id,
-- but missing require_partition_filter = true:
SELECT *
FROM \`prod_dw.analytics.events\`
WHERE FORMAT_DATE('%Y-%m-%d', DATE(event_ts)) = '2026-11-22'
  AND merchant_id = 'm_88412';`,
      question:
        'What three mistakes turned a ~400 MB pruned query into a 14 TB full-table scan per execution?',
      options: [
        {
          id: 'a',
          label:
            '`SELECT *` reads all columns, wrapping `event_ts` in `FORMAT_DATE(...)` disables partition pruning, and missing `require_partition_filter` + `maximum_bytes_billed` / `--dry_run` failed to block the full scan.',
          explanation:
            'Correct! At $6.25/TiB, scanning 14 TB repeatedly exhausts $300 in just 4 queries; projecting needed columns, comparing the raw partition column (`DATE(event_ts) = DATE "2026-11-22"`), and enforcing byte caps prevent runaway bills.',
        },
        {
          id: 'b',
          label: 'BigQuery bills primarily on the number of rows returned after `WHERE`, not bytes read.',
          explanation:
            'Incorrect: on-demand BigQuery pricing ($6.25/TiB) bills on bytes scanned from referenced columns/partitions, regardless of output size.',
        },
        {
          id: 'c',
          label: 'Clustering by `merchant_id` doubles storage scan cost unless `ORDER BY` is present.',
          explanation:
            'Incorrect: clustering reduces bytes scanned when filtering on `merchant_id`, provided partition pruning works.',
        },
        {
          id: 'd',
          label: 'BigQuery `WHERE` filters require `SELECT *` to activate Capacitor block skipping.',
          explanation:
            'Incorrect: `SELECT *` defeats BigQuery columnar pruning by forcing reads across every column.',
        },
      ],
      correctOptionId: 'a',
      rootCause:
        '`SELECT *` forced full-column scans while the non-sargable `FORMAT_DATE()` expression prevented partition elimination, scanning 14 TB on every dashboard refresh.',
      preventionRule:
        'Project explicit columns, filter directly on the partition column (`event_date = "2026-11-22"`), enforce `OPTIONS (require_partition_filter = true)`, verify bytes via `bq query --dry_run`, and set `QueryJobConfig(maximum_bytes_billed=...)`.',
    },
    {
      id: 'de-redis-cache-stampede',
      track: 'de',
      severity: 'critical',
      title: 'S1: Redis Fixed-TTL Expiration Causes Cache Stampede on Cloud SQL Postgres',
      symptom:
        'Every hour on the minute, p99 API latency spikes from 4 ms to 9.5 seconds, Cloud SQL Postgres hits `max_connections=100`, and Redis miss rate jumps to 100% for hot catalog keys.',
      artifactTitle: 'catalog_cache.py',
      artifactCode: `def get_merchant_config(merchant_id: str) -> dict:
    key = f"cfg:{merchant_id}"
    cached = redis_client.get(key)
    if cached:
        return json.loads(cached)

    # At TTL=3600s expiry, 4,000 concurrent requests miss simultaneously:
    row = pg_conn.execute(
        "SELECT * FROM merchant_configs WHERE merchant_id = %s", (merchant_id,)
    ).fetchone()
    redis_client.set(key, json.dumps(row), ex=3600)  # identical fixed TTL!
    return row`,
      question:
        'Why does Cloud SQL saturate every 60 minutes, and what pattern eliminates the thundering herd?',
      options: [
        {
          id: 'a',
          label:
            'Synchronized fixed-TTL expiry sends 4,000 simultaneous cache misses straight to Postgres; mitigate with randomized TTL jitter plus a single-flight `SET lock NX PX` (or stale-while-revalidate) so only 1 worker rebuilds the key.',
          explanation:
            'Correct! Adding jitter spreads expirations over time, and single-flight mutex / probabilistic early recomputation prevents thousands of identical concurrent DB queries for one hot key.',
        },
        {
          id: 'b',
          label: 'Redis drops all keys alphabetically every 3,600 seconds by default.',
          explanation:
            'Incorrect: keys seeded together with identical `ex=3600` expire together.',
        },
        {
          id: 'c',
          label: 'Switch from `json.loads` to `pickle.loads` to reduce Postgres connections.',
          explanation:
            'Incorrect: serialization speed does not stop 4,000 cache-miss DB queries (and `pickle` on untrusted cache data is unsafe).',
        },
        {
          id: 'd',
          label: 'Set `ex=0` so Redis never updates stale merchant config values.',
          explanation:
            'Incorrect: infinite TTL serves stale config indefinitely instead of safely refreshing.',
        },
      ],
      correctOptionId: 'a',
      rootCause:
        'Hot cache keys populated with identical deterministic TTLs expired concurrently, causing thousands of parallel requests to miss Redis and hammer PostgreSQL simultaneously.',
      preventionRule:
        'Add randomized TTL jitter (`3600 + random.randint(0, 300)`), enforce single-flight rebuild locking (`SET lock:<key> <token> NX PX 3000` with short backoff wait/stale fallback), and cap DB connection pools with PgBouncer.',
    },
  ],
};
