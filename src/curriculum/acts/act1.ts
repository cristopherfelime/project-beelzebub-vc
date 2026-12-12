import type { ActDefinition, CapstoneDefinition } from '../types';

export const ACT_1: ActDefinition = {
  id: 'act-1',
  number: 1,
  title: 'Data Engineering & Polyglot Storage Foundations',
  subtitle: 'Columnar Parquet & Arrow, Medallion SCD-2, DuckDB/Polars, Airflow/Dagster, BigQuery, Polyglot Storage, Data Contracts & Semantic Layer',
  accent: '#f97316',
  professions: ['de', 'gcp', 'systems'],
  summary:
    'Master modern batch and analytical engineering from storage physics upward: understand Parquet/Arrow vs B-Tree/LSM engines, model Bronze/Silver/Gold Medallion tables with SCD Type 2 history, crush 1-100 GB workloads with single-node DuckDB/Polars lazy pushdown, orchestrate with Airflow vs Dagster/Prefect without Cloud Composer bill shocks, tame BigQuery partitioning ($6.25/TiB guardrails), pick cleanly between Postgres/Redis/Cassandra/DuckDB/BigQuery (plus Expand-Contract & PgBouncer), operate production dbt & Debezium pgoutput CDC, and enforce YAML Data Contracts, DQ/OpenLineage observability, and a Semantic Layer.',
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
      intuition: {
        analogy:
          'Reading a wide CSV for one revenue column is like pulling every folder out of a warehouse just to check one line on each invoice; Parquet stores each column in its own labeled drawer with min/max stickers on the front so you open only what matches.',
        plainEnglish:
          'Match storage layout to workload physics: row-oriented B-Trees serve fast OLTP point updates, LSM-Trees absorb sequential write bursts via MemTable + WAL + compaction, and columnar Parquet + zero-copy Apache Arrow let analytical engines skip unread columns and non-matching row groups.',
        keyTermIds: ['parquet', 'apache-arrow', 'btree', 'lsm-tree', 'wal'],
      },
      step1AnchorVisualId: 'struct-1-1-parquet-zonemap',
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
          kind: 'structural-diagram',
          variant: 'matrix-grid',
          id: 'struct-1-1-parquet-zonemap',
          title: 'Parquet Row-Group Zonemap & Column Projection Pruning',
          subtitle:
            'Query: `SELECT event_ts, amount FROM orders WHERE event_ts >= 2026-10-22` across 4 Row Groups x 5 Columns.',
          presets: [
            {
              id: 'csv-full-scan',
              label: 'CSV Full Scan (All Columns & Rows)',
              rowLabels: ['RG0 (Oct 01-07)', 'RG1 (Oct 08-14)', 'RG2 (Oct 15-21)', 'RG3 (Oct 22-31)'],
              colLabels: ['order_id', 'event_ts', 'amount', 'email', 'payload_json'],
              status: 'critical',
              statusLabel: '20/20 Chunks Read (100% I/O)',
              caption:
                'Row-oriented CSV has no column boundaries or footer zonemaps: the engine must read and parse all 5 columns across every date slice even though 90% of bytes are discarded.',
              cells: [
                { row: 0, col: 0, state: 'active', accent: 'red', valueLabel: 'FULL SCAN', detail: 'Unused column order_id in out-of-range Oct 01-07 slice still parsed into RAM.' },
                { row: 0, col: 1, state: 'active', accent: 'red', valueLabel: 'FULL SCAN', detail: 'Row-oriented CSV cannot skip Oct 01-07 without parsing every line.' },
                { row: 0, col: 2, state: 'active', accent: 'red', valueLabel: 'FULL SCAN', detail: 'Amount values from Oct 01-07 decoded and immediately filtered out.' },
                { row: 0, col: 3, state: 'active', accent: 'red', valueLabel: 'FULL SCAN', detail: 'Unused string column email inflates Python/Pandas heap memory.' },
                { row: 0, col: 4, state: 'active', accent: 'red', valueLabel: 'FULL SCAN', detail: 'Wide payload_json blob dominates disk I/O even though never selected.' },
                { row: 1, col: 0, state: 'active', accent: 'red', valueLabel: 'FULL SCAN', detail: 'Unused column order_id in Oct 08-14 slice read needlessly.' },
                { row: 1, col: 1, state: 'active', accent: 'red', valueLabel: 'FULL SCAN', detail: 'CSV lacks min/max statistics to skip Oct 08-14 dates.' },
                { row: 1, col: 2, state: 'active', accent: 'red', valueLabel: 'FULL SCAN', detail: 'Out-of-range Oct 08-14 amounts scanned and discarded.' },
                { row: 1, col: 3, state: 'active', accent: 'red', valueLabel: 'FULL SCAN', detail: 'Unused string column email scanned in Oct 08-14.' },
                { row: 1, col: 4, state: 'active', accent: 'red', valueLabel: 'FULL SCAN', detail: 'Unused wide JSON column scanned in Oct 08-14.' },
                { row: 2, col: 0, state: 'active', accent: 'red', valueLabel: 'FULL SCAN', detail: 'Unused column order_id scanned in Oct 15-21.' },
                { row: 2, col: 1, state: 'active', accent: 'red', valueLabel: 'FULL SCAN', detail: 'CSV parses every Oct 15-21 timestamp string before discarding.' },
                { row: 2, col: 2, state: 'active', accent: 'red', valueLabel: 'FULL SCAN', detail: 'Out-of-range Oct 15-21 amounts read and thrown away.' },
                { row: 2, col: 3, state: 'active', accent: 'red', valueLabel: 'FULL SCAN', detail: 'Unused email column parsed in Oct 15-21.' },
                { row: 2, col: 4, state: 'active', accent: 'red', valueLabel: 'FULL SCAN', detail: 'Unused payload_json parsed in Oct 15-21.' },
                { row: 3, col: 0, state: 'active', accent: 'red', valueLabel: 'FULL SCAN', detail: 'Row matches date filter, yet unused order_id still gets parsed in CSV.' },
                { row: 3, col: 1, state: 'active', accent: 'orange', valueLabel: 'READ (Used)', detail: 'Matching Oct 22-31 event_ts values required by WHERE and SELECT.' },
                { row: 3, col: 2, state: 'active', accent: 'orange', valueLabel: 'READ (Used)', detail: 'Matching Oct 22-31 amount values required by aggregation.' },
                { row: 3, col: 3, state: 'active', accent: 'red', valueLabel: 'FULL SCAN', detail: 'Unused email strings allocated in memory despite not being selected.' },
                { row: 3, col: 4, state: 'active', accent: 'red', valueLabel: 'FULL SCAN', detail: 'Wide payload_json parsed line-by-line even inside matching date range.' },
              ],
            },
            {
              id: 'parquet-pruned',
              label: 'Parquet Column + Zonemap Pruning',
              rowLabels: ['RG0 (Oct 01-07)', 'RG1 (Oct 08-14)', 'RG2 (Oct 15-21)', 'RG3 (Oct 22-31)'],
              colLabels: ['order_id', 'event_ts', 'amount', 'email', 'payload_json'],
              status: 'nominal',
              statusLabel: '2/20 Chunks Read (90% Pruned)',
              caption:
                'Parquet footer zonemaps skip Row Groups RG0-RG2 (`max(event_ts) < 2026-10-22`), and column projection skips `order_id`, `email`, and `payload_json` inside RG3 -- reading just 2/20 column chunks zero-copy into Arrow.',
              cells: [
                { row: 0, col: 0, state: 'pruned', accent: 'green', valueLabel: 'RG+COL SKIP', detail: 'Skipped by both column projection and RG0 footer zonemap (max=Oct 07 < Oct 22).' },
                { row: 0, col: 1, state: 'pruned', accent: 'green', valueLabel: 'ZONEMAP SKIP', detail: 'Parquet footer reports max(event_ts)=2026-10-07 < 2026-10-22; entire Row Group 0 skipped without reading data pages.' },
                { row: 0, col: 2, state: 'pruned', accent: 'green', valueLabel: 'ZONEMAP SKIP', detail: 'Entire Row Group 0 pruned via event_ts footer zonemap.' },
                { row: 0, col: 3, state: 'pruned', accent: 'green', valueLabel: 'RG+COL SKIP', detail: 'Skipped by both column projection and RG0 zonemap.' },
                { row: 0, col: 4, state: 'pruned', accent: 'green', valueLabel: 'RG+COL SKIP', detail: 'Wide payload_json untouched; skipped by projection and RG0 zonemap.' },
                { row: 1, col: 0, state: 'pruned', accent: 'green', valueLabel: 'RG+COL SKIP', detail: 'Skipped by both column projection and RG1 footer zonemap (max=Oct 14 < Oct 22).' },
                { row: 1, col: 1, state: 'pruned', accent: 'green', valueLabel: 'ZONEMAP SKIP', detail: 'Parquet footer reports max(event_ts)=2026-10-14 < 2026-10-22; RG1 skipped.' },
                { row: 1, col: 2, state: 'pruned', accent: 'green', valueLabel: 'ZONEMAP SKIP', detail: 'RG1 amount chunk never fetched from disk or GCS.' },
                { row: 1, col: 3, state: 'pruned', accent: 'green', valueLabel: 'RG+COL SKIP', detail: 'Skipped by both column projection and RG1 zonemap.' },
                { row: 1, col: 4, state: 'pruned', accent: 'green', valueLabel: 'RG+COL SKIP', detail: 'Wide payload_json untouched in RG1.' },
                { row: 2, col: 0, state: 'pruned', accent: 'green', valueLabel: 'RG+COL SKIP', detail: 'Skipped by both column projection and RG2 footer zonemap (max=Oct 21 < Oct 22).' },
                { row: 2, col: 1, state: 'pruned', accent: 'green', valueLabel: 'ZONEMAP SKIP', detail: 'Parquet footer reports max(event_ts)=2026-10-21 < 2026-10-22; RG2 skipped.' },
                { row: 2, col: 2, state: 'pruned', accent: 'green', valueLabel: 'ZONEMAP SKIP', detail: 'RG2 amount chunk pruned before decompression.' },
                { row: 2, col: 3, state: 'pruned', accent: 'green', valueLabel: 'RG+COL SKIP', detail: 'Skipped by both column projection and RG2 zonemap.' },
                { row: 2, col: 4, state: 'pruned', accent: 'green', valueLabel: 'RG+COL SKIP', detail: 'Wide payload_json untouched in RG2.' },
                { row: 3, col: 0, state: 'pruned', accent: 'green', valueLabel: 'COL PRUNED', detail: 'RG3 matches the date predicate, but order_id is not in SELECT so its column byte range is skipped.' },
                { row: 3, col: 1, state: 'active', accent: 'blue', valueLabel: 'READ 12 MB', detail: 'Projected & zonemap-matched column chunk decoded directly into zero-copy Apache Arrow timestamp vector.' },
                { row: 3, col: 2, state: 'active', accent: 'blue', valueLabel: 'READ 8 MB', detail: 'Projected Dictionary/RLE-compressed amount chunk streamed straight into SIMD aggregation.' },
                { row: 3, col: 3, state: 'pruned', accent: 'green', valueLabel: 'COL PRUNED', detail: 'Column projection pushdown skips email bytes inside RG3 completely.' },
                { row: 3, col: 4, state: 'pruned', accent: 'green', valueLabel: 'COL PRUNED', detail: 'Column projection pushdown skips heavy payload_json blobs inside RG3.' },
              ],
            },
          ],
        },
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
    .collect(engine="streaming")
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
          'Keep single-region GCS buckets in `us-central1` (5 GB Always Free) and avoid writing thousands of tiny KB Parquet files -- Class A/B ops and slow `LIST` calls burn `$10/mo GDP` recurring credits and `$300 Trial` budgets unnecessarily. Compact locally before uploading.',
        cloudCrosswalk: {
          aws: 'Amazon S3 + AWS Glue/Athena or ECS Fargate batch containers reading compacted Parquet',
          azure: 'Azure Data Lake Storage Gen2 (ADLS) + Azure Container Apps Jobs / Synapse Serverless',
          altDataStack: 'MinIO / Cloudflare R2 + DuckDB, Polars, and Apache Iceberg',
        },
      },
      quiz: [
        {
          id: 'q-1-1-1',
          question:
            'Why does executing this analytical query over Parquet read dramatically less disk I/O than scanning the equivalent raw CSV file?',
          codeSnippet: `SELECT merchant_id, SUM(amount_cents)
FROM 'data/orders/*.parquet'
WHERE dt = '2026-11-22'
GROUP BY merchant_id;`,
          options: [
            {
              id: 'a',
              label: 'Parquet stores row-level B-Tree leaf pointers inside the header so queries jump straight to matching offsets.',
              explanation: 'Incorrect: Parquet stores columnar chunks and Row Group min/max zonemaps in the footer, not B-Tree pointers.',
            },
            {
              id: 'b',
              label: 'CSV requires GPU decompression whereas Parquet unpacks rows using Python garbage-collected dictionaries.',
              explanation: 'Incorrect: CSV is uncompressed plain text parsed row-by-row on CPU, and Parquet avoids Python object boxing.',
            },
            {
              id: 'c',
              label: 'Parquet reads only the two referenced columns and skips non-matching Row Groups via footer min/max zonemaps.',
              explanation:
                'Correct! Projection pushdown ignores unused columns and Row Group zonemaps skip entire blocks outside the predicate.',
            },
            {
              id: 'd',
              label: 'Parquet truncates floating-point precision automatically to pack numeric columns into 8-bit integer strips.',
              explanation: 'Incorrect: Parquet RLE, Dictionary, and Zstd encoding are strictly lossless.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-1-1-2',
          question:
            'Which storage engine architecture trades background compaction CPU and read amplification for ultra-high sequential write ingestion?',
          options: [
            {
              id: 'a',
              label: 'In-place 8-KB B-Tree pages updated directly with MVCC heap tuple chains (PostgreSQL)',
              explanation: 'Incorrect: B-Trees perform random in-place page updates optimized for predictable reads rather than pure sequential write append.',
            },
            {
              id: 'b',
              label: 'LSM-Tree engines appending to WAL + sorted MemTable before flushing SSTables (RocksDB / Cassandra)',
              explanation:
                'Correct! LSM-Trees convert random mutations into sequential WAL + MemTable writes and merge immutable SSTables via background compaction.',
            },
            {
              id: 'c',
              label: 'Uncompressed row-major NDJSON log files rotated daily without indexing or compaction',
              explanation: 'Incorrect: raw NDJSON files have no sorted MemTable, Bloom filters, or SSTable lookup engine.',
            },
            {
              id: 'd',
              label: 'In-memory Python dict caches backed solely by periodic `pickle` snapshots to local disk',
              explanation: 'Incorrect: naive dictionary snapshots are neither a durable LSM engine nor suited for multi-GB writes.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-1-1-3',
          question:
            'What causes the "small files problem" when streaming micro-batches straight into GCS or S3 Parquet folders?',
          options: [
            {
              id: 'a',
              label: 'Object stores refuse to compress files under 1 MB with Zstd and fall back to storing raw UTF-8 strings.',
              explanation: 'Incorrect: Zstd compression still runs per file; the bottleneck is HTTP request and metadata overhead.',
            },
            {
              id: 'b',
              label: 'Apache Arrow throws `Exit 137` OOM whenever a query opens more than 250 distinct file descriptors.',
              explanation: 'Incorrect: small files bottleneck query planning via thousands of HTTP `LIST`/`HEAD`/`GET` calls, not Arrow heap RAM.',
            },
            {
              id: 'c',
              label: 'Cloud object storage enforces a hard quota of 1,000 Parquet objects per bucket prefix before throttling.',
              explanation: 'Incorrect: GCS and S3 support billions of objects, though enumerating thousands of tiny files cripples latency.',
            },
            {
              id: 'd',
              label: 'Thousands of KB-sized Parquet files trigger slow HTTP `LIST`/`GET` overhead and repeated footer parsing.',
              explanation:
                'Correct! Target ~128-512 MB compacted Parquet files so HTTP latency and Thrift footer reads amortize cleanly.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-1-1-4',
          question:
            'Compare these two pipelines reading a 12 GB dataset of 45 columns. Why does Pipeline B stay under 400 MB RAM while Pipeline A OOMs a 32 GB machine?',
          codeSnippet: `# Pipeline A
df = pd.read_csv("orders_12gb.csv")
out = df[df["country"] == "MY"].groupby("merchant_id")["amount_cents"].sum()

# Pipeline B
out = (
    pl.scan_parquet("orders/*.parquet")
    .filter(pl.col("country") == "MY")
    .select(["merchant_id", "amount_cents"])
    .group_by("merchant_id").agg(pl.col("amount_cents").sum())
    .collect(engine="streaming")
)`,
          options: [
            {
              id: 'a',
              label: 'Pipeline B pushes column projection and row-group filters into Parquet I/O and streams Arrow batches.',
              explanation:
                'Correct! Pipeline A materializes all 45 CSV columns as boxed Python/Pandas objects (~3.4x bloat), whereas Pipeline B reads only 3 columns lazily.',
            },
            {
              id: 'b',
              label: 'Pipeline B automatically ships the Parquet folder to BigQuery serverless slots so zero local RAM is used.',
              explanation: 'Incorrect: Polars executes locally on your workstation using Rust + Arrow streaming.',
            },
            {
              id: 'c',
              label: 'Pandas `read_csv` keeps a duplicate backup copy on disk in swap while Polars disables dictionary encoding.',
              explanation: 'Incorrect: Pandas memory bloat comes from eagerly loading all columns and boxed string object arrays.',
            },
            {
              id: 'd',
              label: 'Polars `.collect(engine="streaming")` drops rows randomly above 1 GB to stay within cgroup `memory.max`.',
              explanation: 'Incorrect: streaming execution processes exact full results in bounded Arrow chunks (and spills if configured).',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-1-5',
          question:
            'Your Parquet table is 50 GB, yet filtering `WHERE event_id = ...` still reads nearly 100% of Row Groups from disk. Why did Parquet zonemap pruning fail?',
          options: [
            {
              id: 'a',
              label: 'Parquet stores `min`/`max` zonemaps only in CSV sidecar files, not inside the `PAR1` binary footer.',
              explanation: 'Incorrect: Row Group min/max statistics live directly inside the Parquet binary FileMetadata footer.',
            },
            {
              id: 'b',
              label: 'Dictionary encoding disables Row Group statistics on any string column exceeding 8 characters.',
              explanation: 'Incorrect: zonemaps work on string columns, though effectiveness depends on value clustering.',
            },
            {
              id: 'c',
              label: 'Random `uuid4()` keys scatter across every Row Group (`min=0000...`, `max=ffff...`), so every range overlaps.',
              explanation:
                'Correct! Unclustered random UUIDs span the entire range in every Row Group; sort/cluster by frequent filter keys like `(dt, tenant_id)`.',
            },
            {
              id: 'd',
              label: 'Apache Arrow strips Row Group metadata automatically whenever zero-copy pointer sharing is active.',
              explanation: 'Incorrect: Arrow shares in-memory buffers after Parquet pruning has already executed.',
            },
          ],
          correctOptionId: 'c',
        },
      ],
      unlocksFlashcardIds: ['fc-de-09', 'fc-de-12'],
      relatedDrillIds: ['de-duckdb-polars-oom-collect'],
      relatedExercisePath: 'exercises/data-platform',
      relatedDsaKatas: ['k_way_merge_sorted_runs', 'SimpleBloomFilter'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'de',
      relatedLabTab: 'lakehouse',
    },
    {
      id: 'ch-1-2',
      actId: 'act-1',
      number: '1.2',
      title: 'Dimensional Modeling, SCD Type 2, Medallion & Data Contracts',
      subtitle: 'Fact grain, Star Schema, Bronze/Silver/Gold isolation, uuid5 contracts & SCD-2 time accuracy',
      estimatedMinutes: 35,
      professions: ['de'],
      intuition: {
        analogy:
          'Overwriting a merchant tier in place is like crossing out an old price tag with permanent marker and losing last quarter receipts; SCD Type 2 files a dated amendment card so historical invoices still join to the exact tier active on the day they occurred.',
        plainEnglish:
          'Isolate immutable raw files in Bronze, enforce deterministic `uuid5` keys and Quarantine gates in Silver, and model Star Schema facts against half-open `[valid_from, valid_to)` SCD Type 2 dimension ranges so replays and historical audits stay exact.',
        keyTermIds: ['scd-type-2', 'medallion', 'idempotency', 'pydantic', 'data-contract'],
      },
      step1AnchorVisualId: 'struct-1-2-scd2-ranges',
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
            'When dimension attributes change over time (merchant tier, customer country, fee basis points), **SCD Type 2** preserves full historical truth by inserting a new versioned dimension row instead of overwriting the old row. Each row carries `valid_from`, `valid_to` (either `NULL` for an open-ended current bound or `TIMESTAMPTZ \'9999-12-31 23:59:59Z\'` -- watch out: `9999-12-31` overflows 64-bit nanosecond Arrow/Polars/Pandas `timestamp[ns]` whose max is `2262-04-11`, so use microsecond `timestamp[us]` or `NULL` open bounds!), `is_current`, a deterministic surrogate key `merchant_sk = uuid5(merchant_id + valid_from)`, and a content `row_hash` over tracked attributes.',
            'Before merging an incoming batch inside `BEGIN; ... COMMIT;`, deduplicate multiple updates for the same `merchant_id` within the batch (e.g., via `ROW_NUMBER() OVER (PARTITION BY merchant_id ORDER BY change_ts DESC, source_lsn DESC) = 1` when collapsing to latest state, or `LEAD(change_ts)` chaining when every intra-batch step matters) so closing and inserting active rows never violates single-active-row invariants. When joining a historical Fact (`order_ts = 2026-10-02`) to `dim_merchant_scd2`, use a half-open range join (`fact.order_ts >= dim.valid_from AND (fact.order_ts < dim.valid_to OR dim.valid_to IS NULL)`).',
          ],
          bullets: [
            'Hash ONLY tracked business columns into `row_hash` (exclude metadata like `_ingested_at`) so unchanged replays emit zero spurious new versions.',
            'Maintain strict invariant: for every `natural_key`, EXACTLY ONE row has `is_current = true` (`valid_to IS NULL` or `timestamp[us]` max), and `[valid_from, valid_to)` windows never overlap.',
            'Watch the `timestamp[ns]` 2262 overflow trap: Polars/PyArrow/DuckDB parquet exports using `timestamp[ns]` crash on `9999-12-31` unless cast to `timestamp[us]` or modeled with `valid_to IS NULL`.',
          ],
          takeaway:
            'Wrap SCD-2 updates in a transaction, deduplicate batch changes per natural key first, use half-open `[valid_from, valid_to)` bounds, and avoid `9999-12-31` under `timestamp[ns]`.',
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
          kind: 'structural-diagram',
          variant: 'timeline-lanes',
          id: 'struct-1-2-scd2-ranges',
          title: 'SCD Type 2 Version Ranges [valid_from, valid_to) & Historical ASOF Fact Join',
          subtitle:
            'Compare immutable SCD Type 2 version windows against destructive SCD Type 1 in-place updates when `m_100` upgrades on Nov 15.',
          presets: [
            {
              id: 'scd2-pit-join',
              label: 'Accurate Point-in-Time History Join',
              xAxisLabel: 'Effective Time [valid_from, valid_to) -- Q3 to Q4 2026',
              status: 'nominal',
              statusLabel: '100% Audit Accuracy',
              caption:
                'Half-open `[valid_from, valid_to)` ranges with deterministic `uuid5` surrogate keys keep the Oct 02 order pinned to Standard (250 bps) while Nov 20 joins Enterprise (150 bps) without rewriting history.',
              lanes: [
                { id: 'dim-v1', label: 'dim_merchant v1' },
                { id: 'dim-v2', label: 'dim_merchant v2' },
                { id: 'fact-orders', label: 'fact_orders Join' },
              ],
              events: [
                {
                  id: 'ev-v1',
                  laneIndex: 0,
                  label: 'Standard [Jul 1, Nov 15)',
                  startPct: 2,
                  endPct: 55,
                  accent: 'blue',
                  detail:
                    'Closed dimension version (is_current=false, valid_to=2026-11-15T00:00Z). Preserves Standard tier (250 bps) for every historical order prior to upgrade.',
                },
                {
                  id: 'ev-v2',
                  laneIndex: 1,
                  label: 'Enterprise [Nov 15, NULL)',
                  startPct: 55,
                  endPct: 98,
                  accent: 'green',
                  detail:
                    'Active version (is_current=true, valid_to=NULL to avoid 9999-12-31 timestamp[ns] overflow). Opened atomically inside BEGIN..COMMIT on row_hash change with a new uuid5 surrogate key.',
                },
                {
                  id: 'ev-ord-oct',
                  laneIndex: 2,
                  label: 'Oct 02 -> v1 (Std)',
                  startPct: 10,
                  endPct: 42,
                  accent: 'blue',
                  detail:
                    'Historical order (order_ts=2026-10-02) satisfies order_ts >= valid_from AND order_ts < valid_to on v1, preserving Standard 250 bps margin.',
                },
                {
                  id: 'ev-ord-nov',
                  laneIndex: 2,
                  label: 'Nov 20 -> v2 (Ent)',
                  startPct: 64,
                  endPct: 94,
                  accent: 'green',
                  detail:
                    'Post-upgrade order (order_ts=2026-11-20) matches open v2 row (valid_to IS NULL), attributing Q4 revenue cleanly to Enterprise 150 bps.',
                },
              ],
              markers: [
                { id: 'mk-oct', label: 'Oct 02 Fact', atPct: 26, accent: 'blue' },
                { id: 'mk-upgrade', label: 'Nov 15 Upgrade', atPct: 55, accent: 'orange' },
                { id: 'mk-nov', label: 'Nov 20 Fact', atPct: 79, accent: 'green' },
              ],
            },
            {
              id: 'scd1-overwrite-corruption',
              label: 'Type 1 Overwrite Losing Historical Tier',
              xAxisLabel: 'Single In-Place Row Update -- Historical Audit Rewritten',
              status: 'critical',
              statusLabel: 'Q3 Audit Corrupted',
              caption:
                'SCD Type 1 mutates `dim_merchant` in place on Nov 15, erasing the historical Standard tier so every Q3/Oct fact silently re-attributes to Enterprise during Finance audits.',
              lanes: [
                { id: 'dim-t1', label: 'dim_merchant (T1)' },
                { id: 'fact-orders-t1', label: 'fact_orders Join' },
              ],
              events: [
                {
                  id: 'ev-t1-overwritten',
                  laneIndex: 0,
                  label: 'OVERWRITTEN: Enterprise 150bps (No History)',
                  startPct: 2,
                  endPct: 98,
                  accent: 'red',
                  detail:
                    'In-place UPDATE replaces tier=Standard, fee_bps=250 with Enterprise, 150 bps across the lone merchant row, destroying all pre-Nov-15 historical state.',
                },
                {
                  id: 'ev-t1-oct',
                  laneIndex: 1,
                  label: 'Oct 02 -> WRONG (Ent)',
                  startPct: 8,
                  endPct: 44,
                  accent: 'red',
                  detail:
                    'Joining Oct 02 facts on merchant_id now returns Enterprise (150 bps) instead of Standard (250 bps), corrupting Q3 margin and compliance audits.',
                },
                {
                  id: 'ev-t1-nov',
                  laneIndex: 1,
                  label: 'Nov 20 -> Enterprise',
                  startPct: 62,
                  endPct: 95,
                  accent: 'yellow',
                  detail:
                    'Only post-upgrade orders remain accurate; every historical report run after Nov 15 silently drifts.',
                },
              ],
              markers: [
                { id: 'mk-t1-oct', label: 'Oct 02 Rewritten', atPct: 26, accent: 'red' },
                { id: 'mk-t1-up', label: 'Nov 15 UPDATE', atPct: 55, accent: 'red' },
                { id: 'mk-t1-nov', label: 'Nov 20 Fact', atPct: 79, accent: 'yellow' },
              ],
            },
          ],
        },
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
          title: 'Destructive SCD Type 1 Overwrite vs Atomic Deduped SCD Type 2 SQL Merge',
          language: 'sql',
          badLabel: 'SCD Type 1 Overwrite + Un-deduped Batch Trap',
          badCode: `-- 1. Destroys merchant's prior tier across all historical Q1-Q3 orders!
INSERT INTO dim_merchant (merchant_id, tier, fee_bps)
VALUES ('m_100', 'enterprise', 150)
ON CONFLICT (merchant_id) DO UPDATE
SET tier = EXCLUDED.tier, fee_bps = EXCLUDED.fee_bps;

-- 2. Also unsafe: joining a raw un-deduped batch containing 2 updates for 'm_100'
--    directly into dim_merchant_scd2 creates duplicate active rows!`,
          goodLabel: 'Transactional Batch Dedup + Half-Open NULL/us Bounds + Hash Diff',
          goodCode: `BEGIN;

-- 1. Collapse intra-batch duplicates per merchant_id (or chain via LEAD() if all intra-batch hops kept)
CREATE TEMP TABLE staged_merchant_latest ON COMMIT DROP AS
SELECT merchant_sk, merchant_id, tier, fee_bps, row_hash, change_ts
FROM (
    SELECT *,
           ROW_NUMBER() OVER (
               PARTITION BY merchant_id
               ORDER BY change_ts DESC, source_lsn DESC
           ) AS rn
    FROM silver_merchant_updates
) ranked
WHERE rn = 1;

-- 2. Close active row ONLY if tracked row_hash actually changed
UPDATE dim_merchant_scd2 AS tgt
SET valid_to = src.change_ts,
    is_current = FALSE
FROM staged_merchant_latest AS src
WHERE tgt.merchant_id = src.merchant_id
  AND tgt.is_current = TRUE
  AND tgt.row_hash <> src.row_hash;

-- 3. Insert new active row; use valid_to = NULL (or timestamp[us] 9999-12-31, never timestamp[ns]!)
INSERT INTO dim_merchant_scd2 (
    merchant_sk, merchant_id, tier, fee_bps, row_hash, valid_from, valid_to, is_current
)
SELECT src.merchant_sk, src.merchant_id, src.tier, src.fee_bps, src.row_hash,
       src.change_ts, NULL::TIMESTAMPTZ, TRUE
FROM staged_merchant_latest AS src
LEFT JOIN dim_merchant_scd2 AS active
  ON active.merchant_id = src.merchant_id AND active.is_current = TRUE
WHERE active.merchant_sk IS NULL;

COMMIT;`,
          explanation:
            'Wrapping close+insert in `BEGIN; ... COMMIT;`, deduplicating `silver_merchant_updates` per `merchant_id` via `ROW_NUMBER()`, comparing `row_hash`, and representing open bounds with `NULL` (avoiding Arrow `timestamp[ns]` 2262 overflow on `9999-12-31`) guarantees idempotent single-active-row SCD-2 history.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Half-Open Intervals `[valid_from, valid_to)`, Arrow `timestamp[ns]` Bounds & SCD-2 Invariants',
          summary:
            'Why `BETWEEN` duplicates midnight events, why `9999-12-31` overflows `timestamp[ns]`, and the two SQL assertions every Gold job must run.',
          formula:
            'Join: fact.ts >= dim.valid_from AND (fact.ts < dim.valid_to OR dim.valid_to IS NULL)  |  timestamp[ns] max = 2262-04-11',
          deepDive: [
            'If version 1 ends at `2026-11-15 00:00:00Z` and version 2 starts at `2026-11-15 00:00:00Z`, `BETWEEN valid_from AND valid_to` duplicates any fact timestamped right at midnight!',
            '64-bit signed nanosecond timestamps (`timestamp[ns]` in Arrow/Polars/Pandas) overflow past `2262-04-11`; always either leave active `valid_to` as `NULL` or cast to microsecond `timestamp[us]` before storing `9999-12-31`.',
            'Assert post-run inside `BEGIN; ... COMMIT;`: zero `merchant_id`s have `SUM(is_current::int) <> 1`, and zero adjacent interval overlaps via `LAG(valid_to) OVER (PARTITION BY merchant_id ORDER BY valid_from)`.',
          ],
        },
      ],
      gcpNotes: {
        services: ['BigQuery (Partitioned SCD-2 & MERGE)', 'Cloud Storage (Bronze/Silver Parquet)', 'Dataplex Data Quality'],
        pattern:
          'Land immutable raw Bronze files in single-region GCS (`us-central1`), isolate invalid rows into a Silver quarantine Parquet path, and build Gold Star Schemas + half-open `[valid_from, valid_to)` SCD-2 dimensions locally in DuckDB/Polars or in partitioned BigQuery tables.',
        creditGuardrail:
          'Keep GCS staging buckets in `us-central1` (5 GB Always Free) with 7-day lifecycle cleanup and keep BigQuery within 10 GiB active storage + 1 TiB/mo free query tier so both `$10/mo GDP` recurring credits and `$300 Trial` stay untouched.',
        cloudCrosswalk: {
          aws: 'Amazon S3 + AWS Glue Data Quality + Amazon Redshift / Athena ICEBERG MERGE',
          azure: 'Azure Data Lake Storage Gen2 + Microsoft Fabric / Azure Synapse MERGE',
          altDataStack: 'DuckDB + Polars + dbt Core/Snapshots / Snowflake Dynamic Tables / Databricks Delta Lake',
        },
      },
      quiz: [
        {
          id: 'q-1-2-1',
          question:
            'Why must a historical Fact table join to an SCD Type 2 dimension using half-open `[valid_from, valid_to)` bounds instead of SQL `BETWEEN`?',
          codeSnippet: `SELECT f.order_id, d.tier
FROM fact_orders AS f
JOIN dim_merchant_scd2 AS d
  ON f.merchant_id = d.merchant_id
 AND f.order_ts >= d.valid_from
 AND (f.order_ts < d.valid_to OR d.valid_to IS NULL);`,
          options: [
            {
              id: 'a',
              label: 'SQL `BETWEEN` cannot compare `TIMESTAMPTZ` columns across joined tables unless explicitly cast to `DATE` first.',
              explanation: 'Incorrect: `BETWEEN` accepts `TIMESTAMPTZ` natively, which is why its inclusive endpoints cause overlap bugs.',
            },
            {
              id: 'b',
              label: 'Half-open intervals force PostgreSQL to skip B-Tree composite indexes and fall back to slow Hash Joins.',
              explanation: 'Incorrect: `>=` and `<` are standard sargable range operators supported by B-Tree indexes.',
            },
            {
              id: 'c',
              label: 'SCD Type 2 overwrites historical dimension rows in place, so `BETWEEN` silently drops prior merchant attributes.',
              explanation: 'Incorrect: SCD Type 1 overwrites in place; SCD Type 2 retains every historical version.',
            },
            {
              id: 'd',
              label: '`BETWEEN` includes both bounds, so an event at an exact transition matches TWO rows.',
              explanation:
                'Correct! Half-open `[valid_from, valid_to)` ensures adjacent versions never overlap on exact transition timestamps.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-1-2-2',
          question:
            'How do you keep an SCD Type 2 pipeline idempotent when the exact same daily merchant snapshot runs twice?',
          options: [
            {
              id: 'a',
              label: 'Diff a `row_hash` of tracked business columns (excluding `_ingested_at`) and open versions on change.',
              explanation:
                'Correct! Excluding ingestion timestamps from `row_hash` ensures identical replays produce zero spurious SCD-2 versions.',
            },
            {
              id: 'b',
              label: 'Hash `datetime.now()` alongside the business fields into `row_hash` so every backfill marks fresh history.',
              explanation: 'Incorrect: hashing current wall time forces a duplicate new SCD-2 row on every rerun.',
            },
            {
              id: 'c',
              label: 'Generate random `uuid4()` surrogate keys and append directly with `ON CONFLICT DO NOTHING`.',
              explanation: 'Incorrect: random `uuid4()` never detects conflicts and violates single-active-row invariants.',
            },
            {
              id: 'd',
              label: 'Truncate Bronze and Silver tables after each Gold build so subsequent replays have zero conflicting inputs.',
              explanation: 'Incorrect: Bronze must stay immutable so downstream bugs can always be replayed cleanly.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-2-3',
          question:
            'Inspect this SCD-2 batch merge snippet. Why can exporting `9999-12-31` or merging un-deduped `silver_merchant_updates` fail in production?',
          codeSnippet: `INSERT INTO dim_merchant_scd2 (merchant_sk, merchant_id, valid_from, valid_to, is_current)
SELECT src.merchant_sk, src.merchant_id, src.change_ts, TIMESTAMPTZ '9999-12-31', TRUE
FROM silver_merchant_updates AS src; -- raw batch has 2 updates for merchant 'm_100'`,
          options: [
            {
              id: 'a',
              label: 'PostgreSQL rejects `TIMESTAMPTZ` values past year 2050 unless tables are partitioned by year first.',
              explanation: 'Incorrect: PostgreSQL handles dates past 9999; 64-bit nanosecond Arrow/Polars/Pandas timestamps overflow past 2262.',
            },
            {
              id: 'b',
              label: 'Un-deduped rows create dual active keys, and `9999-12-31` overflows Arrow `timestamp[ns]`.',
              explanation:
                'Correct! Deduplicate per `merchant_id` inside `BEGIN; ... COMMIT;` first, and use `NULL` open bounds or `timestamp[us]`.',
            },
            {
              id: 'c',
              label: 'Using `TIMESTAMPTZ` inside `INSERT ... SELECT` disables `uuid5` deterministic hashing in Postgres.',
              explanation: 'Incorrect: timestamps do not interfere with `uuid5` key generation.',
            },
            {
              id: 'd',
              label: 'Missing `ORDER BY` on `SELECT` makes `is_current=TRUE` evaluate as `NULL` in DuckDB and Postgres.',
              explanation: 'Incorrect: boolean literal `TRUE` stays `TRUE`; duplicate keys and `timestamp[ns]` overflow are the defects.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-1-2-4',
          question: 'In Medallion architecture, what belongs in Bronze vs Silver vs Gold?',
          options: [
            {
              id: 'a',
              label: 'Bronze stores only failed quarantine rows; Silver holds raw JSON strings; Gold holds normalized 5NF lookup tables.',
              explanation: 'Incorrect: Bronze holds raw valid+invalid inputs unmodified, Quarantine captures failed Silver contracts, and Gold holds Star Schemas.',
            },
            {
              id: 'b',
              label: 'Bronze should be deleted immediately after Silver finishes so raw storage costs stay zero.',
              explanation: 'Incorrect: Bronze stays immutable so Silver/Gold logic fixes can replay deterministically.',
            },
            {
              id: 'c',
              label: 'Bronze: immutable raw; Silver: validated entities + quarantine; Gold: Star Schemas & KPIs.',
              explanation:
                'Correct! Separating raw landing, strict validation + quarantine, and dimensional marts isolates failure blast radius.',
            },
            {
              id: 'd',
              label: 'Silver performs 12-way Star Schema joins while Gold writes raw Kafka byte offsets untouched.',
              explanation: 'Incorrect: dimensional Star Schema marts belong in Gold, not Silver.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-1-2-5',
          question:
            'After your Gold SCD-2 transaction commits, which SQL data-quality assertion verifies that no merchant has overlapping `[valid_from, valid_to)` intervals?',
          options: [
            {
              id: 'a',
              label: 'Check `COUNT(*) > 0` on `dim_merchant_scd2` without grouping or filtering on `merchant_id`.',
              explanation: 'Incorrect: non-empty table count does not verify interval continuity or uniqueness.',
            },
            {
              id: 'b',
              label: 'Verify `MAX(valid_to) <= NOW()` across all closed historical rows only while skipping active records.',
              explanation: 'Incorrect: historical boundaries could still overlap mid-history even if `MAX(valid_to) <= NOW()`.',
            },
            {
              id: 'c',
              label: 'Run `SELECT DISTINCT tier FROM dim_merchant_scd2` and assert fewer than 10 enum variants.',
              explanation: 'Incorrect: attribute cardinality checks do not validate temporal interval integrity.',
            },
            {
              id: 'd',
              label: 'Assert `SUM(is_current::int) = 1` per key and zero `valid_from < LAG(valid_to)` overlaps.',
              explanation:
                'Correct! Windowing `LAG(valid_to)` ordered by `valid_from` plus checking single `is_current=true` catches overlaps and dual active rows.',
            },
          ],
          correctOptionId: 'd',
        },
      ],
      unlocksFlashcardIds: ['fc-de-02', 'fc-de-13', 'fc-de-18'],
      relatedDrillIds: ['de-uuid5-do-nothing-starvation', 'de-postgres-uuid-mock-drift', 'de-scd2-duplicate-current'],
      relatedExercisePath: 'exercises/sql-de',
      relatedIncidentPaths: ['incidents/inc-02-sql-seqscan-scd2'],
      relatedDsaKatas: ['entity_resolution_clusters', 'merge_session_intervals'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai'],
      relatedLabTrack: 'de',
      relatedLabTab: 'crucible',
    },
    {
      id: 'ch-1-3',
      actId: 'act-1',
      number: '1.3',
      title: 'Modern Single-Node Pipelines -- DuckDB, Polars LazyFrames & dbt',
      subtitle: '10-50x faster vectorized single-node analytics, lazy pushdown vs eager .collect() OOM & dbt MERGE',
      estimatedMinutes: 35,
      professions: ['de', 'gcp'],
      intuition: {
        analogy:
          'Spinning up a distributed Spark cluster for 18 GB of Parquet is like chartering a freight train to deliver one backpack; calling collect before filter is emptying the entire warehouse onto your desk before searching for three files.',
        plainEnglish:
          'Keep queries lazy in Polars (`scan_parquet`) and DuckDB so predicate and column pushdown happen at disk read time, stream out-of-core within memory limits, and organize SQL transformations into tested, partition-idempotent dbt DAGs.',
        keyTermIds: ['polars', 'duckdb', 'parquet', 'apache-arrow', 'dbt', 'oom-killer'],
      },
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
            'Out-of-Core Streaming: DuckDB (`SET memory_limit=\'4GB\'`) and Polars (`collect(engine="streaming")` / `sink_parquet()`) process datasets larger than physical RAM.',
            'Zero Cluster Tax: Sub-second startup in `uv run python` or serverless Cloud Run Jobs instead of provisioning idle worker nodes.',
          ],
          takeaway:
            'Reach for DuckDB or Polars LazyFrames first for 1-100 GB workloads; reserve distributed clusters for when data outgrows one machine.',
        },
        {
          heading: '2. Lazy Query Optimization vs the Eager `.collect()` OOM Trap',
          paragraphs: [
            'In Polars, `pl.read_parquet()` is eager: it loads the entire file into RAM right away. By contrast, `pl.scan_parquet()` builds a logical query graph (`LazyFrame`) without reading data bytes yet. The query optimizer fuses `.filter()` predicates and `.select()` column projections directly into the Parquet reader so excluded columns and Row Groups never enter memory.',
            'Calling `.collect()` mid-pipeline breaks that optimization barrier! Everything upstream materializes eagerly into RAM before downstream filters run. Always chain `.scan_parquet()`, `.filter()`, `.with_columns()`, `.select()`, and joins lazily, verify pushdown with `.explain()`, and call `.collect(engine="streaming")` or `.sink_parquet()` once at the very end.',
          ],
          bullets: [
            'Always inspect `lf.explain()` in tests/notebooks -- confirm `SELECTION:` and `PROJECT x/N COLUMNS` appear inside the `Parquet SCAN` leaf node.',
            'Replace `pl.read_parquet("*.parquet").filter(...)` with `pl.scan_parquet("*.parquet").filter(...).collect(engine="streaming")`.',
            'In DuckDB, write nested CTEs or views and run `EXPLAIN` to verify Hive partition pruning (`dt=2026-11-22`) and filter pushdown.',
          ],
          takeaway:
            'Keep transformations lazy all the way to `.sink_parquet()` or `.collect(engine="streaming")`; early `.collect()` triggers OOM `Exit 137`.',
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
            'Moving `.filter()` and `.select()` inside the LazyFrame before `.sink_parquet()` or `.collect(engine="streaming")` lets Polars skip non-matching partitions and unused columns on disk.',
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
          'Never spin up an always-on Dataproc Hadoop/Spark cluster for <100 GB daily pipelines on your `$10/mo GDP` (`us-central1`) or `$300 Trial` budget; an ephemeral Cloud Run Job costs fractions of a cent per batch.',
        cloudCrosswalk: {
          aws: 'AWS Batch / ECS Fargate tasks or AWS Lambda containers running DuckDB/Polars over S3 Parquet',
          azure: 'Azure Container Apps Jobs / ACI running DuckDB/Polars over ADLS Gen2',
          altDataStack: 'MotherDuck, Modal serverless workers, or Databricks SQL Serverless',
        },
      },
      quiz: [
        {
          id: 'q-1-3-1',
          question:
            'Why does this Polars pipeline crash with Linux OOM `Exit 137` on a 16 GB laptop when processing a 48 GB Parquet dataset?',
          codeSnippet: `out = (
    pl.scan_parquet("48gb/*.parquet")
    .collect()
    .filter(pl.col("dt") == "2026-11-22")
    .select(["merchant_id", "amount_cents"])
)`,
          options: [
            {
              id: 'a',
              label: '`pl.scan_parquet` cannot expand glob wildcards without setting `hive_partitioning=False` explicitly.',
              explanation: 'Incorrect: `scan_parquet` natively supports globs and Hive partition directories.',
            },
            {
              id: 'b',
              label: '`.collect()` ran before `.filter()` and `.select()`, materializing all 48 GB unpruned in RAM first.',
              explanation:
                'Correct! Keep `.filter()` and `.select()` before `.collect(engine="streaming")` or `.sink_parquet()` so pushdown prunes disk I/O and memory.',
            },
            {
              id: 'c',
              label: 'Polars rejects datasets larger than physical host RAM because LazyFrames lack out-of-core streaming execution.',
              explanation: 'Incorrect: Polars `.collect(engine="streaming")` and `.sink_parquet()` process out-of-core datasets well above RAM.',
            },
            {
              id: 'd',
              label: 'Calling `.filter()` after `scan_parquet` turns off Parquet Zstd compression and reads raw UTF-8 strings.',
              explanation: 'Incorrect: `.filter()` before `.collect()` accelerates scans via zonemap pruning while preserving compression.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-1-3-2',
          question:
            'When does single-node DuckDB or Polars typically outperform a distributed Apache Spark cluster by 10x-50x?',
          options: [
            {
              id: 'a',
              label: 'Whenever datasets exceed 500 TB across multi-region buckets requiring cross-node network shuffle joins.',
              explanation: 'Incorrect: multi-hundred-TB workloads beyond one machine memory/NVMe ceiling favor Spark or BigQuery.',
            },
            {
              id: 'b',
              label: 'Only when every column expression calls Python `lambda` row UDFs over uncompressed JSON strings.',
              explanation: 'Incorrect: Python row UDFs serialize into boxed PyObjects and defeat SIMD vectorization.',
            },
            {
              id: 'c',
              label: 'On 1-100 GB Parquet jobs fitting one NVMe host without JVM boot or shuffle taxes.',
              explanation:
                'Correct! Zero cluster boot latency plus cache-friendly SIMD Arrow execution beats distributed cluster taxes at 1-100 GB scale.',
            },
            {
              id: 'd',
              label: 'Only when running inside always-on Cloud Composer Kubernetes workers with `mode="poke"` disabled.',
              explanation: 'Incorrect: DuckDB and Polars work anywhere locally or inside serverless Cloud Run Jobs.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-1-3-3',
          question:
            'How do you verify in CI or a notebook that Polars pushed your `WHERE` filter and column subset down to the Parquet reader?',
          options: [
            {
              id: 'a',
              label: 'Check `lf.explain()` for `SELECTION` and `PROJECT x/N` inside the `Parquet SCAN` leaf.',
              explanation:
                'Correct! `.explain()` prints the optimized query plan showing exact column and predicate pushdowns before execution.',
            },
            {
              id: 'b',
              label: 'Pass `hive_partitioning=False` to `pl.scan_parquet` so Polars skips directory tree metadata checks.',
              explanation: 'Incorrect: disabling Hive partitioning turns OFF directory pruning on `dt=YYYY-MM-DD/` folders.',
            },
            {
              id: 'c',
              label: 'Switch from `pl.scan_parquet` to `pl.read_csv` and time `time.sleep(1)` around each transform.',
              explanation: 'Incorrect: `read_csv` is eager and non-columnar, giving zero Parquet zonemap pushdown.',
            },
            {
              id: 'd',
              label: 'Call `.collect()` before `.filter()` so the Arrow schema materializes cleanly ahead of plan optimization.',
              explanation: 'Incorrect: calling `.collect()` early destroys downstream pushdown completely.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-3-4',
          question:
            'Look at these DuckDB memory settings paired with a large SQL join. What prevents DuckDB from crashing with OOM `Exit 137` inside a 6 GB container?',
          codeSnippet: `con = duckdb.connect(":memory:")
con.execute("SET memory_limit='4GB';")
con.execute("SET temp_directory='/tmp/duck_spill';")`,
          options: [
            {
              id: 'a',
              label: 'Setting `memory_limit` forces DuckDB to drop half of every input table silently when RAM fills.',
              explanation: 'Incorrect: DuckDB never drops rows silently; it spills intermediate hash partitions to disk.',
            },
            {
              id: 'b',
              label: 'DuckDB converts `:memory:` joins into Spark RDD shuffles across localhost TCP sockets automatically.',
              explanation: 'Incorrect: DuckDB runs purely in-process using C++ vectorized operators and local disk spill.',
            },
            {
              id: 'c',
              label: '`temp_directory` pins Parquet footer metadata exclusively in Linux `tmpfs` RAM to skip NVMe writes.',
              explanation: 'Incorrect: `/tmp/duck_spill` lets DuckDB spill out-of-core buffers to local disk rather than overflowing heap.',
            },
            {
              id: 'd',
              label: 'DuckDB caps buffer RAM at 4 GB and spills excess hash/sort chunks out-of-core to NVMe.',
              explanation:
                'Correct! Explicit `memory_limit` plus `temp_directory` enables graceful out-of-core spilling instead of container OOMKills.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-1-3-5',
          question:
            'When building incremental dbt tables over daily partitions (`dbt-duckdb` locally or `dbt-bigquery` in cloud), why prefer `insert_overwrite` / partition replacement or version-guarded `MERGE` over naive `APPEND`?',
          options: [
            {
              id: 'a',
              label: 'Naive `APPEND` runs 10x slower in DuckDB because it prevents Arrow SIMD vectorization on single-node CPUs.',
              explanation: 'Incorrect: append speed is fast, yet re-running a failed day duplicates rows silently.',
            },
            {
              id: 'b',
              label: 'Partition overwrite and keyed `MERGE` make backfills and retries idempotent with zero duplicates.',
              explanation:
                'Correct! Replacing `dt={{ ds }}` atomically or merging on unique keys keeps repeated DAG runs repeatable.',
            },
            {
              id: 'c',
              label: '`APPEND` disables `dbt test` uniqueness and `not_null` assertions in SQL CI pipelines.',
              explanation: 'Incorrect: `dbt test` still runs, and would in fact fail once `APPEND` creates duplicate keys on retry.',
            },
            {
              id: 'd',
              label: '`insert_overwrite` automatically compresses raw Bronze CSV files into Apache Iceberg manifests.',
              explanation: 'Incorrect: `insert_overwrite` replaces target Gold/Silver SQL partitions cleanly without modifying Bronze inputs.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-de-14', 'fc-de-17', 'fc-de-21'],
      relatedDrillIds: ['de-duckdb-polars-oom-collect', 'de-uuid5-do-nothing-starvation', 'mlops-asof-where-ttl-drop'],
      relatedExercisePath: 'exercises/sql-de/polars_duckdb',
      relatedDsaKatas: ['asof_binary_search', 'top_k_frequent_keys'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'de',
      relatedLabTab: 'lakehouse',
    },
    {
      id: 'ch-1-4',
      actId: 'act-1',
      number: '1.4',
      title: 'Workflow Orchestration -- Airflow, Cloud Composer, Backfills & Sensors',
      subtitle: 'DAG idempotency (data_interval_start), poke deadlock vs reschedule/deferrable & Cloud Composer $300 trap',
      estimatedMinutes: 30,
      professions: ['de', 'gcp'],
      intuition: {
        analogy:
          'Running sensors in poke mode is like 16 waiters standing idle at the kitchen pass holding every tray in the restaurant so cooks cannot plate orders; using current wall-clock time in a backfill is stamping yesterday invoice with today date.',
        plainEnglish:
          'Parameterize every batch task strictly by `data_interval_start` and `data_interval_end` for deterministic backfills, free worker slots with `reschedule` or `deferrable=True` sensors, and favor scale-to-zero Cloud Run Jobs over always-on Cloud Composer for lightweight schedules.',
        keyTermIds: ['airflow', 'sql-sensor', 'backfill', 'idempotency', 'cloud-run', 'finops'],
      },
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
          'WARNING: Even the smallest Cloud Composer 2/3 environment burns ~$280-$400+/month continuously (draining `$10/mo GDP` credits in a day and consuming your `$300 Trial`). Delete test Composer environments immediately after experiments, or stick to Cloud Scheduler + Cloud Run Jobs in `us-central1` (~$0.05/month for light batch runs).',
        cloudCrosswalk: {
          aws: 'Amazon MWAA (Managed Workflows for Apache Airflow) or EventBridge Scheduler + ECS Fargate',
          azure: 'Azure Data Factory / Microsoft Fabric Pipelines or Azure Container Apps Jobs',
          altDataStack: 'Astronomer Astro (managed Airflow), Dagster+, or Prefect Cloud',
        },
      },
      quiz: [
        {
          id: 'q-1-4-1',
          question:
            'Sixteen sensors configured with `mode="poke"` wait 4 hours for upstream GCS files inside a 16-slot Airflow cluster. What happens?',
          codeSnippet: `GCSObjectExistenceSensor(
    task_id="wait_upstream",
    bucket="raw-bucket",
    object="events/{{ ds }}/_SUCCESS",
    mode="poke",
    poke_interval=60,
)`,
          options: [
            {
              id: 'a',
              label: 'All 16 worker slots stay locked by sleeping sensors, starving every other DAG task until timeout.',
              explanation:
                'Correct! Switch long-waiting sensors to `deferrable=True` (async Triggerer) or `mode="reschedule"` to free worker slots.',
            },
            {
              id: 'b',
              label: 'Airflow automatically spins up 16 extra Cloud Run Jobs to process downstream models outside the pool.',
              explanation: 'Incorrect: `mode="poke"` holds fixed worker pool slots without spawning serverless Cloud Run Jobs.',
            },
            {
              id: 'c',
              label: 'The Airflow Scheduler cancels sensors immediately after the first `poke_interval=60` check returns false.',
              explanation: 'Incorrect: sensors keep retrying until `timeout` expires.',
            },
            {
              id: 'd',
              label: 'Only SQL sensors occupy worker slots while GCS object sensors always run inside the async Triggerer.',
              explanation: 'Incorrect: all sensors default to holding worker slots unless `deferrable=True` or `mode="reschedule"` is set.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-4-2',
          question:
            'Look at this Airflow task code. Why does backfilling last Tuesday\'s failed run on Friday produce silent data corruption?',
          codeSnippet: `@task
def extract_day():
    path = f"gs://raw/events/{date.today().isoformat()}/*.parquet"
    return load_partition(path)`,
          options: [
            {
              id: 'a',
              label: '`date.today()` returns a naive `datetime` object that raises `TypeError` inside Airflow Jinja rendering.',
              explanation: 'Incorrect: `date.today().isoformat()` runs cleanly without error, silently targeting the wrong partition.',
            },
            {
              id: 'b',
              label: 'Passing `f"gs://..."` strings inside `@task` disables Cloud Composer GKE pod autoscaling.',
              explanation: 'Incorrect: f-strings do not affect pod autoscaling; logical interval determinism is the defect.',
            },
            {
              id: 'c',
              label: 'Backfills using `date.today()` require `mode="poke"` sensors to trigger upstream partition overwrites.',
              explanation: 'Incorrect: sensor mode is orthogonal to using logical DAG run dates (`data_interval_start`).',
            },
            {
              id: 'd',
              label: '`date.today()` reads Friday files on Tuesday backfills instead of `{{ ds }}` / `data_interval_start`.',
              explanation:
                'Correct! Parameterize every partition read and write from Airflow\'s deterministic `data_interval_start` / `{{ ds }}` template.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-1-4-3',
          question: 'How does `deferrable=True` improve Airflow scalability compared to both `mode="poke"` and `mode="reschedule"`?',
          options: [
            {
              id: 'a',
              label: '`deferrable=True` converts Python sensors into SQL views inside BigQuery without needing an Airflow Scheduler.',
              explanation: 'Incorrect: Airflow Scheduler still orchestrates the DAG while the `Triggerer` handles async waits.',
            },
            {
              id: 'b',
              label: 'Heavy top-level `pd.read_parquet` imports inside the DAG file execute once per hour rather than per task.',
              explanation: 'Incorrect: top-level imports still run every scheduler parse loop (~seconds); keep imports inside `@task`.',
            },
            {
              id: 'c',
              label: 'Async `Triggerer` coroutines hold zero worker slots and avoid repeated worker reschedule startup overhead.',
              explanation:
                'Correct! One lightweight asyncio `Triggerer` daemon monitors thousands of deferred events with zero pinned worker slots.',
            },
            {
              id: 'd',
              label: '`deferrable=True` disables `catchup=False` automatically so historical backfills execute concurrently.',
              explanation: 'Incorrect: `catchup` controls backfilling missed intervals and is independent of sensor execution mode.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-1-4-4',
          question:
            'On a $300 GCP Free-Trial budget, why should you avoid leaving Cloud Composer running for a simple daily 5-minute DuckDB/Polars job?',
          options: [
            {
              id: 'a',
              label: 'Cloud Composer lacks support for Python 3.12 containers and forces teams onto Spark JVM clusters.',
              explanation: 'Incorrect: Cloud Composer runs Airflow Python operators and KubernetesPodOperator; idle baseline cost is the issue.',
            },
            {
              id: 'b',
              label: 'Composer bills ~$300+/mo for always-on GKE + SQL pods; Cloud Scheduler + Run Jobs scales to zero.',
              explanation:
                'Correct! Serverless Cloud Run Jobs triggered by Cloud Scheduler bills pennies per active execution second and $0 idle.',
            },
            {
              id: 'c',
              label: 'Cloud Composer blocks IAM access to BigQuery and GCS buckets unless Cloud Spanner is also provisioned.',
              explanation: 'Incorrect: Composer natively connects to BigQuery and GCS without Cloud Spanner.',
            },
            {
              id: 'd',
              label: 'Cloud Scheduler + Cloud Run Jobs guarantees sub-millisecond Kafka streaming latency across regions.',
              explanation: 'Incorrect: Cloud Scheduler + Cloud Run Jobs targets batch/cron execution, not sub-ms streaming.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-1-4-5',
          question:
            'Why does placing a heavy `duckdb.connect(...).execute(...)` call at the top level of an Airflow DAG `.py` file degrade the entire orchestrator?',
          options: [
            {
              id: 'a',
              label: 'The Scheduler re-imports DAG files every few seconds, stalling parsing and hitting DBs constantly.',
              explanation:
                'Correct! Keep module-level DAG files pure declarative structure (<50 ms parse); run I/O strictly inside `@task` or operators.',
            },
            {
              id: 'b',
              label: 'Airflow deletes `.py` files automatically if top-level code runs longer than `poke_interval`.',
              explanation: 'Incorrect: Airflow flags `DagBag` import timeouts and fails scheduling, without deleting source files.',
            },
            {
              id: 'c',
              label: 'Top-level DuckDB queries bypass `{{ data_interval_start }}` by forcing `mode="reschedule"` globally.',
              explanation: 'Incorrect: top-level code runs during DAG parsing outside any task context or sensor mode.',
            },
            {
              id: 'd',
              label: 'Python `@task` decorators require zero imports inside functions when `deferrable=True` is set.',
              explanation: 'Incorrect: lazy imports inside `@task` bodies are specifically recommended to keep Scheduler parse time fast.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-de-05', 'fc-gcp-02'],
      relatedDrillIds: ['de-airflow-poke-starvation'],
      relatedExercisePath: 'exercises/data-platform',
      relatedIncidentPaths: ['incidents/inc-08-airflow-backfill-idempotency'],
      relatedDsaKatas: ['dag_topological_sort', 'schedule_max_profit_jobs'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai'],
      relatedLabTrack: 'de',
      relatedLabTab: 'airflow-flink',
    },
    {
      id: 'ch-1-5',
      actId: 'act-1',
      number: '1.5',
      title: 'Lakehouse Formats & GCP Cloud Warehouse -- Iceberg & BigQuery + GCS',
      subtitle: 'Atomic snapshots, time travel, manifest compaction, BigQuery PARTITION/CLUSTER pruning & $6.25/TiB guards',
      estimatedMinutes: 35,
      professions: ['de', 'gcp'],
      intuition: {
        analogy:
          'Overwriting bare Parquet files while readers query is like swapping book pages mid-sentence; Apache Iceberg publishes atomic new editions via one bookmark pointer, while BigQuery partitioning acts as tabbed chapters so you pay only for the pages you open.',
        plainEnglish:
          'Layer Apache Iceberg manifests over GCS Parquet for ACID snapshot isolation and time travel, and guard BigQuery on-demand billing ($6.25/TiB past 1 TiB free) with `PARTITION BY`, `CLUSTER BY`, `require_partition_filter = true`, `--dry_run`, and `maximum_bytes_billed`.',
        keyTermIds: ['apache-iceberg', 'bigquery-partitioning', 'parquet', 'sargable', 'finops'],
      },
      step1AnchorVisualId: 'struct-1-5-bq-scan-budget',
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
          kind: 'structural-diagram',
          variant: 'memory-budget',
          id: 'struct-1-5-bq-scan-budget',
          title: 'BigQuery Monthly Scan Quota vs 1 TiB Always-Free Tier',
          subtitle:
            'Compare partitioned + column-pruned scans inside the 1,024 GiB (1 TiB) free tier against unfiltered `SELECT *` sweeps billed at $6.25/TiB.',
          presets: [
            {
              id: 'bq-pruned-free',
              label: 'Partitioned + Column-Pruned (Inside 1 TiB Free)',
              totalCapacity: 1024,
              unit: 'GiB',
              softThreshold: 768,
              hardThreshold: 1024,
              softLabel: '75% Alert',
              hardLabel: '1 TiB',
              status: 'nominal',
              statusLabel: '$0.00/mo (Free Tier)',
              caption:
                'Combining `PARTITION BY DATE(event_ts)`, `CLUSTER BY tenant_id`, explicit column projection, and `bq --dry_run` + `maximum_bytes_billed` keeps monthly usage at 320 GiB -- 68.7% headroom inside the 1 TiB Always-Free tier.',
              segments: [
                {
                  id: 'seg-daily-etl',
                  label: 'Daily Partitioned ETL (3 cols)',
                  value: 140,
                  accent: 'green',
                  detail:
                    '30 daily runs scanning strictly yesterday partition and 3 selected columns (~4.7 GiB/day) via sargable DATE(event_ts) filters.',
                },
                {
                  id: 'seg-bi-dash',
                  label: 'Clustered BI Dashboards',
                  value: 110,
                  accent: 'blue',
                  detail:
                    'Dashboard queries gated by require_partition_filter = true prune sorted CLUSTER BY tenant_id blocks (~3.7 GiB/day).',
                },
                {
                  id: 'seg-adhoc',
                  label: 'Dry-Run Gated Ad-Hoc SQL',
                  value: 70,
                  accent: 'purple',
                  detail:
                    'Analysts check exact byte counts at $0 with bq --dry_run and enforce maximum_bytes_billed = 500 MB per query.',
                },
              ],
            },
            {
              id: 'bq-unfiltered-overage',
              label: 'Unfiltered SELECT * Sweep (Overage Burn)',
              totalCapacity: 1024,
              unit: 'GiB',
              hardThreshold: 1024,
              hardLabel: '1 TiB Free Limit',
              status: 'critical',
              statusLabel: '+2 TiB Overage ($12.50+)',
              caption:
                'Wrapping `event_ts` in `FORMAT_DATE(...)` breaks partition pruning while `SELECT *` bills all 45 columns; scanning 3,072 GiB bursts +2,048 GiB past Always Free ($12.50+ at $6.25/TiB), and looping dashboards rapidly drain $300 credits.',
              segments: [
                {
                  id: 'seg-select-star',
                  label: 'Unpruned SELECT * + FORMAT_DATE()',
                  value: 1800,
                  accent: 'red',
                  detail:
                    'Non-sargable FORMAT_DATE() disables partition pruning and SELECT * scans all 45 columns across historical partitions (~1.76 TiB burned).',
                },
                {
                  id: 'seg-bi-loop',
                  label: 'Uncapped BI Refresh Loop',
                  value: 960,
                  accent: 'orange',
                  detail:
                    'Recurring dashboard refreshes without require_partition_filter or maximum_bytes_billed repeatedly sweep full tables (~0.94 TiB burned).',
                },
                {
                  id: 'seg-adhoc-nocap',
                  label: 'Unchecked Ad-Hoc SELECT * LIMIT 10',
                  value: 312,
                  accent: 'yellow',
                  detail:
                    'BigQuery bills full column scan bytes before applying LIMIT 10; without --dry_run or byte caps, exploratory clicks burn hundreds of GiB.',
                },
              ],
            },
          ],
        },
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
          'Stay well inside BigQuery\'s free 1 TiB/month query tier and 10 GiB/month storage tier (with `us-central1` 5 GB GCS Always Free) by enforcing `maximum_bytes_billed` in SDK calls and deleting temporary staging tables promptly so `$10/mo GDP` and `$300 Trial` credits stay intact.',
        cloudCrosswalk: {
          aws: 'Amazon Redshift Serverless / Amazon Athena + AWS Glue Iceberg Catalog on S3',
          azure: 'Azure Synapse Analytics / Microsoft Fabric OneLake Delta/Iceberg Tables',
          altDataStack: 'Snowflake, Databricks Unity Catalog (Delta / Iceberg UniForm), or Trino + Iceberg',
        },
      },
      quiz: [
        {
          id: 'q-1-5-1',
          question:
            'Look at this BigQuery query against a table defined with `PARTITION BY DATE(event_ts)`. Why does `--dry_run` report scanning 100% of historical partitions?',
          codeSnippet: `SELECT event_id, amount_cents
FROM prod_dw.events
WHERE FORMAT_DATE('%Y-%m', DATE(event_ts)) = '2026-11';`,
          options: [
            {
              id: 'a',
              label: 'BigQuery does not support string equality predicates on partitioned tables unless cast to `INT64` epoch keys.',
              explanation: 'Incorrect: string equality works cleanly (especially on `CLUSTER BY` keys); wrapping the partition column broke pruning.',
            },
            {
              id: 'b',
              label: 'Partition pruning activates only when `SELECT *` fetches all Capacitor columns alongside the date key.',
              explanation: 'Incorrect: `SELECT *` maximizes column bytes scanned rather than helping partition elimination.',
            },
            {
              id: 'c',
              label: '`FORMAT_DATE(...)` converts Capacitor columnar blocks into plain row-oriented CSV during query execution.',
              explanation: 'Incorrect: storage remains Capacitor columnar; the non-sargable function forces scanning every partition to evaluate it.',
            },
            {
              id: 'd',
              label: 'Wrapping the partition key in `FORMAT_DATE(...)` prevents BigQuery partition pruning upfront.',
              explanation:
                'Correct! Compare directly against the partition column (`DATE(event_ts) >= DATE "2026-11-01" AND DATE(event_ts) < DATE "2026-12-01"`).',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-1-5-2',
          question:
            'How does Apache Iceberg ensure concurrent analytical readers never observe partial or torn Parquet writes during an ingestion or compaction job?',
          options: [
            {
              id: 'a',
              label: 'Iceberg acquires an OS-level POSIX `flock()` directory lock across the GCS/S3 bucket prefix until all data files finish.',
              explanation: 'Incorrect: cloud object stores do not provide POSIX folder locks; Iceberg uses optimistic catalog commits.',
            },
            {
              id: 'b',
              label: 'Writers stage Parquet + manifests first, then swap the Catalog snapshot pointer atomically.',
              explanation:
                'Correct! Readers resolve an immutable snapshot pointer and never touch uncommitted staging files.',
            },
            {
              id: 'c',
              label: 'Every query streams raw records through a single primary PostgreSQL instance before touching GCS Parquet.',
              explanation: 'Incorrect: compute engines read GCS/S3 Parquet files directly after checking Iceberg metadata.',
            },
            {
              id: 'd',
              label: 'Iceberg forbids deletes, updates, and compaction once a snapshot ID has been written to Metadata JSON.',
              explanation: 'Incorrect: Iceberg supports ACID merges, deletes, time travel, and safe background `rewrite_data_files` compaction.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-1-5-3',
          question:
            'Which statement accurately describes billing for `SELECT * FROM prod_dw.events LIMIT 10` under BigQuery on-demand pricing?',
          codeSnippet: `SELECT *
FROM prod_dw.events
LIMIT 10;`,
          options: [
            {
              id: 'a',
              label: 'It scans and bills every column across partitions because `SELECT *` reads all columns and `LIMIT` does not prune.',
              explanation:
                'Correct! Use Table Preview (free), select explicit columns, add partition/cluster filters, and check `bq query --dry_run` + `maximum_bytes_billed`.',
            },
            {
              id: 'b',
              label: 'BigQuery bills strictly for the 10 returned rows (~2 KB) whenever `LIMIT` appears on the outer query block.',
              explanation: 'Incorrect: Capacitor scans full column blocks before `LIMIT` truncates results.',
            },
            {
              id: 'c',
              label: 'Including `LIMIT 10` automatically runs `--dry_run` mode and charges $0 even on unpartitioned Capacitor tables.',
              explanation: 'Incorrect: `--dry_run` must be passed explicitly; `LIMIT 10` executes and bills for bytes read.',
            },
            {
              id: 'd',
              label: '`LIMIT 10` enables `require_partition_filter = true` temporarily during the SQL session for cost defense.',
              explanation: 'Incorrect: `require_partition_filter` is a table DDL option set at creation or `ALTER TABLE`.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-5-4',
          question:
            'What specific roles do `Manifest Files` and `Metadata JSON` play inside an Apache Iceberg table layout?',
          options: [
            {
              id: 'a',
              label: 'Manifest Files store row-level SQLite indexes while Metadata JSON stores raw CSV fallback logs.',
              explanation: 'Incorrect: neither SQLite nor CSV is part of Iceberg metadata trees.',
            },
            {
              id: 'b',
              label: 'Metadata JSON converts Parquet files into Capacitor binary format while Manifest Files enforce `maximum_bytes_billed`.',
              explanation: 'Incorrect: Capacitor and `maximum_bytes_billed` are BigQuery concepts, not Iceberg manifest trees.',
            },
            {
              id: 'c',
              label: 'Metadata JSON tracks schema/snapshots; Manifest Files index Parquet files with min/max bounds.',
              explanation:
                'Correct! Readers prune files via manifest partition/column statistics before opening a single Parquet footer.',
            },
            {
              id: 'd',
              label: 'Metadata JSON locks GCS objects during compaction while Manifest Files store only dropped quarantine payloads.',
              explanation: 'Incorrect: Manifest Files index active valid Parquet files and column bounds for query planning.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-1-5-5',
          question:
            'You want programmatic Python BigQuery scripts to fail safely before spending credits if someone accidentally omits a partition filter or scans terabytes. Which two controls enforce this?',
          options: [
            {
              id: 'a',
              label: 'Wrap every timestamp in `FORMAT_DATE(...)` and pass `LIMIT 100` to cap scanned column bytes.',
              explanation: 'Incorrect: `FORMAT_DATE` disables pruning and `LIMIT` does not stop full-column scans.',
            },
            {
              id: 'b',
              label: 'Set `require_partition_filter = false` and convert all GCS Parquet objects into Nearline storage.',
              explanation: 'Incorrect: `require_partition_filter = true` is needed to block unpartitioned scans.',
            },
            {
              id: 'c',
              label: 'Disable `CLUSTER BY` sorting so BigQuery Dremel slots scan every Capacitor block uniformly.',
              explanation: 'Incorrect: `CLUSTER BY` co-locates sorted blocks to cut scanned bytes inside each partition.',
            },
            {
              id: 'd',
              label: 'Enable `require_partition_filter = true` DDL plus `QueryJobConfig(maximum_bytes_billed=...)`.',
              explanation:
                'Correct! Parse-time rejection of unpartitioned scans plus SDK byte caps (paired with `dry_run=True` checks) prevent accidental credit wipeouts.',
            },
          ],
          correctOptionId: 'd',
        },
      ],
      unlocksFlashcardIds: ['fc-de-08', 'fc-gcp-03'],
      relatedDrillIds: ['gcp-bq-unpartitioned-scan'],
      relatedExercisePath: 'exercises/data-platform',
      relatedDsaKatas: ['SimpleBloomFilter', 'k_way_merge_sorted_runs'],
      roleCoreTracks: ['data-engineer'],
      relatedLabTrack: 'de',
      relatedLabTab: 'lakehouse',
    },
    {
      id: 'ch-1-6',
      actId: 'act-1',
      number: '1.6',
      title: 'System Analysis & Polyglot Storage Selection -- Postgres, Redis, Cassandra, DuckDB & BigQuery',
      subtitle: 'First-principles workload analysis: OLTP ACID vs sub-ms Redis stampede locks vs Cassandra wide-column LSM vs Lakehouse analytics',
      estimatedMinutes: 40,
      professions: ['de', 'gcp', 'systems'],
      intuition: {
        analogy:
          'Forcing one database to serve sub-millisecond sessions, ACID payments, IoT firehoses, and 2-year analytics is like using a delivery van as a race car, bank vault, and cargo ship at once; each storage engine optimizes a different physical bottleneck.',
        plainEnglish:
          'Choose datastores from access patterns, latency SLOs, and quorum consistency: PostgreSQL with PgBouncer and `lock_timeout` Expand-Contract migrations for ACID truth, Redis with TTL jitter and single-flight locks for hot reads, Cassandra LSM partitions for high-write feeds, and DuckDB/BigQuery for analytics.',
        keyTermIds: ['pgbouncer', 'lock-timeout', 'mvcc', 'lsm-tree', 'quorum', 'consistent-hashing'],
      },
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
        {
          heading: '4. Zero-Downtime PostgreSQL Migrations (Expand-Contract) & PgBouncer Pooling',
          paragraphs: [
            'Even after picking PostgreSQL as your OLTP source of truth, two operational mistakes routinely take down healthy primaries: **blocking DDL locks** during deployments and **unbounded client connection pools**. Running `ALTER TABLE orders ADD CONSTRAINT ...` or `CREATE INDEX` without `CONCURRENTLY` requests a heavy lock (`ACCESS EXCLUSIVE` or `SHARE`). If an analytics `SELECT` holds `ACCESS SHARE` for 60 seconds, the waiting `ALTER TABLE` blocks EVERY subsequent `SELECT`, `INSERT`, and `UPDATE` in PostgreSQL\'s FIFO lock queue until app pools time out!',
            'Prevent DDL outages with **Expand-Contract** plus defensive PostgreSQL primitives: always `SET lock_timeout = \'2s\'` inside a retry loop; add new columns as nullable (`Expand`), dual-write and batch-backfill in small chunks, build indexes with `CREATE INDEX CONCURRENTLY`, attach constraints in two non-blocking phases (`ADD CONSTRAINT ... NOT VALID` then `ALTER TABLE ... VALIDATE CONSTRAINT`), switch readers, and `Contract` old columns only after old containers exit. For connection scaling, place **PgBouncer in `pool_mode = transaction`** in front of Postgres so thousands of short-lived serverless/app sockets share ~25 real backend connections -- remembering that `transaction` pooling forbids session-scoped `SET` state, temp tables, and unconfigured client prepared statements (use `max_prepared_statements` on PgBouncer 1.21+ or disable client prepare).',
          ],
          bullets: [
            '`SET lock_timeout = \'2s\'` guarantees a blocked migration aborts safely rather than freezing production reads behind a long query.',
            '`NOT VALID` + `VALIDATE CONSTRAINT` avoids holding `ACCESS EXCLUSIVE` across a full-table scan (`VALIDATE` only needs `SHARE UPDATE EXCLUSIVE`, allowing concurrent reads/writes).',
            'PgBouncer `session` mode ties a backend to one client for its entire TCP lifetime; `transaction` mode releases the backend on every `COMMIT`/`ROLLBACK`.',
          ],
          takeaway:
            'Ship zero-downtime Postgres schema changes via Expand-Contract, `lock_timeout`, `CONCURRENTLY`, and `NOT VALID`, and multiplex bursts safely with PgBouncer `transaction` pooling.',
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
          goodLabel: 'TTL Jitter + Single-Flight Lua EVAL Lock + Bounded Retry/DB Fallback',
          goodCode: `import json, random, time, uuid

UNLOCK_LUA = """
if redis.call('get', KEYS[1]) == ARGV[1] then
    return redis.call('del', KEYS[1])
end
return 0
"""

def get_profile_safe(uid: str) -> dict:
    key = f"prof:{uid}"
    if raw := redis.get(key):
        return json.loads(raw)

    lock_key, token = f"lock:{key}", str(uuid.uuid4())
    # Only ONE worker rebuilds on cache miss; release atomically via Lua EVAL
    if redis.set(lock_key, token, nx=True, px=3000):
        try:
            row = pg.fetch_one("SELECT id, tier FROM users WHERE id = %s", (uid,))
            ttl = 3600 + random.randint(0, 300)  # Jitter prevents synchronized expiry!
            redis.set(key, json.dumps(row), ex=ttl)
            return row
        finally:
            redis.eval(UNLOCK_LUA, 1, lock_key, token)

    # Followers retry Redis briefly with jitter, then fall back to DB (never silent "{}"!)
    for attempt in range(4):
        time.sleep(0.02 * (attempt + 1) + random.uniform(0, 0.015))
        if raw := redis.get(key):
            return json.loads(raw)
    return pg.fetch_one("SELECT id, tier FROM users WHERE id = %s", (uid,))

# Cassandra query includes full composite partition key (no ALLOW FILTERING!):
# SELECT * FROM user_events WHERE user_id = ? AND bucket_ym = '2026-11' LIMIT 50;`,
          explanation:
            'TTL jitter spreads expirations smoothly, an atomic Lua `EVAL` unlock guarantees a slow worker never deletes another worker\'s lock after TTL expiry, bounded jittered retries + DB fallback replace returning broken `{}` stubs, and Cassandra queries always pass the exact bucketed partition key.',
        },
        {
          title: 'Blocking DDL + Unpooled Sockets vs Expand-Contract Safe DDL + PgBouncer Transaction Mode',
          language: 'sql',
          badLabel: 'Blocking Migration & Session-State Trap',
          badCode: `-- 1. Requests ACCESS EXCLUSIVE with NO lock_timeout; queues behind slow SELECT!
ALTER TABLE orders ADD CONSTRAINT chk_pos CHECK (amount_cents > 0);
CREATE INDEX idx_orders_merchant ON orders (merchant_id);

-- 2. In PgBouncer pool_mode=transaction, session state leaks across unrelated clients:
SET search_path TO tenant_42;  -- Next transaction on this backend hits wrong tenant!`,
          goodLabel: 'Zero-Downtime Expand-Contract DDL + PgBouncer Transaction Pooling',
          goodCode: `-- 1. Fail fast if a lock cannot be acquired in 2s (never pile up OLTP traffic):
SET lock_timeout = '2s';
ALTER TABLE orders ADD COLUMN net_amount_cents BIGINT; -- Expand: fast metadata-only

-- 2. Build indexes without blocking concurrent writes (run outside transaction block):
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_orders_merchant ON orders (merchant_id);

-- 3. Add constraint instantaneously, then validate with non-blocking scan:
ALTER TABLE orders ADD CONSTRAINT chk_pos CHECK (amount_cents > 0) NOT VALID;
ALTER TABLE orders VALIDATE CONSTRAINT chk_pos;

-- 4. PgBouncer transaction mode: scope settings strictly to the current transaction:
BEGIN;
SET LOCAL statement_timeout = '1500ms';
SELECT id, amount_cents FROM orders WHERE merchant_id = $1 LIMIT 50;
COMMIT;`,
          explanation:
            'Bounding `lock_timeout`, building indexes `CONCURRENTLY`, validating constraints in two steps (`NOT VALID` -> `VALIDATE`), and scoping `SET LOCAL` inside `BEGIN ... COMMIT` keep OLTP traffic flowing cleanly through PgBouncer transaction pools.',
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
        {
          title: 'PostgreSQL Lock-Queue Amplification & PgBouncer Transaction Multiplexing',
          summary:
            'Why a 1 ms `ALTER TABLE` freezes the database when queued behind an analytics `SELECT`, and how PgBouncer prevents `max_connections` saturation.',
          formula: 'PgBouncer Ratio: 2,000 app sockets -> 25 Postgres backends (80:1)  |  ddl_wait <= lock_timeout (2s)',
          deepDive: [
            'PostgreSQL acquires table locks in FIFO wait order: an `ACCESS EXCLUSIVE` waiter blocks all newer `ACCESS SHARE` (`SELECT`) and `ROW EXCLUSIVE` (`INSERT`/`UPDATE`) requests even before it runs.',
            'Setting `lock_timeout = \'2s\'` ensures the migration yields cleanly instead of starving checkout APIs; retry with jittered exponential backoff.',
            'PgBouncer `transaction` mode requires PgBouncer >= 1.21 (`max_prepared_statements`) or client `prepare_threshold = None` (psycopg3) so named prepared statements do not vanish when transactions switch backend connections.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud SQL (Postgres)', 'Memorystore (Redis)', 'Cloud Storage (GCS)', 'BigQuery'],
        pattern:
          'Prototype locally with Docker Postgres/Redis + DuckDB/Polars first. When demonstrating on GCP, keep Cloud Storage + BigQuery (scale-to-zero) active and provision Cloud SQL or Memorystore only during timed testing windows.',
        creditGuardrail:
          'CRITICAL FOR $10/mo GDP (us-central1) & $300 TRIAL: Cloud SQL and Memorystore charge hourly 24/7 even with zero requests (~$15-$80+/month per instance). Stop or delete Cloud SQL and Memorystore instances right after your integration test session; GCS + DuckDB/BigQuery cost $0 while idle.',
        cloudCrosswalk: {
          aws: 'Amazon RDS/Aurora Postgres, ElastiCache (Redis/Valkey), Amazon Keyspaces (Cassandra), S3 + Redshift/Athena',
          azure: 'Azure Database for PostgreSQL, Azure Cache for Redis, Cosmos DB for Apache Cassandra, ADLS + Synapse',
          altDataStack: 'Neon/Supabase Postgres, Valkey, ScyllaDB, ClickHouse / Snowflake',
        },
      },
      quiz: [
        {
          id: 'q-1-6-1',
          question:
            'Hot Redis keys populated with `ex=3600` expire simultaneously at midnight, causing 4,000 req/s to slam Cloud SQL Postgres. Which controls stop this Cache Stampede?',
          options: [
            {
              id: 'a',
              label: 'Set `ex=1` on every profile key so Redis evicts keys evenly every second instead of hourly.',
              explanation: 'Incorrect: a 1-second TTL forwards nearly 100% of steady traffic straight into Postgres continuously.',
            },
            {
              id: 'b',
              label: 'Add `ALLOW FILTERING` to the Postgres read query so Cloud SQL ignores B-Tree locks during traffic bursts.',
              explanation: 'Incorrect: `ALLOW FILTERING` is a Cassandra CQL clause, not a PostgreSQL performance setting.',
            },
            {
              id: 'c',
              label: 'TTL jitter + single-flight `SET lock NX PX` mutex (Lua `EVAL` unlock + DB fallback).',
              explanation:
                'Correct! TTL jitter staggers expirations and single-flight locking ensures only one worker rebuilds a cold key from Postgres.',
            },
            {
              id: 'd',
              label: 'Mount Redis memory directly inside Postgres `shared_buffers` so Postgres reads Redis hashes natively.',
              explanation: 'Incorrect: Redis and PostgreSQL are separate storage engines communicating over distinct TCP protocols.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-1-6-2',
          question:
            'Inspect this Redis single-flight unlock code. Why is using separate `redis.get` + `redis.delete` unsafe under latency spikes, and what fixes it?',
          codeSnippet: `if redis.set(lock_key, token, nx=True, px=3000):
    try:
        rebuild_cache()
    finally:
        if redis.get(lock_key) == token.encode():
            redis.delete(lock_key)  # Non-atomic check-then-del!`,
          options: [
            {
              id: 'a',
              label: 'After a 3s stall/expiry, Worker A can delete Worker B\'s new lock; replace with atomic Lua `EVAL`.',
              explanation:
                'Correct! Only an atomic Redis Lua `EVAL` script checking `GET == ARGV[1]` before `DEL` prevents cross-worker lock deletion.',
            },
            {
              id: 'b',
              label: 'Redis `SET ... NX PX 3000` automatically deletes keys after 3000 seconds rather than milliseconds.',
              explanation: 'Incorrect: `PX` specifies milliseconds (3 seconds), whereas `EX` specifies seconds.',
            },
            {
              id: 'c',
              label: 'Comparing `token.encode()` against `redis.get()` triggers a Python `UnicodeDecodeError` on UUIDv4 strings.',
              explanation: 'Incorrect: ASCII UUIDv4 strings encode/decode cleanly; the race condition between `GET` and `DEL` is the bug.',
            },
            {
              id: 'd',
              label: 'Redis forbids `finally:` blocks from calling `redis.delete` whenever `allkeys-lru` eviction is enabled.',
              explanation: 'Incorrect: eviction policies never block `DEL` calls; non-atomicity under lock expiration is the flaw.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-6-3',
          question:
            'Look at these two Apache Cassandra CQL queries. Why does Query A collapse cluster p99 latency at scale while Query B stays single-node fast?',
          codeSnippet: `-- Query A
SELECT * FROM user_events WHERE event_type = 'PURCHASE' ALLOW FILTERING;
-- Query B
SELECT * FROM user_events WHERE user_id = ? AND bucket_ym = '2026-11' LIMIT 50;`,
          options: [
            {
              id: 'a',
              label: 'Cassandra maintains a global B-Tree lock across all nodes whenever `ALLOW FILTERING` scans SSTables.',
              explanation: 'Incorrect: Cassandra is a masterless LSM engine with zero central locks; scatter-gather disk scans cause the bottleneck.',
            },
            {
              id: 'b',
              label: '`LIMIT 50` instructs Cassandra to query BigQuery Parquet partitions instead of local RocksDB/SSTable files.',
              explanation: 'Incorrect: `LIMIT 50` runs inside CQL on Cassandra storage nodes directly.',
            },
            {
              id: 'c',
              label: 'Query A omits `bucket_ym` only to save RAM, which triggers a single-shard `Index Only Scan` on coordinator nodes.',
              explanation: 'Incorrect: missing the Partition Key forces broadcast scatter-gather across ALL nodes in the ring.',
            },
            {
              id: 'd',
              label: 'Query A scatter-gathers across all nodes; Query B hits one hashed `(user_id, bucket_ym)` partition.',
              explanation:
                'Correct! Query-first Cassandra modeling supplies the exact composite partition key `(user_id, bucket_ym)` to avoid cluster scans and unbounded wide partitions.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-1-6-4',
          question:
            'Which GCP storage choice incurs continuous hourly charges even when zero users send traffic, requiring shutdown after tests to guard $300 trial credits?',
          options: [
            {
              id: 'a',
              label: 'BigQuery on-demand SQL tables holding 4 GB of partitioned Parquet data with zero active queries running.',
              explanation: 'Incorrect: BigQuery includes 10 GB/mo free storage and bills $0 compute when no queries execute.',
            },
            {
              id: 'b',
              label: 'Cloud SQL (Postgres) and Memorystore (Redis) bill 24/7 for reserved instances until deleted.',
              explanation:
                'Correct! Always stop or tear down managed OLTP/cache VMs after timed integration experiments on a $300 trial.',
            },
            {
              id: 'c',
              label: 'Ephemeral Cloud Run Jobs reading compacted Parquet from Cloud Storage between scheduled cron runs.',
              explanation: 'Incorrect: Cloud Run Jobs scale strictly to zero when inactive.',
            },
            {
              id: 'd',
              label: 'Local Docker Postgres + Redis containers running inside WSL2 on your workstation.',
              explanation: 'Incorrect: local WSL2 Docker containers incur $0 cloud charges.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-1-6-5',
          question:
            'For a 3-replica Cassandra / Dynamo-style cluster (`N = 3`), which quorum setting gives strong read-after-write overlap while still surviving 1 node outage?',
          options: [
            {
              id: 'a',
              label: '`W = 1, R = 1` (`LOCAL_ONE`), because matching write and read counts balance read/write latency symmetrically.',
              explanation: 'Incorrect: `1 + 1 = 2 <= 3`, so reads can hit stale replicas that have not received the latest write.',
            },
            {
              id: 'b',
              label: '`W = 2, R = 2` (`LOCAL_QUORUM`), because `W + R = 4 > N = 3` guarantees overlap and tolerates 1 dead node.',
              explanation:
                'Correct! `W + R > N` ensures read and write replica sets intersect on at least one up-to-date node while surviving `3 - 2 = 1` failure.',
            },
            {
              id: 'c',
              label: '`W = 3, R = 1` (`ALL` / `ONE`), because forcing all 3 nodes on writes guarantees availability during 1-node outages.',
              explanation: 'Incorrect: `W = 3` fails every write whenever even 1 replica goes offline.',
            },
            {
              id: 'd',
              label: '`W = 1, R = 2`, because `1 + 2 = 3` matches `N = 3` cleanly across all partitions.',
              explanation: 'Incorrect: `W + R` must be STRICTLY greater than `N` (`1 + 2 = 3` allows disjoint sets!).',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: [
        'fc-de-15',
        'fc-de-26',
        'fc-de-27',
        'fc-gcp-04',
        'fc-theory-01',
        'fc-theory-02',
        'fc-theory-21',
      ],
      relatedDrillIds: [
        'de-redis-cache-stampede',
        'de-pg-migration-access-exclusive-lock',
        'gcp-bq-unpartitioned-scan',
        'de-duckdb-polars-oom-collect',
      ],
      relatedExercisePath: 'exercises/data-platform',
      relatedIncidentPaths: ['incidents/inc-09-db-deadlock-migration-lock'],
      relatedDsaKatas: ['BoundedTTLCache', 'ConsistentHashRing', 'detect_deadlock_wait_graph'],
      roleCoreTracks: ['data-engineer', 'platform-sre'],
      relatedLabTrack: 'de',
      relatedLabTab: 'crucible',
    },
    {
      id: 'ch-1-7',
      actId: 'act-1',
      number: '1.7',
      title: 'Production dbt, Debezium CDC, Schema Registry & Data Governance',
      subtitle: 'is_incremental() merge/delete+insert, dbt snapshot SCD-2, Slim CI, pgoutput WAL exhaustion, Outbox, Avro/Protobuf & OpenLineage',
      estimatedMinutes: 40,
      professions: ['de', 'gcp'],
      intuition: {
        analogy:
          'Leaving an idle logical replication slot on Postgres is like telling a post office never to discard daily mailbags while the pickup truck is broken -- the building fills up until service halts.',
        plainEnglish:
          'Stream database mutations cleanly via Transactional Outbox + Debezium `pgoutput` guarded by `max_slot_wal_keep_size` and heartbeats, block breaking Avro/Protobuf changes in Schema Registry (`BACKWARD`/`FULL`), and ship idempotent `dbt` `merge`/`delete+insert` incremental models with RLS and OpenLineage.',
        keyTermIds: ['dbt', 'cdc', 'outbox-pattern', 'wal', 'schema-registry', 'idempotency'],
      },
      painFirst: {
        headline: 'Abandoned pgoutput Slot Fills Postgres Disk Overnight, Incremental dbt Duplicates Late Rows & Unchecked Avro Rename Breaks Consumers',
        scenario:
          'A Debezium connector pauses over the weekend on a Postgres primary without `max_slot_wal_keep_size`--PostgreSQL retains 240 GB of unconsumed WAL segments until root storage hits 100% and crashes checkout! Simultaneously, a dbt `is_incremental()` model appends rows using `event_ts > MAX(event_ts)` (duplicating late events), an engineer renames a required Avro field without a default (crashing downstream Spark consumers), and raw PII `email` leaks into analytics without row-level security or OpenLineage tracking.',
        failureCost:
          'Primary OLTP database hard outage from WAL disk exhaustion, silent Gold fact duplication, broken downstream stream deserialization, and compliance exposure from unmasked PII.',
      },
      sections: [
        {
          heading: '1. Production dbt: `is_incremental()` Merge/Delete+Insert, `dbt snapshot` & Slim CI',
          paragraphs: [
            'Naive dbt incremental models filter `WHERE updated_at > (SELECT MAX(updated_at) FROM {{ this }})` with plain `APPEND`--which silently drops late out-of-order events OR creates duplicate primary keys when rerunning a slice. Production dbt models use **`incremental_strategy=\'merge\'`** (with `unique_key` + `partition_by`) or **`delete+insert`** over a bounded lookback window (`WHERE dt >= DATE_SUB(MAX_DT, INTERVAL 3 DAY)`), ensuring late arrivals and retries converge cleanly.',
            'For SCD Type 2 dimensions without hand-rolled SQL boilerplate, **`dbt snapshot`** automatically computes `dbt_valid_from`, `dbt_valid_to`, and `dbt_scd_id` from `strategy=\'timestamp\'` or `check_cols`. In pull requests, **Slim CI** runs `dbt build --select state:modified+ --defer --state prod-manifest/` so CI builds and tests ONLY modified models plus downstream dependents against production upstream tables.',
          ],
          bullets: [
            'Choose `merge` when updating scattered entity keys; choose `delete+insert` / `insert_overwrite` when replacing whole daily date partitions.',
            'Always guard `{{ this }}` queries inside `{% if is_incremental() %}` so `--full-refresh` works seamlessly on cold environments.',
          ],
          takeaway:
            'Pair `is_incremental()` `merge`/`delete+insert` with bounded lookback windows, `dbt snapshot` for SCD-2, and Slim CI `state:modified+ --defer`.',
        },
        {
          heading: '2. Debezium Postgres `pgoutput` CDC, WAL Exhaustion Trap & Transactional Outbox',
          paragraphs: [
            'Dual-writing to PostgreSQL and Kafka in application code creates split-brain bugs whenever one write fails after the other succeeds. **Change Data Capture (CDC)** with Debezium (`plugin.name=pgoutput`, PostgreSQL native logical replication) streams committed WAL transactions reliably in LSN order.',
            'However, a **PostgreSQL logical replication slot** forces the primary database to retain EVERY WAL segment since `confirmed_flush_lsn`! If a connector crashes or sits idle on a low-traffic dev table (where no changes advance `confirmed_flush_lsn`), WAL balloons until disk hits 100% and Postgres shuts down. Defend with: (1) `max_slot_wal_keep_size` in `postgresql.conf` so Postgres invalidates stale slots before disk exhaustion, (2) monitoring `pg_replication_slots` (`active = false` + `pg_wal_lsn_diff`), and (3) a Debezium heartbeat table (`heartbeat.interval.ms`) advancing LSNs on quiet databases. Better yet, isolate downstream schemas from internal OLTP refactors using the **Transactional Outbox** pattern: write domain changes + an immutable `outbox` event row inside ONE local ACID Postgres transaction, then stream `outbox` via Debezium.',
          ],
          bullets: [
            'Always verify `wal_level = logical` and drop unused dev slots (`SELECT pg_drop_replication_slot(\'...\')`) promptly.',
            'Key Debezium Kafka messages by entity ID or `aggregate_id` so downstream partitions preserve exact LSN mutation order.',
          ],
          takeaway:
            'Monitor `pg_replication_slots`, set `max_slot_wal_keep_size` + heartbeats to stop WAL disk bombs, and decouple internal schemas with Transactional Outbox.',
        },
        {
          heading: '3. Schema Registry Compatibility (`BACKWARD`, `FORWARD`, `FULL`) & Data Governance',
          paragraphs: [
            'Raw schemaless JSON lets any upstream microservice push breaking renames straight into consumers. **Schema Registry** (Confluent / Redpanda / Glue) validates Avro and Protobuf schemas against compatibility rules before producers can publish: **`BACKWARD`** (new schema reads old data -- safe for deleting fields or adding optional fields *with defaults*; upgrade **consumers first**), **`FORWARD`** (old schema reads new data -- safe for adding fields or deleting optional fields; upgrade **producers first**), and **`FULL`** (both backward and forward -- requires adding/removing ONLY optional fields with defaults so upgrades happen in any order).',
            'At the warehouse and lakehouse tier, pair contract governance with **Row-Level Security (RLS)** (`CREATE ROW ACCESS POLICY` / Postgres `CREATE POLICY`) to restrict tenant isolation at engine level, **Dynamic Data Masking / PII Policy Tags** (hashing or redacting `email`/`phone` before analytics exposure), and **OpenLineage** (emitting `START`/`COMPLETE` run + dataset facets from dbt, Airflow, and Spark into catalogs like Marquez/DataHub) for instant upstream-to-downstream impact tracing.',
          ],
          bullets: [
            'NEVER rename or change the data type of an existing Avro/Protobuf field in place; add a new optional field with a default, migrate readers, then deprecate the old field.',
            'Scrub or tokenize direct PII at Bronze -> Silver whenever Gold analytics only needs salted surrogate joins.',
          ],
          takeaway:
            'Enforce `BACKWARD`/`FULL` compatibility in Schema Registry, isolate tenants and PII via RLS + policy masking, and capture automated OpenLineage graphs.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'flow-ch-1-7-cdc-dbt-gov',
          title: 'Outbox CDC (pgoutput) -> Schema Registry -> dbt Incremental & Governance Flow',
          subtitle: 'Trace ACID Outbox WAL capture, replication-slot safety, Avro compatibility checks, dbt merge/snapshot, and RLS/OpenLineage.',
          nodes: [
            {
              id: 'n-pg-outbox',
              label: 'Postgres + Outbox ACID',
              sublabel: 'pgoutput + max_slot_wal_keep',
              lane: 0,
              badge: 'WAL CDC',
              accent: 'blue',
              gcpService: 'Cloud SQL',
              detail:
                'Commits business state + outbox event atomically; heartbeats + max_slot_wal_keep_size protect primary disk from abandoned slots.',
            },
            {
              id: 'n-debz',
              label: 'Debezium Connector',
              sublabel: 'LSN-ordered keyed events',
              lane: 0,
              badge: 'Relay',
              accent: 'purple',
              detail:
                'Reads pgoutput logical replication stream and publishes aggregate-keyed records without dual-write race conditions.',
            },
            {
              id: 'n-reg',
              label: 'Schema Registry Gate',
              sublabel: 'BACKWARD / FULL Avro',
              lane: 1,
              badge: 'Contract',
              accent: 'orange',
              detail:
                'Blocks breaking renames or missing-default required fields at producer publish time before corrupting topics.',
            },
            {
              id: 'n-dbt',
              label: 'dbt Merge & Snapshot',
              sublabel: 'is_incremental + Slim CI',
              lane: 0,
              badge: 'Gold Mart',
              accent: 'green',
              gcpService: 'BigQuery',
              detail:
                'Runs idempotent merge/delete+insert over bounded lookback windows plus dbt snapshot SCD-2 tracking.',
            },
            {
              id: 'n-gov',
              label: 'RLS + PII Policy Masking',
              sublabel: 'Tenant & Column Guard',
              lane: 2,
              badge: 'Governance',
              accent: 'red',
              detail:
                'Enforces engine-level row-access tenant boundaries and column masking on sensitive PII attributes.',
            },
            {
              id: 'n-lineage',
              label: 'OpenLineage Graph',
              sublabel: 'dbt / Airflow / Spark',
              lane: 1,
              badge: 'Lineage',
              accent: 'yellow',
              detail:
                'Emits standardized dataset & column-level lineage facets for blast-radius impact analysis and audits.',
            },
          ],
          edges: [
            { from: 'n-pg-outbox', to: 'n-debz', label: '1. pgoutput WAL + heartbeat', animated: true },
            { from: 'n-debz', to: 'n-reg', label: '2. Validate Avro/Proto', animated: true },
            { from: 'n-reg', to: 'n-dbt', label: '3. Safe Bronze -> Silver', animated: true },
            { from: 'n-dbt', to: 'n-gov', label: '4. Apply RLS + PII Tags', animated: true },
            { from: 'n-dbt', to: 'n-lineage', label: '5a. Emit Run Facets', animated: true },
            { from: 'n-reg', to: 'n-lineage', label: '5b. Track Schema Drift', dashed: true },
          ],
          steps: [
            {
              title: 'Step 1: Transactional Outbox + Guarded `pgoutput` CDC',
              activeNodeIds: ['n-pg-outbox', 'n-debz'],
              activeEdgeIndices: [0],
              caption:
                'App commits state + outbox event in one Postgres ACID tx; Debezium reads `pgoutput` with `max_slot_wal_keep_size` protecting disk.',
            },
            {
              title: 'Step 2: Schema Registry Blocks Breaking Evolution',
              activeNodeIds: ['n-debz', 'n-reg'],
              activeEdgeIndices: [1],
              caption:
                'Compatibility rules (`BACKWARD`/`FULL`) verify every new Avro/Protobuf field carries defaults before hitting downstream pipelines.',
            },
            {
              title: 'Step 3: Idempotent `dbt` Incremental Merge & Snapshots',
              activeNodeIds: ['n-reg', 'n-dbt'],
              activeEdgeIndices: [2],
              caption:
                'Production dbt uses `merge` / `delete+insert` with lookback windows, `dbt snapshot` SCD-2, and Slim CI `state:modified+ --defer`.',
            },
            {
              title: 'Step 4: Engine RLS, PII Masking & OpenLineage Audit',
              activeNodeIds: ['n-reg', 'n-dbt', 'n-gov', 'n-lineage'],
              activeEdgeIndices: [3, 4, 5],
              caption:
                'Warehouses enforce tenant RLS and column PII policies while OpenLineage maps end-to-end table and schema provenance.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Naive Append `is_incremental()` vs Idempotent `merge` + Lookback Window & `dbt snapshot`',
          language: 'sql',
          badLabel: 'Naive APPEND with MAX(ts) drops late rows & duplicates retries',
          badCode: `-- Anti-pattern: no unique_key, no lookback window -> duplicates on rerun & drops late data!
{{ config(materialized='incremental') }}
SELECT order_id, merchant_id, amount_cents, updated_at
FROM {{ ref('stg_orders') }}
{% if is_incremental() %}
  WHERE updated_at > (SELECT MAX(updated_at) FROM {{ this }})
{% endif %}`,
          goodLabel: 'Production dbt merge + bounded 3-day lookback + Slim CI safe',
          goodCode: `{{ config(
    materialized='incremental',
    incremental_strategy='merge',
    unique_key='order_id',
    partition_by={'field': 'order_date', 'data_type': 'date'},
    cluster_by=['merchant_id']
) }}

SELECT order_id, merchant_id, DATE(updated_at) AS order_date, amount_cents, updated_at
FROM {{ ref('stg_orders') }}
{% if is_incremental() %}
  -- Bounded lookback catches late CDC/mobile events; unique_key merge prevents duplicates!
  WHERE DATE(updated_at) >= DATE_SUB(CURRENT_DATE(), INTERVAL 3 DAY)
{% endif %}

-- Slim CI command in PRs: builds ONLY modified + downstream models referencing prod state:
-- dbt build --select state:modified+ --defer --state ./prod_artifacts/`,
          explanation:
            'Combining `incremental_strategy=\'merge\'` (`unique_key=\'order_id\'`), partitioning + clustering, and a bounded 3-day lookback absorbs late arriving updates cleanly without duplicates or full-table scans.',
        },
        {
          title: 'Postgres `pgoutput` WAL Guardrail, Safe Avro Evolution & Warehouse RLS Policy',
          language: 'sql',
          badLabel: 'Unbounded Replication Slot + Breaking Schema Rename + Open PII Table',
          badCode: `-- 1. Unbounded slot: if Debezium dies over weekend, WAL fills 100% of disk!
-- max_slot_wal_keep_size = -1  (DEFAULT = UNLIMITED!)

-- 2. Breaking Avro change under BACKWARD compatibility (no default -> rejected!):
-- { "name": "fee_bps", "type": "int" }  -- Missing "default" breaks old events!`,
          goodLabel: 'Bounded WAL Slot + Heartbeat Monitor + Backward-Compatible Default & RLS',
          goodCode: `-- 1. postgresql.conf guardrail + active monitoring query for pgoutput CDC:
-- max_slot_wal_keep_size = '20GB'   # Prevents runaway WAL from crashing primary Postgres!
SELECT slot_name, active,
       pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)) AS wal_retained
FROM pg_replication_slots;

-- 2. Safe BACKWARD/FULL Avro addition (always provide field default):
-- { "name": "fee_bps", "type": ["null", "int"], "default": null }

-- 3. BigQuery / Warehouse Row-Level Security isolating tenant analysts:
CREATE OR REPLACE ROW ACCESS POLICY tenant_isolation
ON prod_dw.gold_orders
GRANT TO ('group:merchant-analysts@corp.example')
FILTER USING (merchant_id = SESSION_USER_MERCHANT_ID());`,
          explanation:
            'Setting `max_slot_wal_keep_size` prevents abandoned CDC slots from filling primary storage, adding defaults preserves Schema Registry compatibility, and engine-level RLS enforces multi-tenant boundaries.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Schema Registry Upgrade Order & PostgreSQL Logical WAL Retention Math',
          summary:
            'Which side (`producer` vs `consumer`) must deploy first under `BACKWARD` vs `FORWARD`, and why idle DBs still pin WAL.',
          formula:
            'BACKWARD: deploy Consumers first (new schema reads old bytes)  |  FORWARD: deploy Producers first\nWAL_Retained = pg_current_wal_lsn() - slot.restart_lsn   (bounded by max_slot_wal_keep_size)',
          deepDive: [
            'Under `BACKWARD` compatibility, new consumers can decode old historical Kafka offsets, so upgrade consumers BEFORE producers start emitting new fields (or require defaults when adding fields).',
            'Under `FORWARD` compatibility, old consumers tolerate new messages, so upgrade producers FIRST.',
            'Even on a quiet Postgres database receiving zero changes to CDC-tracked tables, other busy tables advance `pg_current_wal_lsn()` while the slot\'s `restart_lsn` stays frozen--configure Debezium `heartbeat.interval.ms` against a small heartbeat table so `confirmed_flush_lsn` advances continuously!',
          ],
        },
      ],
      gcpNotes: {
        services: ['Datastream / Cloud SQL pgoutput', 'BigQuery Row-Level Security & Policy Tags', 'Dataplex / Data Catalog'],
        pattern:
          'Capture Cloud SQL Postgres changes via `pgoutput` (with `max_slot_wal_keep_size` guarded), validate dbt incremental/snapshot models locally via `dbt-duckdb` + Slim CI, and apply BigQuery Policy Tags (data masking) + Row Access Policies on Gold marts.',
        creditGuardrail:
          'Avoid running managed Datastream or persistent Kafka Connect VMs 24/7 during study; test Debezium `pgoutput`, Schema Registry, and dbt Slim CI locally inside Docker Compose + DuckDB at $0 cost so your `$10/mo GDP` (`us-central1`) and `$300 Trial` credits stay reserved for bounded cloud runs.',
        cloudCrosswalk: {
          aws: 'AWS DMS / MSK Connect (Debezium) + AWS Glue Schema Registry + AWS Lake Formation (RLS & column masking)',
          azure: 'Azure Event Hubs Schema Registry + Debezium on AKS + Microsoft Purview / Synapse Dynamic Data Masking & RLS',
          altDataStack: 'Confluent Schema Registry + Debezium + dbt Core/Cloud + Snowflake/Databricks Unity Catalog + OpenLineage (Marquez)',
        },
      },
      quiz: [
        {
          id: 'q-1-7-1',
          question:
            'A PostgreSQL primary running Debezium (`pgoutput`) crashes at 03:00 AM with `No space left on device` in `pg_wal`, even though the tracked `orders` table saw low traffic. Why did this happen and what prevents it?',
          codeSnippet: `SELECT slot_name, active, pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn))
FROM pg_replication_slots;
-- debezium_slot | f (inactive) | 240 GB`,
          options: [
            {
              id: 'a',
              label: 'Inactive slot + missing `max_slot_wal_keep_size` pinned old WAL; set `max_slot_wal_keep_size`, monitor slots, and add heartbeats.',
              explanation:
                'Correct! Logical slots retain all WAL back to `restart_lsn` while stopped or silent; `max_slot_wal_keep_size` bounds retention, alerts catch inactive slots, and heartbeats advance quiet LSNs.',
            },
            {
              id: 'b',
              label: '`pgoutput` writes uncompressed JSON payloads directly into `pg_wal` instead of PostgreSQL binary transaction logs.',
              explanation: 'Incorrect: `pgoutput` decodes normal Postgres binary WAL on the fly; unconsumed WAL segments caused disk exhaustion.',
            },
            {
              id: 'c',
              label: 'Setting `wal_level = logical` disables PostgreSQL `VACUUM` autovacuum cleanup across all non-replicated tables automatically.',
              explanation: 'Incorrect: `VACUUM` runs independently (unless long transactions or replication feedback pin xmin), whereas WAL segments accumulated behind `restart_lsn`.',
            },
            {
              id: 'd',
              label: 'Debezium `pgoutput` requires dropping primary keys on every table to advance `confirmed_flush_lsn` during checkpoints.',
              explanation: 'Incorrect: primary keys (`REPLICA IDENTITY`) enable clean row keys and do not stall `confirmed_flush_lsn`.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-7-2',
          question:
            'Why does this dbt incremental model silently duplicate rows on retries AND miss late-arriving orders?',
          codeSnippet: `{{ config(materialized='incremental') }}
SELECT order_id, amount_cents, updated_at
FROM {{ ref('stg_orders') }}
{% if is_incremental() %}
  WHERE updated_at > (SELECT MAX(updated_at) FROM {{ this }})
{% endif %}`,
          options: [
            {
              id: 'a',
              label: 'Using `ref(\'stg_orders\')` inside `is_incremental()` forces dbt Slim CI to skip downstream data quality tests.',
              explanation: 'Incorrect: `ref()` works properly; missing `unique_key` merge strategy and lookback window cause duplicates/drops.',
            },
            {
              id: 'b',
              label: 'dbt disables SQL `MAX()` aggregation on incremental BigQuery tables unless `dbt snapshot` wraps the model.',
              explanation: 'Incorrect: `MAX(updated_at)` executes normally, yet misses earlier late rows and duplicates equal timestamps.',
            },
            {
              id: 'c',
              label: 'No `unique_key` (`merge` / `delete+insert`) duplicates rows on overlap, and strict `> MAX(updated_at)` drops late events without a lookback.',
              explanation:
                'Correct! Use `incremental_strategy=\'merge\'` (or `delete+insert`) with `unique_key` and a bounded lookback window (e.g., 3 days).',
            },
            {
              id: 'd',
              label: '`{{ this }}` resolves to the raw Bronze source bucket rather than the target Gold table inside Jinja templates.',
              explanation: 'Incorrect: `{{ this }}` accurately resolves to the current target table relation.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-1-7-3',
          question:
            'Under Schema Registry `BACKWARD` compatibility (Avro/Protobuf), you add a new column `tax_bps` to an existing event schema. Which change passes `BACKWARD` validation and which side upgrades first?',
          options: [
            {
              id: 'a',
              label: 'Add `tax_bps` as a required field with zero default value, and deploy new producers before updating any downstream consumers.',
              explanation: 'Incorrect: adding a required field without a default fails `BACKWARD` compatibility because old historical records lack `tax_bps`.',
            },
            {
              id: 'b',
              label: 'Add `tax_bps` as optional with an explicit `"default": null` (or default int), and upgrade consumers BEFORE producers.',
              explanation:
                'Correct! `BACKWARD` means new consumer schemas can read old messages (needing a default when old bytes lack `tax_bps`), so consumers upgrade first.',
            },
            {
              id: 'c',
              label: 'Rename an existing field `fee` directly to `tax_bps` in place so Schema Registry converts historical offsets lazily.',
              explanation: 'Incorrect: renaming a field without aliases breaks `BACKWARD` compatibility on required fields or loses historical values.',
            },
            {
              id: 'd',
              label: 'Change `amount_cents` from `long` to `string` while keeping `FORWARD` mode disabled on the Kafka consumer group.',
              explanation: 'Incorrect: incompatible type changes (`long -> string`) violate both `BACKWARD` and `FORWARD` schemas.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-1-7-4',
          question: 'How does the Transactional Outbox pattern eliminate dual-write race conditions between PostgreSQL and Kafka?',
          options: [
            {
              id: 'a',
              label: 'The application opens two separate network loops and retries Kafka publishes first before starting Postgres transactions.',
              explanation: 'Incorrect: publishing to Kafka first still loses consistency if the subsequent Postgres transaction rolls back.',
            },
            {
              id: 'b',
              label: 'The database replaces Kafka entirely by storing `pg_replication_slots` logs inside BigQuery external tables.',
              explanation: 'Incorrect: the Outbox table lives inside Postgres and feeds Kafka reliably via Debezium CDC.',
            },
            {
              id: 'c',
              label: 'Postgres automatically sends HTTP webhooks straight from `ON CONFLICT DO UPDATE` triggers without a relay worker.',
              explanation: 'Incorrect: synchronous HTTP calls inside SQL triggers hold DB locks/connections and fail if Kafka stalls.',
            },
            {
              id: 'd',
              label: 'Domain mutations and an `outbox` event row commit together in ONE Postgres ACID transaction, then Debezium streams `outbox`.',
              explanation:
                'Correct! Atomic single-DB commits plus `pgoutput` WAL streaming guarantee events emit if and only if the database transaction committed.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-1-7-5',
          question:
            'In a regulated analytics platform, how do dbt Slim CI, Row-Level Security (RLS), PII masking, and OpenLineage fit together cleanly?',
          options: [
            {
              id: 'a',
              label: 'Slim CI tests `state:modified+ --defer`, RLS/masking enforce engine access boundaries, and OpenLineage traces dataset dependencies.',
              explanation:
                'Correct! Together they deliver fast safe PR validation, enforce tenant/PII security at query time, and map end-to-end blast radius.',
            },
            {
              id: 'b',
              label: 'OpenLineage replaces `dbt snapshot` SCD-2 history while RLS automatically scrubs leaked `.env` secrets from Git history.',
              explanation: 'Incorrect: OpenLineage tracks pipeline execution/schema provenance, not SCD-2 row history or Git blobs.',
            },
            {
              id: 'c',
              label: 'PII policy tags disable `--defer` in dbt Slim CI so analysts can copy raw unmasked production emails into feature branches.',
              explanation: 'Incorrect: policy masking protects sensitive columns across environments without disabling Slim CI deferral.',
            },
            {
              id: 'd',
              label: 'Slim CI rebuilds 100% of Bronze, Silver, and Gold tables on every commit to bypass BigQuery Row Access Policies.',
              explanation: 'Incorrect: Slim CI specifically avoids rebuilding unmodified models by deferring upstream refs to prod artifacts.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: [
        'fc-de-02',
        'fc-de-13',
        'fc-de-19',
        'fc-de-20',
        'fc-de-22',
        'fc-theory-05',
        'fc-theory-07',
      ],
      relatedDrillIds: [
        'de-cdc-unkeyed-out-of-order',
        'de-uuid5-do-nothing-starvation',
        'de-scd2-duplicate-current',
        'de-dbt-incremental-full-scan',
        'de-debezium-wal-disk-full',
      ],
      relatedExercisePath: 'exercises/sql-de',
      relatedDsaKatas: ['dag_topological_sort', 'entity_resolution_clusters'],
      roleCoreTracks: ['data-engineer'],
      relatedLabTrack: 'de',
      relatedLabTab: 'kafka',
    },
    {
      id: 'ch-1-8',
      actId: 'act-1',
      number: '1.8',
      title: 'Data Quality, Data Contracts, Observability & Semantic Layer',
      subtitle:
        'Great Expectations, Soda & Elementary DQ gates, YAML Data Contracts, OpenLineage, MetricFlow/Cube Semantic Layer & Airflow vs Dagster/Prefect',
      estimatedMinutes: 40,
      professions: ['de', 'mlops', 'gcp'],
      intuition: {
        analogy:
          'Letting dashboards copy custom revenue SQL while upstream services rename columns silently is like every branch office keeping its own recipe for net profit while suppliers swap ingredient labels without notice.',
        plainEnglish:
          'Shift breaking schema detection into producer-owned YAML Data Contracts in CI, pair blocking Data Quality gates (Great Expectations, Soda, Elementary) with OpenLineage impact tracing, centralize KPI SQL in a Semantic Layer (MetricFlow/Cube), and match Airflow, Dagster, or Prefect to task vs asset governance needs.',
        keyTermIds: ['data-contract', 'semantic-layer', 'schema-registry', 'airflow', 'dbt'],
      },
      painFirst: {
        headline:
          'An upstream column rename passes Airflow green, poisons 18 dashboards, and splits revenue math across BI tools',
        scenario:
          'At 09:10 AM, the checkout service renames `net_amount_cents` to `net_total_cents`. Airflow marks every ingestion task green because files landed without throwing exceptions, yet Gold revenue drops to $0.00 silently. Worse, Looker and Metabase disagree by 11% on "Net Monthly Revenue" because each analyst copied custom `WHERE status != \'refunded\'` SQL filters, and nobody knows which downstream ML models depend on the broken column.',
        failureCost:
          'Broken executive metrics discovered hours late by stakeholders, silent feature/model corruption, metric-definition drift across BI and AI agents, and manual multi-hour blast-radius firefighting.',
      },
      sections: [
        {
          heading: '1. Producer-Owned YAML Data Contracts & CI Compatibility Gates',
          paragraphs: [
            'Most pipelines break at organizational boundaries: application engineers change a Postgres/Avro/JSON schema while downstream data teams only discover the change hours later after Gold models crash. A **YAML Data Contract** (following the Open Data Contract Standard / ODCS style) flips ownership so the producer commits an explicit machine-validated contract alongside service code: column names, strict types (`int64` minor units, `DECIMAL`), nullability, semantic descriptions, PII classification, and freshness/volume SLAs.',
            'Wire contract diff checks (`datacontract diff` / Schema Registry checks) directly into **producer PR CI**. Adding an optional nullable field with a safe default passes cleanly; dropping, renaming, or narrowing a contracted column fails the producer pull request before bad bytes ever reach Bronze or Kafka.',
          ],
          bullets: [
            'Version breaking changes explicitly (`orders_v2`) with dual-emission deprecation windows instead of mutating `v1` fields in place.',
            'Attach owner Slack/email, SLA (`freshness <= 15m`), and PII classification inside the YAML contract so governance stays declarative.',
          ],
          takeaway:
            'Shift schema and SLA enforcement left into producer-owned YAML Data Contracts verified automatically on every upstream PR.',
        },
        {
          heading: '2. Data Quality & Observability: Great Expectations, Soda, Elementary & OpenLineage',
          paragraphs: [
            'Schema validity alone is not quality: a valid `INT64` column can still spike to 45% NULLs, drop 90% in row volume, or arrive 6 hours stale. Production platforms combine three layers: (1) **Declarative DQ assertions** via **Great Expectations**, **Soda Core** (`checks.yml`), or **`dbt-tests` / Elementary** verifying schema, null rates, uniqueness, accepted enums, and monetary bounds; (2) **Automated observability & anomaly detection** (Elementary / Monte Carlo-style volume + freshness baselines); and (3) **OpenLineage** (e.g., Marquez or Dataplex Lineage) emitting `START`/`COMPLETE`/`FAIL` dataset lineage facets.',
            'Crucially, separate **blocking `ERROR` gates** (primary key uniqueness, schema violation, negative totals — halt Gold publication or quarantine bad rows) from **advisory `WARN` alerts** (3-sigma volume drift — alert on-call without blocking urgent deliveries). OpenLineage column-level graphs immediately tell on-call engineers which Gold marts, semantic metrics, and ML features lie downstream of a failing Bronze asset.',
          ],
          bullets: [
            'Freshness + Volume + Nullity + Uniqueness cover ~90% of silent data incidents before stakeholders notice.',
            'Always route deterministic contract failures (`NULL` PK, malformed money) into a quarantine table/topic with failure reason rather than dropping rows silently.',
          ],
          takeaway:
            'Pair Great Expectations / Soda / Elementary blocking DQ gates with OpenLineage provenance so bad batches quarantine fast and blast radius is instantly visible.',
        },
        {
          heading: '3. Eliminating Metric Drift with a Semantic Layer (MetricFlow & Cube)',
          paragraphs: [
            'Even when Silver and Gold warehouse tables are clean, teams routinely ship contradictory dashboards because Looker, Superset, Python notebooks, and GenAI text-to-SQL agents each re-implement `net_revenue`, `active_user`, or `churn_rate` in separate SQL snippets. One dashboard excludes test merchants (`merchant_id NOT LIKE \'test_%\'`), while another forgets voided refunds.',
            'A **Semantic Layer** (**MetricFlow** / dbt Semantic Layer or **Cube**) defines entities, dimensions, measures, and derived metrics *once* in version-controlled YAML sitting atop Gold tables. BI tools, notebooks, and AI agents query the Semantic Layer API (SQL/GraphQL/JDBC) instead of hand-writing joins, guaranteeing every consumer receives identical metric SQL, consistent time-grain rollups, and pre-aggregated cache acceleration.',
          ],
          bullets: [
            'Define base measures (`amount_cents` sum), dimensions (`region`, `event_date`), and filter predicates in one YAML spec reviewed via PR.',
            'GenAI Text-to-SQL agents querying Semantic Layer metrics instead of raw 80-table schemas eliminate hallucinated joins and metric-definition drift.',
          ],
          takeaway:
            'Centralize KPI formulas, joins, and exclusion filters inside MetricFlow or Cube so BI dashboards, notebooks, and AI agents compute one truth.',
        },
        {
          heading: '4. Orchestration Trade-offs: Airflow vs Dagster (Software-Defined Assets) vs Prefect',
          paragraphs: [
            'Traditional **Apache Airflow** models workflows as imperative **task graphs** (`extract >> load >> transform`) on a schedule. It excels when you need battle-tested connectors across hundreds of external systems, yet task exit code `0` tells you nothing about whether the produced table is fresh, partitioned properly, or passes DQ assertions unless you wire extra sensors and XCom plumbing.',
            '**Dagster** flips orchestration to **Software-Defined Assets (SDAs)**: you declare `@asset` outputs, partition mappings, upstream asset dependencies, and inline `@asset_check` quality gates so the orchestrator understands data freshness, backfill partition status, and column/asset lineage natively. **Prefect** shines for dynamic, Pythonic event-driven flows with low boilerplate where tasks branch dynamically at runtime without rigid static DAGs.',
          ],
          bullets: [
            'Choose **Airflow** when enterprise breadth of operators and mature multi-team DAG governance dominate.',
            'Choose **Dagster** when asset lineage, partition backfills, dbt integration, and blocking `@asset_check` DQ gates sit at the core.',
            'Choose **Prefect** for dynamic Pythonic workflows, ML experimentation scripts, or lightweight event-triggered automation.',
          ],
          takeaway:
            'Understand task-centric (Airflow), asset-centric (`@asset` + `@asset_check` in Dagster), and dynamic flow-centric (Prefect) orchestration trade-offs.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'flow-ch-1-8-contracts-semantic-assets',
          title: 'Contract-First Asset Pipeline: YAML Contract -> Dagster & DQ -> OpenLineage -> MetricFlow',
          subtitle:
            'Trace how producer YAML contracts gate schema changes in CI before Dagster materializes assets, Soda/Elementary validate data quality, OpenLineage tracks blast radius, and MetricFlow serves governed KPIs.',
          nodes: [
            {
              id: 'n-contract',
              label: 'YAML Data Contract',
              sublabel: 'Producer schema + SLA spec',
              lane: 0,
              badge: 'Producer PR',
              accent: 'blue',
              detail:
                'Versioned ODCS-style YAML defining column types, nullability, freshness SLA, and ownership next to service code.',
            },
            {
              id: 'n-ci',
              label: 'CI Contract Diff Gate',
              sublabel: 'Blocks breaking drops/types',
              lane: 0,
              badge: 'PR Check',
              accent: 'red',
              detail:
                'Compares PR schema against main contract; rejects breaking renames or column drops before deploy.',
            },
            {
              id: 'n-dagster',
              label: 'Dagster Asset Graph',
              sublabel: '@asset + @asset_check DAG',
              lane: 1,
              badge: 'Asset-Centric',
              accent: 'orange',
              gcpService: 'Cloud Run Jobs',
              detail:
                'Materializes partitioned Bronze/Silver/Gold assets and enforces blocking @asset_check quality contracts.',
            },
            {
              id: 'n-dq',
              label: 'Soda / GE / Elementary',
              sublabel: 'Freshness, volume & nullity',
              lane: 1,
              badge: 'DQ Gate',
              accent: 'green',
              detail:
                'Runs blocking ERROR gates and advisory WARN anomaly baselines; quarantines bad rows before Gold.',
            },
            {
              id: 'n-lineage',
              label: 'OpenLineage + Catalog',
              sublabel: 'Column blast-radius map',
              lane: 2,
              badge: 'Observability',
              accent: 'purple',
              gcpService: 'Dataplex',
              detail:
                'Captures dataset run facets and maps upstream failures straight to affected Gold marts and ML features.',
            },
            {
              id: 'n-semantic',
              label: 'MetricFlow / Cube Layer',
              sublabel: 'Governed BI & AI KPI API',
              lane: 2,
              badge: 'Single Truth',
              accent: 'yellow',
              gcpService: 'BigQuery',
              detail:
                'Compiles canonical metric definitions once for Looker/Superset dashboards and Text-to-SQL agents.',
            },
          ],
          edges: [
            { from: 'n-contract', to: 'n-ci', label: '1. PR Schema Diff', animated: true },
            { from: 'n-ci', to: 'n-dagster', label: '2. Safe Deploy -> Run', animated: true },
            { from: 'n-dagster', to: 'n-dq', label: '3. Execute @asset_check', animated: true },
            { from: 'n-dq', to: 'n-lineage', label: '4a. Emit Lineage & Alerts', animated: true },
            { from: 'n-dq', to: 'n-semantic', label: '4b. Publish Valid Gold', animated: true },
            { from: 'n-lineage', to: 'n-semantic', label: '5. Trace Metric Impact', dashed: true },
          ],
          steps: [
            {
              title: 'Step 1: Producer CI Enforces YAML Data Contract',
              activeNodeIds: ['n-contract', 'n-ci'],
              activeEdgeIndices: [0],
              caption:
                'Before checkout code merges, CI diffs the producer YAML contract and blocks breaking column drops or type narrowing.',
            },
            {
              title: 'Step 2: Dagster Materializes Partitioned Assets & Checks',
              activeNodeIds: ['n-ci', 'n-dagster', 'n-dq'],
              activeEdgeIndices: [1, 2],
              caption:
                'Dagster runs partitioned Silver/Gold assets and attaches Soda / Great Expectations / Elementary checks as blocking gates.',
            },
            {
              title: 'Step 3: OpenLineage Maps Provenance & Alerts Owners',
              activeNodeIds: ['n-dq', 'n-lineage'],
              activeEdgeIndices: [3],
              caption:
                'OpenLineage records run facets and column dependencies into Dataplex/Marquez so any anomaly pinpoints downstream consumers.',
            },
            {
              title: 'Step 4: MetricFlow / Cube Serves Single-Truth KPIs',
              activeNodeIds: ['n-dq', 'n-lineage', 'n-semantic'],
              activeEdgeIndices: [4, 5],
              caption:
                'Only validated Gold assets feed MetricFlow/Cube, guaranteeing identical KPI math across BI dashboards and AI agents.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Unchecked Upstream Drift vs Producer YAML Data Contract + Soda/DQ Gate',
          language: 'yaml',
          badLabel: 'Undocumented Producer Schema & Zero Freshness/Nullity Gate',
          badCode: `# Upstream service renames column freely in PR; no contract file exists.
# Downstream SQL silently masks missing values until stakeholders complain:
SELECT
  merchant_id,
  SUM(COALESCE(net_amount_cents, 0)) / 100.0 AS net_revenue
FROM raw_orders
GROUP BY 1;`,
          goodLabel: 'Producer YAML Data Contract + Soda Freshness/Nullity/Volume Check',
          goodCode: `# contracts/orders_v1.yaml (owned by checkout-service, diffed in producer CI)
dataContractSpecification: 0.9.3
id: orders_v1
info:
  owner: checkout-platform
  sla: { freshness: 15m }
models:
  orders:
    fields:
      order_id: { type: string, required: true, unique: true }
      net_amount_cents: { type: bigint, required: true, minimum: 0 }

# dq/soda_orders.yml (blocking ERROR gate before Gold publish)
checks for orders:
  - freshness(updated_at) < 30m
  - missing_count(net_amount_cents) = 0
  - row_count > 0`,
          explanation:
            'Committing a producer-owned YAML Data Contract checked in PR CI stops breaking column drops before merge, while Soda freshness/nullity/volume gates catch stalled feeds or null spikes before Gold dashboards update.',
        },
        {
          title: 'Fragile Cron + Duplicated BI SQL vs Dagster @asset_check + MetricFlow Semantic Layer',
          language: 'python',
          badLabel: 'Imperative Cron Script + Duplicated BI Metric Definitions',
          badCode: `# crontab runs blind; exit 0 even when Silver has 0 rows or null totals!
# Looker SQL:     SUM(CASE WHEN status = 'PAID' THEN net_amount_cents END)
# Metabase SQL:   SUM(net_amount_cents) -- forgot refund/test-merchant exclusion!`,
          goodLabel: 'Dagster Software-Defined Asset + Blocking @asset_check + MetricFlow',
          goodCode: `from dagster import AssetCheckResult, AssetCheckSeverity, asset, asset_check

@asset(group_name="gold")
def fct_orders_daily(lakehouse: LakehouseResource) -> None:
    silver = lakehouse.read_polars("silver_orders")
    lakehouse.write_polars("fct_orders_daily", build_daily_orders(silver))

@asset_check(asset=fct_orders_daily, blocking=True)
def check_non_empty_and_positive(lakehouse: LakehouseResource) -> AssetCheckResult:
    df = lakehouse.read_polars("fct_orders_daily")
    bad_rows = df.filter(pl.col("net_amount_cents") < 0).height
    passed = df.height > 0 and bad_rows == 0
    return AssetCheckResult(
        passed=passed,
        severity=AssetCheckSeverity.ERROR,
        metadata={"row_count": df.height, "bad_rows": bad_rows},
    )
# Paired with MetricFlow YAML defining net_revenue ONCE for every BI & AI client!`,
          explanation:
            'Dagster couples asset materialization directly to blocking `@asset_check` gates, while MetricFlow centralizes revenue filters and aggregations in one YAML semantic model so dashboards never drift.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Contract Compatibility Modes & Blocking ERROR vs Advisory WARN DQ Gates',
          summary:
            'Designing CI contract diffs and runtime DQ severity tiers that stop corruption without paging engineers for benign noise.',
          formula:
            'Safe Evolution = Add optional/defaulted column  |  Breaking = Drop, rename, type narrow, tighten nullability',
          deepDive: [
            'In producer CI, classify removing a field, renaming without an alias, or shrinking numeric precision as a hard CI failure requiring a new major contract version (`v2`).',
            'In runtime DQ (Great Expectations / Soda / Elementary / Dagster), make primary-key uniqueness, schema integrity, and non-negative monetary invariants `ERROR` (block Gold / quarantine rows), and keep statistical 3-sigma volume anomalies as `WARN` alerts.',
            'Emit OpenLineage run events (`inputs`, `outputs`, `columnLineage` facets) on every Dagster/Airflow/dbt job so incident responders immediately trace upstream drops to downstream dashboards and ML features.',
          ],
        },
        {
          title: 'Semantic Layer Join Resolution & Orchestrator Selection Matrix',
          summary:
            'How MetricFlow/Cube compile consistent metric SQL, and when Airflow vs Dagster vs Prefect fits best.',
          formula:
            'Semantic API(metric, dims, grain) -> Validated Join Graph -> Warehouse SQL (1 governed source of truth)',
          deepDive: [
            'MetricFlow validates entity join paths (avoiding fan-out double counting when joining 1-to-many order items) and injects standardized filters like `is_test_merchant = FALSE` automatically.',
            'Airflow optimizes operator breadth and schedule triggers; Dagster optimizes Software-Defined Assets (`@asset`), partition backfills, and `@asset_check` lineage; Prefect optimizes lightweight dynamic Python flows.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Dataplex Data Quality & Lineage', 'BigQuery Policy Tags', 'Cloud Run Jobs / Cloud Scheduler'],
        pattern:
          'Validate YAML Data Contracts and Soda/dbt/Dagster asset checks locally in CI and ephemeral Cloud Run Jobs first; use Dataplex AutoDQ + Data Lineage for serverless BigQuery table governance without keeping 24/7 Cloud Composer VMs alive.',
        creditGuardrail:
          'Protect `$10/mo GDP` recurring credits (`us-central1`) and `$300 Trial` budgets: avoid idle Cloud Composer ($280+/mo) or continuous Dataplex DQ scans on huge unpartitioned tables -- run Soda/Elementary/Dagster checks inside partitioned incremental BigQuery queries with `maximum_bytes_billed` caps.',
        cloudCrosswalk: {
          aws: 'AWS Glue Data Quality + AWS Glue Data Catalog Lineage + Amazon MWAA / EventBridge',
          azure: 'Microsoft Purview Data Governance & Lineage + Azure Data Factory / Fabric Semantic Models',
          altDataStack:
            'Dagster+ / Prefect + Soda / Great Expectations + Elementary + OpenLineage (Marquez) + dbt MetricFlow / Cube + Databricks Unity Catalog',
        },
      },
      quiz: [
        {
          id: 'q-1-8-1',
          question:
            'Inspect this producer PR diff against `orders_v1.yaml`. What governance control stops this breaking change before it corrupts downstream Gold dashboards?',
          codeSnippet: `# contracts/orders_v1.yaml diff in checkout-service PR #412:
-  net_amount_cents: { type: bigint, required: true }
+  net_total_cents:  { type: bigint, required: true }`,
          options: [
            {
              id: 'a',
              label: 'Soda freshness checks skip missing FLOAT64 columns unless BigQuery partitions update hourly in prod.',
              explanation:
                'Incorrect: Soda schema checks detect missing columns on any schedule, and stopping breaking changes belongs in producer PR CI.',
            },
            {
              id: 'b',
              label: 'OpenLineage column lineage graphs block SQL transformations automatically whenever column names change.',
              explanation:
                'Incorrect: OpenLineage tracks provenance and blast radius passively; it does not act as a producer CI schema blocker.',
            },
            {
              id: 'c',
              label: 'Fail producer CI via YAML Data Contract schema diff before breaking drops reach Bronze.',
              explanation:
                'Correct! Producer-owned YAML Data Contracts verified by CI (`datacontract diff`) block incompatible renames/drops prior to merge.',
            },
            {
              id: 'd',
              label: 'Great Expectations expectations suites automatically rename upstream Postgres columns during Bronze loads.',
              explanation:
                'Incorrect: Great Expectations validates data constraints and never alters upstream OLTP schemas automatically.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-1-8-2',
          question:
            'Look at this Dagster `@asset_check` attached to `fct_orders_daily`. Why does configuring `blocking=True` with `AssetCheckSeverity.ERROR` improve reliability over a plain Airflow `BashOperator` exiting 0?',
          codeSnippet: `@asset_check(asset=fct_orders_daily, blocking=True)
def check_non_empty_and_positive(lakehouse: LakehouseResource) -> AssetCheckResult:
    df = lakehouse.read_polars("fct_orders_daily")
    bad_rows = df.filter(pl.col("net_amount_cents") < 0).height
    return AssetCheckResult(
        passed=(df.height > 0 and bad_rows == 0),
        severity=AssetCheckSeverity.ERROR,
    )`,
          options: [
            {
              id: 'a',
              label: 'Dagster `@asset_check` skips materialization validation unless Airflow `mode="reschedule"` sensors are attached.',
              explanation:
                'Incorrect: Dagster executes `@asset_check` directly within its asset graph without needing Airflow sensors.',
            },
            {
              id: 'b',
              label: 'Marking an asset check with `ERROR` silently deletes invalid Silver rows instead of alerting downstream owners.',
              explanation:
                'Incorrect: `blocking=True` with `ERROR` halts downstream propagation explicitly rather than silently hiding defects.',
            },
            {
              id: 'c',
              label: 'Software-Defined Assets require a separate Kubernetes Spark cluster before running Python DataFrame assertions.',
              explanation:
                'Incorrect: Dagster `@asset` and `@asset_check` run directly on lightweight Python/Polars/DuckDB workers.',
            },
            {
              id: 'd',
              label: 'Blocking `ERROR` asset checks halt downstream Gold updates before polluted Silver data propagates.',
              explanation:
                'Correct! Unlike process exit code `0`, blocking asset checks couple data quality contracts straight to downstream asset execution.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-1-8-3',
          question:
            'Why do teams add a Semantic Layer (MetricFlow / Cube) using specs like the one below instead of letting every BI tool and LLM agent write raw SQL against Gold tables?',
          codeSnippet: `metrics:
  - name: net_revenue_usd
    type: simple
    filter: "{{ Dimension('order__status') }} = 'PAID' AND {{ Dimension('merchant__is_test') }} = false"
    type_params:
      measure: net_amount_usd`,
          options: [
            {
              id: 'a',
              label: 'MetricFlow compiles one canonical KPI SQL definition across BI tools and AI agents, eliminating drift.',
              explanation:
                'Correct! Centralizing filters, joins, and metric definitions in YAML stops different dashboards and AI agents from computing conflicting revenue numbers.',
            },
            {
              id: 'b',
              label: 'Semantic Layers bypass SQL query planning entirely by caching every possible BI slice inside static CSV files.',
              explanation:
                'Incorrect: Semantic Layers compile governed SQL dynamically against the warehouse (optionally accelerating with pre-aggregations), not static CSVs.',
            },
            {
              id: 'c',
              label: 'Cube and MetricFlow replace Parquet storage engines by storing transactional Postgres rows inside YAML files.',
              explanation:
                'Incorrect: YAML files store metric definitions only; underlying tables remain in BigQuery, DuckDB, Snowflake, or Postgres.',
            },
            {
              id: 'd',
              label: 'Semantic metrics prevent BigQuery partition pruning unless `SELECT *` reads every dimension table on every call.',
              explanation:
                'Incorrect: MetricFlow generates pruned column/date predicates aligned with warehouse partition keys.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-8-4',
          question:
            'How do Apache Airflow, Dagster, and Prefect compare when choosing an orchestrator for a modern data platform?',
          options: [
            {
              id: 'a',
              label: 'Airflow tracks typed table partitions natively as data assets while Dagster lacks declarative pipeline lineage graphs.',
              explanation:
                'Incorrect: Dagster centers around declarative Software-Defined Asset lineage, whereas Airflow is primarily task-centric.',
            },
            {
              id: 'b',
              label: 'Dagster centers on typed assets; Airflow brings massive operator plugins; Prefect targets dynamic Python flows.',
              explanation:
                'Correct! Pick Dagster for asset-centric DQ/backfills, Airflow for broad enterprise operator integrations, and Prefect for dynamic Pythonic flows.',
            },
            {
              id: 'c',
              label: 'Prefect requires Kubernetes Helm charts for local tests whereas Dagster runs solely on managed Cloud Composer VMs.',
              explanation:
                'Incorrect: both Prefect and Dagster run smoothly locally in plain Python; Cloud Composer is managed Airflow on GCP.',
            },
            {
              id: 'd',
              label: 'Airflow, Dagster, and Prefect automatically execute Spark Catalyst optimizations across unpartitioned BigQuery tables.',
              explanation:
                'Incorrect: orchestrators schedule and track execution metadata rather than replacing Spark or BigQuery SQL engines.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-1-8-5',
          question:
            'Once an ingestion pipeline passes schema validation, which combination catches silent broken upstream feeds (0-row drops, 6-hour delays) and pinpoints affected downstream dashboards?',
          options: [
            {
              id: 'a',
              label: 'Wait until executive dashboards report zero revenue, then patch BI filters manually across Looker and Metabase.',
              explanation:
                'Incorrect: reactive manual patching lets corrupted dashboards sit live for hours without systemic detection.',
            },
            {
              id: 'b',
              label: 'Disable schema checks in Elementary and run `SELECT *` full-table BigQuery scans before every dashboard refresh.',
              explanation:
                'Incorrect: disabling DQ checks blinds observability and `SELECT *` scans blow through BigQuery cost caps.',
            },
            {
              id: 'c',
              label: 'Drop OpenLineage column provenance events so broken upstream changes cannot alert downstream consumers prematurely.',
              explanation:
                'Incorrect: OpenLineage provenance is what enables rapid blast-radius diagnosis when upstream incidents occur.',
            },
            {
              id: 'd',
              label: 'Combine OpenLineage blast-radius graphs with Elementary anomaly alerts and freshness/volume SLAs.',
              explanation:
                'Correct! Freshness/volume SLAs + Elementary anomaly checks catch silent feed stalls fast while OpenLineage reveals every affected downstream asset.',
            },
          ],
          correctOptionId: 'd',
        },
      ],
      unlocksFlashcardIds: ['fc-de-24', 'fc-de-25'],
      relatedDrillIds: ['de-data-contract-breaking-drop', 'de-airflow-poke-starvation'],
      relatedExercisePath: 'exercises/data-platform',
      relatedIncidentPaths: ['incidents/inc-08-airflow-backfill-idempotency'],
      relatedDsaKatas: ['dag_topological_sort', 'RunningMedian'],
      roleCoreTracks: ['data-engineer', 'mlops'],
      relatedLabTrack: 'de',
      relatedLabTab: 'airflow-flink',
    },
    {
      id: 'ch-1-9',
      actId: 'act-1',
      number: '1.9',
      title: 'Lakehouse Data Governance, Crypto-Shredding, DSAR Erasure & Cross-Border Residency',
      subtitle:
        'Per-subject DEK envelope encryption across immutable Parquet/Iceberg & backups, Kafka/RAG tombstoning, retention-vs-erasure decoupling, and regional cloud pinning (ID/MY/EU)',
      estimatedMinutes: 35,
      professions: ['de', 'gcp', 'systems'],
      intuition: {
        analogy:
          'Trying to satisfy a deletion request with SQL DELETE across 400 immutable Parquet snapshots and nightly backups is like trying to collect and burn 400 photocopies scattered across sealed bank vaults -- whereas locking each user\'s data in their own safe-deposit box and melting down that single key makes every copy unreadable in one step.',
        plainEnglish:
          'Encrypt PII fields with a per-subject Data Encryption Key (DEK) wrapped by a regional KMS Key Encryption Key (KEK), destroy that subject DEK on DSAR erasure (crypto-shredding), pair it with Kafka tombstones, Iceberg snapshot expiration, and RAG chunk purges, decouple erasable PII from legally mandated 7-10 year financial ledgers, and enforce regional residency with cloud Organization Policies.',
        keyTermIds: ['crypto-shredding', 'dsar', 'data-residency', 'cmek', 'uu-pdp', 'gdpr'],
      },
      step1AnchorVisualId: 'vis-ch-1-9-dsar-shred-lanes',
      painFirst: {
        headline:
          'A fintech runs DELETE FROM users for a DSAR erasure, yet raw NIK/MyKad PII survives across 400 Parquet snapshots, Kafka, RAG vectors, and US backups',
        scenario:
          'An Indonesian and Malaysian digital lender receives a verified Data Subject Access Request (DSAR) for erasure under UU PDP (Indonesia) and GDPR Art. 17. An engineer runs `DELETE FROM users WHERE user_id = ?` in Postgres and marks the compliance ticket closed. During a regulatory audit two weeks later, investigators recover the customer\'s plaintext NIK, MyKad, email, and KYC selfies across 400 immutable Iceberg Parquet snapshots, a compacted Kafka `user_profiles` topic, `pgvector` support-ticket RAG embeddings, and 90-day GCS backups -- while discovering that Jakarta user data was silently replicated into a `us-central1` analytics bucket.',
        failureCost:
          'Statutory administrative fines (up to 2% of annual revenue under Indonesia UU PDP / PP 33/2026 or up to 4% of global turnover under GDPR), OJK/BI financial-sector sanctions, emergency multi-terabyte Parquet rewrites, and forced backup destruction that breaks disaster recovery.',
      },
      sections: [
        {
          heading: '1. Why DELETE FROM Fails in Modern Lakehouses, Streams, Backups & RAG Indexes',
          paragraphs: [
            'In a single-node relational database, `DELETE FROM users WHERE user_id = ?` removes the active row immediately (leaving only transient WAL/MVCC tuples until `VACUUM`). Modern data and AI platforms shatter that assumption because data is copied into **append-only, immutable storage layers** designed specifically to never overwrite historical bytes in place.',
            'Even after Postgres deletes the row, the same customer\'s plaintext NIK, MyKad, phone number, and KYC text still persist inside: (1) hundreds of **immutable Parquet / Apache Iceberg data files and historical time-travel snapshots**; (2) **Kafka compacted topics** that retain the last non-null value per key forever unless an explicit null-payload tombstone is emitted and compacted; (3) **vector databases (`pgvector`, Qdrant, Vertex Vector Search)** storing embedded PII chunks from support chats or PDFs; and (4) **point-in-time GCS/S3 backups** retained for 30 to 90 days for disaster recovery.',
          ],
          bullets: [
            'Rewriting 50 TB of historical Parquet files for every daily DSAR request triggers catastrophic I/O rewrite amplification and shatters immutable backup integrity.',
            'Hiding deleted rows behind a Gold SQL `VIEW` or soft-delete `is_deleted = true` flag fails UU PDP and GDPR Art. 17 audits whenever raw Bronze files or backups still hold readable PII.',
            'RAG chunk embeddings built from customer tickets or KYC documents leak verbatim PII into LLM prompts unless every chunk carries `subject_id` metadata and is purged on erasure.',
          ],
          takeaway:
            'Immutable lakehouse snapshots, compacted streams, vector indexes, and backups turn naive OLTP `DELETE` into a guaranteed privacy audit failure.',
        },
        {
          heading: '2. Envelope Encryption & Crypto-Shredding Architecture',
          paragraphs: [
            '**Crypto-shredding** solves immutable storage erasure by changing deletion from a data-rewriting problem into a **key-destruction problem**. Using **two-tier envelope encryption**, a regional hardware-backed **Key Encryption Key (KEK)** lives inside Cloud KMS (CMEK), while each data subject receives a unique **per-subject Data Encryption Key (DEK)** stored wrapped (encrypted by the KEK) in a dedicated Key Vault table.',
            'Whenever an ingestion pipeline writes PII columns (`nik`, `mykad`, `full_name`, `email`, `phone`) into Bronze/Silver Parquet, Iceberg, Kafka events, or encrypted backups, it encrypts those columns with authenticated encryption (AES-256-GCM) using the subject\'s unique DEK while keeping non-PII analytical dimensions (`country_code`, `tx_amount_cents`, `event_date`) in plaintext for fast columnar scans. When a verified DSAR erasure arrives, the orchestrator permanently destroys that single subject\'s DEK in `O(1)` time: every historical Parquet snapshot, cold backup, and log archive containing that user\'s ciphertext instantaneously becomes cryptographically indistinguishable from random noise.',
          ],
          bullets: [
            'Never encrypt an entire Parquet file or dataset with one shared key -- destroying a shared key would wipe out every other customer in the file.',
            'Store `(subject_id, wrapped_dek, key_version, status, shredded_at)` in a tightly audited Key Vault; once `shredded_at` is set and `wrapped_dek` is overwritten/deleted, decryption is mathematically impossible.',
            'Keep partition keys (`event_date`, `region`) and non-identifying analytical metrics unencrypted so DuckDB, Spark, and BigQuery still prune row groups and aggregate totals cleanly after erasure.',
          ],
          takeaway:
            'Envelope encryption with per-subject DEKs turns multi-terabyte lakehouse and backup erasure into an atomic `O(1)` key-destruction operation.',
        },
        {
          heading: '3. End-to-End DSAR Orchestration & Legal Hold Reconciliation',
          paragraphs: [
            'Crypto-shredding neutralizes immutable files and backups instantly, yet a production DSAR pipeline must still coordinate active operational stores within strict statutory SLAs (such as Indonesia UU PDP\'s **3x24-hour / 72-hour** response window and GDPR\'s **1-month** window). A durable DSAR workflow executes four synchronized stages: (1) destroy the subject\'s DEK in the Key Vault; (2) emit a **Kafka tombstone** (`key = subject_id, value = null`) onto every compacted topic so broker log compaction physically removes the key; (3) issue an Iceberg `DELETE` + scheduled `expire_snapshots` maintenance job for active tables; and (4) apply an immediate **RAG ACL deny filter** on `subject_id` followed by hard deletion of the subject\'s vector chunks.',
            'Equally critical in regulated fintech and commerce is **statutory legal-hold reconciliation**: tax, anti-money-laundering (AML), and central-bank rules (OJK, BI, BNM, EU AMLD) mandate retaining financial transaction ledgers for **5 to 10 years**. You satisfy both laws simultaneously by **decoupling identity from immutable financial facts**: store ledger entries (`ledger_id`, `subject_pseudonym`, `amount_cents`, `currency`, `tx_ts`) separately from the encrypted PII Vault (`subject_pseudonym -> Enc(DEK_u, NIK/MyKad/email)`). On erasure, shredding `DEK_u` erases all personal identity while keeping anonymous accounting totals and AML audit trails intact.',
          ],
          bullets: [
            'Log every DSAR erasure receipt (`dsar_ticket_id`, `subject_hash`, `dek_destroyed_at`, `kafka_tombstone_offset`, `rag_chunks_purged`) in an immutable compliance audit log without storing raw PII in the log itself.',
            'Configure Kafka `delete.retention.ms` and `min.compaction.lag.ms` carefully so downstream consumers observe tombstones before the broker purges them.',
            'Check legal-hold flags before wiping regulated accounting facts: retain pseudonymized transaction ledgers under statutory basis while erasing non-exempt marketing, profile, and KYC PII.',
          ],
          takeaway:
            'Pair `O(1)` DEK destruction with Kafka tombstones, Iceberg snapshot expiration, RAG chunk purges, and pseudonymized PII-vault separation so statutory ledgers survive subject erasure.',
        },
        {
          heading: '4. Data Residency, Cross-Border Cloud Pinning & Lakehouse Access Control',
          paragraphs: [
            'Privacy governance fails if compliant data silently crosses regulated borders into unapproved cloud regions. Indonesia\'s **UU PDP & PP 71/2019 (PSE)**, OJK/BI financial-sector localization rules, Malaysia\'s **PDPA (amended 2024)** cross-border adequacy requirements, and the EU\'s **GDPR Chapter V** restrict where personal data may be stored and processed. Relying on engineers to remember the right Terraform region string always drifts under deadline pressure.',
            'Enforce residency at the **infrastructure control plane** using **GCP Organization Policy `constraints/gcp.resourceLocations`** pinned to explicit regional allowlists: `in:asia-southeast2-locations` (Jakarta) for regulated Indonesian financial/PSE workloads, `in:asia-southeast1-locations` (Singapore) for regional ASEAN hub workloads under adequacy/transfer contracts, and `in:europe-west1-locations` (Belgium) for EU GDPR subjects -- while keeping **`us-central1` Always Free sandboxes strictly for synthetic, zero-PII development data**. Layer **BigQuery Policy Tags with Dynamic Data Masking** and **Dataplex / Unity Catalog column lineage** on top so analysts see masked emails (`****@domain.com`) or hashed identifiers unless granted a time-bound `Fine-Grained Reader` role.',
          ],
          bullets: [
            'Pin Cloud KMS keyrings, GCS buckets, BigQuery datasets, and Cloud SQL replicas inside the same approved region so backups and query temp tables never spill cross-border.',
            'Avoid multi-region buckets (`US`, `EU`, `ASIA`) for country-pinned residency workloads; select single regions (`asia-southeast2`, `asia-southeast1`, `europe-west1`) backed by Org Policy constraints.',
            'Attach column-level BigQuery Policy Tags (`pii_high_nik`, `pii_contact_email`) via Terraform so Dynamic Data Masking applies uniformly across BI dashboards, notebooks, and AI agents.',
          ],
          takeaway:
            'Enforce cross-border residency declaratively with cloud Organization Policy location constraints, single-region CMEK, and BigQuery Policy Tag dynamic masking.',
        },
      ],
      visuals: [
        {
          kind: 'structural-diagram',
          variant: 'timeline-lanes',
          id: 'vis-ch-1-9-dsar-shred-lanes',
          title: 'DSAR Erasure Audit: Naive OLTP DELETE vs Crypto-Shredding + Tombstone Pipeline',
          subtitle:
            'Toggle between naive SQL deletion and per-subject DEK crypto-shredding to inspect PII survival across Postgres, Iceberg Parquet, Kafka, RAG vectors, GCS backups, and KMS.',
          presets: [
            {
              id: 'naive-oltp-delete',
              label: 'Naive OLTP DELETE (Audit Failure)',
              xAxisLabel: 'Lifecycle Timeline: Ingestion -> T=DSAR Erasure -> T+14d Regulatory Audit',
              status: 'critical',
              statusLabel: 'PII Leaked in 4 Stores',
              caption:
                'Running `DELETE FROM users` clears only OLTP Postgres at T=DSAR. Plaintext NIK, MyKad, and email remain readable across 400 Iceberg snapshots, Kafka compacted logs, pgvector chunks, and 90-day GCS backups at T+14d audit.',
              lanes: [
                { id: 'lane-oltp', label: 'OLTP Postgres' },
                { id: 'lane-iceberg', label: 'Iceberg Parquet' },
                { id: 'lane-kafka', label: 'Kafka Stream' },
                { id: 'lane-rag', label: 'RAG Vector DB' },
                { id: 'lane-backups', label: 'GCS Backups' },
                { id: 'lane-kms', label: 'Subject KMS Keyring' },
              ],
              events: [
                {
                  id: 'ev-naive-oltp-live',
                  laneIndex: 0,
                  label: 'Active Row (Plaintext)',
                  startPct: 2,
                  endPct: 48,
                  accent: 'blue',
                  detail: 'Customer profile stored in Postgres before DSAR request.',
                },
                {
                  id: 'ev-naive-oltp-del',
                  laneIndex: 0,
                  label: 'SQL DELETE OK',
                  startPct: 50,
                  endPct: 98,
                  accent: 'green',
                  detail: 'OLTP row deleted at T=DSAR; compliance ticket prematurely closed.',
                },
                {
                  id: 'ev-naive-iceberg',
                  laneIndex: 1,
                  label: '400 Immutable Snapshots: Plaintext PII Readable',
                  startPct: 6,
                  endPct: 98,
                  accent: 'red',
                  detail: 'Historical Parquet data files retain plaintext NIK/MyKad/email across time-travel snapshots.',
                },
                {
                  id: 'ev-naive-kafka',
                  laneIndex: 2,
                  label: 'Compacted Topic: No Tombstone (PII Persists)',
                  startPct: 6,
                  endPct: 98,
                  accent: 'red',
                  detail: 'Without a null-payload tombstone, Kafka log compaction keeps the last user record indefinitely.',
                },
                {
                  id: 'ev-naive-rag',
                  laneIndex: 3,
                  label: 'pgvector Chunks: Plaintext KYC & Support Text',
                  startPct: 10,
                  endPct: 98,
                  accent: 'red',
                  detail: 'Embedded support tickets still retrieve customer PII into LLM answers after OLTP delete.',
                },
                {
                  id: 'ev-naive-backups',
                  laneIndex: 4,
                  label: '90-Day GCS Snapshots: Unencrypted PII Copies',
                  startPct: 12,
                  endPct: 98,
                  accent: 'red',
                  detail: 'Nightly backups hold readable plaintext PII and re-inject deleted users on disaster restore.',
                },
                {
                  id: 'ev-naive-kms',
                  laneIndex: 5,
                  label: 'Single Shared Key (Cannot Destroy Per User)',
                  startPct: 2,
                  endPct: 98,
                  accent: 'orange',
                  detail: 'Shared dataset key cannot be revoked for one user without destroying all other customers.',
                },
              ],
              markers: [
                { id: 'mk-naive-dsar', label: 'T=DSAR Request', atPct: 49, accent: 'orange' },
                { id: 'mk-naive-audit', label: 'T+14d Audit FAIL', atPct: 86, accent: 'red' },
              ],
            },
            {
              id: 'crypto-shred-tombstone',
              label: 'Crypto-Shredding + Tombstone Pipeline (UU PDP / GDPR Compliant)',
              xAxisLabel: 'Lifecycle Timeline: Per-Subject DEK -> T=DSAR Shred -> T+72h SLA Verification',
              status: 'nominal',
              statusLabel: 'O(1) Cryptographic Erasure',
              caption:
                'Destroying `DEK_u` in KMS at T=DSAR instantaneously turns every Iceberg snapshot and GCS backup into unreadable ciphertext in `O(1)`, while Kafka tombstones, Iceberg snapshot expiry, and RAG chunk purges complete within the 72h UU PDP SLA.',
              lanes: [
                { id: 'lane-oltp-g', label: 'OLTP Postgres' },
                { id: 'lane-iceberg-g', label: 'Iceberg Parquet' },
                { id: 'lane-kafka-g', label: 'Kafka Stream' },
                { id: 'lane-rag-g', label: 'RAG Vector DB' },
                { id: 'lane-backups-g', label: 'GCS Backups' },
                { id: 'lane-kms-g', label: 'Subject KMS Keyring' },
              ],
              events: [
                {
                  id: 'ev-good-oltp-1',
                  laneIndex: 0,
                  label: 'Pseudonymized Ledger + Vault Ref',
                  startPct: 2,
                  endPct: 46,
                  accent: 'blue',
                  detail: 'Financial ledger references subject_pseudonym; raw PII lives encrypted in PII Vault.',
                },
                {
                  id: 'ev-good-oltp-2',
                  laneIndex: 0,
                  label: 'PII Vault Purged (Ledger Intact)',
                  startPct: 48,
                  endPct: 98,
                  accent: 'green',
                  detail: 'PII Vault row deleted; pseudonymized 7y tax/AML ledger survives with zero readable PII.',
                },
                {
                  id: 'ev-good-iceberg-1',
                  laneIndex: 1,
                  label: 'AES-GCM(DEK_u) PII Cols',
                  startPct: 6,
                  endPct: 47,
                  accent: 'blue',
                  detail: 'PII columns encrypted per subject; analytical metrics stay plaintext for fast DuckDB scans.',
                },
                {
                  id: 'ev-good-iceberg-2',
                  laneIndex: 1,
                  label: 'Unreadable Ciphertext -> Expire Snapshots',
                  startPct: 49,
                  endPct: 98,
                  accent: 'green',
                  detail: 'Unreadable immediately on DEK shred; async Iceberg DELETE + expire_snapshots cleans active table.',
                },
                {
                  id: 'ev-good-kafka-1',
                  laneIndex: 2,
                  label: 'Encrypted Event',
                  startPct: 6,
                  endPct: 47,
                  accent: 'blue',
                  detail: 'Kafka user profile messages store encrypted PII payload keyed by subject_id.',
                },
                {
                  id: 'ev-good-kafka-2',
                  laneIndex: 2,
                  label: 'Tombstone (null) -> Compacted',
                  startPct: 49,
                  endPct: 98,
                  accent: 'green',
                  detail: 'DSAR orchestrator emits key=subject_id, value=null; log compaction removes key across brokers.',
                },
                {
                  id: 'ev-good-rag-1',
                  laneIndex: 3,
                  label: 'Tagged Chunks',
                  startPct: 10,
                  endPct: 47,
                  accent: 'blue',
                  detail: 'Every pgvector chunk carries subject_id metadata and ACL visibility filter.',
                },
                {
                  id: 'ev-good-rag-2',
                  laneIndex: 3,
                  label: 'ACL Deny (ms) -> Hard Purge',
                  startPct: 49,
                  endPct: 98,
                  accent: 'green',
                  detail: 'Instant metadata ACL deny blocks retrieval in milliseconds; batch job deletes vector rows.',
                },
                {
                  id: 'ev-good-backups-1',
                  laneIndex: 4,
                  label: 'Ciphertext Snapshots',
                  startPct: 12,
                  endPct: 47,
                  accent: 'blue',
                  detail: 'Nightly GCS backups store only DEK_u-encrypted PII blobs.',
                },
                {
                  id: 'ev-good-backups-2',
                  laneIndex: 4,
                  label: 'Cryptographically Unreadable (DR Safe)',
                  startPct: 49,
                  endPct: 98,
                  accent: 'green',
                  detail: 'Backups stay intact for disaster recovery while erased user bytes cannot ever be decrypted.',
                },
                {
                  id: 'ev-good-kms-1',
                  laneIndex: 5,
                  label: 'DEK_u Active (KEK Wrapped)',
                  startPct: 2,
                  endPct: 47,
                  accent: 'purple',
                  detail: 'Per-subject DEK wrapped by regional Cloud KMS KEK in asia-southeast2.',
                },
                {
                  id: 'ev-good-kms-2',
                  laneIndex: 5,
                  label: 'DEK_u DESTROYED (O(1) Shred)',
                  startPct: 48,
                  endPct: 98,
                  accent: 'green',
                  detail: 'Single atomic key destruction invalidates all historical copies across every storage tier.',
                },
              ],
              markers: [
                { id: 'mk-good-dsar', label: 'T=DSAR Shred', atPct: 48, accent: 'orange' },
                { id: 'mk-good-sla', label: 'T+72h UU PDP OK', atPct: 82, accent: 'green' },
              ],
            },
          ],
        },
        {
          kind: 'animated-flow',
          id: 'vis-ch-1-9-residency-flow',
          title: 'Residency-Pinned Envelope Encryption, Policy Tag Masking & DSAR Shred Pipeline',
          subtitle:
            'Step through how incoming PII is classified by jurisdiction, envelope-encrypted under regional KMS keys, masked via BigQuery Policy Tags, and cryptographically erased on DSAR.',
          nodes: [
            {
              id: 'n-ingress-dlp',
              label: 'Ingress PII Classifier',
              sublabel: 'Tag NIK/MyKad & jurisdiction',
              lane: 0,
              badge: 'Ingress Gate',
              accent: 'blue',
              gcpService: 'Sensitive Data Protection',
              detail:
                'Classifies PII fields (NIK, MyKad, email, IBAN) and routes records by residency jurisdiction (ID, MY, EU) before storage writes.',
            },
            {
              id: 'n-regional-kms',
              label: 'Regional KMS Envelope',
              sublabel: 'KEK wraps per-subject DEK',
              lane: 0,
              badge: 'CMEK + DEK',
              accent: 'purple',
              gcpService: 'Cloud KMS',
              detail:
                'Regional KEK in asia-southeast2 (ID), asia-southeast1 (MY/ASEAN), or europe-west1 (EU) wraps each unique subject DEK.',
            },
            {
              id: 'n-medallion',
              label: 'Pinned Medallion Lakehouse',
              sublabel: 'Org Policy resourceLocations',
              lane: 1,
              badge: 'Single Region',
              accent: 'green',
              gcpService: 'Cloud Storage + Iceberg',
              detail:
                'Bronze/Silver/Gold Parquet and Iceberg snapshots stay pinned to approved single regions with encrypted PII columns and plaintext metrics.',
            },
            {
              id: 'n-bq-policy',
              label: 'BigQuery Policy Tags',
              sublabel: 'Dynamic Data Masking ACL',
              lane: 1,
              badge: 'Column Guard',
              accent: 'orange',
              gcpService: 'BigQuery + Dataplex',
              detail:
                'Enforces column-level masking rules (SHA256/DEFAULT_MASKING_VALUE) so BI users and AI agents never see raw PII without fine-grained IAM.',
            },
            {
              id: 'n-dsar-orch',
              label: 'DSAR Shred Orchestrator',
              sublabel: 'Destroy DEK + Tombstone + RAG',
              lane: 2,
              badge: 'O(1) Erasure',
              accent: 'red',
              gcpService: 'Cloud Run Jobs',
              detail:
                'Destroys subject DEK, emits Kafka null tombstone, schedules Iceberg snapshot expiration, and purges subject_id chunks from pgvector.',
            },
            {
              id: 'n-audit-proof',
              label: 'Compliance Audit Ledger',
              sublabel: 'Zero-PII erasure receipt',
              lane: 2,
              badge: 'UU PDP / GDPR',
              accent: 'yellow',
              gcpService: 'Cloud Audit Logs',
              detail:
                'Records cryptographic erasure timestamp, key destruction proof, and regional residency verification without logging raw PII.',
            },
          ],
          edges: [
            { from: 'n-ingress-dlp', to: 'n-regional-kms', label: '1. Route to Regional KEK', animated: true },
            { from: 'n-regional-kms', to: 'n-medallion', label: '2. Write AES-GCM(DEK_u)', animated: true },
            { from: 'n-medallion', to: 'n-bq-policy', label: '3. Expose Masked Gold Views', animated: true },
            { from: 'n-dsar-orch', to: 'n-regional-kms', label: '4a. Destroy Subject DEK', animated: true },
            { from: 'n-dsar-orch', to: 'n-medallion', label: '4b. Tombstone & Purge RAG', animated: true },
            { from: 'n-dsar-orch', to: 'n-audit-proof', label: '5. Emit Erasure Receipt', dashed: true },
          ],
          steps: [
            {
              title: 'Step 1: Classify PII & Pin Regional KMS Envelope',
              activeNodeIds: ['n-ingress-dlp', 'n-regional-kms'],
              activeEdgeIndices: [0],
              caption:
                'Ingress tags regulated PII (NIK, MyKad, email) and requests a wrapped per-subject DEK from the matching regional Cloud KMS keyring.',
            },
            {
              title: 'Step 2: Land Encrypted PII in Residency-Pinned Lakehouse',
              activeNodeIds: ['n-regional-kms', 'n-medallion'],
              activeEdgeIndices: [1],
              caption:
                'Org Policy `constraints/gcp.resourceLocations` guarantees Iceberg Parquet and backups land solely in approved regions with encrypted PII columns.',
            },
            {
              title: 'Step 3: Serve Governed Analytics via BigQuery Policy Tags',
              activeNodeIds: ['n-medallion', 'n-bq-policy'],
              activeEdgeIndices: [2],
              caption:
                'BigQuery Dynamic Data Masking and Dataplex lineage let analysts aggregate revenue cleanly while automatically masking PII columns.',
            },
            {
              title: 'Step 4: Execute O(1) DSAR Shred, Tombstones & Audit Proof',
              activeNodeIds: ['n-dsar-orch', 'n-regional-kms', 'n-medallion', 'n-audit-proof'],
              activeEdgeIndices: [3, 4, 5],
              caption:
                'On DSAR erasure, the orchestrator destroys `DEK_u` (neutralizing all historical snapshots and backups), emits Kafka/Iceberg/RAG purges, and writes a zero-PII audit receipt.',
            },
          ],
        },
        {
          kind: 'embedded-sim',
          id: 'vis-ch-1-9-privacy-sim',
          simId: 'gcp-privacy',
          title: 'Interactive Data Residency, DSAR Crypto-Shredding & Breach SLA Lab',
          subtitle:
            'Test cross-border GCP pinning (asia-southeast2 vs us-central1), DSAR crypto-shredding across 5 stores, and SEA PII redaction interactively.',
          targetTrack: 'git-cloud',
        },
      ],
      codeComparisons: [
        {
          title: 'Naive OLTP DELETE vs Envelope Encryption Crypto-Shredding + Tombstone Pipeline',
          language: 'python',
          badLabel: 'SQL DELETE Only (Leaves Plaintext PII in Iceberg, Kafka, RAG & Backups)',
          badCode: `def handle_dsar_erasure_bad(db_conn, user_id: str) -> None:
    # DANGEROUS: Removes only the active Postgres row!
    # Raw NIK/MyKad/email stay readable in:
    #   - 400 immutable Iceberg Parquet snapshots
    #   - Compacted Kafka user_profiles topic (no tombstone!)
    #   - pgvector RAG support chunks
    #   - 90-day GCS backups (resurrected on DR restore!)
    db_conn.execute("DELETE FROM users WHERE user_id = %s", (user_id,))
    db_conn.commit()`,
          goodLabel: 'Per-Subject DEK Crypto-Shredding + Kafka Tombstone + Iceberg & RAG Purge',
          goodCode: `from datetime import datetime, timezone
from pyiceberg.expressions import EqualTo

def encrypt_pii_for_lakehouse(vault, subject_id: str, pii_bytes: bytes) -> bytes:
    dek = vault.get_or_create_subject_dek(subject_id)  # wrapped by regional KMS KEK
    return aes_gcm_encrypt(key=dek, plaintext=pii_bytes, aad=subject_id.encode())

def handle_dsar_erasure_good(
    vault, kafka_producer, iceberg_table, vector_db, audit_log, subject_id: str
) -> dict:
    # 1. O(1) Crypto-shred: permanently destroy subject DEK in regional Key Vault
    #    Instantly renders all historical Parquet snapshots & GCS backups unreadable!
    shredded_at = vault.destroy_subject_dek(subject_id)

    # 2. Emit Kafka tombstone (value=None) so compacted topics purge the key
    kafka_producer.produce(topic="user_profiles", key=subject_id.encode(), value=None)
    kafka_producer.flush()

    # 3. Queue active Iceberg row delete + snapshot expiration (keeps pseudonymized ledger)
    iceberg_table.delete(EqualTo("subject_id", subject_id))

    # 4. Immediate ACL deny + hard delete of subject RAG vector embeddings
    purged_chunks = vector_db.delete_by_metadata(subject_id=subject_id)

    # 5. Record zero-PII compliance proof for UU PDP (72h) / GDPR Art. 17 audits
    receipt = {
        "subject_hash": sha256_hex(subject_id),
        "dek_destroyed_at": shredded_at.isoformat(),
        "rag_chunks_purged": purged_chunks,
        "verified_at": datetime.now(timezone.utc).isoformat(),
    }
    audit_log.append(receipt)
    return receipt`,
          explanation:
            'Destroying the per-subject DEK neutralizes immutable Parquet snapshots and backups in O(1) without breaking disaster recovery, while Kafka tombstones, Iceberg deletes, and RAG chunk purges clean active serving stores and preserve pseudonymized financial ledgers.',
        },
        {
          title: 'Unpinned Multi-Region Cloud Storage vs Residency-Pinned Terraform + BigQuery Policy Tags',
          language: 'hcl',
          badLabel: 'Unpinned Multi-Region Bucket & Unmasked BigQuery PII Table',
          badCode: `# BAD: No Org Policy guard -- Jakarta PII silently lands in US multi-region!
resource "google_storage_bucket" "kyc_lakehouse" {
  name     = "fintech-kyc-raw-prod"
  location = "US" # Cross-border violation for ID (UU PDP) & EU (GDPR)!
}

resource "google_bigquery_dataset" "analytics" {
  dataset_id = "kyc_silver"
  location   = "US" # No CMEK, no Policy Tag masking on nik/mykad/email!
}`,
          goodLabel: 'Org Policy Resource Location Pinning + Regional CMEK + BigQuery Policy Tag Masking',
          goodCode: `# 1. Control-plane guardrail: reject any non-Jakarta resource at deploy time
resource "google_org_policy_policy" "pin_indonesia_residency" {
  name   = "folders/\${var.id_prod_folder_id}/policies/gcp.resourceLocations"
  parent = "folders/\${var.id_prod_folder_id}"
  spec {
    rules {
      values { allowed_values = ["in:asia-southeast2-locations"] }
    }
  }
}

# 2. Single-region Jakarta CMEK bucket (never multi-region US/ASIA for pinned PII)
resource "google_storage_bucket" "kyc_lakehouse_id" {
  name                        = "fintech-kyc-raw-id-prod"
  location                    = "asia-southeast2"
  uniform_bucket_level_access = true
  encryption { default_kms_key_name = google_kms_crypto_key.id_kek.id }
}

# 3. Regional BigQuery dataset + Policy Tag Dynamic Data Masking on PII columns
resource "google_bigquery_dataset" "kyc_silver_id" {
  dataset_id = "kyc_silver_id"
  location   = "asia-southeast2"
  default_encryption_configuration { kms_key_name = google_kms_crypto_key.id_kek.id }
}

resource "google_bigquery_datapolicy_data_policy" "mask_nik_default" {
  location         = "asia-southeast2"
  data_policy_id   = "mask_pii_nik"
  policy_tag       = google_data_catalog_policy_tag.pii_high_nik.name
  data_policy_type = "DATA_MASKING_POLICY"
  data_masking_policy { predefined_expression = "DEFAULT_MASKING_VALUE" }
}`,
          explanation:
            'Combining Organization Policy `constraints/gcp.resourceLocations` with single-region `asia-southeast2` CMEK buckets and BigQuery Policy Tag dynamic masking makes accidental cross-border replication and unmasked PII leaks impossible at deploy time.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Parquet Rewrite Amplification vs O(1) Crypto-Shredding Cost',
          summary:
            'Why physically rewriting immutable Parquet/Iceberg files for every DSAR request collapses under scale while per-subject DEK destruction runs in constant time.',
          formula: 'T_rewrite = (N_files * S_file) / BW_io  |  T_shred = O(1) * KMS_Destroy(DEK_u)',
          deepDive: [
            'If a single user\'s events span `N_files = 400` immutable Parquet files (`S_file = 256 MiB` each -> `100 GiB` total) at `BW_io = 500 MiB/s`, rewriting those files consumes over 200 seconds of heavy read/decompress/recompress/write I/O for just ONE user -- and still cannot touch read-only WORM backups.',
            'With envelope encryption (`KEK -> DEK_u -> AES-256-GCM(PII)`), `T_shred` requires a single Key Vault deletion/overwrite (`< 10 ms`) regardless of whether the subject appears in 10 files or 10,000 snapshots across 90 days of GCS backups.',
            'Batch Iceberg `DELETE` + `expire_snapshots` jobs can then run asynchronously on a weekly maintenance schedule to reclaim physical storage without blocking the 72-hour UU PDP compliance SLA.',
          ],
        },
        {
          title: 'Statutory Tax/AML Retention vs Right-to-Erasure Partitioning',
          summary:
            'How separating pseudonymized financial ledgers from the encrypted PII Vault resolves the apparent conflict between 7-10 year accounting laws and DSAR erasure.',
          formula:
            'Ledger_Row = (subject_pseudonym, amount_cents, tx_ts)  |  PII_Vault(subject_pseudonym) = Enc(DEK_u, NIK_MyKad)',
          deepDive: [
            'Both GDPR Art. 17(3)(b) and Indonesia UU PDP recognize legal-obligation exemptions for statutory tax, invoicing, and anti-money-laundering ledgers (commonly 5 to 10 years under OJK/BI/BNM/EU rules).',
            'Never use raw `email`, `phone`, or `NIK`/`MyKad` as a foreign key in fact tables! Assign an opaque random `subject_pseudonym` (UUIDv4) at onboarding so fact tables remain completely free of natural PII.',
            'When the user exercises Right to Erasure, shredding `DEK_u` destroys the link inside `PII_Vault`, rendering historical KYC and profile fields permanently unreadable while preserving exact revenue, tax, and AML ledger totals.',
          ],
        },
      ],
      gcpNotes: {
        services: [
          'Cloud KMS (CMEK)',
          'BigQuery Policy Tags & Dynamic Masking',
          'Dataplex',
          'Sensitive Data Protection (Cloud DLP)',
          'Organization Policy (resourceLocations)',
        ],
        pattern:
          'Pin production folders via `constraints/gcp.resourceLocations` (`asia-southeast2` Jakarta, `asia-southeast1` Singapore, or `europe-west1` EU), back buckets and BigQuery datasets with regional Cloud KMS CMEK + per-subject DEK vaults, attach BigQuery Policy Tags for Dynamic Data Masking, and track PII column lineage in Dataplex.',
        creditGuardrail:
          'Protect `$10/mo GDP` credits and `$300 Trial` budgets: Cloud HSM (`~$1/key/mo` + HSM operations) and continuous Cloud DLP inspection jobs on multi-GB buckets burn credits fast! Keep `us-central1` Always Free sandboxes strictly for synthetic, zero-PII test data, and practice crypto-shredding, DSAR tombstoning, and PII masking locally in `exercises/privacy` at `$0`.',
        cloudCrosswalk: {
          aws: 'AWS KMS (CMEK) + SCP `aws:RequestedRegion` + Lake Formation Cell/Column Security + Amazon Macie',
          azure: 'Azure Key Vault (CMK) + Azure Policy Allowed Locations + Microsoft Purview Sensitivity Labels + Synapse Dynamic Masking',
          altDataStack:
            'HashiCorp Vault Transit Engine (per-subject DEKs) + Apache Iceberg + Kafka Tombstones + Databricks Unity Catalog Row/Column Masks + OpenLineage',
        },
      },
      quiz: [
        {
          id: 'q-1-9-1',
          question:
            'An engineer executes the script below to close a verified UU PDP / GDPR Art. 17 erasure ticket, yet auditors recover the user\'s NIK and email two weeks later from Iceberg snapshots and 90-day GCS backups. What architectural pattern solves immutable snapshot and backup erasure?',
          codeSnippet: `def close_dsar_ticket(pg_conn, user_id: str):
    pg_conn.execute("DELETE FROM users WHERE user_id = %s", (user_id,))
    pg_conn.commit()
    # 400 Iceberg Parquet files + 90-day GCS backups remain untouched`,
          options: [
            {
              id: 'a',
              label: 'Destroying the user\'s per-subject DEK renders every Parquet snapshot and backup unreadable in O(1).',
              explanation:
                'Correct! Envelope encryption with a per-subject DEK turns immutable Parquet snapshot and backup erasure into an O(1) key-destruction operation without breaking disaster recovery.',
            },
            {
              id: 'b',
              label: 'Running VACUUM FULL on the primary Postgres OLTP instance automatically purges immutable GCS Parquet backups.',
              explanation:
                'Incorrect: Postgres VACUUM reclaims local heap dead tuples only and has zero effect on GCS Parquet files or backups.',
            },
            {
              id: 'c',
              label: 'Enabling Kafka auto.offset.reset=latest removes historical user records from all compacted topic segments.',
              explanation:
                'Incorrect: `auto.offset.reset` only controls where a brand-new consumer group starts reading; it never deletes broker log segments.',
            },
            {
              id: 'd',
              label: 'Adding a SQL VIEW filter over Gold tables satisfies GDPR Art. 17 even while raw Bronze PII remains intact.',
              explanation:
                'Incorrect: hiding rows behind a Gold VIEW leaves readable plaintext PII in Bronze files and backups, failing regulatory audits.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-1-9-2',
          question:
            'Inspect this two-tier envelope encryption design for lakehouse PII columns. Why must each data subject receive a unique DEK rather than encrypting the entire Bronze bucket with one shared KMS key?',
          codeSnippet: `KEK (Regional Cloud KMS: asia-southeast2)
  |-- wraps --> DEK_user_1042 --> AES-256-GCM(nik, email) in Parquet/Backups
  |-- wraps --> DEK_user_2088 --> AES-256-GCM(nik, email) in Parquet/Backups`,
          options: [
            {
              id: 'a',
              label: 'Storing one global AES-256 key for all customers lets you erase one user without rewriting any data files.',
              explanation:
                'Incorrect: destroying a global shared key would wipe out every customer in the lakehouse at once.',
            },
            {
              id: 'b',
              label: 'Wrapping a per-subject DEK with a regional KMS KEK isolates key destruction to that single user.',
              explanation:
                'Correct! Isolating one DEK per subject lets you shred a single user\'s PII across every snapshot while leaving all other customers untouched.',
            },
            {
              id: 'c',
              label: 'Encrypting entire Parquet files with a single KMS key avoids per-subject key management during DSAR runs.',
              explanation:
                'Incorrect: file-level shared encryption forces expensive full-file rewrites on every DSAR request because other users share the same file key.',
            },
            {
              id: 'd',
              label: 'Keeping plaintext DEKs inside Parquet file footers speeds up DuckDB predicate pushdown after KMS key deletion.',
              explanation:
                'Incorrect: storing plaintext DEKs inside Parquet footers defeats crypto-shredding completely because anyone reading the file can still decrypt the PII.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-1-9-3',
          question:
            'Your fintech operates under Indonesian PSE / OJK-BI localization rules requiring production customer data to stay in Jakarta (`asia-southeast2`). Review this Terraform guardrail -- why is it far stronger than relying on developer code review alone?',
          codeSnippet: `resource "google_org_policy_policy" "pin_id_residency" {
  name   = "folders/\${var.id_prod_folder_id}/policies/gcp.resourceLocations"
  parent = "folders/\${var.id_prod_folder_id}"
  spec { rules { values { allowed_values = ["in:asia-southeast2-locations"] } } }
}`,
          options: [
            {
              id: 'a',
              label: 'Setting BigQuery location="US" while adding a SQL WHERE country=\'ID\' filter enforces Indonesian residency.',
              explanation:
                'Incorrect: a SQL filter does not change physical storage location; storing Indonesian PII in a `US` dataset violates regional residency.',
            },
            {
              id: 'b',
              label: 'Creating a VPC firewall rule on port 443 prevents Terraform from provisioning GCS buckets in us-central1.',
              explanation:
                'Incorrect: VPC firewall rules govern VM network traffic inside a VPC, not GCP control-plane API bucket provisioning.',
            },
            {
              id: 'c',
              label: 'Org Policy constraints/gcp.resourceLocations blocks non-approved regions before deploy time.',
              explanation:
                'Correct! GCP Organization Policy enforces location allowlists at the control-plane API, rejecting any bucket, dataset, or Cloud SQL deployment outside `asia-southeast2`.',
            },
            {
              id: 'd',
              label: 'Moving BigQuery tables to multi-region EU automatically satisfies OJK/BI financial localization in Jakarta.',
              explanation:
                'Incorrect: multi-region `EU` stores data in Europe, violating Indonesian Jakarta (`asia-southeast2`) localization requirements.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-1-9-4',
          question:
            'A customer exercises their Right to Erasure under UU PDP / GDPR Art. 17, but Indonesian/Malaysian tax and AML regulations require keeping financial transaction ledgers for 7 to 10 years. How should you model the lakehouse schema to satisfy both mandates?',
          options: [
            {
              id: 'a',
              label: 'Drop every financial ledger row immediately on DSAR erasure and regenerate tax filings from Stripe emails.',
              explanation:
                'Incorrect: deleting legally mandated accounting and AML ledger records violates statutory financial retention laws.',
            },
            {
              id: 'b',
              label: 'Refuse all DSAR erasure requests indefinitely because tax laws require keeping full user profiles intact.',
              explanation:
                'Incorrect: statutory financial retention covers transaction records, not unrestricted marketing profiles or unencrypted KYC copies.',
            },
            {
              id: 'c',
              label: 'Keep raw NIK and home addresses inside the ledger table and mask them only inside the Looker dashboard layer.',
              explanation:
                'Incorrect: embedding raw PII directly in ledger fact tables violates data minimization and exposes plaintext PII to warehouse queries and backups.',
            },
            {
              id: 'd',
              label: 'Store ledger facts under a pseudonymized subject_id and shred only the separate PII vault DEK.',
              explanation:
                'Correct! Decoupling immutable financial facts (`subject_pseudonym`, `amount_cents`) from the encrypted PII Vault preserves statutory 7-10y ledgers while erasing personal identity.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-1-9-5',
          question:
            'Beyond destroying the per-subject DEK, what actions must a DSAR orchestrator execute to purge active user records from a compacted Kafka topic and a `pgvector` RAG support-ticket index?',
          options: [
            {
              id: 'a',
              label: 'Deleting the source PDF from GCS automatically invalidates every vector embedding already indexed in pgvector.',
              explanation:
                'Incorrect: `pgvector` stores independent copies of chunk text and float vectors; deleting a GCS object never purges indexed vector rows.',
            },
            {
              id: 'b',
              label: 'Emit a null-payload Kafka tombstone per subject key and delete matching subject_id RAG chunks.',
              explanation:
                'Correct! Compacted Kafka topics require a `key=subject_id, value=null` tombstone to evict the key, and RAG indexes need immediate ACL denial plus chunk deletion by `subject_id`.',
            },
            {
              id: 'c',
              label: 'Wait for default 7-day Kafka segment expiry on compacted topics while leaving RAG metadata ACLs unmodified.',
              explanation:
                'Incorrect: compacted Kafka topics retain the latest value per key indefinitely without tombstones, and unmodified RAG ACLs keep leaking PII into LLM prompts.',
            },
            {
              id: 'd',
              label: 'Rewrite every Iceberg snapshot first and skip Kafka tombstones because compacted logs ignore null payloads.',
              explanation:
                'Incorrect: Kafka log compaction specifically relies on null-payload tombstones to mark keys for removal.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-priv-01', 'fc-priv-02', 'fc-priv-03', 'fc-priv-04'],
      relatedDrillIds: ['priv-lakehouse-crypto-shredding', 'priv-cross-border-residency-leak'],
      relatedExercisePath: 'exercises/privacy',
      relatedIncidentPaths: ['incidents/inc-11-privacy-pii-erasure-leak'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'git-cloud',
      relatedLabTab: 'privacy',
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
  passingScore: 80,
  verifierCmd: 'python3 capstones/tools/verify_capstone.py --capstone cap-01 --repo ~/beelzebub-capstones/cap-01 --json --out VERIFY_REPORT.json',
  gcpOptionalExtension:
    'Include `sql/optional_bq_guardrailed.sql` with `PARTITION BY dt`, `CLUSTER BY`, `require_partition_filter = true`, explicit columns, and `--dry_run` + `maximum_bytes_billed` documentation (0 live cloud calls needed to pass).',
  cloudLabMode: {
    labId: 'lab-01-lakehouse-bq',
    labPath: 'cloud-labs/lab-01-lakehouse-bq',
    title: 'Tier-2 GCP Cloud Lab: Bounded BigQuery & US-Regional GCS Lakehouse ($0 Idle)',
    estMonthlyUsd: '$0.00/mo (Always Free in us-central1)',
    deployCmd:
      'terraform -chdir=cloud-labs/lab-01-lakehouse-bq init -backend-config="bucket=${PROJECT_ID}-tf-state" -backend-config="prefix=cloud-labs/lab-01-lakehouse-bq" && terraform -chdir=cloud-labs/lab-01-lakehouse-bq apply -var="project_id=${PROJECT_ID}"',
    auditCmd:
      'python3 cloud-labs/tools/cloud_audit.py --project "${PROJECT_ID}" --lab-id lab-01-lakehouse-bq --json --strict-exit > CLOUD_AUDIT.json',
    teardownCmd:
      'bash cloud-labs/tools/teardown_lab.sh cloud-labs/lab-01-lakehouse-bq "${PROJECT_ID}" lab-01-lakehouse-bq',
    guardrails: [
      'Pin GCS landing bucket to us-central1 (5 GB/mo Always Free) with a 7-day auto-delete lifecycle rule.',
      'Enforce require_partition_filter = true, 100 GiB/day IAM query quota, and --maximum_bytes_billed=104857600 on BigQuery runs.',
      'Authenticate keyless via gcloud auth application-default login and run teardown_lab.sh + cloud_audit.py so $10/mo GDP and $300 Trial stay $0 idle.',
    ],
  },
  gitRequirements: [
    'Build Bronze, Silver, Gold SCD-2, and Execution Plan docs on dedicated `feat/...` and `docs/...` branches merged with `--no-ff` onto `main`.',
    'Follow Conventional Commits across all non-merge commits.',
    'Keep `data/`, `*.parquet`, `*.duckdb`, `.venv/`, and `.env` ignored in `.gitignore` (commit only small <50 KB test fixtures).',
    'Tag final submission `git tag -a v0.1.0 -m "cap-01 medallion scd2 submission"` and pass `git_audit.py --require-tag --max-direct-main 0`.',
  ],
  acceptanceCriteria: [
    'Silver uses `polars.scan_parquet` with `.filter()` and `.select()` strictly BEFORE `.collect(engine="streaming")` or `.sink_parquet()` (no eager OOM traps).',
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
    'mkdir -p ~/beelzebub-capstones/cap-01 && git -C ~/beelzebub-capstones/cap-01 init -b main',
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
