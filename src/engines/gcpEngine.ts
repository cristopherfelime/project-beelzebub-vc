export type GcpServiceId =
  | 'gcs'
  | 'pubsub'
  | 'dataflow'
  | 'composer'
  | 'bigquery'
  | 'cloudrun'
  | 'gke'
  | 'vertex-pipelines'
  | 'vertex-feature-store'
  | 'vertex-endpoints'
  | 'vertex-genai';

export type GcpLayer =
  | 'storage-ingest'
  | 'processing-orchestration'
  | 'serving-compute'
  | 'vertex-ai';

export interface GcpTopologyNode {
  id: GcpServiceId;
  name: string;
  layer: GcpLayer;
  lane: 0 | 1 | 2 | 3;
  x: number;
  y: number;
  pricingModel: string;
  freeTierNote: string;
  localEquivalent: string;
  summary: string;
  creditTrap: string;
}

export interface GcpTopologyEdge {
  from: GcpServiceId;
  to: GcpServiceId;
  label: string;
  protocol: string;
}

export const GCP_TOPOLOGY_NODES: GcpTopologyNode[] = [
  {
    id: 'gcs',
    name: 'Cloud Storage (GCS)',
    layer: 'storage-ingest',
    lane: 0,
    x: 60,
    y: 70,
    pricingModel: '$0.020 / GB-month (Standard) + egress',
    freeTierNote: '5 GB-month Standard storage in US regions Always Free.',
    localEquivalent: 'MinIO / Local Parquet Lake',
    summary: 'Durable object lake for raw JSONL, Iceberg/Parquet, model weights, and artifacts.',
    creditTrap: 'Multi-region buckets + unlifecycle-managed temp Parquet files silently accumulate.',
  },
  {
    id: 'pubsub',
    name: 'Cloud Pub/Sub',
    layer: 'storage-ingest',
    lane: 0,
    x: 60,
    y: 210,
    pricingModel: '$40 / TB ingested & delivered',
    freeTierNote: '10 GB per month Always Free.',
    localEquivalent: 'Redpanda / Apache Kafka',
    summary: 'Serverless at-least-once event bus decoupling producers from stream workers.',
    creditTrap: 'Retrying poison pills without a dead-letter topic multiplies delivery volume.',
  },
  {
    id: 'dataflow',
    name: 'Cloud Dataflow',
    layer: 'processing-orchestration',
    lane: 1,
    x: 270,
    y: 190,
    pricingModel: 'vCPU-hr + RAM-hr + Streaming Engine GB',
    freeTierNote: 'No Always Free tier; billed per streaming worker minute.',
    localEquivalent: 'Apache Flink / Spark Streaming',
    summary: 'Managed Apache Beam runner for windowed event-time streaming and batch ETL.',
    creditTrap: 'Leaving a streaming pipeline running 24/7 with minWorkers>=1 burns ~$90+/mo idle.',
  },
  {
    id: 'composer',
    name: 'Cloud Composer',
    layer: 'processing-orchestration',
    lane: 1,
    x: 270,
    y: 60,
    pricingModel: 'Managed GKE Airflow environment (~$250+/mo base)',
    freeTierNote: 'No free tier; smallest environment starts around $250-$350/mo.',
    localEquivalent: 'Local Apache Airflow (Docker Compose)',
    summary: 'Managed Apache Airflow DAG scheduler for multi-step cloud pipelines.',
    creditTrap: 'Provisioning Composer 2 for a hobby cron DAG wipes out $300 credits in ~30 days.',
  },
  {
    id: 'bigquery',
    name: 'BigQuery',
    layer: 'processing-orchestration',
    lane: 1,
    x: 270,
    y: 320,
    pricingModel: '$6.25 / TB scanned (on-demand) + $0.02 / GB active storage',
    freeTierNote: '1 TB queries/month + 10 GB storage Always Free.',
    localEquivalent: 'DuckDB + Parquet',
    summary: 'Serverless columnar MPP warehouse with partition pruning and SQL ML.',
    creditTrap: 'Running `SELECT *` on unpartitioned multi-TB tables burns through $6.25/TB fast.',
  },
  {
    id: 'cloudrun',
    name: 'Cloud Run',
    layer: 'serving-compute',
    lane: 2,
    x: 500,
    y: 90,
    pricingModel: 'Pay-per-request vCPU/RAM-second (or idle min-instance fee)',
    freeTierNote: '2M requests + 360k GB-sec + 180k vCPU-sec/month Always Free.',
    localEquivalent: 'FastAPI / Docker Container / Go Service',
    summary: 'Scale-to-zero serverless containers for APIs, webhooks, and lightweight batch jobs.',
    creditTrap: 'Setting `min-instances >= 1` disables scale-to-zero and bills 24/7 idle compute.',
  },
  {
    id: 'gke',
    name: 'Google Kubernetes Engine (GKE)',
    layer: 'serving-compute',
    lane: 2,
    x: 500,
    y: 250,
    pricingModel: 'Autopilot per-pod vCPU/RAM/GPU-hr OR Standard node VM-hr',
    freeTierNote: '1 zonal cluster management fee waived; compute nodes/pods always billed.',
    localEquivalent: 'kind / k3d / Docker Compose',
    summary: 'Managed Kubernetes for multi-service APIs, stateful workers, and custom GPU inference.',
    creditTrap: 'Requesting oversized GPU/CPU pods in Autopilot or unscaled Standard node pools.',
  },
  {
    id: 'vertex-pipelines',
    name: 'Vertex AI Pipelines',
    layer: 'vertex-ai',
    lane: 3,
    x: 730,
    y: 60,
    pricingModel: '$0.03 / pipeline run + underlying training VM cost',
    freeTierNote: 'No Always Free GPU; uses $300 trial credit.',
    localEquivalent: 'Airflow + Kubeflow / Local Python DAG',
    summary: 'Serverless Kubeflow Pipelines orchestrating reproducible ML train-eval-register DAGs.',
    creditTrap: 'Re-running heavy GPU prep steps without step caching enabled.',
  },
  {
    id: 'vertex-feature-store',
    name: 'Vertex AI Feature Store',
    layer: 'vertex-ai',
    lane: 3,
    x: 730,
    y: 165,
    pricingModel: 'Online serving node-hours + BigQuery offline storage',
    freeTierNote: 'No free tier for always-on online serving nodes.',
    localEquivalent: 'Feast (Parquet offline + Redis online)',
    summary: 'Point-in-time consistent offline/online feature registry preventing target leakage.',
    creditTrap: 'Spinning up an always-on Bigtable/Optimized online node for low-QPS demos.',
  },
  {
    id: 'vertex-endpoints',
    name: 'Vertex AI Endpoints',
    layer: 'vertex-ai',
    lane: 3,
    x: 730,
    y: 270,
    pricingModel: 'Hourly VM + GPU (e.g., g2-standard-4 + L4 ~$0.75-$0.95/hr)',
    freeTierNote: 'Bills 24/7 while deployed unless undeployed or scaled to 0.',
    localEquivalent: 'vLLM / Ollama on local RTX 4070',
    summary: 'Managed low-latency model serving with traffic splitting and autoscaling.',
    creditTrap: 'Deploying a 24/7 L4 GPU endpoint and forgetting to undeploy (~$550-$680/mo)!',
  },
  {
    id: 'vertex-genai',
    name: 'Vertex AI GenAI / Gemini',
    layer: 'vertex-ai',
    lane: 3,
    x: 730,
    y: 375,
    pricingModel: 'Token-metered per 1M input/output tokens (pay-per-use)',
    freeTierNote: 'Zero idle cost; only billed on API calls.',
    localEquivalent: 'OpenAI-compatible / Ollama API',
    summary: 'Managed LLM, embeddings, and grounding APIs with IAM governance and zero idle VMs.',
    creditTrap: 'Uncached evaluation loops sending un-truncated prompts across millions of rows.',
  },
];

export const GCP_TOPOLOGY_EDGES: GcpTopologyEdge[] = [
  { from: 'pubsub', to: 'dataflow', label: 'Streaming events', protocol: 'gRPC pull' },
  { from: 'dataflow', to: 'gcs', label: 'Raw/Curated Parquet', protocol: 'GCS I/O' },
  { from: 'dataflow', to: 'bigquery', label: 'Storage Write API', protocol: 'Arrow/Proto' },
  { from: 'gcs', to: 'bigquery', label: 'External / Load Parquet', protocol: 'Columnar scan' },
  { from: 'composer', to: 'dataflow', label: 'Launch Beam job', protocol: 'Airflow operator' },
  { from: 'composer', to: 'bigquery', label: 'SQL transforms', protocol: 'BQ operator' },
  { from: 'bigquery', to: 'vertex-feature-store', label: 'PIT offline features', protocol: 'ASOF SQL' },
  { from: 'gcs', to: 'vertex-pipelines', label: 'Model artifacts', protocol: 'gs:// URI' },
  { from: 'bigquery', to: 'vertex-pipelines', label: 'Training splits', protocol: 'BQ Storage Read' },
  { from: 'vertex-pipelines', to: 'vertex-endpoints', label: 'Deploy blessed model', protocol: 'Model Registry' },
  { from: 'cloudrun', to: 'pubsub', label: 'Ingest webhooks', protocol: 'HTTPS -> Pub/Sub' },
  { from: 'cloudrun', to: 'bigquery', label: 'Query analytics', protocol: 'SQL API' },
  { from: 'cloudrun', to: 'vertex-genai', label: 'RAG & inference', protocol: 'REST/gRPC' },
  { from: 'cloudrun', to: 'vertex-endpoints', label: 'Predict RPC', protocol: 'HTTPS/gRPC' },
  { from: 'gke', to: 'pubsub', label: 'Worker consumers', protocol: 'Pub/Sub client' },
  { from: 'gke', to: 'vertex-feature-store', label: 'Online lookup', protocol: 'Low-latency gRPC' },
  { from: 'gke', to: 'gcs', label: 'Model weights cache', protocol: 'CSI FUSE' },
];

export type GcpWorkloadPresetId =
  | 'hobby-de-duckdb-bq'
  | 'streaming-pubsub-dataflow'
  | 'vertex-training-eval'
  | 'gke-gpu-overload';

export interface GcpWorkloadConfig {
  gcsStorageGb: number;
  bqMonthlyScanTb: number;
  bqPartitionedAndClustered: boolean;
  pubsubMonthlyGb: number;
  dataflowStreamingHoursPerDay: number;
  dataflowWorkers: number;
  composerEnabled: boolean;
  cloudRunRequestsMillions: number;
  cloudRunMinInstances: number;
  gkeMode: 'none' | 'autopilot' | 'standard';
  gkeNodes: number;
  gkeVcpuPerNode: number;
  gkeMemoryGbPerNode: number;
  gkeHoursPerDay: number;
  gkeGpuCount: number;
  gkeGpuType: 'none' | 't4' | 'l4';
  vertexEndpointGpuHoursPerDay: number;
  vertexTrainingGpuHoursPerMonth: number;
  vertexPipelinesRunsPerMonth: number;
  vertexFeatureStoreGb: number;
  vertexGenAiMillionTokens: number;
  creditBudgetUsd?: number;
}

export interface GcpWorkloadPreset {
  id: GcpWorkloadPresetId;
  title: string;
  subtitle: string;
  config: GcpWorkloadConfig;
}

export interface GcpCostBreakdownItem {
  serviceId: GcpServiceId;
  serviceName: string;
  monthlyUsd: number;
  sharePct: number;
  note: string;
}

export interface GcpCostEstimate {
  totalMonthlyUsd: number;
  dailyUsd: number;
  creditBudgetUsd: number;
  creditRunwayMonths: number | null;
  creditRunwayDays: number | null;
  riskLevel: 'safe' | 'watch' | 'burn-alert';
  breakdown: GcpCostBreakdownItem[];
  warnings: string[];
  optimizations: string[];
}

export const GCP_WORKLOAD_PRESETS: GcpWorkloadPreset[] = [
  {
    id: 'hobby-de-duckdb-bq',
    title: 'Hobby DE (Free Tier + Partitioned BQ)',
    subtitle: 'Local DuckDB/Polars pre-aggregation + partitioned BigQuery under 1 TB/mo.',
    config: {
      gcsStorageGb: 4,
      bqMonthlyScanTb: 0.6,
      bqPartitionedAndClustered: true,
      pubsubMonthlyGb: 5,
      dataflowStreamingHoursPerDay: 0,
      dataflowWorkers: 0,
      composerEnabled: false,
      cloudRunRequestsMillions: 1.2,
      cloudRunMinInstances: 0,
      gkeMode: 'none',
      gkeNodes: 0,
      gkeVcpuPerNode: 2,
      gkeMemoryGbPerNode: 4,
      gkeHoursPerDay: 0,
      gkeGpuCount: 0,
      gkeGpuType: 'none',
      vertexEndpointGpuHoursPerDay: 0,
      vertexTrainingGpuHoursPerMonth: 0,
      vertexPipelinesRunsPerMonth: 0,
      vertexFeatureStoreGb: 0,
      vertexGenAiMillionTokens: 0,
      creditBudgetUsd: 300,
    },
  },
  {
    id: 'streaming-pubsub-dataflow',
    title: 'Streaming Pub/Sub + Unpartitioned BQ',
    subtitle: 'Part-time Dataflow + unpartitioned BigQuery scans + Cloud Run min-instance.',
    config: {
      gcsStorageGb: 120,
      bqMonthlyScanTb: 8,
      bqPartitionedAndClustered: false,
      pubsubMonthlyGb: 250,
      dataflowStreamingHoursPerDay: 6,
      dataflowWorkers: 2,
      composerEnabled: false,
      cloudRunRequestsMillions: 8,
      cloudRunMinInstances: 1,
      gkeMode: 'none',
      gkeNodes: 0,
      gkeVcpuPerNode: 2,
      gkeMemoryGbPerNode: 4,
      gkeHoursPerDay: 0,
      gkeGpuCount: 0,
      gkeGpuType: 'none',
      vertexEndpointGpuHoursPerDay: 0,
      vertexTrainingGpuHoursPerMonth: 0,
      vertexPipelinesRunsPerMonth: 12,
      vertexFeatureStoreGb: 0,
      vertexGenAiMillionTokens: 4,
      creditBudgetUsd: 300,
    },
  },
  {
    id: 'vertex-training-eval',
    title: 'Vertex AI 24/7 L4 Endpoint Trap',
    subtitle: 'Always-on Vertex AI L4 GPU endpoint + online Feature Store node.',
    config: {
      gcsStorageGb: 80,
      bqMonthlyScanTb: 2.5,
      bqPartitionedAndClustered: true,
      pubsubMonthlyGb: 20,
      dataflowStreamingHoursPerDay: 0,
      dataflowWorkers: 0,
      composerEnabled: false,
      cloudRunRequestsMillions: 3,
      cloudRunMinInstances: 0,
      gkeMode: 'none',
      gkeNodes: 0,
      gkeVcpuPerNode: 2,
      gkeMemoryGbPerNode: 4,
      gkeHoursPerDay: 0,
      gkeGpuCount: 0,
      gkeGpuType: 'none',
      vertexEndpointGpuHoursPerDay: 24,
      vertexTrainingGpuHoursPerMonth: 18,
      vertexPipelinesRunsPerMonth: 25,
      vertexFeatureStoreGb: 40,
      vertexGenAiMillionTokens: 15,
      creditBudgetUsd: 300,
    },
  },
  {
    id: 'gke-gpu-overload',
    title: 'GKE Autopilot GPU Overload',
    subtitle: '24/7 GKE Autopilot cluster with 2 L4 GPUs + Cloud Composer baseline.',
    config: {
      gcsStorageGb: 200,
      bqMonthlyScanTb: 4,
      bqPartitionedAndClustered: true,
      pubsubMonthlyGb: 80,
      dataflowStreamingHoursPerDay: 0,
      dataflowWorkers: 0,
      composerEnabled: true,
      cloudRunRequestsMillions: 1,
      cloudRunMinInstances: 0,
      gkeMode: 'autopilot',
      gkeNodes: 3,
      gkeVcpuPerNode: 4,
      gkeMemoryGbPerNode: 16,
      gkeHoursPerDay: 24,
      gkeGpuCount: 2,
      gkeGpuType: 'l4',
      vertexEndpointGpuHoursPerDay: 0,
      vertexTrainingGpuHoursPerMonth: 0,
      vertexPipelinesRunsPerMonth: 0,
      vertexFeatureStoreGb: 0,
      vertexGenAiMillionTokens: 0,
      creditBudgetUsd: 300,
    },
  },
];

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

const SERVICE_NAMES: Record<GcpServiceId, string> = {
  gcs: 'Cloud Storage (GCS)',
  pubsub: 'Cloud Pub/Sub',
  dataflow: 'Cloud Dataflow',
  composer: 'Cloud Composer',
  bigquery: 'BigQuery',
  cloudrun: 'Cloud Run',
  gke: 'GKE Cluster',
  'vertex-pipelines': 'Vertex AI Pipelines',
  'vertex-feature-store': 'Vertex AI Feature Store',
  'vertex-endpoints': 'Vertex AI Endpoints',
  'vertex-genai': 'Vertex AI GenAI / Gemini',
};

/**
 * Estimates monthly GCP spend, $300 trial credit runway, and emits concrete cost/architecture warnings.
 */
export function estimateGcpCost(config: GcpWorkloadConfig): GcpCostEstimate {
  const creditBudgetUsd = Math.max(1, config.creditBudgetUsd ?? 300);
  const daysPerMonth = 30;
  const warnings: string[] = [];
  const optimizations: string[] = [];

  // 1. GCS: 5 GB Always Free, then $0.02/GB-month
  const billableGcsGb = Math.max(0, config.gcsStorageGb - 5);
  const gcsUsd = round2(billableGcsGb * 0.02);

  // 2. BigQuery: 1 TB Always Free, $6.25/TB scanned; partitioning cuts scan ~75% if modeled cleanly
  const rawScanTb = Math.max(0, config.bqMonthlyScanTb);
  const effectiveScanTb = config.bqPartitionedAndClustered
    ? rawScanTb * 0.25
    : rawScanTb;
  const billableScanTb = Math.max(0, effectiveScanTb - 1);
  const bqUsd = round2(billableScanTb * 6.25);

  if (!config.bqPartitionedAndClustered && rawScanTb > 1) {
    warnings.push(
      `Unpartitioned BigQuery scans (${rawScanTb} TB/mo) forfeit partition pruning and cost $${bqUsd}/mo instead of ~$${round2(Math.max(0, rawScanTb * 0.25 - 1) * 6.25)}/mo.`,
    );
    optimizations.push(
      'Partition BigQuery tables by event_date + cluster by tenant_id and set require_partition_filter=true.',
    );
  }

  // 3. Pub/Sub: 10 GB Always Free, then $0.04/GB (~$40/TB)
  const billablePubsubGb = Math.max(0, config.pubsubMonthlyGb - 10);
  const pubsubUsd = round2(billablePubsubGb * 0.04);

  // 4. Dataflow: n1-standard-2 style worker ~$0.125/hr per worker
  const dataflowHours = Math.max(0, config.dataflowStreamingHoursPerDay) * daysPerMonth;
  const dataflowWorkers = Math.max(0, config.dataflowWorkers);
  const dataflowUsd = round2(dataflowHours * dataflowWorkers * 0.125);
  if (config.dataflowStreamingHoursPerDay >= 20 && dataflowWorkers > 0) {
    warnings.push(
      `24/7 Cloud Dataflow (${dataflowWorkers} workers) bills continuously (~$${dataflowUsd}/mo) even during zero-traffic hours.`,
    );
    optimizations.push(
      'Batch micro-files into GCS and schedule Dataflow Flex Templates or DuckDB on Cloud Run Jobs instead of 24/7 streaming.',
    );
  }

  // 5. Cloud Composer: managed small environment baseline ~$265/mo
  const composerUsd = config.composerEnabled ? 265 : 0;
  if (config.composerEnabled) {
    warnings.push(
      'Cloud Composer runs a managed GKE Airflow control plane 24/7 (~$265/mo base), consuming nearly all $300 trial credits in 1 month.',
    );
    optimizations.push(
      'Replace Cloud Composer with Cloud Scheduler + Cloud Run Jobs for lightweight cron/ELT pipelines.',
    );
  }

  // 6. Cloud Run: 2M requests Always Free; min-instances bills ~$18/mo per idle vCPU instance
  const extraRequestsM = Math.max(0, config.cloudRunRequestsMillions - 2);
  const cloudRunVarUsd = extraRequestsM * 0.4;
  const cloudRunMinInstances = Math.max(0, Math.floor(config.cloudRunMinInstances));
  const cloudRunIdleUsd = cloudRunMinInstances * 18;
  const cloudRunUsd = round2(cloudRunVarUsd + cloudRunIdleUsd);
  if (cloudRunMinInstances > 0) {
    warnings.push(
      `Cloud Run min-instances=${cloudRunMinInstances} disables scale-to-zero and adds $${cloudRunIdleUsd}/mo of always-on idle compute.`,
    );
    optimizations.push(
      'Set Cloud Run min-instances=0 for dev/sandbox workloads so idle containers cost $0.',
    );
  }

  // 7. GKE Autopilot vs Standard + GPU
  let gkeUsd = 0;
  if (config.gkeMode !== 'none' && config.gkeNodes > 0 && config.gkeHoursPerDay > 0) {
    const gkeHours = Math.min(24, Math.max(0, config.gkeHoursPerDay)) * daysPerMonth;
    const totalVcpu = Math.max(0, config.gkeNodes) * Math.max(1, config.gkeVcpuPerNode);
    const totalMemGb = Math.max(0, config.gkeNodes) * Math.max(1, config.gkeMemoryGbPerNode);
    const vcpuRate = config.gkeMode === 'autopilot' ? 0.0445 : 0.033;
    const memRate = config.gkeMode === 'autopilot' ? 0.0049 : 0.004;
    const gpuHourly =
      config.gkeGpuType === 'l4' ? 0.72 : config.gkeGpuType === 't4' ? 0.35 : 0;
    const gpuTotal = Math.max(0, config.gkeGpuCount) * gpuHourly;
    gkeUsd = round2(gkeHours * (totalVcpu * vcpuRate + totalMemGb * memRate + gpuTotal));

    if (config.gkeMode === 'autopilot' && config.gkeGpuCount > 0 && config.gkeHoursPerDay >= 12) {
      warnings.push(
        `GKE Autopilot with ${config.gkeGpuCount}x ${config.gkeGpuType.toUpperCase()} GPU(s) for ${config.gkeHoursPerDay}h/day burns $${gkeUsd}/mo quickly.`,
      );
      optimizations.push(
        'Use Spot VMs / GKE Standard scaled to 0 nodes outside demo windows, or test quantized GGUF models locally first.',
      );
    }
  }

  // 8. Vertex AI suite
  const vertexPipelinesUsd = round2(Math.max(0, config.vertexPipelinesRunsPerMonth) * 0.03);
  const vertexFeatureUsd = round2(
    config.vertexFeatureStoreGb > 0
      ? 95 + config.vertexFeatureStoreGb * 0.2
      : 0,
  );
  const endpointHours =
    Math.min(24, Math.max(0, config.vertexEndpointGpuHoursPerDay)) * daysPerMonth;
  const vertexEndpointsUsd = round2(endpointHours * 0.85);
  const vertexTrainingUsd = round2(Math.max(0, config.vertexTrainingGpuHoursPerMonth) * 0.85);
  const vertexGenAiUsd = round2(Math.max(0, config.vertexGenAiMillionTokens) * 0.35);

  if (config.vertexEndpointGpuHoursPerDay >= 16) {
    warnings.push(
      `24/7 idle Vertex AI L4 Endpoint (${config.vertexEndpointGpuHoursPerDay}h/day) burns ~$${vertexEndpointsUsd}/mo even with zero traffic.`,
    );
    optimizations.push(
      'Undeploy Vertex AI GPU endpoints after testing, or switch to Vertex Batch Prediction / serverless Gemini API.',
    );
  }

  if (config.vertexFeatureStoreGb > 0) {
    warnings.push(
      `Vertex AI Feature Store online serving node incurs ~$${vertexFeatureUsd}/mo fixed baseline cost.`,
    );
  }

  const rawCosts: Array<{ serviceId: GcpServiceId; monthlyUsd: number; note: string }> = [
    {
      serviceId: 'gcs',
      monthlyUsd: gcsUsd,
      note:
        config.gcsStorageGb <= 5
          ? `${config.gcsStorageGb} GB within 5 GB Always Free.`
          : `${billableGcsGb} GB billable above 5 GB free tier.`,
    },
    {
      serviceId: 'pubsub',
      monthlyUsd: pubsubUsd,
      note:
        config.pubsubMonthlyGb <= 10
          ? `${config.pubsubMonthlyGb} GB within 10 GB Always Free.`
          : `${billablePubsubGb} GB billable above 10 GB free tier.`,
    },
    {
      serviceId: 'dataflow',
      monthlyUsd: dataflowUsd,
      note: `${dataflowWorkers} worker(s) x ${config.dataflowStreamingHoursPerDay}h/day.`,
    },
    {
      serviceId: 'composer',
      monthlyUsd: composerUsd,
      note: config.composerEnabled
        ? 'Managed Airflow 24/7 GKE baseline.'
        : 'Disabled (using Cloud Scheduler / local Airflow).',
    },
    {
      serviceId: 'bigquery',
      monthlyUsd: bqUsd,
      note: config.bqPartitionedAndClustered
        ? `Partition pruning reduces ${rawScanTb} TB scan to ~${round2(effectiveScanTb)} TB.`
        : `Full unpartitioned ${rawScanTb} TB scan (1 TB/mo free).`,
    },
    {
      serviceId: 'cloudrun',
      monthlyUsd: cloudRunUsd,
      note:
        cloudRunMinInstances > 0
          ? `${cloudRunMinInstances} always-on min-instance(s) + ${config.cloudRunRequestsMillions}M reqs.`
          : `Scale-to-zero (${config.cloudRunRequestsMillions}M reqs, 2M free).`,
    },
    {
      serviceId: 'gke',
      monthlyUsd: gkeUsd,
      note:
        config.gkeMode === 'none'
          ? 'No GKE cluster provisioned.'
          : `${config.gkeMode} (${config.gkeNodes} nodes, ${config.gkeGpuCount} GPU, ${config.gkeHoursPerDay}h/day).`,
    },
    {
      serviceId: 'vertex-pipelines',
      monthlyUsd: vertexPipelinesUsd,
      note: `${config.vertexPipelinesRunsPerMonth} pipeline orchestration run(s)/mo.`,
    },
    {
      serviceId: 'vertex-feature-store',
      monthlyUsd: vertexFeatureUsd,
      note:
        config.vertexFeatureStoreGb > 0
          ? `Online serving node + ${config.vertexFeatureStoreGb} GB.`
          : 'Offline/disabled (zero idle node spend).',
    },
    {
      serviceId: 'vertex-endpoints',
      monthlyUsd: round2(vertexEndpointsUsd + vertexTrainingUsd),
      note: `${config.vertexEndpointGpuHoursPerDay}h/day endpoint + ${config.vertexTrainingGpuHoursPerMonth}h/mo training GPU.`,
    },
    {
      serviceId: 'vertex-genai',
      monthlyUsd: vertexGenAiUsd,
      note: `${config.vertexGenAiMillionTokens}M tokens/mo pay-per-use.`,
    },
  ];

  const totalMonthlyUsd = round2(
    rawCosts.reduce((sum, item) => sum + item.monthlyUsd, 0),
  );
  const dailyUsd = round2(totalMonthlyUsd / daysPerMonth);

  const creditRunwayMonths =
    totalMonthlyUsd <= 0 ? null : round2(creditBudgetUsd / totalMonthlyUsd);
  const creditRunwayDays =
    totalMonthlyUsd <= 0 ? null : Math.round((creditBudgetUsd / totalMonthlyUsd) * daysPerMonth);

  let riskLevel: GcpCostEstimate['riskLevel'] = 'safe';
  if (totalMonthlyUsd > 150) {
    riskLevel = 'burn-alert';
  } else if (totalMonthlyUsd > 25 || warnings.length > 0) {
    riskLevel = 'watch';
  }

  const breakdown: GcpCostBreakdownItem[] = rawCosts
    .map((item) => ({
      serviceId: item.serviceId,
      serviceName: SERVICE_NAMES[item.serviceId],
      monthlyUsd: item.monthlyUsd,
      sharePct:
        totalMonthlyUsd > 0 ? round2((item.monthlyUsd / totalMonthlyUsd) * 100) : 0,
      note: item.note,
    }))
    .sort((a, b) => b.monthlyUsd - a.monthlyUsd);

  if (optimizations.length === 0) {
    optimizations.push(
      'Configuration stays lean and respects GCP Always Free / scale-to-zero credit guardrails.',
    );
  }

  return {
    totalMonthlyUsd,
    dailyUsd,
    creditBudgetUsd,
    creditRunwayMonths,
    creditRunwayDays,
    riskLevel,
    breakdown,
    warnings,
    optimizations,
  };
}
