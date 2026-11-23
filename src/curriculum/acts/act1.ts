import type { ActDefinition, CapstoneDefinition } from '../types';

export const ACT_1: ActDefinition = {
  id: 'act-1',
  number: 1,
  title: 'Data Engineering & Polyglot Storage Foundations',
  subtitle: 'Columnar Parquet & Arrow, Medallion SCD-2 modeling, DuckDB/Polars, Airflow, BigQuery & Polyglot Storage Selection',
  accent: '#f97316',
  professions: ['de', 'gcp', 'systems'],
  summary:
    'Master modern batch and analytical engineering from storage physics upward: understand Parquet/Arrow vs B-Tree/LSM engines, model Bronze/Silver/Gold Medallion tables with SCD Type 2 history, crush 1-100 GB workloads with single-node DuckDB/Polars lazy pushdown, orchestrate without Cloud Composer bill shocks, tame BigQuery partitioning ($6.25/TiB guardrails), and pick cleanly between Postgres, Redis, Cassandra, DuckDB, and BigQuery.',
  prerequisites: ['Act 0 (Linux/TLS, Strict Python, SQL EXPLAIN & Solo Git)'],
  capstoneId: 'cap-01',
  chapters: [
    {
      id: 'ch-1-1',
      actId: 'act-1',
      number: '1.1',
      title: 'Storage Engines & Columnar Internals -- Parquet, Arrow, B-Tree vs LSM',
      subtitle: 'Row vs columnar layout, Dictionary/RLE compression, min/max zonemaps, zero-copy Arrow & LSM compaction',
      estimatedMinutes: 35,
      professions: ['de', 'systems'],
      painFirst: {
        headline: 'A 12 GB CSV analytics script OOMs at 42 GB RAM while Spark spends 45s just booting JVM executors',
        scenario:
          'Your analytics team reads raw daily CSVs in Pandas to aggregate 3 columns out of 45. Pandas expands Python string objects 3.4x and OOM-kills your 32 GB workstation. Someone rewrites the job on a cloud cluster, burning money and waiting 45 seconds per run on executor startup -- even though Parquet + DuckDB/Polars answers the exact same query in 0.4 seconds on one laptop.',
        failureCost:
          '10x-50x unnecessary storage reads, multi-GB RAM spikes on simple projections, and expensive distributed cluster overhead for small/medium datasets.',
      },
      sections: [
        {
          heading: '1. Row Stores (OLTP) vs Columnar Formats (Parquet & Apache Arrow)',
          paragraphs: [
            'Row-oriented tables store all columns of one record contiguously on disk pages (`row1[id, email, ts, amount], row2[...]`). That layout makes single-row `INSERT` or `SELECT * WHERE id = ?` fast in PostgreSQL because one page fetch retrieves the entire entity, yet forces analytical queries needing `SUM(amount)` to haul every unused wide column off disk.',
            'Apache Parquet flips storage orientation inside Row Groups (~128 MB uncompressed). Each Column Chunk stores contiguous values of one column type, allowing Dictionary Encoding, Run-Length Encoding (RLE), and Zstd/Snappy compression to shrink files by ~4x-10x while letting readers skip 90% of columns via projection pushdown. In RAM, Apache Arrow uses a standardized columnar buffer layout so DuckDB, Polars, and PyArrow share tables via C pointers with zero serialization overhead.',
          ],
          bullets: [
            'Row Group Footers: Parquet stores per-column `min` / `max` statistics (zonemaps) in the file footer so engines skip non-matching Row Groups before reading data bytes.',
            'Dictionary + RLE: Low-cardinality columns like `country="MY"` compress down to tiny integer dictionary IDs + run lengths.',
            'Zero-Copy Arrow: Passing an Arrow table between Polars and DuckDB moves memory pointers rather than copying or pickling Python objects.',
          ],
          takeaway:
            'Use row storage for point OLTP mutations and columnar Parquet/Arrow for analytical scans that touch few columns across millions of rows.',
        },
        {
          heading: '2. B-Trees (Postgres) vs LSM-Trees (RocksDB / Cassandra)',
          paragraphs: [
            'OLTP engines make a fundamental physical tradeoff between read latency and random write throughput. PostgreSQL B-Trees maintain sorted 8-KB pages updated in place -- yielding predictable O(log N) point/range reads, at the cost of random disk I/O and page splits under massive write ingestion.',
            'Log-Structured Merge Trees (LSM-Trees) used in RocksDB, Cassandra, and ScyllaDB turn random writes into sequential appends: every write appends to a sequential Write-Ahead Log (WAL) plus an in-memory sorted MemTable, flushing immutable sorted SSTables to disk later. Background compaction merges overlapping SSTables and purges tombstones -- delivering blazing write throughput while trading higher read/space amplification if bloom filters miss.',
          ],
          bullets: [
            'B-Tree strengths: predictable p99 reads, simple MVCC page lookups, ideal for relational OLTP (PostgreSQL / Cloud SQL).',
            'LSM-Tree strengths: massive append/write bursts across NVMe/SSD without random in-place page rewrites (Cassandra, RocksDB, Flink state).',
            'Watch out in LSM engines: compaction storms steal CPU/I/O if write velocity outpaces background compaction, and uncompacted tombstones slow range scans.',
          ],
          takeaway:
            'Choose B-Trees for read-balanced ACID queries and LSM-Trees when sustained high-velocity writes dominate.',
        },
        {
          heading: '3. The Small-Files Problem on Object Storage',
          paragraphs: [
            'Object stores (GCS, S3, MinIO) do not behave like POSIX filesystems: every `LIST` and `GET` object call carries tens of milliseconds of HTTP overhead. Writing one tiny 50-KB Parquet file per minute produces 43,200 files/month -- forcing query planners to spend minutes just opening footers.',
            'Target roughly 128 MB to 512 MB per Parquet file via batching or Iceberg compaction so sequential HTTP range reads amortize metadata overhead and Row Group zonemaps work effectively.',
          ],
          bullets: [
            'Micro-batch streams should write to a fast landing tier or run periodic compaction (`rewrite_data_files`) to coalesce tiny files.',
            'Read Parquet footers in one suffix range request rather than issuing thousands of per-file `HEAD`/`GET` metadata calls.',
          ],
          takeaway:
            'Target 128-512 MB Parquet files on GCS/S3; thousands of KB-sized Parquet files cripple query planners.',
        },
      ],
      visuals: [
        {
          kind: 'formula-explorer',
          id: 'formula-ch-1-1-storage-io',
          formulaId: 'storage-io-scan',
          title: 'Storage I/O & Peak RAM Explorer: Pandas vs Polars Lazy vs DuckDB vs Spark',
          subtitle: 'Adjust dataset GB, column projection, row selectivity, and CSV vs Parquet format to see exact memory and scan scaling.',
        },
        {
          kind: 'animated-flow',
          id: 'flow-ch-1-1-parquet-lsm',
          title: 'Storage Internals: Row OLTP (B-Tree) & High-Write LSM vs Columnar Parquet/Arrow',
          subtitle: 'Compare how data flows through transactional storage engines versus analytical columnar compaction.',
          nodes: [
            {
              id: 'n-row',
              label: 'OLTP Mutation Stream',
              sublabel: 'Point INSERT / UPDATE / GET',
              lane: 0,
              badge: 'Traffic',
              accent: 'blue',
              detail:
                'Incoming application transactions: point lookups, order writes, and sensor/event streams.',
            },
            {
              id: 'n-col',
              label: 'Parquet Row Groups',
              sublabel: 'RLE/Dict + Min/Max Footer',
              lane: 0,
              badge: 'Columnar Disk',
              accent: 'orange',
              detail:
                'Stores 128 MB row groups split into column chunks with footer zonemaps for skipping irrelevant blocks.',
            },
            {
              id: 'n-arrow',
              label: 'Apache Arrow RAM Buffers',
              sublabel: 'Zero-copy SIMD vectors',
              lane: 0,
              badge: 'In-Memory',
              accent: 'green',
              detail:
                'Canonical columnar RAM format shared across Polars, DuckDB, and PyArrow without copy/serialization.',
            },
            {
              id: 'n-btree',
              label: 'B-Tree (PostgreSQL)',
              sublabel: 'Sorted in-place 8KB pages',
              lane: 1,
              badge: 'Read/ACID',
              accent: 'green',
              detail:
                'Balanced tree pages optimize predictable point and range reads plus ACID transactional joins.',
            },
            {
              id: 'n-lsm',
              label: 'LSM MemTable + WAL',
              sublabel: 'Sequential write absorption',
              lane: 2,
              badge: 'Write-Opt',
              accent: 'purple',
              detail:
                'Absorbs high write rates sequentially into WAL + sorted MemTable before flushing immutable SSTables.',
            },
            {
              id: 'n-comp',
              label: 'SSTable Compaction',
              sublabel: 'Merge levels + purge deletes',
              lane: 2,
              badge: 'Background',
              accent: 'yellow',
              detail:
                'Merges SSTables asynchronously and exports cold snapshots cleanly into compacted 128-512 MB Parquet.',
            },
          ],
          edges: [
            { from: 'n-row', to: 'n-col', label: 'Batch Analytical Dump', animated: true },
            { from: 'n-col', to: 'n-arrow', label: 'Zero-Copy Projection', animated: true },
            { from: 'n-row', to: 'n-btree', label: 'ACID Point Lookup', animated: true },
            { from: 'n-row', to: 'n-lsm', label: 'Sequential Append', animated: true },
            { from: 'n-lsm', to: 'n-comp', label: 'Flush SSTables', animated: true },
            { from: 'n-comp', to: 'n-col', label: 'Cold Parquet Export', dashed: true },
          ],
          steps: [
            {
              title: 'Step 1: Analytical Columnar Packing (Parquet)',
              activeNodeIds: ['n-row', 'n-col'],
              activeEdgeIndices: [0],
              caption:
                'Batch exports group rows into ~128 MB Parquet Row Groups compressed column-by-column with RLE/Dictionary encoding.',
            },
            {
              title: 'Step 2: Zero-Copy Arrow Vectorized Scans',
              activeNodeIds: ['n-col', 'n-arrow'],
              activeEdgeIndices: [1],
              caption:
                'DuckDB and Polars read ONLY projected columns and non-pruned Row Groups directly into Apache Arrow memory buffers.',
            },
            {
              title: 'Step 3: Read-Optimized ACID B-Tree Path',
              activeNodeIds: ['n-row', 'n-btree'],
              activeEdgeIndices: [2],
              caption:
                'Transactional queries hit PostgreSQL B-Trees for predictable O(log N) lookups and ACID foreign-key integrity.',
            },
            {
              title: 'Step 4: Write-Optimized LSM & Compaction -> Parquet',
              activeNodeIds: ['n-row', 'n-lsm', 'n-comp', 'n-col'],
              activeEdgeIndices: [3, 4, 5],
              caption:
                'High-ingest LSM engines absorb sequential writes via WAL + MemTable, compact SSTables, and archive historical slices to Parquet.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Raw Eager CSV Read vs Columnar Parquet Projection Pushdown',
          language: 'python',
          badLabel: 'Eager Pandas CSV (Reads All 45 Columns)',
          badCode: `import pandas as pd

# Reads and parses 100% of CSV columns into Python objects (3.4x RAM bloat!)
df = pd.read_csv("s3://lake/orders_12gb.csv")
res = df[df["country"] == "MY"].groupby("merchant_id")["amount_cents"].sum()`,
          goodLabel: 'Polars Lazy Parquet Scan (Prunes Columns & Row Groups)',
          goodCode: `import polars as pl

# Reads ONLY 3 columns + skips non-MY row groups using Parquet zonemaps
res = (
    pl.scan_parquet("data/orders/*.parquet")
    .filter(pl.col("country") == "MY")
    .select(["merchant_id", "amount_cents"])
    .group_by("merchant_id")
    .agg(pl.col("amount_cents").sum())
    .collect(streaming=True)
)`,
          explanation:
            'Converting raw CSVs to Parquet once and querying lazily reads only matching Row Groups and needed columns, dropping RAM usage by >90%.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Parquet Footer Layout & Row Group Zonemap Pruning Math',
          summary:
            'How readers know which byte ranges to skip before downloading bulk data from disk or GCS.',
          formula: 'Bytes_Read = File_Bytes * (Cols_Selected / Total_Cols) * (Matching_RowGroups / Total_RowGroups)',
          deepDive: [
            'Every Parquet file ends with a magic 4-byte `PAR1` signature and a Thrift-encoded FileMetadata footer containing column schemas, byte offsets, and per-Row-Group min/max statistics.',
            'Sorting data by your frequent filter key (`dt`, `tenant_id`, `country`) before writing tightens each Row Group\'s `[min, max]` interval so almost all non-matching groups are skipped.',
            'Unclustered UUIDs scatter every value across every Row Group (`min=0000...`, `max=ffff...`), disabling min/max pruning inside that column.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud Storage (GCS)', 'BigQuery', 'Cloud Run Jobs'],
        pattern:
          'Store compacted 128-512 MB Zstd Parquet files in GCS Standard buckets (`dt=YYYY-MM-DD/`), and run Polars/DuckDB transformations inside ephemeral Cloud Run Jobs or query externally from BigQuery.',
        creditGuardrail:
          'Avoid writing thousands of tiny KB Parquet files into GCS -- Class A/B operations and slow `LIST` calls add latency and billing noise. Compact locally before uploading.',
      },
      quiz: [
        {
          id: 'q-1-1-1',
          question:
            'Why does querying `SELECT merchant_id, SUM(amount_cents) FROM orders.parquet WHERE dt = \'2026-11-22\'` read dramatically less disk I/O than querying the same table in CSV?',
          options: [
            {
              id: 'a',
              label: 'Parquet reads only the referenced columns AND uses Row Group footer min/max statistics to skip non-matching blocks.',
              explanation:
                'Correct! Projection pushdown ignores the other columns, while zonemap predicate pushdown skips non-matching Row Groups.',
            },
            {
              id: 'b',
              label: 'Parquet automatically builds a PostgreSQL B-Tree index inside CSV files.',
              explanation: 'Incorrect: Parquet uses columnar chunks and footer statistics, not B-Tree pages.',
            },
            {
              id: 'c',
              label: 'CSV requires GPU decompression on Linux.',
              explanation: 'Incorrect: CSV is plain text parsed row-by-row on CPU.',
            },
            {
              id: 'd',
              label: 'Parquet drops decimal precision to compress integers.',
              explanation: 'Incorrect: Parquet compression (RLE/Dictionary/Zstd) is lossless.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-1-2',
          question:
            'Which storage engine architecture trades background compaction overhead for ultra-high sequential write ingestion?',
          options: [
            { id: 'a', label: 'In-place B-Tree pages', explanation: 'Incorrect: B-Trees update sorted pages in place.' },
            {
              id: 'b',
              label: 'LSM-Tree (WAL + sorted MemTable + immutable SSTables)',
              explanation:
                'Correct! LSM-Trees absorb writes sequentially into WAL + MemTable and merge SSTables asynchronously.',
            },
            { id: 'c', label: 'Uncompressed CSV append', explanation: 'Incorrect: CSV has no indexed lookup engine.' },
            { id: 'd', label: 'SQLite in-memory cache', explanation: 'Incorrect: not a persistent distributed write engine.' },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-1-1-3',
          question:
            'What causes the "small files problem" when streaming data directly into GCS/S3 Parquet?',
          options: [
            {
              id: 'a',
              label: 'Thousands of KB-sized Parquet files trigger slow object LIST/GET overhead and excessive footer parsing; compact to ~128-512 MB targets.',
              explanation:
                'Correct! Per-object network/metadata overhead dominates actual row reading when files are tiny.',
            },
            {
              id: 'b',
              label: 'Parquet files smaller than 1 MB cannot store UTF-8 strings.',
              explanation: 'Incorrect: tiny Parquet files are valid, just severely slow to enumerate and open.',
            },
            {
              id: 'c',
              label: 'Apache Arrow throws OOM when reading small files.',
              explanation: 'Incorrect: the bottleneck is metadata/HTTP latency, not RAM.',
            },
            {
              id: 'd',
              label: 'GCS forbids more than 100 files per bucket.',
              explanation: 'Incorrect: GCS supports billions of objects, but listing/opening tiny ones bottlenecks planners.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-de-09', 'fc-de-12'],
      relatedDrillIds: ['de-duckdb-polars-oom-collect'],
      relatedLabTrack: 'de',
    },
    {
      id: 'ch-1-2',
      actId: 'act-1',
      number: '1.2',
      title: 'Dimensional Modeling, SCD Type 2, Medallion & Data Contracts',
      subtitle: 'Fact grain, Star Schema, Bronze/Silver/Gold isolation, uuid5 contracts & SCD-2 time accuracy',
      estimatedMinutes: 35,
      professions: ['de'],
      painFirst: {
        headline: 'Updating a merchant\'s fee tier in place rewrites last year\'s historical revenue audit',
        scenario:
          'When a high-volume merchant upgrades from `Standard` to `Enterprise` on Nov 15, your warehouse overwrites `dim_merchant.tier` in place (SCD Type 1). Three weeks later, Finance runs an audit comparing Q3 Enterprise vs Standard margin -- and every Q3 order now attributes to `Enterprise`, corrupting executive reporting.',
        failureCost:
          'Broken historical attribution across financial reports, impossible compliance audits, and destructive full-table rebuilds whenever an upstream column shifts.',
      },
      sections: [
        {
          heading: '1. Fact Grain, Star Schema & Medallion Isolation',
          paragraphs: [
            'Every reliable dimensional model starts by declaring the exact **grain** of the Fact table: "one row per order line item" or "one row per settled payment attempt." Facts store immutable quantitative measurements (`amount_cents`, `fee_cents`, `event_ts`) plus foreign keys to descriptive Dimensions (`dim_merchant`, `dim_date`). Keeping a flat Star Schema (one hop from Fact to Dimension) beats over-normalized Snowflake chains for analytical query speed and BI clarity.',
            'The Medallion architecture enforces clean failure blast-radius isolation across three layers: **Bronze** lands raw upstream payloads untouched + ingestion metadata so you can always replay; **Silver** enforces strict Pydantic/SQL contracts, generates deterministic `uuid5` keys, coerces UTC timestamps, and routes broken rows to Quarantine; **Gold** builds dimensional Star Schemas and business KPIs.',
          ],
          bullets: [
            'Never overwrite Bronze raw files during Silver/Gold bug fixes -- fixing a transformation bug should simply re-derive Silver/Gold from immutable Bronze.',
            'Enforce schema drift contracts at the Bronze -> Silver boundary: additive nullable columns may pass with alerts, while broken primary keys or negative amounts quarantine immediately.',
            'Include explicit `payload_version` or `_batch_seq` so correction replays supersede stale Silver/Gold rows deterministically.',
          ],
          takeaway:
            'Declare Fact grain first, isolate immutable raw truth in Bronze, validate contracts into Silver, and model clean Star Schemas in Gold.',
        },
        {
          heading: '2. Slowly Changing Dimension Type 2 (SCD-2)',
          paragraphs: [
            'When dimension attributes change over time (merchant tier, customer country, fee basis points), **SCD Type 2** preserves full historical truth by inserting a new versioned dimension row instead of overwriting the old row. Each row carries `valid_from`, `valid_to` (`9999-12-31T23:59:59Z` for active rows), `is_current`, a deterministic surrogate key `merchant_sk = uuid5(merchant_id + valid_from)`, and a content `row_hash` over tracked attributes.',
            'When joining a historical Fact (`order_ts = 2026-10-02`) to `dim_merchant_scd2`, either store the active `merchant_sk` at ingestion time OR run a half-open range join (`fact.order_ts >= dim.valid_from AND fact.order_ts < dim.valid_to`). That guarantees historical facts always match the exact merchant attributes valid at that timestamp.',
          ],
          bullets: [
            'Hash ONLY tracked business columns into `row_hash` (exclude metadata like `_ingested_at`) so unchanged replays emit zero spurious new versions.',
            'Maintain strict invariant: for every `natural_key`, EXACTLY ONE row has `is_current = true` (`valid_to = 9999-12-31`), and `[valid_from, valid_to)` windows never overlap.',
            'Use half-open intervals `[valid_from, valid_to)` so consecutive versions share exact boundary timestamps without matching twice on equality.',
          ],
          takeaway:
            'SCD Type 2 uses half-open `[valid_from, valid_to)` intervals and `row_hash` diffs so historical facts always reflect point-in-time dimension state.',
        },
        {
          heading: '3. Deterministic `uuid5` Surrogate Keys & Replay Idempotency',
          paragraphs: [
            'Using `uuid4()` or autoincrement database sequences inside ETL scripts breaks idempotency because running the same day twice yields different foreign keys! Computing `uuid.uuid5(NAMESPACE, f"{source}:{natural_id}:{valid_from}")` produces identical surrogate keys across laptops, retries, and backfills.',
            'Remember the lesson from Act 0: deterministic keys guarantee duplicate detection, which means blind `INSERT ... ON CONFLICT DO NOTHING` will ignore correction backfills (`de-uuid5-do-nothing-starvation`). Compare `row_hash` and `payload_version` explicitly during Silver/Gold merges so identical replays no-op while corrected payloads update cleanly.',
          ],
          bullets: [
            'Partition Gold Facts by `dt=YYYY-MM-DD` and replace entire daily partitions atomically on backfill.',
            'Run automated Data Quality assertions after every Gold build: `COUNT(*) WHERE is_current = true` equals `COUNT(DISTINCT natural_id)`.',
          ],
          takeaway:
            'Deterministic `uuid5` keys plus content `row_hash` checks make every Medallion rerun safely repeatable.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'flow-ch-1-2-medallion-scd2',
          title: 'Medallion Contract Flow: Bronze -> Silver Quarantine -> SCD-2 Gold Mart',
          subtitle: 'Step through immutable raw landing, schema/Decimal contract filtering, SCD-2 version closing, and Star Schema point-in-time joins.',
          nodes: [
            {
              id: 'n-raw',
              label: 'Raw CSV / Kafka CDC',
              sublabel: 'Untrusted upstream feeds',
              lane: 0,
              badge: 'Source',
              accent: 'blue',
              detail:
                'Upstream order facts and merchant attribute mutations arriving out-of-order or with schema drift.',
            },
            {
              id: 'n-bronze',
              label: 'Bronze Layer (Immutable)',
              sublabel: 'Raw Parquet + _ingested_at',
              lane: 0,
              badge: 'Bronze',
              accent: 'yellow',
              detail:
                'Append-only raw archive. Never overwritten in-place, allowing deterministic replay whenever Silver logic improves.',
            },
            {
              id: 'n-silver',
              label: 'Silver Contract Layer',
              sublabel: 'uuid5 + Decimal + dedup',
              lane: 0,
              badge: 'Silver',
              accent: 'orange',
              detail:
                'Validates types, normalizes UTC timestamps, hashes tracked columns (`row_hash`), and strips bad rows.',
            },
            {
              id: 'n-quar',
              label: 'Quarantine Parquet',
              sublabel: 'Negative money / null PKs',
              lane: 2,
              badge: 'DLQ',
              accent: 'red',
              detail:
                'Captures contract violations with error reason and source file/offset for engineering triage.',
            },
            {
              id: 'n-scd2',
              label: 'Gold dim_merchant_scd2',
              sublabel: 'valid_from / valid_to / current',
              lane: 1,
              badge: 'SCD Type 2',
              accent: 'purple',
              detail:
                'Closes old row (`valid_to = change_ts`, `is_current = false`) when `row_hash` changes and inserts new active version.',
            },
            {
              id: 'n-gold',
              label: 'Gold Star Fact Mart',
              sublabel: 'dt=YYYY-MM-DD partitioned',
              lane: 1,
              badge: 'Gold',
              accent: 'green',
              detail:
                'Joins historical facts to exact `[valid_from, valid_to)` dimension surrogate keys for accurate BI reporting.',
            },
          ],
          edges: [
            { from: 'n-raw', to: 'n-bronze', label: '1. Land Raw Unmodified', animated: true },
            { from: 'n-bronze', to: 'n-silver', label: '2a. Valid Contract', animated: true },
            { from: 'n-bronze', to: 'n-quar', label: '2b. Schema Drift / Bad', dashed: true },
            { from: 'n-silver', to: 'n-scd2', label: '3. Hash Diff -> Close/Open', animated: true },
            { from: 'n-silver', to: 'n-gold', label: '4. Fact Grain Rows', animated: true },
            { from: 'n-scd2', to: 'n-gold', label: '5. PIT Range Join', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Immutable Raw Bronze Landing',
              activeNodeIds: ['n-raw', 'n-bronze'],
              activeEdgeIndices: [0],
              caption:
                'Raw feeds land unmodified in Bronze Parquet with ingestion timestamps so downstream stages remain infinitely replayable.',
            },
            {
              title: 'Step 2: Contract Gate Routes Poison Pills to Quarantine',
              activeNodeIds: ['n-bronze', 'n-quar'],
              activeEdgeIndices: [2],
              caption:
                'Records failing non-null PK, Decimal, or schema checks divert to Quarantine instead of poisoning Gold.',
            },
            {
              title: 'Step 3: Silver Standardization & Content Hashing',
              activeNodeIds: ['n-bronze', 'n-silver'],
              activeEdgeIndices: [1],
              caption:
                'Valid rows receive deterministic `uuid5` keys, exact integer/Decimal money, and a content `row_hash` over tracked attributes.',
            },
            {
              title: 'Step 4: SCD Type 2 Transition on `row_hash` Change',
              activeNodeIds: ['n-silver', 'n-scd2'],
              activeEdgeIndices: [3],
              caption:
                'Only when `row_hash` differs from the active row does Gold close the old version and open a new `is_current=true` row.',
            },
            {
              title: 'Step 5: Historical Point-in-Time Gold Join',
              activeNodeIds: ['n-silver', 'n-scd2', 'n-gold'],
              activeEdgeIndices: [4, 5],
              caption:
                'Facts match `dim_merchant_scd2` via `[valid_from, valid_to)`, preserving exact historical fees and tiers.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Destructive SCD Type 1 Overwrite vs Idempotent SCD Type 2 SQL Merge',
          language: 'sql',
          badLabel: 'SCD Type 1 Overwrite (Corrupts Historical Facts)',
          badCode: `-- Destroys merchant's prior tier across all historical Q1-Q3 orders!
INSERT INTO dim_merchant (merchant_id, tier, fee_bps)
VALUES ('m_100', 'enterprise', 150)
ON CONFLICT (merchant_id) DO UPDATE
SET tier = EXCLUDED.tier, fee_bps = EXCLUDED.fee_bps;`,
          goodLabel: 'SCD Type 2 Half-Open Interval + Hash Diff',
          goodCode: `-- 1. Close current active row ONLY if tracked row_hash actually changed
UPDATE dim_merchant_scd2 AS tgt
SET valid_to = src.change_ts,
    is_current = FALSE
FROM silver_merchant_updates AS src
WHERE tgt.merchant_id = src.merchant_id
  AND tgt.is_current = TRUE
  AND tgt.row_hash <> src.row_hash;

-- 2. Insert new active version if new merchant OR previous version just closed
INSERT INTO dim_merchant_scd2 (
    merchant_sk, merchant_id, tier, fee_bps, row_hash, valid_from, valid_to, is_current
)
SELECT src.merchant_sk, src.merchant_id, src.tier, src.fee_bps, src.row_hash,
       src.change_ts, TIMESTAMPTZ '9999-12-31 23:59:59Z', TRUE
FROM silver_merchant_updates AS src
LEFT JOIN dim_merchant_scd2 AS active
  ON active.merchant_id = src.merchant_id AND active.is_current = TRUE
WHERE active.merchant_sk IS NULL;`,
          explanation:
            'Checking `tgt.row_hash <> src.row_hash` makes repeated identical runs completely idempotent (0 new rows), while genuine tier changes close the old `[valid_from, valid_to)` window cleanly without losing history.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Half-Open Intervals `[valid_from, valid_to)` & SCD-2 Quality Invariants',
          summary:
            'Why closed `[valid_from, valid_to]` breaks exact timestamp joins and the two SQL assertions every Gold job must run.',
          formula: 'Join: fact.ts >= dim.valid_from AND fact.ts < dim.valid_to  |  SUM(is_current::int) == 1 per natural_id',
          deepDive: [
            'If version 1 ends at `2026-11-15 00:00:00Z` and version 2 starts at `2026-11-15 00:00:00Z`, `BETWEEN valid_from AND valid_to` duplicates any fact timestamped right at midnight!',
            'Using `fact.ts >= valid_from AND fact.ts < valid_to` guarantees zero overlap and zero gap.',
            'Assert post-run: zero rows where `is_current = true` count > 1 for the same `merchant_id`, and zero adjacent interval overlaps via `LAG(valid_to) OVER (PARTITION BY merchant_id ORDER BY valid_from)`.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-1-2-1',
          question:
            'Why must a historical Fact table join to an SCD Type 2 dimension using `fact.ts >= dim.valid_from AND fact.ts < dim.valid_to` instead of `BETWEEN`?',
          options: [
            {
              id: 'a',
              label: '`BETWEEN` is inclusive on both ends, causing an event at the exact transition timestamp to match TWO dimension rows and double-count revenue.',
              explanation:
                'Correct! Half-open intervals `[valid_from, valid_to)` guarantee mutually exclusive version ranges.',
            },
            {
              id: 'b',
              label: '`BETWEEN` does not support timestamps in SQL.',
              explanation: 'Incorrect: `BETWEEN` works on timestamps, which is why its inclusive upper bound creates duplicate matches.',
            },
            {
              id: 'c',
              label: 'SCD Type 2 stores only current rows.',
              explanation: 'Incorrect: SCD Type 1 keeps only current state; SCD Type 2 keeps full history.',
            },
            {
              id: 'd',
              label: 'Half-open intervals force PostgreSQL to skip indexes.',
              explanation: 'Incorrect: `>=` and `<` are standard sargable B-Tree range operators.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-2-2',
          question:
            'How do you keep an SCD Type 2 pipeline idempotent when the exact same daily merchant snapshot runs twice?',
          options: [
            {
              id: 'a',
              label: 'Compare a deterministic `row_hash` of tracked business attributes (excluding `_ingested_at`) and open a new version ONLY when `row_hash` differs from the active row.',
              explanation:
                'Correct! Excluding batch metadata from `row_hash` ensures identical replays produce zero duplicate SCD-2 versions.',
            },
            {
              id: 'b',
              label: 'Include `datetime.now()` inside `row_hash` so every run inserts fresh rows.',
              explanation: 'Incorrect: hashing ingestion time breaks idempotency and explodes version count.',
            },
            {
              id: 'c',
              label: 'Use `uuid4()` for surrogate keys and append blindly.',
              explanation: 'Incorrect: random keys + blind inserts violate single-active-row invariants.',
            },
            {
              id: 'd',
              label: 'Drop the Bronze layer after every run.',
              explanation: 'Incorrect: Bronze must remain immutable for safe backfills.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-2-3',
          question:
            'In Medallion architecture, what belongs in Bronze vs Silver vs Gold?',
          options: [
            {
              id: 'a',
              label: 'Bronze: immutable raw landing + ingest metadata; Silver: contract-validated, typed, deduplicated entities + quarantine; Gold: dimensional Star Schemas & business KPI marts.',
              explanation:
                'Correct! This separation isolates schema bugs and allows deterministic Silver/Gold replays directly from Bronze.',
            },
            {
              id: 'b',
              label: 'Bronze stores only dropped invalid rows; Gold stores raw JSON strings.',
              explanation: 'Incorrect: quarantine holds invalid records, while Gold holds clean modeled analytics.',
            },
            {
              id: 'c',
              label: 'Silver must always delete Bronze rows after processing.',
              explanation: 'Incorrect: Bronze stays immutable for replayability.',
            },
            {
              id: 'd',
              label: 'Gold must stay normalized to 5th Normal Form with 12-way joins.',
              explanation: 'Incorrect: Gold analytics favor clean Star Schemas (facts + dimensions).',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-de-02', 'fc-de-13'],
      relatedDrillIds: ['de-uuid5-do-nothing-starvation', 'de-postgres-uuid-mock-drift'],
      relatedExercisePath: 'exercises/python/',
      relatedLabTrack: 'de',
    },
    {
      id: 'ch-1-3',
      actId: 'act-1',
      number: '1.3',
      title: 'Modern Single-Node Pipelines -- DuckDB, Polars LazyFrames & dbt',
      subtitle: '10-50x faster vectorized single-node analytics, lazy pushdown vs eager .collect() OOM & dbt MERGE',
      estimatedMinutes: 35,
      professions: ['de', 'gcp'],
      painFirst: {
        headline: 'Calling .collect() before .filter() OOMs a 16 GB laptop, while a Spark cluster wastes 4 minutes on 18 GB',
        scenario:
          'You spin up an Apache Spark cluster to process 18 GB of Parquet events -- paying $4/hr and waiting minutes per job for JVM executors and network shuffles. An engineer converts the job to Polars locally, calls `pl.scan_parquet(...).collect().filter(...)`, and immediately hits Linux OOM `Exit 137` because `.collect()` materialized all 60 columns in RAM before the filter ran.',
        failureCost:
          'Paying cluster taxes for single-node datasets, plus avoidable out-of-memory worker crashes from eager materialization anti-patterns.',
      },
      sections: [
        {
          heading: '1. Why Single-Node Vectorized Engines Crush Clusters on 1-100 GB Data',
          paragraphs: [
            'Modern workstations and single cloud containers routinely pack 8-64 vCPUs, 16-128 GB RAM, and multi-GB/s NVMe SSDs. Distributed JVM engines like Spark were built for multi-terabyte clusters with slow spinning disks -- when run on 1-100 GB Parquet datasets, Spark\'s JVM startup, Catalyst planning, serialization, and network shuffles cost 10x-50x more wall time than reading locally.',
            'DuckDB (C++ vectorized SQL engine) and Polars (Rust multi-threaded Arrow engine) process columnar batches in CPU L1/L2 cache using SIMD instructions and spill cleanly to NVMe when intermediate hash joins or sorts exceed RAM. Save distributed Spark for genuinely multi-terabyte scale or multi-hour cross-node shuffles.',
          ],
          bullets: [
            'Vectorized Execution: Operating on contiguous 2,048-element Arrow column vectors eliminates per-row Python interpreter loops.',
            'Out-of-Core Streaming: DuckDB (`SET memory_limit=\'4GB\'`) and Polars (`collect(streaming=True)` / `sink_parquet()`) process datasets larger than physical RAM.',
            'Zero Cluster Tax: Sub-second startup in `uv run python` or serverless Cloud Run Jobs instead of provisioning idle worker nodes.',
          ],
          takeaway:
            'Reach for DuckDB or Polars LazyFrames first for 1-100 GB workloads; reserve distributed clusters for when data outgrows one machine.',
        },
        {
          heading: '2. Lazy Query Optimization vs the Eager `.collect()` OOM Trap',
          paragraphs: [
            'In Polars, `pl.read_parquet()` is eager: it loads the entire file into RAM right away. By contrast, `pl.scan_parquet()` builds a logical query graph (`LazyFrame`) without reading data bytes yet. The query optimizer fuses `.filter()` predicates and `.select()` column projections directly into the Parquet reader so excluded columns and Row Groups never enter memory.',
            'Calling `.collect()` mid-pipeline breaks that optimization barrier! Everything upstream materializes eagerly into RAM before downstream filters run. Always chain `.scan_parquet()`, `.filter()`, `.with_columns()`, `.select()`, and joins lazily, verify pushdown with `.explain()`, and call `.collect(streaming=True)` or `.sink_parquet()` once at the very end.',
          ],
          bullets: [
            'Always inspect `lf.explain()` in tests/notebooks -- confirm `SELECTION:` and `PROJECT x/N COLUMNS` appear inside the `Parquet SCAN` leaf node.',
            'Replace `pl.read_parquet("*.parquet").filter(...)` with `pl.scan_parquet("*.parquet").filter(...).collect(streaming=True)`.',
            'In DuckDB, write nested CTEs or views and run `EXPLAIN` to verify Hive partition pruning (`dt=2026-11-22`) and filter pushdown.',
          ],
          takeaway:
            'Keep transformations lazy all the way to `.sink_parquet()` or `.collect(streaming=True)`; early `.collect()` triggers OOM `Exit 137`.',
        },
        {
          heading: '3. dbt Modularity, Incremental `MERGE` & Partition Swaps',
          paragraphs: [
            'As single-node SQL grows from one script to 30 models, dbt (Data Build Tool) pairs cleanly with `dbt-duckdb` locally or `dbt-bigquery` in cloud. Each SQL model defines a single `SELECT` DAG node with automatic dependency ordering (`ref()`), schema/uniqueness tests (`unique`, `not_null`, custom singular SQL assertions), and documentation.',
            'For large incremental tables, prefer partition overwrite (`insert_overwrite` on `dt=YYYY-MM-DD`) or version-guarded `MERGE` over naive `APPEND` -- ensuring backfills and retries never duplicate daily partitions.',
          ],
          bullets: [
            '`dbt test` catches broken SCD-2 active invariants, null foreign keys, and negative revenue before downstream dashboards read stale Gold tables.',
            '`dbt-duckdb` lets you develop and test entire analytics DAGs 100% offline against local Parquet before deploying to BigQuery.',
          ],
          takeaway:
            'Combine DuckDB/Polars execution with dbt-style modular DAGs, data quality tests, and partition-idempotent writes.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'flow-ch-1-3-duckdb-polars',
          title: 'DuckDB & Polars Lazy Pushdown + Out-of-Core Streaming Pipeline',
          subtitle: 'Trace how lazy query planners prune Hive directories, skip Row Groups, project minimal columns, and stream safely within RAM limits.',
          nodes: [
            {
              id: 'n-part',
              label: 'Hive Partitioned Parquet',
              sublabel: 'data/silver/dt=2026-11-*/',
              lane: 0,
              badge: 'Storage',
              accent: 'blue',
              detail:
                'Directory partitioning allows the scanner to skip entire date folders before opening a single Parquet file.',
            },
            {
              id: 'n-meta',
              label: 'Parquet Footer Zonemaps',
              sublabel: 'Min/Max stats per Row Group',
              lane: 0,
              badge: 'Prune',
              accent: 'yellow',
              detail:
                'Reads tiny file footers to discard Row Groups whose [min, max] falls outside the pushed-down filter predicate.',
            },
            {
              id: 'n-push',
              label: 'Predicate & Col Pushdown',
              sublabel: 'PROJECT 3/45 cols + FILTER',
              lane: 0,
              badge: 'Optimizer',
              accent: 'orange',
              detail:
                'Logical optimizer pushes WHERE and SELECT down to disk I/O so unread columns never decompress.',
            },
            {
              id: 'n-vec',
              label: 'Vectorized Arrow Engine',
              sublabel: 'SIMD batches across all cores',
              lane: 1,
              badge: 'CPU SIMD',
              accent: 'green',
              detail:
                'DuckDB/Polars processes 2,048-row Arrow vectors in parallel CPU cache instead of Python row loops.',
            },
            {
              id: 'n-spill',
              label: 'NVMe Out-of-Core Spill',
              sublabel: 'Bounded temp disk buffer',
              lane: 2,
              badge: 'OOM Guard',
              accent: 'purple',
              detail:
                'When streaming hash aggregations exceed memory_limit, spills partition chunks to local NVMe instead of dying with Exit 137.',
            },
            {
              id: 'n-out',
              label: 'Partitioned Gold Sink',
              sublabel: 'sink_parquet / COPY PARTITION',
              lane: 1,
              badge: 'Idempotent',
              accent: 'green',
              detail:
                'Writes atomic dt=YYYY-MM-DD Parquet outputs directly without collecting the entire output frame into Python RAM.',
            },
          ],
          edges: [
            { from: 'n-part', to: 'n-meta', label: '1. Skip Folders', animated: true },
            { from: 'n-meta', to: 'n-push', label: '2. Skip Row Groups', animated: true },
            { from: 'n-push', to: 'n-vec', label: '3. Projected Batches', animated: true },
            { from: 'n-vec', to: 'n-spill', label: '4a. If > RAM Limit', dashed: true },
            { from: 'n-vec', to: 'n-out', label: '4b. Stream Chunks', animated: true },
            { from: 'n-spill', to: 'n-out', label: '5. Merge & Flush', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Hive Directory Pruning (`dt=2026-11-22`)',
              activeNodeIds: ['n-part', 'n-meta'],
              activeEdgeIndices: [0],
              caption:
                'When filters stay lazy, DuckDB and Polars skip non-matching date folders immediately without opening irrelevant files.',
            },
            {
              title: 'Step 2: Parquet Footer Zonemap Skipping',
              activeNodeIds: ['n-meta', 'n-push'],
              activeEdgeIndices: [1],
              caption:
                'Footer min/max stats prune non-matching Row Groups while projection pushdown ignores unselected columns.',
            },
            {
              title: 'Step 3: Multi-Core Vectorized SIMD Execution',
              activeNodeIds: ['n-push', 'n-vec'],
              activeEdgeIndices: [2],
              caption:
                'Only surviving column chunks decompress into CPU cache-friendly Arrow batches across all cores.',
            },
            {
              title: 'Step 4: Bounded Out-of-Core Spill Protection',
              activeNodeIds: ['n-vec', 'n-spill'],
              activeEdgeIndices: [3],
              caption:
                'For datasets larger than laptop RAM, streaming/temp-dir spilling prevents Linux OOM Exit 137.',
            },
            {
              title: 'Step 5: Streaming Write to Idempotent Gold Partitions',
              activeNodeIds: ['n-vec', 'n-spill', 'n-out'],
              activeEdgeIndices: [4, 5],
              caption:
                '`sink_parquet` / DuckDB `COPY ... (PARTITION_BY ...)` flushes cleanly without holding the final table in memory.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Early `.collect()` OOM Trap vs Streaming Pushdown + DuckDB Out-of-Core SQL',
          language: 'python',
          badLabel: 'Early .collect() Breaks Lazy Pushdown (Exit 137)',
          badCode: `import polars as pl

# Anti-pattern: loads all 48 GB & 60 columns into RAM before filtering!
out = (
    pl.scan_parquet("data/bronze/*.parquet")
    .collect()
    .filter(pl.col("dt") == "2026-11-22")
    .select(["merchant_id", "amount_cents"])
)
out.write_parquet("data/gold/daily.parquet")`,
          goodLabel: 'True Pushdown + DuckDB Bounded Memory Execution',
          goodCode: `import duckdb
import polars as pl

# Polars Lazy: pushes filter + 2-column projection down to disk, zero RAM spike
(
    pl.scan_parquet("data/bronze/**/*.parquet", hive_partitioning=True)
    .filter(pl.col("dt") == "2026-11-22")
    .select(["merchant_id", "amount_cents"])
    .group_by("merchant_id")
    .agg(pl.col("amount_cents").sum().alias("gross_cents"))
    .sink_parquet("data/gold/dt=2026-11-22/summary.parquet")
)

# DuckDB equivalent with explicit RAM cap & NVMe spill directory:
con = duckdb.connect(":memory:")
con.execute("SET memory_limit='4GB'; SET temp_directory='/tmp/duck_spill';")`,
          explanation:
            'Moving `.filter()` and `.select()` inside the LazyFrame before `.sink_parquet()` or `.collect(streaming=True)` lets Polars skip non-matching partitions and unused columns on disk.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Single-Node Breakeven Math: Why 20 GB Local Beats 10-Node Spark',
          summary:
            'Comparing fixed cluster initialization + network shuffle tax against NVMe local bandwidth.',
          formula: 'T_local = (Bytes_Pruned / NVMe_GBps) + 0.1s  <<  T_spark = T_cluster_boot (20-90s) + T_shuffle',
          deepDive: [
            'On Parquet with 5/50 columns selected and 10% row selectivity, a 50 GB dataset shrinks to ~0.125-0.5 GB actually read from disk.',
            'At 3 GB/s NVMe throughput, DuckDB/Polars reads 0.5 GB in <0.25s; Spark spends ~25-60s just launching containers and shuffling across sockets.',
            'Inspect `lf.explain()` in Polars (`PROJECT 2/50 COLUMNS`, `SELECTION: ...`) to confirm pushdown was not accidentally defeated by a Python UDF.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud Run Jobs', 'Cloud Storage (GCS)', 'BigQuery'],
        pattern:
          'Package your DuckDB + Polars Python pipeline into a container and run it via ephemeral Cloud Run Jobs reading/writing GCS Parquet (`gs://...`) for 1-100 GB batch jobs -- zero idle cluster cost between runs.',
        creditGuardrail:
          'Never spin up an always-on Dataproc Hadoop/Spark cluster for <100 GB daily pipelines on your $300 budget; an ephemeral Cloud Run Job costs fractions of a cent per batch.',
      },
      quiz: [
        {
          id: 'q-1-3-1',
          question:
            'Why did `pl.scan_parquet("48gb/*.parquet").collect().filter(...).select(...)` crash with OOM `Exit 137` on a 16 GB laptop?',
          options: [
            {
              id: 'a',
              label: '`.collect()` ran BEFORE `.filter()` and `.select()`, forcing Polars to materialize the entire unpruned 48 GB table into RAM.',
              explanation:
                'Correct! Keep `.filter()` and `.select()` before `.collect(streaming=True)` or `.sink_parquet()` so pushdown reduces I/O and memory.',
            },
            {
              id: 'b',
              label: '`scan_parquet` cannot read glob patterns.',
              explanation: 'Incorrect: `scan_parquet` natively supports globs and Hive partitions.',
            },
            {
              id: 'c',
              label: 'Polars only supports datasets smaller than 1 GB.',
              explanation: 'Incorrect: Polars streaming handles out-of-core datasets well above physical RAM.',
            },
            {
              id: 'd',
              label: 'Parquet disables compression when read lazily.',
              explanation: 'Incorrect: compression and zonemaps accelerate lazy scans.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-3-2',
          question:
            'When does single-node DuckDB or Polars typically outperform an Apache Spark cluster by 10x-50x?',
          options: [
            {
              id: 'a',
              label: 'On 1-100 GB Parquet workloads where column/predicate pruning fits one NVMe machine without paying JVM startup or network shuffle overhead.',
              explanation:
                'Correct! Zero cluster boot tax and cache-friendly SIMD execution dominate distributed clusters at small/medium scale.',
            },
            {
              id: 'b',
              label: 'Only when data exceeds 500 TB across 200 nodes.',
              explanation: 'Incorrect: 500 TB distributed processing is exactly where Spark/BigQuery shines.',
            },
            {
              id: 'c',
              label: 'Only when every transform uses Python `lambda` UDFs.',
              explanation: 'Incorrect: Python UDFs serialize back into slow Python objects and defeat vectorization.',
            },
            {
              id: 'd',
              label: 'Only when writing uncompressed JSON.',
              explanation: 'Incorrect: columnar Parquet/Arrow fuels their maximum speed.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-3-3',
          question:
            'How do you verify in code/CI that Polars actually pushed your filter and column subset down to the Parquet reader?',
          options: [
            {
              id: 'a',
              label: 'Inspect `lazy_frame.explain()` and confirm `PROJECT x/N` and `SELECTION` appear at the `Parquet SCAN` leaf.',
              explanation:
                'Correct! `.explain()` reveals the optimized physical query plan before executing.',
            },
            {
              id: 'b',
              label: 'Wrap the query in `time.sleep(1)`.',
              explanation: 'Incorrect: sleeping reveals nothing about query planning.',
            },
            {
              id: 'c',
              label: 'Switch from `scan_parquet` to `read_csv`.',
              explanation: 'Incorrect: `read_csv` is eager and non-columnar.',
            },
            {
              id: 'd',
              label: 'Disable `hive_partitioning`.',
              explanation: 'Incorrect: Hive partitioning enables extra directory pruning.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-de-14'],
      relatedDrillIds: ['de-duckdb-polars-oom-collect', 'de-uuid5-do-nothing-starvation'],
      relatedExercisePath: 'exercises/python/',
      relatedLabTrack: 'de',
    },
    {
      id: 'ch-1-4',
      actId: 'act-1',
      number: '1.4',
      title: 'Workflow Orchestration -- Airflow, Cloud Composer, Backfills & Sensors',
      subtitle: 'DAG idempotency (data_interval_start), poke deadlock vs reschedule/deferrable & Cloud Composer $300 trap',
      estimatedMinutes: 30,
      professions: ['de', 'gcp'],
      painFirst: {
        headline: '16 Airflow sensors deadlock every worker slot, AND an idle Cloud Composer cluster burns your $300 GCP trial in 3 weeks',
        scenario:
          'Your team provisions GCP Cloud Composer ($320/month baseline for GKE + Cloud SQL + scheduler pods) for one daily 3-minute ETL script. Meanwhile, 16 upstream sensors deployed with `mode="poke"` sleep on worker slots for hours, starving the exact upstream DAGs meant to produce the files -- and backfilling last Tuesday overwrites today\'s data because the task used `datetime.now()` instead of `data_interval_start`.',
        failureCost:
          '100% exhaustion of $300 GCP credits on an idle managed orchestrator, deadlocked task pools, and corrupted historical backfills.',
      },
      sections: [
        {
          heading: '1. Backfill-Safe DAG Idempotency (`data_interval_start`)',
          paragraphs: [
            'Orchestration tasks MUST be deterministic functions of their scheduled interval, NEVER wall-clock time (`datetime.now()` / `date.today()`). If Tuesday\'s DAG fails and reruns on Friday, reading `datetime.now()` processes Friday\'s files under Tuesday\'s run record and silently skips Tuesday\'s missing data.',
            'Always parameterize SQL and file paths with Airflow\'s logical interval templates (`{{ data_interval_start }}`, `{{ data_interval_end }}`, or `{{ ds }}`) and overwrite ONLY that target partition (`dt={{ ds }}`) rather than appending blindly.',
          ],
          bullets: [
            'Use half-open window boundaries: `event_ts >= \'{{ data_interval_start }}\' AND event_ts < \'{{ data_interval_end }}\'`.',
            'Never share mutable local temp files across parallel task instances; write to partition-scoped paths or unique temp dirs.',
            'Enable `catchup=False` unless intentional historical backfilling is supported and tested.',
          ],
          takeaway:
            'Drive every batch partition from `data_interval_start`/`data_interval_end` so any historical backfill converges cleanly.',
        },
        {
          heading: '2. Sensors: Why `mode="poke"` Deadlocks Clusters vs `reschedule` / `deferrable=True`',
          paragraphs: [
            'An Airflow Sensor polls until an upstream file, SQL row, or job finishes. Under the default `mode="poke"`, a sensor occupies a worker slot and OS process *continuously* while sleeping between polls. If your cluster has 16 worker slots and 16 sensors wait 4 hours for upstream files, ZERO slots remain for other tasks -- potentially deadlocking the entire cluster!',
            'Fix this cleanly: set `mode="reschedule"` (releases the worker slot between checks, waking at `poke_interval`) OR better yet `deferrable=True` (hands async polling off to Airflow\'s lightweight asyncio `Triggerer` process, holding zero worker slots during long waits).',
          ],
          bullets: [
            'Use `mode="poke"` ONLY for sub-60-second waits where reschedule latency hurts.',
            'Use `mode="reschedule"` for medium minute-to-hour polling without blocking pools.',
            'Prefer `deferrable=True` (`GCSObjectExistenceAsyncSensor` / async triggers) for scalable cloud waits.',
          ],
          takeaway:
            'Never use `mode="poke"` for multi-minute waits; use `deferrable=True` or `mode="reschedule"` to keep worker slots free.',
        },
        {
          heading: '3. DAG Versioning & GCP Cloud Composer vs Cloud Scheduler + Cloud Run Jobs',
          paragraphs: [
            'Changing a DAG structure mid-backfill (renaming `task_id` or deleting downstream steps) breaks in-flight DAG runs unless DAG code is versioned cleanly and tasks isolate outputs by run partition. Keep heavy computation OUT of top-level DAG parse code (no DB calls or `pd.read_parquet` outside tasks, or the Airflow Scheduler parsing loop slows to a crawl).',
            'Critically for solo engineers and `$300` GCP budgets: **Cloud Composer** spins up an always-on GKE Kubernetes cluster, Cloud SQL database, Redis queue, and multiple Airflow pods costing **~$300-$400+/month minimum** even if 1 DAG runs for 2 minutes/day! For simple cron/event ETL, deploy **Cloud Scheduler + Cloud Run Jobs** (or Prefect/Dagster locally) -- paying strictly pennies per executed second.',
          ],
          bullets: [
            'Keep top-level DAG files pure Python definitions (< 50 ms parse time); defer imports/DB connections inside `@task` functions.',
            'Reserve Cloud Composer for enterprise teams managing 50+ complex cross-system DAGs with dedicated budget.',
            'On a $300 trial, Cloud Scheduler + Cloud Run Jobs + GCS Eventarc gives real serverless orchestration at near-$0 idle cost.',
          ],
          takeaway:
            'Avoid spinning up always-on Cloud Composer ($300+/mo floor) for lightweight workloads; use Cloud Scheduler + Cloud Run Jobs instead.',
        },
      ],
      visuals: [
        {
          kind: 'embedded-sim',
          id: 'sim-ch-1-4-airflow',
          simId: 'de-airflow-flink',
          targetTrack: 'de',
          title: 'Interactive Airflow Sensor Slot Starvation & Flink Watermark Lab',
          subtitle: 'Compare `mode="poke"` worker deadlock against `reschedule`/`deferrable` inside the Data Engineering simulator.',
        },
        {
          kind: 'animated-flow',
          id: 'flow-ch-1-4-airflow-dag',
          title: 'Sensor Execution Modes & GCP Serverless Orchestration Comparison',
          subtitle: 'Contrast slot-hogging poke sensors against async deferrable triggers and scale-to-zero Cloud Run Jobs.',
          nodes: [
            {
              id: 'n-sched',
              label: 'Scheduler / Cron Trigger',
              sublabel: 'Emits data_interval_start',
              lane: 0,
              badge: 'Orchestrator',
              accent: 'blue',
              detail:
                'Computes deterministic logical window [data_interval_start, data_interval_end) for repeatable runs and backfills.',
            },
            {
              id: 'n-poke',
              label: 'Sensor mode="poke"',
              sublabel: 'Holds worker slot 100% idle',
              lane: 2,
              badge: 'Deadlock Trap',
              accent: 'red',
              detail:
                'Sleeps while occupying worker process/pool slot; 16 waiting sensors freeze the entire Airflow cluster.',
            },
            {
              id: 'n-defer',
              label: 'Deferrable Triggerer',
              sublabel: 'Async asyncio wait (0 slots)',
              lane: 0,
              badge: 'Triggerer',
              accent: 'orange',
              detail:
                'Suspends task cleanly in lightweight async Triggerer loop until GCS/API condition arrives.',
            },
            {
              id: 'n-worker',
              label: 'Airflow Worker Task',
              sublabel: 'Runs only when data ready',
              lane: 0,
              badge: 'Composer',
              accent: 'green',
              detail:
                'Executes bounded transform over {{ ds }} partition; note Cloud Composer GKE base still costs ~$300+/mo.',
            },
            {
              id: 'n-cloudrun',
              label: 'Cloud Scheduler + Run Job',
              sublabel: 'Scale-to-zero DuckDB/Polars',
              lane: 1,
              badge: '$0 Idle',
              accent: 'green',
              gcpService: 'Cloud Run',
              detail:
                'Replaces always-on Cloud Composer for lightweight pipelines; boots container on schedule and bills only active seconds.',
            },
            {
              id: 'n-bq',
              label: 'Idempotent Partition Sink',
              sublabel: 'Overwrite dt={{ ds }}',
              lane: 1,
              badge: 'Target',
              accent: 'purple',
              gcpService: 'BigQuery',
              detail:
                'Replaces target date partition atomically so backfills and retries produce identical Gold state.',
            },
          ],
          edges: [
            { from: 'n-sched', to: 'n-poke', label: 'Pins Worker Slot', dashed: true },
            { from: 'n-sched', to: 'n-defer', label: 'Async Wait (0 slots)', animated: true },
            { from: 'n-defer', to: 'n-worker', label: 'Resume on Event', animated: true },
            { from: 'n-worker', to: 'n-bq', label: 'Partition Swap', animated: true },
            { from: 'n-sched', to: 'n-cloudrun', label: 'HTTP / Eventarc', animated: true },
            { from: 'n-cloudrun', to: 'n-bq', label: 'Run + Exit ($0 idle)', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: The `mode="poke"` Cluster Deadlock',
              activeNodeIds: ['n-sched', 'n-poke'],
              activeEdgeIndices: [0],
              caption:
                'Long-running `poke` sensors hold scarce worker pool slots continuously, starving downstream tasks.',
            },
            {
              title: 'Step 2: Async Deferrable Triggerer Frees Workers',
              activeNodeIds: ['n-sched', 'n-defer', 'n-worker'],
              activeEdgeIndices: [1, 2],
              caption:
                '`deferrable=True` offloads polling to an async Triggerer and allocates a worker slot only when upstream data arrives.',
            },
            {
              title: 'Step 3: Idempotent `{{ ds }}` Partition Execution',
              activeNodeIds: ['n-worker', 'n-bq'],
              activeEdgeIndices: [3],
              caption:
                'Using `data_interval_start` + partition swap ensures backfilling last week never corrupts today\'s slice.',
            },
            {
              title: 'Step 4: Solo Cost Defense -- Cloud Scheduler + Cloud Run Jobs',
              activeNodeIds: ['n-sched', 'n-cloudrun', 'n-bq'],
              activeEdgeIndices: [4, 5],
              caption:
                'For solo/hobby workloads on $300 GCP credits, Cloud Scheduler + Cloud Run Jobs eliminates Composer\'s ~$300/mo always-on cluster fee.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Wall-Clock + `poke` Deadlock vs Idempotent `deferrable` Sensor',
          language: 'python',
          badLabel: 'datetime.now() + mode="poke" Slot Starvation',
          badCode: `from datetime import date
from airflow.providers.google.cloud.sensors.gcs import GCSObjectExistenceSensor

wait_file = GCSObjectExistenceSensor(
    task_id="wait_raw",
    bucket="raw-bucket",
    object=f"events/{date.today()}/_SUCCESS",  # BREAKS BACKFILLS!
    mode="poke",                               # LOCKS WORKER SLOT FOR HOURS!
    poke_interval=60,
    timeout=60 * 60 * 6,
)`,
          goodLabel: 'Logical Interval Template + Deferrable Async Wait',
          goodCode: `from airflow.providers.google.cloud.sensors.gcs import GCSObjectExistenceSensor

wait_file = GCSObjectExistenceSensor(
    task_id="wait_raw",
    bucket="raw-bucket",
    object="events/{{ ds }}/_SUCCESS",         # Deterministic per DAG interval!
    deferrable=True,                           # Zero worker slots held while waiting
    poke_interval=60,
    timeout=60 * 60 * 6,
)`,
          explanation:
            'Templating `{{ ds }}` / `{{ data_interval_start }}` makes backfills repeatable, and `deferrable=True` (or `mode="reschedule"`) keeps worker slots free while waiting hours for upstream drops.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Airflow `Triggerer` Async Loop & Top-Level Parse Budget',
          summary:
            'Why sleeping inside Triggerer scales to thousands of waiting sensors and why DAG parse time slows Schedulers.',
          formula: 'Max_Concurrent_Poke = Pool_Slots  vs  Max_Deferrable = AsyncIO_FDs (~thousands per Triggerer)',
          deepDive: [
            'Every `mode="poke"` sensor spawns or retains an entire Python worker process (~300-500 MB RAM) sleeping in a `while` loop.',
            '`mode="reschedule"` raises `AirflowRescheduleException`, freeing the worker and re-queuing on the Scheduler at `poke_interval`.',
            '`deferrable=True` runs lightweight asyncio coroutines inside the single `Triggerer` daemon, waking the worker only upon completion.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud Composer', 'Cloud Scheduler', 'Cloud Run Jobs', 'Eventarc'],
        pattern:
          'Choose Cloud Composer only when multi-team DAG dependencies justify a persistent GKE control plane. For solo/portfolio ETL on GCP, trigger containerized DuckDB/Polars scripts via Cloud Scheduler -> Cloud Run Jobs.',
        creditGuardrail:
          'WARNING: Even the smallest Cloud Composer 2/3 environment burns ~$280-$400+/month continuously (consuming your entire $300 trial). Delete test Composer environments immediately after experiments, or stick to Cloud Scheduler + Cloud Run Jobs (~$0.05/month for light batch runs).',
      },
      quiz: [
        {
          id: 'q-1-4-1',
          question:
            'Sixteen sensors configured with `mode="poke"` wait 4 hours for upstream files in a 16-slot Airflow cluster. What happens?',
          options: [
            {
              id: 'a',
              label: 'All 16 worker slots remain locked by sleeping sensors, starving every other DAG task until timeout.',
              explanation:
                'Correct! Switch long-waiting sensors to `deferrable=True` or `mode="reschedule"`.',
            },
            {
              id: 'b',
              label: 'Airflow automatically spawns 16 extra Cloud Run containers.',
              explanation: 'Incorrect: poke holds worker slots within the configured worker pool.',
            },
            {
              id: 'c',
              label: 'The Scheduler ignores `poke_interval` and cancels tasks in 1 second.',
              explanation: 'Incorrect: tasks wait until `timeout`.',
            },
            {
              id: 'd',
              label: 'Only SQL sensors hold worker slots.',
              explanation: 'Incorrect: all sensors in `mode="poke"` hold worker slots.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-4-2',
          question:
            'Why is `date.today()` inside an Airflow task a severe bug compared to `{{ ds }}` / `data_interval_start`?',
          options: [
            {
              id: 'a',
              label: 'Re-running or backfilling last Tuesday\'s DAG on Friday reads Friday\'s date instead of Tuesday\'s logical window.',
              explanation:
                'Correct! Deterministic logical timestamps ensure retries and backfills process the exact historical slice.',
            },
            {
              id: 'b',
              label: '`date.today()` raises a syntax error in Python 3.12.',
              explanation: 'Incorrect: it runs cleanly while silently processing the wrong partition.',
            },
            {
              id: 'c',
              label: '`{{ ds }}` runs tasks 10x faster on CPU.',
              explanation: 'Incorrect: `{{ ds }}` ensures correctness/idempotency, not raw CPU speed.',
            },
            {
              id: 'd',
              label: 'Airflow deletes tasks using `datetime`.',
              explanation: 'Incorrect: it is a silent data correctness bug.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-4-3',
          question:
            'On a $300 GCP Free-Trial budget, why should you avoid leaving Cloud Composer running for a simple daily 5-minute pipeline?',
          options: [
            {
              id: 'a',
              label: 'Cloud Composer provisions an always-on GKE cluster, Cloud SQL, and Airflow pods (~$300+/month), whereas Cloud Scheduler + Cloud Run Jobs scales to zero.',
              explanation:
                'Correct! Serverless Cloud Run Jobs bills only for active execution seconds and protects your $300 credits.',
            },
            {
              id: 'b',
              label: 'Cloud Composer does not support Python.',
              explanation: 'Incorrect: Cloud Composer is managed Apache Airflow (Python).',
            },
            {
              id: 'c',
              label: 'Cloud Composer blocks connections to BigQuery.',
              explanation: 'Incorrect: BigQuery operators work natively in Composer; cost is the trap.',
            },
            {
              id: 'd',
              label: 'Cloud Run Jobs require a 3-node Kafka cluster.',
              explanation: 'Incorrect: Cloud Run Jobs run standalone containers directly.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-de-05', 'fc-gcp-02'],
      relatedDrillIds: ['de-airflow-poke-starvation'],
      relatedLabTrack: 'de',
    },
    {
      id: 'ch-1-5',
      actId: 'act-1',
      number: '1.5',
      title: 'Lakehouse Formats & GCP Cloud Warehouse -- Iceberg & BigQuery + GCS',
      subtitle: 'Atomic snapshots, time travel, manifest compaction, BigQuery PARTITION/CLUSTER pruning & $6.25/TB guards',
      estimatedMinutes: 35,
      professions: ['de', 'gcp'],
      painFirst: {
        headline: 'Raw Parquet overwrites leak half-written files AND a single `SELECT *` loop drains $300 BigQuery credits',
        scenario:
          'Writing raw Parquet files straight into a GCS folder while readers query concurrently exposes partial writes and inconsistent listings. Elsewhere, an analyst runs `SELECT *` wrapped with `FORMAT_DATE(...)` over a 14 TB BigQuery table inside a dashboard loop -- at $6.25/TiB scanned, four executions exhaust the entire $300 GCP credit allowance.',
        failureCost:
          'Corrupted partial-read analytics reports in raw Parquet lakes, and instant $300 billing wipeouts from unpruned BigQuery table scans.',
      },
      sections: [
        {
          heading: '1. Apache Iceberg: Metadata Tree, Snapshot Isolation & Time Travel',
          paragraphs: [
            'Plain Parquet folders lack atomic multi-file transactions: deleting or rewriting 20 files leaves readers observing torn state mid-job. Apache Iceberg solves this by placing an atomic **Catalog -> Metadata JSON -> Manifest List -> Manifest Files -> Data Parquet** hierarchy on top of object storage.',
            'Every commit writes immutable new Parquet data files and manifest files first, then performs ONE atomic compare-and-swap pointer update in the Catalog (`current-snapshot-id`). Readers see either the complete previous snapshot or the complete new snapshot -- enabling zero-copy time travel (`VERSION AS OF`), hidden partitioning (queries filter `event_ts` without manually specifying partition columns), and safe concurrent compaction (`rewrite_data_files`).',
          ],
          bullets: [
            'Metadata JSON: tracks table schema evolution, partition spec evolution, and snapshot history.',
            'Manifest Files: store per-Parquet-file paths PLUS min/max column bounds so query planners skip non-matching files before opening footers.',
            'Snapshot Expiration (`expire_snapshots`): periodically clean stale orphaned snapshots and run small-file compaction without disrupting live readers.',
          ],
          takeaway:
            'Use open table formats (Iceberg) instead of bare Parquet directories whenever you need ACID commits, time travel, or safe compaction.',
        },
        {
          heading: '2. GCP BigQuery + GCS Architecture & Capacitor Storage',
          paragraphs: [
            'BigQuery decouples serverless compute (Dremel execution slots) from columnar Capacitor storage (or external Parquet/Iceberg tables stored in GCS). You get 10 GB/month free storage and **1 TiB/month free on-demand queries**; beyond that, on-demand pricing bills **$6.25 per TiB scanned** across columns touched.',
            'Two physical table settings control 95% of your bill: **`PARTITION BY DATE(event_ts)`** divides the table into separate physical date directories, and **`CLUSTER BY tenant_id, status`** co-locates sorted storage blocks within each partition. Enabling **`OPTIONS (require_partition_filter = true)`** makes BigQuery reject accidental full-table scans at parse time.',
          ],
          bullets: [
            'NEVER write `SELECT *` in production BigQuery queries -- Capacitor bills strictly on columns read.',
            'Keep partition predicates sargable (`WHERE DATE(event_ts) = DATE "2026-11-22"`); wrapping `event_ts` in `FORMAT_DATE(...)` or `EXTRACT(...)` breaks pruning!',
            'BigLake / External Tables let BigQuery query GCS Parquet/Iceberg files directly without duplicating storage.',
          ],
          takeaway:
            'Always combine explicit column selection + `PARTITION BY` + `CLUSTER BY` + `require_partition_filter = true` on BigQuery tables.',
        },
        {
          heading: '3. Pre-Flight Cost Guardrails: `--dry_run` & `maximum_bytes_billed`',
          paragraphs: [
            'Before executing unfamiliar SQL or deploying automated BI dashboards, run `bq query --dry_run` (or `QueryJobConfig(dry_run=True)` in Python) -- BigQuery returns exact estimated `total_bytes_processed` for **$0**. Pair every programmatic query client with `maximum_bytes_billed` (e.g., `500 * 1024 * 1024` = 500 MB cap) so runaway queries fail cleanly before spending a cent.',
          ],
          bullets: [
            '`bq query --use_legacy_sql=false --dry_run < query.sql` verifies pruning math offline before real execution.',
            'Configure GCS lifecycle rules (e.g., delete raw Bronze logs >90 days or move to Nearline) to avoid forgotten bucket bloat.',
          ],
          takeaway:
            'Gate every BigQuery workflow with `--dry_run` estimates and hard `maximum_bytes_billed` circuit breakers.',
        },
      ],
      visuals: [
        {
          kind: 'formula-explorer',
          id: 'formula-ch-1-5-bq-cost',
          formulaId: 'bigquery-scan-cost',
          title: 'BigQuery Partition, Clustering & $300 Credit Runway Explorer',
          subtitle: 'Compare naive SELECT * scans vs partitioned + clustered column pruning at $6.25/TiB.',
        },
        {
          kind: 'embedded-sim',
          id: 'sim-ch-1-5-lakehouse',
          simId: 'de-lakehouse',
          targetTrack: 'de',
          title: 'Interactive Iceberg Snapshot Time-Travel & Compaction Simulator',
          subtitle: 'Step through Iceberg atomic commits, time-travel rollbacks, and small-file compaction inside the DE Lab.',
        },
        {
          kind: 'animated-flow',
          id: 'flow-ch-1-5-iceberg-bq',
          title: 'Iceberg Snapshot Tree & Guardrailed BigQuery Pruning Flow',
          subtitle: 'Follow atomic metadata commits in Iceberg alongside BigQuery dry-run byte gating and partition/cluster block pruning.',
          nodes: [
            {
              id: 'n-cat',
              label: 'Iceberg Catalog Ref',
              sublabel: 'Atomic pointer swap (CAS)',
              lane: 0,
              badge: 'ACID Commit',
              accent: 'blue',
              detail:
                'Swaps current metadata JSON path atomically so concurrent readers never observe partial file writes.',
            },
            {
              id: 'n-meta',
              label: 'Table Metadata & Snapshots',
              sublabel: 's1 -> s2 time travel log',
              lane: 0,
              badge: 'Snapshots',
              accent: 'purple',
              detail:
                'Stores historical snapshot IDs, schema evolution, and partition spec versions.',
            },
            {
              id: 'n-man',
              label: 'Manifest List & Files',
              sublabel: 'Per-file min/max pruning',
              lane: 0,
              badge: 'Manifests',
              accent: 'orange',
              detail:
                'Indexes active Parquet files and their column bounds so readers skip irrelevant files fast.',
            },
            {
              id: 'n-parq',
              label: 'GCS Parquet / BigLake',
              sublabel: '128-512 MB compacted files',
              lane: 1,
              badge: 'Object Store',
              accent: 'green',
              gcpService: 'GCS',
              detail:
                'Immutable columnar data files stored in Google Cloud Storage (~$0.02/GB-mo).',
            },
            {
              id: 'n-dry',
              label: 'bq --dry_run & Byte Cap',
              sublabel: 'maximum_bytes_billed guard',
              lane: 2,
              badge: 'Cost Guard',
              accent: 'yellow',
              detail:
                'Validates exact scan byte estimate at $0 cost and aborts unpruned queries before billing occurs.',
            },
            {
              id: 'n-bq',
              label: 'BigQuery Partition+Cluster',
              sublabel: 'PARTITION BY + CLUSTER BY',
              lane: 1,
              badge: '$6.25/TiB',
              accent: 'blue',
              gcpService: 'BigQuery',
              detail:
                'Prunes date partitions + sorted cluster blocks and enforces require_partition_filter = true.',
            },
          ],
          edges: [
            { from: 'n-cat', to: 'n-meta', label: '1. Resolve Snapshot', animated: true },
            { from: 'n-meta', to: 'n-man', label: '2. Prune Manifests', animated: true },
            { from: 'n-man', to: 'n-parq', label: '3. Read Matched Files', animated: true },
            { from: 'n-parq', to: 'n-dry', label: '4a. Check Scan Bytes', animated: true },
            { from: 'n-dry', to: 'n-bq', label: '4b. Approved < Cap', animated: true },
            { from: 'n-parq', to: 'n-bq', label: '5. Pruned Query Exec', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Atomic Iceberg Catalog & Snapshot Lookup',
              activeNodeIds: ['n-cat', 'n-meta', 'n-man'],
              activeEdgeIndices: [0, 1],
              caption:
                'Readers grab a single immutable snapshot ID and prune manifest files using partition and min/max bounds.',
            },
            {
              title: 'Step 2: Compacted GCS Parquet / BigLake Storage',
              activeNodeIds: ['n-man', 'n-parq'],
              activeEdgeIndices: [2],
              caption:
                'Only matching compacted 128-512 MB Parquet files in GCS are scheduled for reading.',
            },
            {
              title: 'Step 3: BigQuery `--dry_run` & `maximum_bytes_billed` Gate',
              activeNodeIds: ['n-parq', 'n-dry', 'n-bq'],
              activeEdgeIndices: [3, 4],
              caption:
                'Before executing SQL, `--dry_run` verifies partition pruning while `maximum_bytes_billed` halts accidental multi-TB scans.',
            },
            {
              title: 'Step 4: Columnar Partition + Cluster Execution',
              activeNodeIds: ['n-parq', 'n-bq'],
              activeEdgeIndices: [5],
              caption:
                'BigQuery reads only projected columns within the pruned `DATE(event_ts)` partition and matching `CLUSTER BY` blocks.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Unpruned $300-Burning BigQuery SQL vs Guardrailed Partitioned/Clustered DDL',
          language: 'sql',
          badLabel: 'Missing Partition Filter + Function Trap + SELECT *',
          badCode: `-- No require_partition_filter! Allows runaway 14 TB scans:
SELECT *
FROM prod_dw.events
WHERE FORMAT_DATE('%Y-%m-%d', DATE(event_ts)) = '2026-11-22'
  AND merchant_id = 'm_88412';`,
          goodLabel: 'Enforced Partition + Cluster + Explicit Columns + Dry-Run',
          goodCode: `-- 1. Enforced DDL: blocks unpartitioned queries at parse time
CREATE TABLE IF NOT EXISTS prod_dw.events_opt (
    event_id STRING NOT NULL,
    dt DATE NOT NULL,
    merchant_id STRING NOT NULL,
    amount_cents INT64 NOT NULL
)
PARTITION BY dt
CLUSTER BY merchant_id
OPTIONS (require_partition_filter = true);

-- 2. Sargable partition predicate + minimal columns (run bq query --dry_run first!):
SELECT event_id, amount_cents
FROM prod_dw.events_opt
WHERE dt = DATE '2026-11-22'
  AND merchant_id = 'm_88412';`,
          explanation:
            'Enforcing `require_partition_filter = true` makes unpartitioned scans fail fast before running, while explicit columns + `CLUSTER BY merchant_id` cut scan bytes by 95%-99%.',
        },
      ],
      internalsCallouts: [
        {
          title: 'BigQuery On-Demand Billing Math & Why `LIMIT 10` Does NOT Cut Cost',
          summary:
            'A notorious BigQuery trap: `SELECT * FROM big_table LIMIT 10` still scans the full table unless partitioned/clustered.',
          formula: 'OnDemand_USD = max(0, Scanned_TiB - 1.0_TiB_Free) * $6.25  (LIMIT does not prune input columns)',
          deepDive: [
            'Because BigQuery reads whole Capacitor column blocks before applying `LIMIT`, `SELECT * FROM events LIMIT 5` can still bill for gigabytes or terabytes.',
            'Click BigQuery UI\'s Preview tab (free!) or filter on the partition column + cluster key instead of using `LIMIT` as a sampling trick.',
            'In Python `google-cloud-bigquery`, set `bigquery.QueryJobConfig(maximum_bytes_billed=200_000_000)` on every client.',
          ],
        },
      ],
      gcpNotes: {
        services: ['BigQuery', 'Cloud Storage (GCS)', 'BigLake / Iceberg'],
        pattern:
          'Land raw/Silver Parquet on GCS (~$0.02/GB-month), model partitioned+clustered Gold tables in BigQuery (`require_partition_filter = true`), and preview every query with `bq query --dry_run`.',
        creditGuardrail:
          'Stay well inside BigQuery\'s free 1 TiB/month query tier and 10 GB/month storage tier by enforcing `maximum_bytes_billed` in SDK calls and deleting temporary staging tables promptly.',
      },
      quiz: [
        {
          id: 'q-1-5-1',
          question:
            'Why does `WHERE FORMAT_DATE("%Y-%m", event_ts) = "2026-11"` scan the entire BigQuery table even though the table is `PARTITION BY DATE(event_ts)`?',
          options: [
            {
              id: 'a',
              label: 'Wrapping the partition column in `FORMAT_DATE(...)` is non-sargable and prevents BigQuery\'s planner from eliminating partitions before execution.',
              explanation:
                'Correct! Compare directly against the partition expression (`DATE(event_ts) >= DATE "2026-11-01" AND DATE(event_ts) < DATE "2026-12-01"`).',
            },
            {
              id: 'b',
              label: 'BigQuery does not support string equality filters.',
              explanation: 'Incorrect: string equality works, including on cluster keys; wrapping the partition column disabled pruning.',
            },
            {
              id: 'c',
              label: 'Partitions only prune when `SELECT *` is used.',
              explanation: 'Incorrect: `SELECT *` maximizes bytes scanned across all columns.',
            },
            {
              id: 'd',
              label: '`FORMAT_DATE` converts Capacitor tables into CSV.',
              explanation: 'Incorrect: it forces scanning every partition to evaluate the function per row.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-5-2',
          question:
            'How does Apache Iceberg guarantee concurrent readers never see half-written Parquet files during an ingestion or compaction job?',
          options: [
            {
              id: 'a',
              label: 'Writers create new data + manifest files first and commit one atomic Catalog pointer swap to the new snapshot ID.',
              explanation:
                'Correct! Readers pinned to the previous snapshot see consistent files until the atomic swap completes.',
            },
            {
              id: 'b',
              label: 'Iceberg locks the entire GCS bucket with POSIX `flock()`.',
              explanation: 'Incorrect: object stores lack POSIX directory locks; Iceberg uses optimistic atomic catalog swaps.',
            },
            {
              id: 'c',
              label: 'Iceberg streams every query through a single Postgres instance.',
              explanation: 'Incorrect: readers read GCS/S3 Parquet directly after resolving metadata.',
            },
            {
              id: 'd',
              label: 'Iceberg disables deletion and schema changes.',
              explanation: 'Incorrect: Iceberg supports ACID deletes, merges, and schema evolution.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-5-3',
          question:
            'Which statement about `SELECT * FROM prod_dw.events LIMIT 10` in BigQuery on-demand billing is true?',
          options: [
            {
              id: 'a',
              label: 'BigQuery bills only for 10 rows (~1 KB) regardless of table size.',
              explanation: 'Incorrect: `LIMIT` does NOT limit scanned column bytes in non-clustered/unpartitioned reads!',
            },
            {
              id: 'b',
              label: 'BigQuery can still scan and bill for every column across partitions because `SELECT *` touches all columns and `LIMIT` does not prune input.',
              explanation:
                'Correct! Use Table Preview (free), project explicit columns, filter partitions, and verify with `--dry_run`.',
            },
            {
              id: 'c',
              label: '`LIMIT 10` automatically runs `--dry_run`.',
              explanation: 'Incorrect: `--dry_run` must be passed explicitly.',
            },
            {
              id: 'd',
              label: '`LIMIT 10` activates `require_partition_filter`.',
              explanation: 'Incorrect: `require_partition_filter` is a table DDL option.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-de-08', 'fc-gcp-03'],
      relatedDrillIds: ['gcp-bq-unpartitioned-scan'],
      relatedLabTrack: 'de',
    },
    {
      id: 'ch-1-6',
      actId: 'act-1',
      number: '1.6',
      title: 'System Analysis & Polyglot Storage Selection -- Postgres, Redis, Cassandra, DuckDB & BigQuery',
      subtitle: 'First-principles workload analysis: OLTP ACID vs sub-ms Redis stampede locks vs Cassandra wide-column LSM vs Lakehouse analytics',
      estimatedMinutes: 40,
      professions: ['de', 'gcp', 'systems'],
      painFirst: {
        headline: 'Using one database for everything: Postgres chokes on session spikes, Redis stampedes DB, and Cassandra OOMs on `ALLOW FILTERING`',
        scenario:
          'A fast-growing fintech puts hot auth sessions, high-velocity IoT telemetry, OLTP payments, and 2-year analytical reports all inside one Cloud SQL Postgres database -- exhausting `max_connections` and blowing up `VACUUM`. In a panic, someone slaps a fixed 3600s TTL Redis cache in front (triggering hourly thundering-herd DB storms) and mirrors queries into Cassandra without a partition key (triggering scatter-gather p99 explosions).',
        failureCost:
          'Cascading API p99 timeouts, exhausted DB connection pools, wasted cloud spend, and fragile cross-store inconsistency.',
      },
      sections: [
        {
          heading: '1. First-Principles System Analysis Checklist (Before Picking a Database)',
          paragraphs: [
            'Never choose a datastore by hype. Analyze every workload along five axes before selecting storage: (1) **Read vs Write ratio & IOPS**, (2) **Latency SLO** (sub-ms cache vs 10 ms OLTP vs 2s analytical BI), (3) **Access Patterns** (complex relational joins vs single key lookup vs columnar scans), (4) **Consistency vs Availability under PACELC** (if partitioned: C vs A; else normal operation: Latency vs Consistency), and (5) **Dataset Size & Operational Cost**.',
            'Most real-world systems combine two or three specialized engines cleanly: a source-of-truth OLTP store (PostgreSQL), an optional sub-ms hot cache/rate-limiter (Redis), and an analytical Parquet/DuckDB/BigQuery tier fed via CDC or batch ETL.',
          ],
          bullets: [
            'Single-node OLTP + moderate analytics (<1 TB): PostgreSQL alone (with proper B-Tree indexes + read replica) handles far more than teams assume.',
            'Sub-millisecond hot reads, counters, leaderboards, or distributed leases: Redis / Memorystore.',
            'Massive multi-region write-heavy append logs keyed by entity+time: Apache Cassandra / ScyllaDB.',
            'Columnar aggregations & joins over 1 GB - 100 TB: DuckDB/Polars on GCS Parquet (single-node) or BigQuery (team cloud warehouse).',
          ],
          takeaway:
            'Pick databases from query access patterns, latency SLOs, write topology, and PACELC consistency needs -- not trendiness.',
        },
        {
          heading: '2. PostgreSQL / Cloud SQL vs Redis / Memorystore (Cache Stampede Defense)',
          paragraphs: [
            '**PostgreSQL (Cloud SQL)** excels at strict ACID transactions, foreign keys, relational joins, MVCC concurrency, and hybrid vector search (`pgvector`). Its boundaries are single-primary write ceiling, finite connection slots (solve with PgBouncer), and OLAP full-table scans.',
            '**Redis (Memorystore)** serves sub-millisecond reads/writes out of RAM using data structures (strings, hashes, sorted sets, streams) with explicit TTL expiration and `allkeys-lru` eviction. When adopting **Cache-Aside** (check Redis -> on miss read Postgres -> populate Redis), NEVER set identical fixed TTLs on hot keys: synchronized expiration sends thousands of concurrent misses straight into Postgres (**Thundering Herd / Cache Stampede**). Defend with randomized TTL jitter, single-flight locking (`SET lock:<k> <tok> NX PX 3000`), or stale-while-revalidate.',
          ],
          bullets: [
            'Cache-Aside vs Write-Through: Cache-Aside populates lazily on read miss (best for skewed hot keys); Write-Through updates cache + DB synchronously (higher write latency, keeps cache warm).',
            'Never treat Redis as durable primary storage without Postgres/GCS backing; RAM capacity limits and eviction policies will drop cold keys.',
            'Always pair Redis TTLs with jitter (`ttl + random(0, 15%)`) and single-flight rebuild mutexes for hot keys.',
          ],
          takeaway:
            'Use PostgreSQL for ACID source of truth and Redis for sub-ms hot state protected against Cache Stampedes via TTL jitter + single-flight locks.',
        },
        {
          heading: '3. Apache Cassandra / ScyllaDB vs DuckDB & BigQuery Analytics',
          paragraphs: [
            '**Apache Cassandra / ScyllaDB** is a masterless, peer-to-peer AP/PA wide-column **LSM-Tree** engine built for linear write scaling and high availability across racks/regions. You model tables strictly *query-first*: every table defines a **Partition Key** (hashes via consistent hashing onto owner nodes; replicas configured by `RF=3` and tunable quorum `W + R > N`) plus **Clustering Keys** (sort rows inside that partition on disk). Queries specifying the exact Partition Key hit one node slice in milliseconds; queries missing the Partition Key (`ALLOW FILTERING`) scatter across every node in the cluster and fail at scale, while unbounded partitions (>100 MB / millions of rows on one partition key) cause GC/compaction OOMs.',
            'For **analytics**, **DuckDB + Polars over GCS Parquet** eliminates persistent cluster cost for 1-100 GB pipelines, while **BigQuery** delivers serverless SQL across multi-terabyte shared team datasets. Both rely on columnar reads and partition pruning rather than OLTP point-row updates.',
          ],
          bullets: [
            'Cassandra Quorum Math: `N=3, W=2, R=2` gives `W + R = 4 > 3` (strong quorum read-after-write consistency) while tolerating 1 node failure.',
            'Cassandra Golden Rule: Design one table per query pattern; NEVER allow unbounded partition growth (bucket by `(device_id, month)` instead of `device_id` alone).',
            'Analytics Separation: Run analytical BI over Parquet/Iceberg/BigQuery, NEVER heavy `GROUP BY` full scans against your live OLTP Postgres primary.',
          ],
          takeaway:
            'Use Cassandra strictly for partition-keyed high-write wide-column workloads, and route columnar analytics to DuckDB/Polars or BigQuery.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'flow-ch-1-6-polyglot-storage',
          title: 'Polyglot Storage Decision & Request-Path Architecture',
          subtitle: 'Trace how live requests and analytical pipelines route across Redis (with stampede lock), Postgres OLTP, Cassandra LSM, DuckDB/Polars, and BigQuery.',
          nodes: [
            {
              id: 'n-req',
              label: 'App & Ingestion Workload',
              sublabel: 'Hot reads, ACID tx, writes, BI',
              lane: 0,
              badge: 'Router',
              accent: 'blue',
              detail:
                'Workload split by latency SLO, read/write pattern, consistency guarantee, and data size.',
            },
            {
              id: 'n-redis',
              label: 'Redis / Memorystore',
              sublabel: 'Sub-ms KV + TTL jitter + NX lock',
              lane: 0,
              badge: '<1ms Cache',
              accent: 'red',
              gcpService: 'Memorystore',
              detail:
                'Serves hot reads & rate limits in RAM. Uses TTL jitter + single-flight `SET NX PX` lock to prevent DB stampedes.',
            },
            {
              id: 'n-pg',
              label: 'PostgreSQL / Cloud SQL',
              sublabel: 'ACID OLTP, joins & MVCC',
              lane: 0,
              badge: 'Source Truth',
              accent: 'green',
              gcpService: 'Cloud SQL',
              detail:
                'B-Tree relational source of truth for payments, users, and complex joins; shielded by Redis & PgBouncer.',
            },
            {
              id: 'n-cass',
              label: 'Cassandra / ScyllaDB',
              sublabel: 'Masterless AP LSM-Tree',
              lane: 1,
              badge: 'Wide-Column',
              accent: 'purple',
              detail:
                'Scales high-velocity writes via consistent hashing (`partition_key`, `clustering_key`) + tunable `W+R>N` quorums.',
            },
            {
              id: 'n-duck',
              label: 'DuckDB + Polars + GCS',
              sublabel: 'Columnar Parquet (1-100 GB)',
              lane: 1,
              badge: 'Single-Node',
              accent: 'orange',
              gcpService: 'GCS',
              detail:
                'Zero-cluster-tax vectorized execution over GCS/local Parquet with full projection & predicate pushdown.',
            },
            {
              id: 'n-guard',
              label: 'Cloud Run Ephemeral Job',
              sublabel: 'Scale-to-zero ETL ($0 idle)',
              lane: 2,
              badge: 'Cost Guard',
              accent: 'yellow',
              gcpService: 'Cloud Run',
              detail:
                'Executes DuckDB/Polars transformations on demand without paying 24/7 Cloud SQL/Memorystore/Composer fees.',
            },
            {
              id: 'n-bq',
              label: 'BigQuery Warehouse',
              sublabel: 'Serverless TB+ Team SQL',
              lane: 2,
              badge: 'Cloud OLAP',
              accent: 'blue',
              gcpService: 'BigQuery',
              detail:
                'Serverless multi-TB analytics using `PARTITION BY`, `CLUSTER BY`, and `--dry_run` + byte caps.',
            },
          ],
          edges: [
            { from: 'n-req', to: 'n-redis', label: '1. Hot Cache + NX Lock', animated: true },
            { from: 'n-redis', to: 'n-pg', label: '2. Single-Flight Miss', animated: true },
            { from: 'n-req', to: 'n-cass', label: '3. Partitioned Writes', animated: true },
            { from: 'n-pg', to: 'n-duck', label: '4a. CDC/Batch Parquet', animated: true },
            { from: 'n-cass', to: 'n-duck', label: '4b. Cold Snapshot', dashed: true },
            { from: 'n-duck', to: 'n-guard', label: '5a. <=100 GB Ephemeral', animated: true },
            { from: 'n-duck', to: 'n-bq', label: '5b. TB+ Shared Marts', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Sub-ms Hot Reads & Cache Stampede Defense',
              activeNodeIds: ['n-req', 'n-redis', 'n-pg'],
              activeEdgeIndices: [0, 1],
              caption:
                'Hot reads hit Redis first; on expiry miss, randomized TTL jitter + a `SET NX PX` lock ensure only ONE worker rebuilds from Cloud SQL Postgres.',
            },
            {
              title: 'Step 2: High-Velocity Partitioned Writes -> Cassandra/ScyllaDB',
              activeNodeIds: ['n-req', 'n-cass'],
              activeEdgeIndices: [2],
              caption:
                'Write-heavy telemetry and time-bucketed activity logs hash directly by `(entity_id, month)` onto masterless LSM nodes.',
            },
            {
              title: 'Step 3: Offload OLTP/NoSQL History to Columnar Parquet',
              activeNodeIds: ['n-pg', 'n-cass', 'n-duck'],
              activeEdgeIndices: [3, 4],
              caption:
                'Analytical scans never hammer live Postgres primaries; CDC/batch exports land compacted Parquet in GCS.',
            },
            {
              title: 'Step 4: Zero-Cluster 1-100 GB Analytics on Cloud Run + DuckDB',
              activeNodeIds: ['n-duck', 'n-guard'],
              activeEdgeIndices: [5],
              caption:
                'Ephemeral Cloud Run Jobs + DuckDB/Polars crunch up to 100 GB cleanly at pennies per run with zero idle cluster bills.',
            },
            {
              title: 'Step 5: Shared Multi-TB Warehouse on BigQuery',
              activeNodeIds: ['n-duck', 'n-bq'],
              activeEdgeIndices: [6],
              caption:
                'When team concurrency or terabyte scale requires serverless SQL, BigQuery queries partitioned+clustered GCS/Capacitor tables under `--dry_run` guardrails.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Cache Stampede Fixed-TTL Anti-Pattern vs Jitter + Single-Flight Lock',
          language: 'python',
          badLabel: 'Fixed TTL Stampede + Unbounded Cassandra Query',
          badCode: `# 1. All keys expire at exact same second -> 4,000 simultaneous DB queries!
def get_profile(uid: str) -> dict:
    if raw := redis.get(f"prof:{uid}"):
        return json.loads(raw)
    row = pg.fetch_one("SELECT * FROM users WHERE id = %s", (uid,))
    redis.set(f"prof:{uid}", json.dumps(row), ex=3600)
    return row

# 2. Cassandra scatter-gather query missing partition key:
# SELECT * FROM user_events WHERE event_type = 'PURCHASE' ALLOW FILTERING;`,
          goodLabel: 'TTL Jitter + Single-Flight Lock + Partition-Keyed Design',
          goodCode: `import json, random, time, uuid

def get_profile_safe(uid: str) -> dict:
    key = f"prof:{uid}"
    if raw := redis.get(key):
        return json.loads(raw)

    lock_key, token = f"lock:{key}", str(uuid.uuid4())
    # Only ONE worker rebuilds on cache miss; others wait briefly and retry cache
    if redis.set(lock_key, token, nx=True, px=3000):
        try:
            row = pg.fetch_one("SELECT id, tier FROM users WHERE id = %s", (uid,))
            ttl = 3600 + random.randint(0, 300)  # Jitter prevents synchronized expiry!
            redis.set(key, json.dumps(row), ex=ttl)
            return row
        finally:
            if redis.get(lock_key) == token.encode():
                redis.delete(lock_key)

    time.sleep(0.05)
    return json.loads(redis.get(key) or "{}")

# Cassandra query includes full composite partition key (no ALLOW FILTERING!):
# SELECT * FROM user_events WHERE user_id = ? AND bucket_ym = '2026-11' LIMIT 50;`,
          explanation:
            'TTL jitter spreads expirations smoothly, `SET NX PX` prevents concurrent DB stampedes on one cold key, and Cassandra queries always supply the exact bucketed partition key.',
        },
      ],
      internalsCallouts: [
        {
          title: 'PACELC & Quorum Decision Matrix Across Postgres, Redis, Cassandra & BigQuery',
          summary:
            'Mapping every storage engine onto PACELC (Partition -> A/C, Else -> Latency/Consistency) and Raft/Dynamo quorums.',
          formula: 'Strong Consistency Quorum: W + R > N  |  Default Cassandra HA: N=3, W=2, R=2 (tolerates 1 node down)',
          deepDive: [
            'PostgreSQL (single primary + sync replica): PC/EC -- chooses Consistency over Availability on split and prioritizes ACID consistency over multi-region write latency.',
            'Cassandra (tunable quorum): PA/EL by default (`ONE`/`LOCAL_ONE`) for ultra-low write latency, or tunable toward consistency via `LOCAL_QUORUM` (`W+R>N`).',
            'Raft/KRaft metadata stores (Kafka KRaft, etcd, CockroachDB ranges) require `floor(N/2) + 1` nodes; 3-node and 5-node clusters beat 4-node clusters because 4 nodes still tolerate only 1 failure while shrinking quorum margin.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud SQL (Postgres)', 'Memorystore (Redis)', 'Cloud Storage (GCS)', 'BigQuery'],
        pattern:
          'Prototype locally with Docker Postgres/Redis + DuckDB/Polars first. When demonstrating on GCP, keep Cloud Storage + BigQuery (scale-to-zero) active and provision Cloud SQL or Memorystore only during timed testing windows.',
        creditGuardrail:
          'CRITICAL FOR $300 CREDITS: Cloud SQL and Memorystore charge hourly 24/7 even with zero requests (~$15-$80+/month per instance). Stop or delete Cloud SQL and Memorystore instances right after your integration test session; GCS + DuckDB/BigQuery cost $0 while idle.',
      },
      quiz: [
        {
          id: 'q-1-6-1',
          question:
            'Hot Redis keys populated with `ex=3600` expire simultaneously at 00:00, causing 4,000 requests/sec to hit Cloud SQL Postgres at once. What two controls stop this Cache Stampede?',
          options: [
            {
              id: 'a',
              label: 'Add randomized TTL jitter AND use a single-flight `SET lock NX PX` mutex (or stale-while-revalidate) so only one request queries Postgres per expired key.',
              explanation:
                'Correct! Jitter desynchronizes expirations and single-flight locking prevents duplicate DB stampedes on hot keys.',
            },
            {
              id: 'b',
              label: 'Set `ex=1` so keys expire every second instead of every hour.',
              explanation: 'Incorrect: 1-second TTL sends nearly 100% of traffic straight to Postgres constantly.',
            },
            {
              id: 'c',
              label: 'Enable `ALLOW FILTERING` in Redis.',
              explanation: 'Incorrect: `ALLOW FILTERING` is a Cassandra anti-pattern, not a Redis command.',
            },
            {
              id: 'd',
              label: 'Switch from Postgres to CSV files.',
              explanation: 'Incorrect: CSV does not provide concurrent transactional OLTP reads.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-6-2',
          question:
            'Why does adding `ALLOW FILTERING` or querying without the Partition Key collapse Cassandra p99 latency as a cluster grows?',
          options: [
            {
              id: 'a',
              label: 'Without a Partition Key hash, Cassandra must broadcast scatter-gather scans across every node and SSTable in the cluster.',
              explanation:
                'Correct! Cassandra scales ONLY when queries target a single hashed partition key (bucketed to avoid unbounded wide partitions).',
            },
            {
              id: 'b',
              label: 'Cassandra uses a single central B-Tree lock that pauses all writes during `ALLOW FILTERING`.',
              explanation: 'Incorrect: Cassandra is masterless LSM, so the cost comes from cluster-wide scatter-gather disk reads.',
            },
            {
              id: 'c',
              label: '`ALLOW FILTERING` forces Cassandra to convert queries into PostgreSQL SQL.',
              explanation: 'Incorrect: Cassandra runs CQL directly over its storage nodes.',
            },
            {
              id: 'd',
              label: 'Partition keys are optional in Cassandra DDL.',
              explanation: 'Incorrect: every Cassandra table requires a PRIMARY KEY starting with the partition key.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-6-3',
          question:
            'Which GCP storage choice incurs continuous hourly charges even when zero users send traffic (requiring shutdown between study sessions to guard $300 credits)?',
          options: [
            {
              id: 'a',
              label: 'Cloud SQL (Postgres) and Memorystore (Redis) reserve dedicated running VM instances and bill continuously until stopped/deleted.',
              explanation:
                'Correct! Unlike serverless BigQuery on-demand or GCS Parquet + Cloud Run Jobs, managed DB/cache instances bill per hour while running.',
            },
            {
              id: 'b',
              label: 'BigQuery on-demand SQL compute when zero queries are executed.',
              explanation: 'Incorrect: BigQuery charges per query TiB scanned (1 TiB/mo free) and $0 compute when idle.',
            },
            {
              id: 'c',
              label: 'Cloud Run Jobs between cron runs.',
              explanation: 'Incorrect: Cloud Run Jobs scale strictly to zero when inactive.',
            },
            {
              id: 'd',
              label: 'Local Docker Postgres inside WSL2.',
              explanation: 'Incorrect: local WSL2 containers incur $0 cloud billing.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-de-15', 'fc-gcp-04', 'fc-theory-01', 'fc-theory-02'],
      relatedDrillIds: [
        'de-redis-cache-stampede',
        'gcp-bq-unpartitioned-scan',
        'de-duckdb-polars-oom-collect',
      ],
      relatedLabTrack: 'de',
    },
  ],
};

export const CAPSTONE_1: CapstoneDefinition = {
  id: 'cap-01',
  actId: 'act-1',
  title: 'Idempotent DuckDB + Polars Medallion SCD-2 Lakehouse',
  mode: 'solo',
  difficulty: 'intermediate',
  estimatedHours: '4-6 hours',
  summary:
    'Build an offline Bronze-Silver-Gold Medallion lakehouse using Polars LazyFrame pushdown and DuckDB vectorized SQL, featuring Quarantine Parquet routing, SCD Type 2 history with replay idempotency, EXPLAIN pruning proofs, and optional BigQuery partition guardrails.',
  gcpOptionalExtension:
    'Include `sql/optional_bq_guardrailed.sql` with `PARTITION BY dt`, `CLUSTER BY`, `require_partition_filter = true`, explicit columns, and `--dry_run` + `maximum_bytes_billed` documentation (0 live cloud calls needed to pass).',
  gitRequirements: [
    'Build Bronze, Silver, Gold SCD-2, and Execution Plan docs on dedicated `feat/...` and `docs/...` branches merged with `--no-ff` onto `main`.',
    'Follow Conventional Commits across all non-merge commits.',
    'Keep `data/`, `*.parquet`, `*.duckdb`, `.venv/`, and `.env` ignored in `.gitignore` (commit only small <50 KB test fixtures).',
    'Tag final submission `git tag -a v0.1.0 -m "cap-01 medallion scd2 submission"` and pass `git_audit.py --require-tag --max-direct-main 0`.',
  ],
  acceptanceCriteria: [
    'Silver uses `polars.scan_parquet` with `.filter()` and `.select()` strictly BEFORE `.collect(streaming=True)` or `.sink_parquet()` (no eager OOM traps).',
    'Monetary amounts stored as exact integer minor units (`amount_cents`) or `Decimal(18,2)`; deterministic `uuid5` keys; invalid rows quarantined to Parquet.',
    'Gold `dim_merchant_scd2` maintains `[valid_from, valid_to)`, `is_current`, and `row_hash`: double runs create 0 duplicate rows, while corrected backfills supersede stale values.',
    'Data quality gate asserts single active `is_current=true` row per natural ID and zero interval overlaps; `docs/EXECUTION_PLANS.md` captures Polars & DuckDB pruning plans.',
  ],
  rubric: [
    {
      id: 'medallion-lazy-pipeline',
      label: 'Bronze-Silver-Gold Lazy Pushdown Pipeline',
      maxScore: 25,
      description:
        'Uses Polars LazyFrame (`scan_parquet`/`scan_ndjson`) and DuckDB vectorized SQL with projection/predicate pushdown (no eager pre-filter `.collect()`), writing Parquet Bronze/Silver and Hive-partitioned Gold outputs.',
    },
    {
      id: 'scd2-idempotency',
      label: 'SCD Type 2 History & True Replay Idempotency',
      maxScore: 25,
      description:
        'Tracks `valid_from`, `valid_to`, `is_current`, and content `row_hash` across entity updates; repeated runs or correction backfills converge deterministically without duplicates or `DO NOTHING` starvation.',
    },
    {
      id: 'dq-assertions-tests',
      label: 'Data Quality Assertions & Offline Pytest Suite',
      maxScore: 20,
      description:
        'Enforces schema, non-null PK, exact monetary `Decimal`/minor-unit, single-active-SCD2-row invariants, quarantine routing, and passes `pytest` offline.',
    },
    {
      id: 'storage-sql-diagnostics',
      label: 'Execution Plan, Partitioning & Cost Guardrails',
      maxScore: 15,
      description:
        'Includes DuckDB/Polars `EXPLAIN` partition-pruning evidence and (when optional BigQuery/GCS SQL is present) strict `PARTITION BY`, `CLUSTER BY`, `require_partition_filter = true`, and `--dry_run` / `maximum_bytes_billed` guards.',
    },
    {
      id: 'git-hygiene-audit',
      label: 'Solo Git Hygiene & `git_audit.py` Pass',
      maxScore: 15,
      description:
        'Conventional Commits, feature branch merged `--no-ff`, annotated release tag, ignored data/Parquet/venv artifacts, zero secrets, and `audit_passed: true`.',
    },
  ],
  localSimCommand:
    'mkdir -p /tmp/beelzebub-cap-01 && git -C /tmp/beelzebub-cap-01 init -b main',
  githubModeSteps: [
    'Create a private GitHub repository (`cap-01-medallion-lakehouse`) with Branch Protection on `main`.',
    'Develop Bronze, Silver, Gold SCD-2, and Execution Plan docs on separate branches with Conventional Commits and PR merges.',
    'Confirm `data/`, `*.parquet`, and `*.duckdb` stay ignored via `.gitignore`, tag `v0.1.0`, and run `git_audit.py --require-tag --max-direct-main 0`.',
  ],
  graderPrompt: `You are grading Capstone 1 (cap-01): Idempotent DuckDB + Polars Medallion SCD-2 Lakehouse.
Run these offline checks against <REPO_PATH>:
1. python3 capstones/tools/git_audit.py <REPO_PATH> --json --require-tag --max-direct-main 0
2. git -C <REPO_PATH> log --graph --oneline --decorate -n 30 && git -C <REPO_PATH> tag -n9
3. cd <REPO_PATH> && uv run pytest -v (and mypy --strict if configured)
4. Verify Polars LazyFrame filter/select pushdown before collect, exact Decimal/minor-unit money, SCD Type 2 half-open intervals + row_hash replay idempotency (no DO NOTHING starvation), docs/EXECUTION_PLANS.md, and clean .gitignore.
Output ONLY strict JSON matching CapstoneGradeRecord (capstoneId="cap-01", mode="solo", maxScore=100, passed=true iff totalScore>=80 and hygiene.clean=true) using rubric IDs: medallion-lazy-pipeline (25), scd2-idempotency (25), dq-assertions-tests (20), storage-sql-diagnostics (15), git-hygiene-audit (15).`,
  specPath: 'capstones/cap-01/SPEC.md',
};
