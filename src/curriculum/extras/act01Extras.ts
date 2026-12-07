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
      prompt: 'Why is `git worktree add` cleaner than `git stash` for urgent parallel branch fixes?',
      hint: 'Concurrent working directories sharing one `.git` store vs popping dirty stash state.',
      answer:
        '`git worktree add ../hotfix main` checks out another branch in a separate directory sharing the same `.git` object store, so you can run tests or review a PR without stashing WIP edits or canceling active dev servers.',
      pitfall:
        'Checking out the same branch in two active worktrees simultaneously (Git blocks this) or deleting a worktree folder without `git worktree prune`.',
    },

    // ======================== GCP (4 cards) ========================
    {
      id: 'fc-gcp-01',
      tag: 'gcp',
      prompt: 'What 3 billing guardrails protect a $300 GCP Free-Trial account during solo engineering?',
      hint: 'Alerts, query byte caps, and keyless ADC/WIF authentication.',
      answer:
        '1) Create Cloud Billing budgets with alerts at 10%/25%/50%/80%. 2) Gate BigQuery runs with `bq query --dry_run` and `maximum_bytes_billed`, plus idle resource teardown checks. 3) Authenticate locally via `gcloud auth application-default login` (ADC) instead of exporting static JSON keys.',
      pitfall:
        'Assuming billing alerts automatically stop running services; budgets only emit notifications unless wired to an automated teardown action.',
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
      prompt: 'How do BigQuery `PARTITION BY`, `CLUSTER BY`, and `require_partition_filter` cut $6.25/TiB query bills?',
      hint: 'Columnar Capacitor pruning + sargable partition filtering.',
      answer:
        'BigQuery on-demand billing charges ~$6.25/TiB scanned after 1 TiB/mo free. Selecting explicit columns skips unused Capacitor columns, `PARTITION BY DATE(event_ts)` with `require_partition_filter = true` prunes unrelated date partitions, and `CLUSTER BY tenant_id` co-locates sorted blocks inside each partition.',
      pitfall:
        'Wrapping the partition column in `FORMAT_DATE(...)` or `EXTRACT(...)` in `WHERE`, which disables pruning and scans the full multi-TB table.',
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

    // ======================== DE (6 existing + 6 new = 12 cards) ========================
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
      prompt: 'How do Parquet Row Group zonemaps and Apache Arrow enable zero-copy analytical speed?',
      hint: 'Disk footer skipping vs standardized in-memory columnar buffers.',
      answer:
        'Parquet stores min/max statistics in Row Group footers (~128 MB) with Dictionary/RLE compression so readers skip irrelevant row groups and unread columns. Apache Arrow standardizes in-memory columnar layouts so DuckDB, Polars, and PyArrow share tables via C Data Interface pointers without serialization copies.',
      pitfall:
        'Writing millions of tiny 50-KB Parquet files defeats row-group pruning and turns reads into object-store LIST/footer latency.',
    },
    {
      id: 'fc-de-13',
      tag: 'de',
      prompt: 'How do SCD Type 2 tables track history, and how do Bronze/Silver/Gold layers isolate pipeline bugs?',
      hint: 'Effective validity windows (`valid_from`/`valid_to`) plus immutable raw replay.',
      answer:
        'SCD Type 2 closes the prior active row (`valid_to = ts`, `is_current = false`) and inserts a new row (`valid_from = ts`, `is_current = true`) on attribute changes. Medallion layers separate immutable raw Bronze from validated Silver and business Gold marts so schema bugs replay cleanly from Bronze.',
      pitfall:
        'Overwriting customer tier in-place (SCD Type 1) corrupts historical point-in-time revenue joins.',
    },
    {
      id: 'fc-de-14',
      tag: 'de',
      prompt: 'Why do DuckDB and Polars LazyFrames beat Spark on 1-50 GB datasets, and how does early `.collect()` break that?',
      hint: 'Vectorized single-node SIMD pushdown vs premature RAM materialization.',
      answer:
        'DuckDB and Polars run vectorized multi-threaded SIMD kernels over Parquet/Arrow with zero JVM or network shuffle tax on 1-50 GB data. Calling `pl.scan_parquet().filter().select().collect(engine="streaming")` pushes filters and column projections down before loading RAM.',
      pitfall:
        'Calling `pl.read_parquet()` or `.collect()` BEFORE `.filter().select()` materializes every column and row in RAM and triggers OOM (`Exit 137`).',
    },
    {
      id: 'fc-de-15',
      tag: 'de',
      prompt: 'How do you prevent a Redis cache stampede (thundering herd) when a hot key expires?',
      hint: 'Spread expiry windows and limit concurrent DB rebuilds to one caller.',
      answer:
        'When a hot cache-aside key expires at a fixed TTL, thousands of concurrent misses hit PostgreSQL at once. Defend with randomized TTL jitter, a single-flight lock (`SET lock:<key> <token> NX PX 3000`) so one worker rebuilds, or stale-while-revalidate refresh.',
      pitfall:
        'Passing `ex=0` (`SET ... EX 0`) throws `ERR invalid expire time`, while omitting `ex` (`ex=None`) disables expiry and serves permanently stale configuration after updates.',
    },
    {
      id: 'fc-de-16',
      tag: 'de',
      prompt: 'In SQL window functions, how does `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW` differ from `RANGE BETWEEN`?',
      hint: 'Physical row positions vs logical peer ties in the `ORDER BY` key.',
      answer:
        '`ROWS` counts a strict physical offset of N rows regardless of duplicate sort values. `RANGE` groups all peer rows sharing the exact same `ORDER BY` value together (or within a numeric/interval offset), which makes peer rows compute identical totals.',
      pitfall:
        'Expecting a 3-row moving average while forgetting the default `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` when `ORDER BY` has ties.',
    },
    {
      id: 'fc-de-17',
      tag: 'de',
      prompt: 'How does `QUALIFY` differ from `WHERE` and `HAVING` in DuckDB, BigQuery, and Snowflake SQL?',
      hint: 'Remember SQL evaluation order: `WHERE` -> `GROUP BY` -> `HAVING` -> Window -> `QUALIFY`.',
      answer:
        '`WHERE` filters raw rows before aggregation, `HAVING` filters grouped aggregates, and `QUALIFY` filters window function results (`QUALIFY ROW_NUMBER() OVER (...) = 1`) directly without wrapping the query in a subquery or CTE.',
      pitfall:
        'Writing `WHERE ROW_NUMBER() OVER (...) = 1`, which fails with a syntax/grouping error because window functions run after `WHERE` and `HAVING`.',
    },
    {
      id: 'fc-de-18',
      tag: 'de',
      prompt: 'What invariant must hold on the staging source table before executing `MERGE INTO target USING source`?',
      hint: 'Multiple source rows matching the same target key.',
      answer:
        'The `source` relation must have at most ONE row per merge key (`QUALIFY ROW_NUMBER() OVER (PARTITION BY id ORDER BY updated_at DESC) = 1`); otherwise SQL throws a cardinality violation error or updates nondeterministically.',
      pitfall:
        'Running `MERGE INTO` straight from an un-deduplicated CDC landing batch containing both `INSERT` and `UPDATE` events for the same ID.',
    },
    {
      id: 'fc-de-19',
      tag: 'de',
      prompt: 'How do you write an incremental `dbt` model that prunes cloud warehouse partitions cleanly?',
      hint: 'Combine `is_incremental()` with a partition-column predicate rather than only `MAX(ts)` subqueries.',
      answer:
        'Inside `{% if is_incremental() %}`, filter on an explicit partition lookback window (`WHERE event_date >= DATE_SUB(CURRENT_DATE(), INTERVAL 2 DAY)`) alongside `unique_key` merge config so BigQuery/Snowflake prunes old partitions at plan time.',
      pitfall:
        'Using `WHERE event_ts > (SELECT MAX(event_ts) FROM {{ this }})` without a static partition filter, which triggers a full-table scan on dynamic BigQuery partitions.',
    },
    {
      id: 'fc-de-20',
      tag: 'de',
      prompt: 'In `dbt snapshot`, when should you use `strategy="timestamp"` vs `strategy="check"`?',
      hint: 'Reliable `updated_at` watermark vs comparing tracked columns directly.',
      answer:
        '`strategy="timestamp"` inspects a trusted `updated_at` column to detect changed rows quickly (`dbt_valid_from`, `dbt_valid_to`). `strategy="check"` hashes/compares `check_cols` when upstream sources lack a reliable modification timestamp.',
      pitfall:
        'Using `strategy="timestamp"` on a table whose `updated_at` stays null or unchanged during silent backfills.',
    },
    {
      id: 'fc-de-23',
      tag: 'de',
      prompt: 'How do you extract filtered fields from JSON/JSONL API logs into clean TSV rows with `jq`?',
      hint: 'Pipe `select(...)` into an array and `@tsv` with `-r` raw output.',
      answer:
        '`jq -r \'.items[] | select(.status == "error") | [.request_id, .code, .latency_ms] | @tsv\' logs.json` streams matching records into tab-delimited columns without quotes (`-r`). Add `-c` for compact JSONL output.',
      pitfall:
        'Omitting `-r` leaves JSON quotes around every extracted string when piping results into `awk`, `cut`, or `sort`.',
    },
    {
      id: 'fc-de-24',
      tag: 'de',
      prompt: 'How do producer-owned YAML Data Contracts prevent silent downstream Silver/Gold breakage?',
      hint: 'Schema + semantics + SLA freshness/volume/nullity verified in producer CI before merge.',
      answer:
        'A YAML Data Contract (ODCS-style) binds producers and consumers to explicit column types, non-null/range invariants, freshness SLAs, and owner metadata. Running contract schema diffs + Soda/Great Expectations/dbt checks in producer PR CI blocks breaking column drops or type widens before bad data lands in Bronze.',
      pitfall:
        'Relying solely on downstream BI dashboard failures to discover upstream renames hours after polluted partitions spread.',
    },
    {
      id: 'fc-de-25',
      tag: 'de',
      prompt: 'What does a Semantic Layer (MetricFlow/Cube) solve, and how does Dagster differ from Airflow?',
      hint: 'Single governed metric definition vs duplicated SQL, and Software-Defined Assets vs task DAGs.',
      answer:
        'A Semantic Layer centralizes metric joins, filters, and time-grain rollups once so BI dashboards and AI agents never drift on KPI math. Dagster models Software-Defined Assets (`@asset` + `@asset_check` with asset lineage and partitions), whereas Airflow schedules imperative task operators and Prefect targets dynamic Python flows.',
      pitfall:
        'Duplicating net-revenue `WHERE` exclusions across 12 SQL dashboards, or treating task exit status 0 as proof that produced data passed quality checks.',
    },

    // ======================== THEORY (2 new cards) ========================
    {
      id: 'fc-theory-15',
      tag: 'theory',
      prompt: 'Which Linux CLI commands diagnose listening sockets (`ss`), open file descriptors (`lsof`), and stalled syscalls (`strace`)?',
      hint: 'Check bound TCP/UDP ports, process-to-socket ownership, and live network/file syscalls.',
      answer:
        '`ss -tulpn` lists listening TCP/UDP sockets and owning PIDs; `lsof -i :5432` (or `lsof -p <pid>`) reveals processes holding a port or deleted unclosed log files; `strace -f -e trace=network -p <pid>` traces live connect/sendto/recvfrom syscalls and errno.',
      pitfall:
        'Attaching `strace` without `-e trace=...` filtering on a busy server floods stderr and slows latency; avoid attaching unguarded `strace` in hot production.',
    },
    {
      id: 'fc-theory-16',
      tag: 'theory',
      prompt: 'How do you confirm whether a vanished Linux worker was killed by the kernel OOM killer (`dmesg` + `/proc`)?',
      hint: 'Inspect kernel ring-buffer OOM events and live `VmRSS` / `ps` rankings.',
      answer:
        'Run `dmesg -T | grep -iE "oom|killed process"` (or `journalctl -k`) to read exact `oom-kill` score, cgroup limit, and victim PID; inspect current memory hogs with `ps aux --sort=-%mem` or `grep VmRSS /proc/<pid>/status`.',
      pitfall:
        'Looking only at application logs after Exit Code 137 (`SIGKILL`) -- killed processes cannot flush stderr before kernel termination.',
    },

    // ======================== DATA PRIVACY & LAKEHOUSE GOVERNANCE (4 cards) ========================
    {
      id: 'fc-priv-01',
      tag: 'de',
      prompt: 'How does per-subject DEK Crypto-Shredding satisfy DSAR erasure across immutable Iceberg/Parquet files and WORM backups?',
      hint: 'Envelope encryption (KEK in KMS + per-subject DEK) vs rewriting hundreds of immutable files.',
      answer:
        'Encrypt each user PII column with a dedicated per-subject Data Encryption Key (DEK) wrapped by a Cloud KMS Key Encryption Key (KEK). On a DSAR erasure request, destroying the subject DEK in O(1) time renders every historical Parquet row, Iceberg time-travel snapshot, and immutable GCS/S3 backup cryptographically unreadable without rewriting multi-TB object stores.',
      pitfall:
        'Encrypting the entire lakehouse with one shared table key -- deleting a single user still forces expensive Parquet file rewrites and leaves plaintext-decryptable backups behind.',
    },
    {
      id: 'fc-priv-02',
      tag: 'de',
      prompt: 'Why is Crypto-Shredding alone insufficient for Kafka streams and RAG vector databases during DSAR erasure?',
      hint: 'Consider unencrypted Kafka keys/headers and plaintext HNSW vector embeddings needed for cosine search.',
      answer:
        'Envelope encryption protects opaque payload bytes, but Kafka compacted topics retain unencrypted partition keys/headers until a null-value tombstone record is published, and pgvector/Qdrant ANN indexes must keep embeddings searchable in memory. Pair KMS key destruction with Kafka tombstones, Iceberg metadata row deletes, and `subject_id` RAG vector purges plus semantic cache invalidation.',
      pitfall:
        'Deleting the OLTP row while leaving user support tickets indexed in pgvector, letting LLM agents retrieve erased PII months later.',
    },
    {
      id: 'fc-priv-03',
      tag: 'gcp',
      prompt: 'How do you enforce Indonesia PP 71/2019 & regional Data Residency on GCP while keeping solo study labs in the Free Tier?',
      hint: 'Compare `asia-southeast2` (Jakarta) Org Policies for production PII vs `us-central1` Always Free for synthetic data.',
      answer:
        'Enforce GCP Organization Policy `constraints/gcp.resourceLocations` pinned to `in:asia-southeast2-locations` (Jakarta) for Indonesia Public PSE and OJK/BI fintech PII, or `europe-west1` for EEA PII, accepting ~10-25% higher regional compute/egress cost. Reserve `us-central1` (GCP Always Free) strictly for 100% synthetic, zero-PII development and study labs.',
      pitfall:
        'Deploying real Indonesian customer NIK/KTP or Malaysian MyKad payloads to a `us-central1` sandbox bucket to save $5/month, creating an unlawful cross-border transfer.',
    },
    {
      id: 'fc-priv-04',
      tag: 'de',
      prompt: 'How do you reconcile 7-10 year statutory tax/AML financial retention laws with GDPR Art. 17 & UU PDP Right to Erasure?',
      hint: 'Decouple mutable PII vaults from immutable pseudonymized ledger facts.',
      answer:
        'Store personal identifiers (name, NIK, MyKad, email, address) in an encrypted PII vault keyed by a per-subject DEK, while financial/tax/AML ledgers reference only a pseudonymized `subject_token` plus transaction amounts and timestamps. On DSAR erasure, destroy the PII DEK and purge vault metadata while the legally mandated financial ledger survives audit checks without exposing raw PII.',
      pitfall:
        'Embedding raw customer emails and national IDs directly into accounting ledger tables or running cascading `ON DELETE CASCADE` that wipes legally mandated tax records.',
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
          label: 'Use `git push --tags --force` because tracking tags preserve and merge divergent remote commits.',
          explanation:
            '`--force` unconditionally overwrites remote branch heads regardless of tags; tags do not merge divergent commit graphs.',
        },
        {
          id: 'b',
          label: 'Run `git clean -fdx` followed by `git fetch` to restore overwritten remote commits from `.git/objects`.',
          explanation:
            '`git clean -fdx` permanently deletes untracked local files in the working tree and cannot restore rewritten branch refs.',
        },
        {
          id: 'c',
          label: 'Pre-rebase commits are unrecoverable locally because `git rebase` immediately garbage-collects old blobs.',
          explanation:
            'Git preserves unreachable pre-rebase commits in `.git/objects` indexed by `git reflog` for ~90 days until GC runs.',
        },
        {
          id: 'd',
          label: 'Use `git push --force-with-lease` on push and recover pre-rebase SHAs via `git reflog` reset.',
          explanation:
            '`--force-with-lease` rejects pushes if remote tracking refs advanced unseen, while local `git reflog` holds every pre-rebase HEAD SHA.',
        },
      ],
      correctOptionId: 'd',
      diagnosticKeywords: ['force-with-lease', 'reflog', 'overwrite', 'rebase', 'remote'],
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
          label: 'Parquet files must be decompressed completely into Python dictionaries before row filtering can evaluate.',
          explanation:
            'Parquet row-group zonemaps and columnar chunks allow Polars and DuckDB to prune non-matching groups and skip unread columns.',
        },
        {
          id: 'b',
          label: 'Polars executes `scan_parquet()` single-threaded unless `n_threads=16` is set, stalling memory buffers.',
          explanation:
            'Polars executes multi-threaded across CPU cores automatically; eager materialization rather than thread count caused the RAM blow-up.',
        },
        {
          id: 'c',
          label: 'Calling `.collect()` early materialized all 48 GB x 60 columns in RAM before filter/select pushdown.',
          explanation:
            '`.collect()` breaks the lazy query optimizer barrier; placing `.filter().select()` before `.collect(engine="streaming")` enables pushdown.',
        },
        {
          id: 'd',
          label: 'Filtering on a string `event_date` predicate disables dictionary encoding across Arrow buffers.',
          explanation:
            'String partition/date filters actually accelerate scans via row-group statistics when kept inside the lazy query plan.',
        },
      ],
      correctOptionId: 'c',
      diagnosticKeywords: ['collect', 'lazy', 'pushdown', 'streaming', 'eager'],
      rootCause:
        'Early `.collect()` forced full eager materialization of the entire 48 GB x 60-column table prior to predicate and projection pushdown.',
      preventionRule:
        'Keep the entire pipeline as a `LazyFrame` (`scan_parquet().filter().select()`), inspect `.explain()` for `PROJECT` and `SELECTION` pushdown, and sink via `.sink_parquet()` or `.collect(engine="streaming")`.',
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
          label: 'BigQuery on-demand billing charges per output row returned after `WHERE` plus slot reservation idle seconds.',
          explanation:
            'On-demand BigQuery pricing (~$6.25/TiB) bills based on bytes scanned across referenced columns and partitions, not output row counts.',
        },
        {
          id: 'b',
          label: '`SELECT *` scans all columns, `FORMAT_DATE(...)` breaks partition pruning, and byte caps were missing.',
          explanation:
            'Non-sargable `FORMAT_DATE` forces a full 14 TB scan across every column without `require_partition_filter` or `maximum_bytes_billed` guards.',
        },
        {
          id: 'c',
          label: 'Clustering by `merchant_id` forces full-table sorting across Capacitor blocks unless `ORDER BY` is included.',
          explanation:
            'Clustering physically groups sorted blocks inside partitions to reduce bytes read when filtering on `merchant_id`, with or without `ORDER BY`.',
        },
        {
          id: 'd',
          label: 'BigQuery `WHERE` clauses require `SELECT *` to read partition header metadata from Capacitor storage.',
          explanation:
            'Partition pruning uses table metadata automatically; `SELECT *` defeats columnar projection by scanning every column.',
        },
      ],
      correctOptionId: 'b',
      diagnosticKeywords: ['select *', 'partition', 'pruning', 'sargable', 'format_date'],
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
          label: 'Fixed TTLs expire together causing 4,000 misses to hit Postgres; add TTL jitter and single-flight lock.',
          explanation:
            'Synchronized expiration drives a thundering herd to Postgres; TTL jitter plus a `SET lock NX PX` mutex ensures only one worker rebuilds.',
        },
        {
          id: 'b',
          label: 'Redis triggers a synchronous background eviction sweep every 3,600 seconds across all hash buckets.',
          explanation:
            'Redis expires keys individually via lazy checks and incremental random sampling; keys expired simultaneously because all used `ex=3600`.',
        },
        {
          id: 'c',
          label: 'Switching from `json.loads` to `pickle.loads` drops connection pressure by cutting worker CPU time.',
          explanation:
            'Serialization format does not prevent 4,000 simultaneous cache misses from querying Postgres (and `pickle` adds deserialization risk).',
        },
        {
          id: 'd',
          label: 'Setting `ex=0` keeps merchant configs cached permanently so Redis stops dropping active connection keys.',
          explanation:
            'Redis `SET ... EX 0` (`ex=0`) raises `ERR invalid expire time`; omitting `ex` (`ex=None`) disables expiry, which still serves stale merchant config forever after edits rather than refreshing safely under load.',
        },
      ],
      correctOptionId: 'a',
      diagnosticKeywords: ['stampede', 'ttl', 'jitter', 'single-flight', 'thundering'],
      rootCause:
        'Hot cache keys populated with identical deterministic TTLs expired concurrently, causing thousands of parallel requests to miss Redis and hammer PostgreSQL simultaneously.',
      preventionRule:
        'Add randomized TTL jitter (`3600 + random.randint(0, 300)`), enforce single-flight rebuild locking (`SET lock:<key> <token> NX PX 3000` with short backoff wait/stale fallback), and cap DB connection pools with PgBouncer.',
    },
    {
      id: 'iac-terraform-state-lock',
      track: 'gcp',
      severity: 'critical',
      title: 'T1: Concurrent Terraform Apply Races Without Remote State Lock & Hits 409 Conflict',
      symptom:
        'Two PR merge workflows run `terraform apply` simultaneously against staging; one creates duplicate Cloud Run/bucket bindings while the other fails with `Error 409: AlreadyExists` and leaves corrupted local state.',
      artifactTitle: 'backend.tf + github_ci_apply.log',
      artifactCode: `# infra/backend.tf
terraform {
  required_version = ">= 1.9.0"
  backend "local" {
    path = "terraform.tfstate"   # Ephemeral CI runner disk; zero remote lock!
  }
}

resource "google_storage_bucket" "bronze_lake" {
  name     = "beelzebub-bronze-staging"
  location = "ASIA-SOUTHEAST1"
}

# CI Runner #1842 & Runner #1843 logs (overlapping merge runs):
[Runner 1842] + google_storage_bucket.bronze_lake: Creating...
[Runner 1843] + google_storage_bucket.bronze_lake: Creating...
[Runner 1842] Creation complete after 3s [id=beelzebub-bronze-staging]
[Runner 1843] Error: googleapi: Error 409: Your previous request to create
              the named bucket succeeded and you already own it., conflict
[Runner 1843] Warning: Failed to persist state; local runner workspace purged!`,
      question:
        'Why did concurrent CI merges race to create identical GCP infrastructure and lose state tracking?',
      options: [
        {
          id: 'a',
          label: 'GCP Cloud Storage buckets require a manual `terraform import` before Terraform can create them in CI.',
          explanation:
            'Terraform tracks newly created buckets directly once recorded in shared state; `import` is only needed for pre-existing unmanaged resources.',
        },
        {
          id: 'b',
          label: 'GitHub Actions runners serialize `terraform apply` automatically unless matrix parallel jobs are set.',
          explanation:
            'Separate workflow runs on concurrent merges execute in isolated runner VMs unless workflow `concurrency` groups or backend state locks guard them.',
        },
        {
          id: 'c',
          label: 'Using ephemeral `local` backend without GCS locking let two runners apply blind against empty state.',
          explanation:
            'Each CI runner saw an empty local state file and raced to create the same resources; GCS remote backend natively acquires a state lock.',
        },
        {
          id: 'd',
          label: 'Passing `-auto-approve` disables Terraform state lock acquisition inside GCP provider API calls.',
          explanation:
            '`-auto-approve` skips interactive confirmation prompts while still honoring backend state locks whenever a locking remote backend is configured.',
        },
      ],
      correctOptionId: 'c',
      diagnosticKeywords: ['state', 'lock', 'concurrent', 'drift', 'backend'],
      rootCause:
        'Storing `terraform.tfstate` locally on ephemeral CI runners gave each concurrent pipeline an empty, unlocked view of infrastructure, causing duplicate creation races and 409 conflicts.',
      preventionRule:
        'Store state in a versioned GCS `backend "gcs"` bucket (which provides automatic object-generation locking -- never pass `-lock=false`), gate CI applies with GitHub `concurrency` groups, and run `terraform plan -out=tfplan`.',
    },
    {
      id: 'de-scd2-duplicate-current',
      track: 'de',
      severity: 'critical',
      title: 'D3: Multi-Change Backfill Creates Two `is_current = TRUE` Rows in SCD Type 2 Dimension',
      symptom:
        'After replaying 48 hours of merchant tier updates, downstream daily revenue reports suddenly double for 112 merchants because the dimension join matches two active rows.',
      artifactTitle: 'merge_dim_merchant_scd2.sql + query_result',
      artifactCode: `-- Staging batch contains TWO updates for m_402 in one backfill run:
-- (m_402, tier='pro', ts='10:00') AND (m_402, tier='enterprise', ts='14:00')
MERGE INTO dim_merchant_scd2 AS tgt
USING stg_merchant_changes AS src
  ON tgt.merchant_id = src.merchant_id AND tgt.is_current = TRUE
WHEN MATCHED AND tgt.row_hash <> src.row_hash THEN
  UPDATE SET is_current = FALSE, valid_to = src.updated_at;

INSERT INTO dim_merchant_scd2 (merchant_id, tier, valid_from, valid_to, is_current)
SELECT merchant_id, tier, updated_at, TIMESTAMP '9999-12-31', TRUE
FROM stg_merchant_changes;   -- Inserts BOTH 10:00 and 14:00 as is_current=TRUE!

-- Post-backfill audit query:
-- merchant_id | tier       | valid_from | is_current
-- m_402       | pro        | 10:00:00   | TRUE   <-- BUG!
-- m_402       | enterprise | 14:00:00   | TRUE   <-- DUPLICATE ACTIVE!`,
      question:
        'Why did this SCD Type 2 backfill leave two active `is_current = TRUE` rows for merchant `m_402`?',
      options: [
        {
          id: 'a',
          label: 'PostgreSQL/DuckDB `MERGE INTO` executes `INSERT` before `UPDATE`, ignoring `row_hash` changes.',
          explanation:
            '`MERGE` evaluates `WHEN MATCHED` against the snapshot before `INSERT`; the standalone `INSERT` blindly flagged every historical batch row active.',
        },
        {
          id: 'b',
          label: 'Using `TIMESTAMP \'9999-12-31\'` overflows 64-bit Parquet microsecond range and disables indexing.',
          explanation:
            'Year 9999 timestamps fit well within standard warehouse `TIMESTAMP` bounds and did not cause duplicate active flags.',
        },
        {
          id: 'c',
          label: 'Checking `tgt.row_hash <> src.row_hash` fails whenever two updates have different `updated_at` timestamps.',
          explanation:
            'Comparing content `row_hash` is the correct change-detection pattern; the bug is inserting multi-version batch rows all marked `is_current = TRUE`.',
        },
        {
          id: 'd',
          label: 'Unchained multi-change batch inserted both versions with `is_current = TRUE` without windowing.',
          explanation:
            'When a backfill holds multiple changes per key, only the latest version is `is_current = TRUE`; earlier rows must chain `LEAD(updated_at)` as `valid_to`.',
        },
      ],
      correctOptionId: 'd',
      diagnosticKeywords: ['scd2', 'is_current', 'duplicate', 'backfill', 'dedup'],
      rootCause:
        'Unordered multi-version backfill rows were blindly inserted with `is_current = TRUE`, violating the single-active-row invariant per natural key.',
      preventionRule:
        'Collapse/order intra-batch history via window functions (`LEAD(updated_at) OVER (PARTITION BY merchant_id ORDER BY updated_at)` for `valid_to`, `LEAD(...) IS NULL` for `is_current`) AND add a partial unique index `UNIQUE (merchant_id) WHERE is_current`.',
    },
    {
      id: 'de-dbt-incremental-full-scan',
      track: 'de',
      severity: 'important',
      title: 'D4: `dbt` Incremental Model Scans Full 18 TB Partitioned Raw Table Every Hour',
      symptom:
        'Hourly `dbt run --select fct_events` completes without SQL errors, yet BigQuery billing logs show 18.4 TB scanned per run instead of ~15 GB.',
      artifactTitle: 'models/marts/fct_events.sql + bq_job_meta.log',
      artifactCode: `{{ config(
    materialized='incremental',
    unique_key='event_id',
    partition_by={'field': 'event_date', 'data_type': 'date'}
) }}

SELECT event_id, merchant_id, DATE(event_ts) AS event_date, event_ts, amount_cents
FROM {{ source('raw', 'events_partitioned') }}
{% if is_incremental() %}
  -- BigQuery cannot compute dynamic scalar subquery before partition pruning!
  WHERE DATE(event_ts) >= (SELECT MAX(event_date) FROM {{ this }})
{% endif %}

-- Cloud Logging BigQuery Job Audit:
-- totalBytesBilled: 18420811402240 (18.4 TB FULL TABLE SCAN!)
-- referencedTables: raw.events_partitioned [partitions_pruned: 0 / 1095]`,
      question:
        'Why did BigQuery scan all 1,095 daily partitions on an incremental `dbt` run?',
      options: [
        {
          id: 'a',
          label: 'Dynamic scalar subquery `(SELECT MAX(...))` prevents compile-time partition pruning on BigQuery.',
          explanation:
            'BigQuery needs a constant or pre-computed literal/script variable in `WHERE` (or `insert_overwrite` static partitions) to prune partitions before scanning.',
        },
        {
          id: 'b',
          label: 'Setting `unique_key` forces `dbt` to drop and rebuild the full destination table on every run.',
          explanation:
            '`unique_key` instructs `dbt` to generate a `MERGE` statement rather than `DROP/CREATE`, though unpruned source scans inflate merge bytes read.',
        },
        {
          id: 'c',
          label: 'Wrapping `event_ts` inside `DATE(event_ts)` in the `SELECT` list breaks `dbt` macro compilation.',
          explanation:
            'Projection expressions in `SELECT` do not affect partition pruning; the dynamic subquery inside the `WHERE` predicate defeated pruning.',
        },
        {
          id: 'd',
          label: 'The `is_incremental()` macro evaluates to `False` whenever `partition_by` is configured on BigQuery.',
          explanation:
            '`is_incremental()` returns `True` whenever the target table already exists and `--full-refresh` is not passed, regardless of `partition_by`.',
        },
      ],
      correctOptionId: 'a',
      diagnosticKeywords: ['incremental', 'partition', 'full scan', 'where', 'dbt'],
      rootCause:
        'A dynamic `(SELECT MAX(event_date) FROM {{ this }})` subquery inside `WHERE` cannot be evaluated statically before BigQuery plans partition pruning, triggering a full 18.4 TB scan every hour.',
      preventionRule:
        'Declare a dbt pre-hook or SQL variable / bounded constant lookback window (`WHERE DATE(event_ts) >= DATE_SUB(CURRENT_DATE(), INTERVAL 2 DAY)` or `incremental_strategy="insert_overwrite"` with `partitions`) and enforce `require_partition_filter = true`.',
    },
    {
      id: 'de-data-contract-breaking-drop',
      track: 'de',
      severity: 'critical',
      title: 'D6: Unannounced Column Rename Breaks Downstream dbt Marts & Semantic KPIs',
      symptom:
        'Executive revenue dashboards drop to zero after an upstream checkout service deploy renames `net_amount_cents` to `net_total_cents`; Airflow tasks stay green while stale fallback views hide the mismatch for 14 hours.',
      artifactTitle: 'contracts/orders_v1.yaml + ci_diff.log',
      artifactCode: `# Producer PR modified Postgres/Avro export without updating contract:
- name: net_amount_cents   # REMOVED in checkout-service PR #412
+ name: net_total_cents    # Silent breaking rename!

# Downstream dbt model & MetricFlow semantic_model still query:
# SUM(COALESCE(net_amount_cents, 0)) / 100.0 AS net_revenue_usd
# Result: 0 errors raised if SELECT reads nullable JSON field, KPI drops to $0.00!`,
      question:
        'Why did a breaking upstream column rename reach production dashboards silently with zero CI block?',
      options: [
        {
          id: 'a',
          label: 'Upstream silently dropped net_amount_cents without a YAML Data Contract CI compatibility diff.',
          explanation:
            'Without an enforced producer-owned YAML Data Contract check + Soda/Great Expectations schema gate in CI, breaking renames slip straight into production and poison downstream marts.',
        },
        {
          id: 'b',
          label: 'MetricFlow semantic definitions cannot aggregate BigQuery numeric fields whenever dbt SQL models rename columns.',
          explanation:
            'MetricFlow compiles valid SQL cleanly for any declared column; the failure occurred because upstream broke the schema contract without CI enforcement.',
        },
        {
          id: 'c',
          label: 'Airflow sensors skip downstream dbt models automatically whenever OpenLineage lineage events lack tags.',
          explanation:
            'OpenLineage emits passive observability metadata and never silently skips Airflow sensors; missing contract enforcement allowed the bad deploy.',
        },
        {
          id: 'd',
          label: 'Soda freshness checks ignore missing columns unless Dagster asset materializations run hourly in prod.',
          explanation:
            'Soda schema checks detect missing columns regardless of orchestrator schedule once wired into CI/CD or Dagster `@asset_check` gates.',
        },
      ],
      correctOptionId: 'a',
      diagnosticKeywords: ['contract', 'schema', 'breaking', 'drop', 'lineage'],
      rootCause:
        'Checkout service shipped an unversioned breaking column rename without an automated Data Contract schema compatibility check in producer CI or a downstream non-null/schema DQ gate.',
      preventionRule:
        'Version producer-owned YAML Data Contracts (`contracts/*.yaml`), block breaking drops/renames in producer CI (`datacontract diff`), fail fast with Soda/Great Expectations/Elementary schema+freshness checks, and map downstream MetricFlow impact via OpenLineage.',
    },
    {
      id: 'priv-lakehouse-crypto-shredding',
      track: 'de',
      severity: 'critical',
      title: 'P1: OLTP `DELETE FROM users` Leaves Erased NIK & MyKad Readable Across Iceberg, Backups & RAG',
      symptom:
        'A fintech marks 1,400 DSAR erasure tickets "Completed" after running SQL `DELETE FROM users`, yet an audit discovers erased customer NIKs, emails, and support transcripts still live in Iceberg snapshots, GCS backups, and pgvector RAG chunks.',
      artifactTitle: 'dsar_worker.py + audit_findings.log',
      artifactCode: `# Current DSAR erasure handler (runs OLTP delete only):
def handle_dsar_erasure(conn, user_id: str) -> None:
    conn.execute("DELETE FROM users WHERE user_id = %s", (user_id,))
    conn.commit()  # Marks DSAR ticket CLOSED!

# Compliance Audit Findings (30 days later):
# - iceberg.silver_users FOR SYSTEM_TIME AS OF '2026-08-01': 1,400 deleted NIKs readable!
# - gs://fintech-worm-backups/pg_dump_20260725.sql.gz: PITR restore resurrects deleted users!
# - pgvector.support_chunks: LLM agent still retrieves erased user chat transcripts!`,
      question:
        'Why did SQL `DELETE FROM users` fail the UU PDP / GDPR Art. 17 erasure audit, and what architecture fixes all stores deterministically?',
      options: [
        {
          id: 'a',
          label: 'Immutable Parquet, WORM backups, and RAG vectors kept plaintext PII; use per-subject DEK shredding + tombstones.',
          explanation:
            'Destroying each subject DEK renders immutable Iceberg snapshots and WORM backups unreadable in O(1), while Kafka tombstones and pgvector subject_id deletes clear streams and RAG.',
        },
        {
          id: 'b',
          label: 'PostgreSQL MVCC keeps deleted tuples readable to Iceberg queries until `VACUUM FULL` rewrites the primary heap.',
          explanation:
            'MVCC dead tuples inside Postgres do not explain why independent GCS Parquet snapshots, WORM backups, and pgvector embeddings retained erased user records.',
        },
        {
          id: 'c',
          label: 'Apache Iceberg disables row-level deletes whenever Parquet row groups are compressed with ZSTD instead of Snappy.',
          explanation:
            'Parquet compression codecs do not disable Iceberg deletes; historical snapshots and immutable backups still preserve plaintext unless encrypted with per-subject DEKs.',
        },
        {
          id: 'd',
          label: 'Running `DELETE` with a parameterized `%s` placeholder skips cascading triggers across downstream GCS object buckets.',
          explanation:
            'Parameterized queries are safe SQL practice; OLTP databases have no built-in cascade into immutable object-store backups, Iceberg history, or vector stores.',
        },
      ],
      correctOptionId: 'a',
      diagnosticKeywords: ['crypto-shredding', 'dek', 'iceberg', 'tombstone', 'backup'],
      rootCause:
        'Naive OLTP SQL `DELETE` leaves unencrypted PII intact across immutable Iceberg/Parquet history, WORM backups (causing PITR resurrection), compacted Kafka topics, and RAG vector indexes.',
      preventionRule:
        'Encrypt PII columns using envelope encryption with a per-subject DEK in KMS so DSAR erasure destroys the DEK in O(1), paired with Kafka tombstones, Iceberg row deletes + snapshot expiration, and pgvector `subject_id` purges while keeping decoupled tax/AML ledgers pseudonymized.',
    },
    {
      id: 'priv-cross-border-residency-leak',
      track: 'gcp',
      severity: 'critical',
      title: 'P2: Unpinned Terraform Module Replicates Indonesia Public PSE & OJK Fintech PII to `us-central1`',
      symptom:
        'To lower monthly cloud spend, an engineer deploys a shared BigQuery dataset (`location = "US"`) and a `us-central1` GCS staging bucket that automatically ingests Indonesian Public PSE citizen records and OJK fintech eKYC data without TIA or Org Policy guards.',
      artifactTitle: 'infra/data_lake.tf + org_policy_audit.log',
      artifactCode: `resource "google_storage_bucket" "kyc_landing" {
  name     = "id-fintech-kyc-landing"
  location = "US-CENTRAL1"   # Chosen for lower unit cost & Always Free!
  uniform_bucket_level_access = true
}

resource "google_bigquery_dataset" "citizen_pse" {
  dataset_id = "pse_public_citizens"
  location   = "US"          # Cross-border export of ID Public PSE + NIK!
}
# Org Policy constraints/gcp.resourceLocations: NOT CONFIGURED`,
      question:
        'What statutory and infrastructure failure did this Terraform configuration trigger for Indonesia Public PSE and OJK/BI fintech workloads?',
      options: [
        {
          id: 'a',
          label: 'Enabling `uniform_bucket_level_access` strips Cloud KMS CMEK keys when GCS buckets replicate across continents.',
          explanation:
            'Uniform bucket-level access hardens IAM permissions and does not strip CMEK; the violation is placing regulated Indonesian PII outside `asia-southeast2` without residency controls.',
        },
        {
          id: 'b',
          label: 'BigQuery `US` multi-region datasets reject 16-digit Indonesian NIK strings unless cast to `BIGNUMERIC` columns.',
          explanation:
            'BigQuery stores string/numeric IDs identically in every region; the incident is an unlawful cross-border residency breach under PP 71/2019 and UU PDP / PP 33/2026.',
        },
        {
          id: 'c',
          label: 'GCP bills 10x egress fees on `us-central1` buckets whenever Indonesian clients connect over TLS 1.3.',
          explanation:
            'TLS 1.3 has no surcharge; in fact `us-central1` was chosen precisely because unit compute/storage is cheaper than Jakarta, violating statutory data residency.',
        },
        {
          id: 'd',
          label: 'Missing `resourceLocations` Org Policy sent Public PSE & OJK PII to US, violating PP 71/2019 & PP 33/2026.',
          explanation:
            'Indonesia PP 71/2019 mandates domestic storage (`asia-southeast2` Jakarta) for Public PSE, and OJK/BI fintech + PP 33/2026 require regional residency or formal approval + safeguards/DPIA.',
        },
      ],
      correctOptionId: 'd',
      diagnosticKeywords: ['residency', 'asia-southeast2', 'pp 71/2019', 'resourcelocations', 'ojk'],
      rootCause:
        'Absence of GCP Organization Policy `constraints/gcp.resourceLocations` allowed cost-motivated Terraform defaults (`US` / `us-central1`) to export regulated Indonesian Public PSE and OJK/BI fintech PII outside `asia-southeast2`.',
      preventionRule:
        'Enforce `constraints/gcp.resourceLocations` (`in:asia-southeast2-locations` for Indonesia PSE/fintech prod, `europe-west1` for EU), verify region pinning in Terraform CI, and keep `us-central1` Always Free strictly for 100% synthetic zero-PII labs.',
    },
  ],
};
