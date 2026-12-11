// Short labels for navigation. The full curriculum headings remain in the reader.
export const lessonGuides: Record<string, { title: string; sections: string[]; experiments: string[] }> = {
  'ch-0-1': {
    title: 'Linux processes, memory & networking',
    sections: ['Process signals', 'Memory pressure', 'DNS, TCP & TLS'],
    experiments: ['Network handshake', 'Memory limits'],
  },
  'ch-0-2': {
    title: 'Modern Python & hexagonal architecture',
    sections: ['Environments with uv', 'Pydantic contracts', 'Ports & adapters'],
    experiments: ['Validation pipeline'],
  },
  'ch-0-3': {
    title: 'SQL internals, indexes & MVCC',
    sections: ['Reading query plans', 'Composite indexes', 'Windows & MVCC'],
    experiments: ['B-tree traversal', 'MVCC snapshots'],
  },
  'ch-0-4': {
    title: 'Git objects & clean commits',
    sections: ['Git objects', 'HEAD & recovery', 'Staging changes'],
    experiments: ['Commit graph', 'Git objects'],
  },
  'ch-0-5': {
    title: 'Rebasing, bisecting & worktrees',
    sections: ['Interactive rebase', 'Finding regressions', 'Parallel worktrees'],
    experiments: ['Git bisect'],
  },
  'ch-0-6': {
    title: 'Testing, HTTP & authentication',
    sections: ['Test fixtures', 'HTTP retries & auth', 'Linux diagnostics'],
    experiments: ['Request lifecycle', 'Request timeline'],
  },
  'ch-1-1': {
    title: 'Storage engines & columnar files',
    sections: ['Rows & columns', 'B-trees & LSM trees', 'Small files'],
    experiments: ['Column layout', 'Scan cost', 'Storage path'],
  },
  'ch-1-2': {
    title: 'Dimensional modeling & SCD Type 2',
    sections: ['Fact grain', 'Tracking changes', 'Surrogate keys'],
    experiments: ['Version history', 'Medallion pipeline'],
  },
  'ch-1-3': {
    title: 'DuckDB, Polars & dbt',
    sections: ['Vectorized engines', 'Lazy evaluation', 'Incremental merges'],
    experiments: ['Query pipeline'],
  },
  'ch-1-4': {
    title: 'Workflow orchestration with Airflow',
    sections: ['Safe backfills', 'Sensor modes', 'DAG versions'],
    experiments: ['Workflow lab', 'Task dependencies'],
  },
  'ch-1-5': {
    title: 'Iceberg & BigQuery',
    sections: ['Iceberg snapshots', 'BigQuery storage', 'Cost guardrails'],
    experiments: ['Scan quota', 'Query cost', 'Lakehouse lab', 'Snapshot flow'],
  },
  'ch-1-6': {
    title: 'Choosing a storage engine',
    sections: ['System requirements', 'Postgres & Redis', 'Wide columns & OLAP', 'Live migrations'],
    experiments: ['Storage decisions'],
  },
  'ch-1-7': {
    title: 'Production dbt & change data capture',
    sections: ['Incremental models', 'Debezium & WAL', 'Schema evolution'],
    experiments: ['Change propagation'],
  },
  'ch-1-8': {
    title: 'Data contracts & observability',
    sections: ['Producer contracts', 'Quality checks', 'Metric definitions', 'Orchestration choices'],
    experiments: ['Contract checks'],
  },
  'ch-1-9': {
    title: 'Data governance & erasure',
    sections: ['Deletion limits', 'Crypto-shredding', 'Erasure requests', 'Data residency'],
    experiments: ['Erasure timeline', 'Data residency', 'Privacy lab'],
  },
  'ch-2-1': {
    title: 'Consensus & consistency',
    sections: ['CAP & PACELC', 'Raft elections', 'Distributed clocks', 'Delivery guarantees'],
    experiments: ['Quorum ring', 'Network partition', 'Consistency lab'],
  },
  'ch-2-2': {
    title: 'Kafka & Pub/Sub',
    sections: ['Partition ordering', 'Dead letters', 'Listener DNS', 'Pub/Sub delivery'],
    experiments: ['Kafka partitions', 'Listener DNS', 'Message delivery'],
  },
  'ch-2-3': {
    title: 'Stream processing with Flink',
    sections: ['Event time', 'Late arrivals', 'Checkpoints'],
    experiments: ['Event timeline', 'Watermarks', 'Streaming lab'],
  },
  'ch-2-4': {
    title: 'Scala types & the JVM',
    sections: ['Data types', 'Handling failure', 'Closure serialization'],
    experiments: ['Scala types', 'JVM execution'],
  },
  'ch-2-5': {
    title: 'Spark execution & partition skew',
    sections: ['Catalyst & shuffles', 'Skew mitigation', 'Executor sizing'],
    experiments: ['Partitions', 'Shuffle cost', 'Spark DAG', 'Adaptive execution'],
  },
  'ch-2-6': {
    title: 'Sharding, replication & recovery',
    sections: ['Scaling data', 'Replica reads', 'Backups & recovery', 'Online migrations'],
    experiments: ['Hash ring', 'Capacity planner', 'Recovery flow'],
  },
  'ch-2-7': {
    title: 'Git collaboration & code review',
    sections: ['Rebasing changes', 'Stacked pull requests', 'Review technique'],
    experiments: ['Team rebase'],
  },
  'ch-3-1': {
    title: 'Choosing Python, Go or Rust',
    sections: ['Python overhead', 'Rust data kernels', 'Go control planes'],
    experiments: ['Language boundaries', 'Memory footprint'],
  },
  'ch-3-2': {
    title: 'Go interfaces, errors & context',
    sections: ['Structural interfaces', 'Error chains', 'Server timeouts'],
    experiments: ['Cancellation flow'],
  },
  'ch-3-3': {
    title: 'Go concurrency & worker pools',
    sections: ['GMP scheduling', 'Channel ownership', 'Worker pools'],
    experiments: ['Go scheduler', 'Work distribution', 'Worker timeline'],
  },
  'ch-3-4': {
    title: 'Rust ownership & borrowing',
    sections: ['Moves & drops', 'Borrowing rules', 'Traits & Serde'],
    experiments: ['Borrow checker', 'Reference lifetimes'],
  },
  'ch-3-5': {
    title: 'Async Rust, PyO3 & Arrow',
    sections: ['Tokio futures', 'Releasing the GIL', 'Arrow buffers'],
    experiments: ['Async pipeline', 'Task timeline'],
  },
  'ch-4-1': {
    title: 'ML framing & data leakage',
    sections: ['Leakage vectors', 'Time splits', 'Label delays'],
    experiments: ['Validation split'],
  },
  'ch-4-2': {
    title: 'Tree models & reproducibility',
    sections: ['Tree growth', 'Categorical features', 'ONNX export'],
    experiments: ['Model export'],
  },
  'ch-4-3': {
    title: 'Classification & calibration',
    sections: ['Misleading accuracy', 'Probability calibration', 'Decision costs'],
    experiments: ['Threshold curve', 'Confusion matrix', 'Evaluation lab'],
  },
  'ch-4-4': {
    title: 'Feature stores & point-in-time joins',
    sections: ['ASOF joins', 'Training-serving skew', 'Feature stores'],
    experiments: ['Feature timeline', 'Feature retrieval'],
  },
  'ch-4-5': {
    title: 'Experiment tracking & registries',
    sections: ['Reproducibility', 'Model promotion', 'Pipeline caching'],
    experiments: ['Model lineage'],
  },
  'ch-4-6': {
    title: 'A/B tests & model governance',
    sections: ['Statistical power', 'Sample imbalance', 'CUPED', 'Model explanations'],
    experiments: ['CUPED curve', 'Experiment review', 'A/B lab'],
  },
  'ch-4-7': {
    title: 'PyTorch & distributed training',
    sections: ['Module lifecycle', 'Loading batches', 'Mixed precision', 'Distributed training'],
    experiments: ['GPU memory', 'Training pipeline'],
  },
  'ch-5-1': {
    title: 'Containers & production operations',
    sections: ['Container builds', 'Memory controls', 'Registry cleanup'],
    experiments: ['Deployment flow'],
  },
  'ch-5-2': {
    title: 'Model serving & queueing',
    sections: ['Little’s law', 'Jobs & batching', 'Serving options'],
    experiments: ['Queue curve', 'Queue sizing', 'Request routing'],
  },
  'ch-5-3': {
    title: 'Kubernetes & GKE',
    sections: ['Pod lifecycle', 'Resource limits', 'Health probes', 'GKE options'],
    experiments: ['Pod memory', 'Pod sizing', 'Autoscaling flow'],
  },
  'ch-5-4': {
    title: 'Drift detection & observability',
    sections: ['Distribution shifts', 'Canary releases', 'Prometheus metrics', 'Trace sampling'],
    experiments: ['SLO burn curve', 'Rollout decisions', 'Drift & SLO lab'],
  },
  'ch-5-5': {
    title: 'Git release operations',
    sections: ['Shared history', 'Reverting merges', 'Hotfixes & versions'],
    experiments: ['Release history'],
  },
  'ch-5-6': {
    title: 'Terraform & GitOps',
    sections: ['State & modules', 'Cluster services', 'Helm & Argo CD', 'Build integrity'],
    experiments: ['GitOps deployment'],
  },
  'ch-5-7': {
    title: 'Cloud networking & encryption',
    sections: ['VPC address ranges', 'Private connectivity', 'DNS resolution', 'Envelope encryption'],
    experiments: ['Network path', 'Network & IAM lab'],
  },
  'ch-6-1': {
    title: 'Transformers & LLM inference',
    sections: ['Tokenization', 'Causal attention', 'GQA & paging', 'KV cache sizing'],
    experiments: ['KV head layout', 'KV cache', 'Prefill & decode'],
  },
  'ch-6-2': {
    title: 'Quantization, LoRA & GPU memory',
    sections: ['Numeric formats', 'Adapter tuning', 'Hardware choices'],
    experiments: ['Memory allocation', 'VRAM lab', 'Model offloading'],
  },
  'ch-6-3': {
    title: 'Hybrid RAG & vector search',
    sections: ['Exact matching', 'Embedding dimensions', 'Vector indexes', 'Reranking', 'Query rewriting'],
    experiments: ['Rank matrix', 'Rank fusion', 'Retrieval lab', 'RAG pipeline'],
  },
  'ch-6-4': {
    title: 'Structured outputs & tool use',
    sections: ['JSON constraints', 'Agent loops & MCP', 'Agent memory'],
    experiments: ['Tool validation'],
  },
  'ch-6-5': {
    title: 'Evaluating AI systems',
    sections: ['Golden datasets', 'Judge bias', 'Regression gates', 'Agent trajectories'],
    experiments: ['Evaluation pipeline', 'Evaluation lab'],
  },
  'ch-6-6': {
    title: 'Document parsing & durable agents',
    sections: ['Document chunks', 'Post-training choices', 'Checkpoints', 'Tool risks', 'Vision token costs'],
    experiments: ['Document pipeline', 'RAG evaluation'],
  },
  'ch-7-1': {
    title: 'System design & capacity planning',
    sections: ['Requirements', 'Capacity estimates', 'System architecture'],
    experiments: ['Cloud blueprint', 'Request path', 'Capacity planning', 'Load curve'],
  },
  'ch-7-2': {
    title: 'Cloud costs & graceful degradation',
    sections: ['Unit economics', 'Cache tiers', 'Fallbacks'],
    experiments: ['Cost-aware routing', 'Scan budget', 'Resource budget'],
  },
  'ch-7-3': {
    title: 'Identity, privacy & provenance',
    sections: ['Workload identity', 'PII handling', 'Artifact provenance'],
    experiments: ['Identity flow', 'Trust timeline'],
  },
  'ch-7-4': {
    title: 'Writing ADRs & RFCs',
    sections: ['Decision structure', 'Design trade-offs', 'Reversibility'],
    experiments: ['Decision lifecycle'],
  },
  'ch-7-5': {
    title: 'Production system design',
    sections: ['Rate limits', 'Outbox & sagas', 'Load balancing', 'Incident response'],
    experiments: ['Request lifecycle'],
  },
  'ch-7-6': {
    title: 'Engineering interviews',
    sections: ['Design interviews', 'Behavioral stories', 'Live coding', 'Defending decisions'],
    experiments: ['Interview pacing'],
  },
  'ch-7-7': {
    title: 'Data privacy in Southeast Asia & beyond',
    sections: ['Indonesia', 'Malaysia', 'Regional standards', 'Privacy engineering'],
    experiments: ['Policy matrix', 'Compliance timeline', 'Privacy by design', 'Privacy lab'],
  },
};
