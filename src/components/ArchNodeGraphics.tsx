export type ArchNodeKind =
  | 'database'
  | 'cache'
  | 'cloud-storage'
  | 'cdn-region'
  | 'stream'
  | 'container'
  | 'shield'
  | 'ai-chip'
  | 'git-pipeline'
  | 'client';

export const ARCH_NODE_META: Record<
  ArchNodeKind,
  { shortLabel: string; description: string }
> = {
  database: {
    shortLabel: 'Database / Store',
    description: 'Transactional SQL, analytical warehouse, vector/feature store, or WAL backup',
  },
  cache: {
    shortLabel: 'In-Memory Cache',
    description: 'Low-latency RAM cache, key-value store, or buffer pool',
  },
  'cloud-storage': {
    shortLabel: 'Cloud Object Bucket',
    description: 'Durable object storage, data lakehouse tiers, or immutable artifact vault',
  },
  'cdn-region': {
    shortLabel: 'Regional Edge / CDN',
    description: 'Multi-zone replication, CDN POPs, ingress gateway, or serverless edge runtime',
  },
  stream: {
    shortLabel: 'Event Stream / Broker',
    description: 'Partitioned append-only topic, Pub/Sub bus, CDC log, or dead-letter queue',
  },
  container: {
    shortLabel: 'K8s / Compute Pod',
    description: 'Kubernetes workload, containerized worker, Spark executor, or OS runtime',
  },
  shield: {
    shortLabel: 'Security / Guardrail',
    description: 'IAM Workload Identity, TLS verification, PII redaction, or quorum fence',
  },
  'ai-chip': {
    shortLabel: 'AI / Neural Engine',
    description: 'LLM serving, GPU/TPU accelerator, RAG embeddings, GBDT training, or judge eval',
  },
  'git-pipeline': {
    shortLabel: 'Git / DAG Pipeline',
    description: 'Version-controlled commit graph, PR gate, CI workflow, or Airflow DAG',
  },
  client: {
    shortLabel: 'Client / Caller',
    description: 'User browser, mobile app, CLI engineer, or upstream API caller',
  },
};

export function inferArchNodeKind(text: string): ArchNodeKind {
  const normalized = text.trim();
  if (!normalized) {
    return 'container';
  }

  if (
    /\b(gcs|cloud storage|s3|bucket|object store|object storage|basebackup|archive|data lake|lakehouse|artifact registry|bronze|silver|gold)\b/i.test(
      normalized,
    )
  ) {
    return 'cloud-storage';
  }

  if (
    /\b(redis|memcached|cache|kv cache|sram|buffer pool|in-memory|lru|ttl|prefix cache|semantic cache|kv-cache)\b/i.test(
      normalized,
    )
  ) {
    return 'cache';
  }

  if (
    /\b(postgres|postgresql|cloud sql|alloydb|bigquery|cassandra|duckdb|sqlite|iceberg|parquet|feast|feature store|database|db|primary|replica|standby|shard|warehouse|oltp|olap|wal|pitr|vector db|qdrant|pgvector|milvus|catalog|metastore|metadata|state backend|rocksdb|delta|columnar|sql)\b/i.test(
      normalized,
    )
  ) {
    return 'database';
  }

  if (
    /\b(iam|wif|workload identity|tls|ssl|ca trust|cert|certificate|guard|guardrail|pii|auth|oauth|rbac|ryow|fence|security|audit|policy|firewall|secret|kms|redact|injection)\b/i.test(
      normalized,
    )
  ) {
    return 'shield';
  }

  if (
    /\b(kafka|redpanda|pub\/?sub|dataflow|flink|stream|broker|topic|partition|queue|dlq|dead-letter|outbox|cdc|debezium|ingest|event bus|consumer|producer|watermark)\b/i.test(
      normalized,
    )
  ) {
    return 'stream';
  }

  if (
    /\b(llm|gemini|vertex|transformer|attention|rag|embed|embedding|agent|eval|judge|vllm|gpu|tpu|l4|h100|gbdt|xgboost|lightgbm|model|inference|lora|qlora|tokenizer|rerank|prompt|training|mlflow|sglang|quant)\b/i.test(
      normalized,
    )
  ) {
    return 'ai-chip';
  }

  if (
    /\b(cdn|edge|dns|regional|multi-zone|cloud run|global lb|load balanc|ingress|gateway|router|proxy|cloud nat|vpc|network|endpoint|failover)\b/i.test(
      normalized,
    )
  ) {
    return 'cdn-region';
  }

  if (
    /\b(git|commit|branch|rebase|merge|reflog|pr|pull request|ci\/cd|github|airflow|composer|dag|pipeline|terraform|workflow|deploy|hook)\b/i.test(
      normalized,
    )
  ) {
    return 'git-pipeline';
  }

  if (
    /\b(k8s|kubernetes|gke|pod|docker|container|worker|executor|spark|driver|jvm|node|cluster|cgroup|linux|kernel|process|service|api|rust|tokio|golang|goroutine|polars|dbt|scheduler|oom|signal)\b/i.test(
      normalized,
    )
  ) {
    return 'container';
  }

  if (
    /\b(user|client|browser|app|mobile|dashboard|engineer|analyst|request|query|laptop|cli|terminal|caller)\b/i.test(
      normalized,
    )
  ) {
    return 'client';
  }

  return 'container';
}

export function ArchNodeSilhouette({
  kind,
  x,
  y,
  w,
  h,
  fill,
  stroke,
  strokeWidth,
  accent,
  isActive,
}: {
  kind: ArchNodeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
  accent: string;
  isActive?: boolean;
}) {
  const cx = x + w / 2;
  const detailStroke = isActive ? accent : '#475569';

  if (kind === 'database') {
    const ry = Math.min(11, Math.max(7, h * 0.1));
    const left = x + 3;
    const right = x + w - 3;
    const topY = y + ry + 3;
    const bottomY = y + h - ry - 3;
    const rx = (right - left) / 2;
    const midY = y + ry * 2.55;

    const bodyPath = [
      `M ${left} ${topY}`,
      `A ${rx} ${ry} 0 0 1 ${right} ${topY}`,
      `L ${right} ${bottomY}`,
      `A ${rx} ${ry} 0 0 1 ${left} ${bottomY}`,
      'Z',
    ].join(' ');

    return (
      <g>
        <path d={bodyPath} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
        <ellipse
          cx={cx}
          cy={topY}
          rx={rx}
          ry={ry}
          fill={isActive ? accent : '#222d42'}
          fillOpacity={isActive ? 0.24 : 0.72}
          stroke={stroke}
          strokeWidth={Math.max(1.1, strokeWidth * 0.85)}
        />
        <path
          d={`M ${left + 2} ${midY} A ${rx - 2} ${ry * 0.82} 0 0 0 ${right - 2} ${midY}`}
          fill="none"
          stroke={stroke}
          strokeOpacity={0.38}
          strokeWidth={1}
        />
      </g>
    );
  }

  if (kind === 'cloud-storage') {
    const bodyTop = y + 18;
    const bottomInset = Math.min(10, w * 0.05);
    const d = [
      `M ${x + 12} ${bodyTop}`,
      `C ${x + 6} ${bodyTop}, ${x + 8} ${y + 6}, ${x + w * 0.24} ${y + 7}`,
      `C ${x + w * 0.34} ${y - 2}, ${x + w * 0.64} ${y - 2}, ${x + w * 0.74} ${y + 7}`,
      `C ${x + w * 0.9} ${y + 6}, ${x + w - 4} ${bodyTop}, ${x + w - 10} ${bodyTop}`,
      `L ${x + w - bottomInset} ${y + h - 8}`,
      `Q ${x + w - bottomInset} ${y + h}, ${x + w - bottomInset - 10} ${y + h}`,
      `L ${x + bottomInset + 10} ${y + h}`,
      `Q ${x + bottomInset} ${y + h}, ${x + bottomInset} ${y + h - 8}`,
      'Z',
    ].join(' ');

    return (
      <g>
        <path d={d} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
        <path
          d={`M ${x + 14} ${bodyTop + 4} Q ${cx} ${bodyTop + 11} ${x + w - 14} ${bodyTop + 4}`}
          fill="none"
          stroke={stroke}
          strokeOpacity={0.35}
          strokeWidth={1.1}
        />
      </g>
    );
  }

  if (kind === 'cdn-region') {
    const r = Math.min(24, h * 0.3);
    return (
      <g>
        <rect
          x={x + 2}
          y={y + 2}
          width={w - 4}
          height={h - 4}
          rx={r}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
        <rect
          x={x + 7}
          y={y + 7}
          width={w - 14}
          height={h - 14}
          rx={Math.max(8, r - 5)}
          fill="none"
          stroke={detailStroke}
          strokeOpacity={isActive ? 0.5 : 0.28}
          strokeWidth={1}
          strokeDasharray="6 4"
        />
      </g>
    );
  }

  if (kind === 'stream') {
    const left = x + 12;
    const right = x + w - 12;
    const capRx = 10;
    const capRy = (h - 6) / 2;
    const cy = y + h / 2;
    const topY = y + 3;
    const botY = y + h - 3;

    const bodyPath = [
      `M ${left} ${topY}`,
      `L ${right} ${topY}`,
      `A ${capRx} ${capRy} 0 0 1 ${right} ${botY}`,
      `L ${left} ${botY}`,
      `A ${capRx} ${capRy} 0 0 1 ${left} ${topY}`,
      'Z',
    ].join(' ');

    return (
      <g>
        <path d={bodyPath} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
        <ellipse
          cx={right}
          cy={cy}
          rx={capRx}
          ry={capRy}
          fill={isActive ? accent : '#1e293b'}
          fillOpacity={isActive ? 0.2 : 0.45}
          stroke={stroke}
          strokeOpacity={0.75}
          strokeWidth={1.1}
        />
        {[0.32, 0.5, 0.68].map((frac, idx) => (
          <line
            key={idx}
            x1={left + 12}
            y1={y + h * frac}
            x2={right - 14}
            y2={y + h * frac}
            stroke={detailStroke}
            strokeOpacity={isActive ? 0.22 : 0.14}
            strokeWidth={1}
            strokeDasharray="5 5"
          />
        ))}
      </g>
    );
  }

  if (kind === 'container') {
    const cut = Math.min(15, Math.round(Math.min(w, h) * 0.2));
    const pts = [
      `${x + cut},${y + 2}`,
      `${x + w - cut},${y + 2}`,
      `${x + w - 2},${y + cut}`,
      `${x + w - 2},${y + h - cut}`,
      `${x + w - cut},${y + h - 2}`,
      `${x + cut},${y + h - 2}`,
      `${x + 2},${y + h - cut}`,
      `${x + 2},${y + cut}`,
    ].join(' ');
    const inCut = Math.max(8, cut - 3);
    const innerPts = [
      `${x + inCut + 4},${y + 6}`,
      `${x + w - inCut - 4},${y + 6}`,
      `${x + w - 6},${y + inCut + 4}`,
      `${x + w - 6},${y + h - inCut - 4}`,
      `${x + w - inCut - 4},${y + h - 6}`,
      `${x + inCut + 4},${y + h - 6}`,
      `${x + 6},${y + h - inCut - 4}`,
      `${x + 6},${y + inCut + 4}`,
    ].join(' ');

    return (
      <g>
        <polygon points={pts} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
        <polygon
          points={innerPts}
          fill="none"
          stroke={detailStroke}
          strokeOpacity={isActive ? 0.36 : 0.2}
          strokeWidth={1}
          strokeDasharray="4 4"
        />
      </g>
    );
  }

  if (kind === 'shield') {
    const shoulderY = y + h * 0.78;
    const taperY = y + h * 0.92;
    const d = [
      `M ${x + 12} ${y + 3}`,
      `L ${x + w - 12} ${y + 3}`,
      `Q ${x + w - 2} ${y + 3} ${x + w - 2} ${y + 15}`,
      `L ${x + w - 2} ${shoulderY}`,
      `C ${x + w - 2} ${taperY} ${cx + w * 0.2} ${y + h - 4} ${cx} ${y + h}`,
      `C ${cx - w * 0.2} ${y + h - 4} ${x + 2} ${taperY} ${x + 2} ${shoulderY}`,
      `L ${x + 2} ${y + 15}`,
      `Q ${x + 2} ${y + 3} ${x + 12} ${y + 3}`,
      'Z',
    ].join(' ');

    return (
      <g>
        <path d={d} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
        <path
          d={`M ${x + 16} ${y + 8} L ${x + w - 16} ${y + 8}`}
          stroke={detailStroke}
          strokeOpacity={isActive ? 0.55 : 0.26}
          strokeWidth={1.6}
          strokeLinecap="round"
        />
      </g>
    );
  }

  if (kind === 'ai-chip') {
    const pinCountSide = Math.max(3, Math.floor(h / 26));
    const sideStep = (h - 24) / Math.max(1, pinCountSide - 1);
    const topPositions = [0.28, 0.5, 0.72];

    return (
      <g>
        {/* Left & right metallic chip pins */}
        {Array.from({ length: pinCountSide }).map((_, idx) => {
          const py = y + 12 + idx * sideStep;
          return (
            <g key={`side-${idx}`}>
              <line
                x1={x}
                y1={py}
                x2={x + 8}
                y2={py}
                stroke={stroke}
                strokeWidth={2.2}
                strokeLinecap="round"
              />
              <line
                x1={x + w - 8}
                y1={py}
                x2={x + w}
                y2={py}
                stroke={stroke}
                strokeWidth={2.2}
                strokeLinecap="round"
              />
            </g>
          );
        })}
        {/* Top & bottom chip pins */}
        {topPositions.map((frac, idx) => (
          <g key={`tb-${idx}`}>
            <line
              x1={x + w * frac}
              y1={y}
              x2={x + w * frac}
              y2={y + 6}
              stroke={stroke}
              strokeWidth={2}
              strokeLinecap="round"
            />
            <line
              x1={x + w * frac}
              y1={y + h - 6}
              x2={x + w * frac}
              y2={y + h}
              stroke={stroke}
              strokeWidth={2}
              strokeLinecap="round"
            />
          </g>
        ))}
        <rect
          x={x + 8}
          y={y + 6}
          width={w - 16}
          height={h - 12}
          rx={10}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
        <rect
          x={x + 13}
          y={y + 11}
          width={w - 26}
          height={h - 22}
          rx={6}
          fill="none"
          stroke={detailStroke}
          strokeOpacity={isActive ? 0.35 : 0.22}
          strokeWidth={1}
        />
      </g>
    );
  }

  if (kind === 'cache') {
    const cut = 10;
    const pts = [
      `${x + cut},${y + 3}`,
      `${x + w - cut},${y + 3}`,
      `${x + w - 3},${y + cut}`,
      `${x + w - 3},${y + h - cut}`,
      `${x + w - cut},${y + h - 3}`,
      `${x + cut},${y + h - 3}`,
      `${x + 3},${y + h - cut}`,
      `${x + 3},${y + cut}`,
    ].join(' ');
    return (
      <g>
        <polygon points={pts} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
        <line
          x1={x + 16}
          y1={y + 7}
          x2={x + w - 16}
          y2={y + 7}
          stroke={detailStroke}
          strokeWidth={2}
          strokeDasharray="10 6"
          strokeOpacity={isActive ? 0.85 : 0.35}
        />
      </g>
    );
  }

  if (kind === 'git-pipeline') {
    return (
      <g>
        <rect
          x={x + 2}
          y={y + 2}
          width={w - 4}
          height={h - 4}
          rx={10}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
        <path
          d={`M ${x + 3} ${y + 20} L ${x + w - 3} ${y + 20}`}
          stroke={stroke}
          strokeOpacity={0.35}
          strokeWidth={1}
        />
        {[0, 1, 2].map((dotIdx) => (
          <circle
            key={dotIdx}
            cx={x + w - 42 + dotIdx * 9}
            cy={y + 11}
            r={2.3}
            fill={detailStroke}
            fillOpacity={isActive ? 0.55 - dotIdx * 0.12 : 0.35}
          />
        ))}
      </g>
    );
  }

  // client
  return (
    <g>
      <rect
        x={x + 4}
        y={y + 3}
        width={w - 8}
        height={h - 13}
        rx={9}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
      <line
        x1={cx - 14}
        y1={y + h - 10}
        x2={cx - 14}
        y2={y + h - 3}
        stroke={stroke}
        strokeWidth={2}
      />
      <line
        x1={cx + 14}
        y1={y + h - 10}
        x2={cx + 14}
        y2={y + h - 3}
        stroke={stroke}
        strokeWidth={2}
      />
      <line
        x1={cx - 32}
        y1={y + h - 2}
        x2={cx + 32}
        y2={y + h - 2}
        stroke={stroke}
        strokeWidth={2.4}
        strokeLinecap="round"
      />
    </g>
  );
}

export function ArchNodeGlyph({
  kind,
  cx,
  cy,
  size = 14,
  color = '#eef2f8',
}: {
  kind: ArchNodeKind;
  cx: number;
  cy: number;
  size?: number;
  color?: string;
}) {
  const scale = size / 16;

  return (
    <g
      transform={`translate(${cx}, ${cy}) scale(${scale})`}
      stroke={color}
      fill="none"
      strokeWidth={1.65}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {kind === 'database' && (
        <>
          <ellipse cx="0" cy="-4.5" rx="6" ry="2.2" />
          <path d="M -6 -4.5 L -6 4.5 A 6 2.2 0 0 0 6 4.5 L 6 -4.5" />
          <path d="M -6 0 A 6 2.2 0 0 0 6 0" />
        </>
      )}

      {kind === 'cache' && (
        <path d="M 1.5 -6.5 L -4.5 1 H 0.5 L -1.5 6.5 L 4.5 -1 H -0.5 Z" fill={color} fillOpacity={0.25} />
      )}

      {kind === 'cloud-storage' && (
        <>
          <path d="M -4.2 1.2 H 4.4 C 5.8 1.2 6.8 0.1 6.8 -1.2 C 6.8 -2.5 5.8 -3.6 4.5 -3.7 C 3.9 -5.4 2.2 -6.4 0.3 -6.4 C -2 -6.4 -3.9 -4.7 -4 -2.5 C -5.4 -2.2 -6.4 -1.1 -6.4 0.2 C -6.4 0.8 -5.5 1.2 -4.2 1.2 Z" />
          <path d="M -4 2.5 L -3.2 6.4 H 3.2 L 4 2.5" />
        </>
      )}

      {kind === 'cdn-region' && (
        <>
          <circle cx="0" cy="0" r="6" />
          <ellipse cx="0" cy="0" rx="2.7" ry="6" />
          <line x1="-6" y1="0" x2="6" y2="0" />
        </>
      )}

      {kind === 'stream' && (
        <>
          <path d="M -6 -4 H 3.5 L 6 -1.5" />
          <path d="M -6 0 H 5.8" />
          <path d="M -6 4 H 3.5 L 6 1.5" />
        </>
      )}

      {kind === 'container' && (
        <>
          <polygon points="0,-6.4 5.6,-3.2 5.6,3.2 0,6.4 -5.6,3.2 -5.6,-3.2" />
          <path d="M 0 -6.4 V 0 M 0 0 L 5.6 3.2 M 0 0 L -5.6 3.2" />
        </>
      )}

      {kind === 'shield' && (
        <>
          <path d="M 0 -6.4 L 5.5 -4 V 0.6 C 5.5 3.8 3.1 5.8 0 6.8 C -3.1 5.8 -5.5 3.8 -5.5 0.6 V -4 Z" />
          <path d="M -2.2 0.2 L -0.6 2 L 2.6 -1.6" />
        </>
      )}

      {kind === 'ai-chip' && (
        <>
          <circle cx="-4" cy="-3.5" r="1.4" fill={color} />
          <circle cx="4" cy="-3.5" r="1.4" fill={color} />
          <circle cx="0" cy="4.2" r="1.4" fill={color} />
          <path d="M -2.7 -3.5 H 2.7 M -3.2 -2.2 L -0.8 2.9 M 3.2 -2.2 L 0.8 2.9" />
        </>
      )}

      {kind === 'git-pipeline' && (
        <>
          <circle cx="-3.5" cy="-4.2" r="1.6" />
          <circle cx="-3.5" cy="4.2" r="1.6" />
          <circle cx="4" cy="-1.5" r="1.6" />
          <path d="M -3.5 -2.4 V 2.4 M -3.5 0.5 C -1 0.5 4 0.5 4 -0.1" />
        </>
      )}

      {kind === 'client' && (
        <>
          <rect x="-6" y="-5" width="12" height="8" rx="1.5" />
          <path d="M -3 5.5 H 3 M 0 3 V 5.5" />
        </>
      )}
    </g>
  );
}
