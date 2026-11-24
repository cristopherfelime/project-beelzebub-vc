import type { GcpBudgetMode } from '../types/sandbox';

export type { GcpBudgetMode };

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
  | 'vertex-genai'
  | 'artifact-registry'
  | 'cloud-lb'
  | 'vpc-nat'
  | 'cloud-sql';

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
  | 'gdp-10-live-lab'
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
  budgetMode?: GcpBudgetMode;
  gkeMonthlyHours?: number;
  artifactRegistryGb?: number;
  loadBalancerEnabled?: boolean;
  vpcConnectorOrNatEnabled?: boolean;
  cloudSqlHoursPerMonth?: number;
  nonUsGcsRegion?: boolean;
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
  budgetMode: GcpBudgetMode;
  safetyBufferUsd: number;
  withinSafetyBuffer: boolean;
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
      budgetMode: 'trial-300-onetime',
    },
  },
  {
    id: 'gdp-10-live-lab',
    title: 'GDP $10/mo Live Cloud Lab (us-central1)',
    subtitle: 'Always-Free GCS/BQ/PubSub/Cloud Run min=0 + 2M GenAI tokens + 2h ephemeral GKE burst.',
    config: {
      gcsStorageGb: 3,
      bqMonthlyScanTb: 0.5,
      bqPartitionedAndClustered: true,
      pubsubMonthlyGb: 4,
      dataflowStreamingHoursPerDay: 0,
      dataflowWorkers: 0,
      composerEnabled: false,
      cloudRunRequestsMillions: 0.8,
      cloudRunMinInstances: 0,
      gkeMode: 'autopilot',
      gkeNodes: 2,
      gkeVcpuPerNode: 2,
      gkeMemoryGbPerNode: 4,
      gkeHoursPerDay: 0,
      gkeMonthlyHours: 2,
      gkeGpuCount: 0,
      gkeGpuType: 'none',
      vertexEndpointGpuHoursPerDay: 0,
      vertexTrainingGpuHoursPerMonth: 0,
      vertexPipelinesRunsPerMonth: 2,
      vertexFeatureStoreGb: 0,
      vertexGenAiMillionTokens: 2,
      creditBudgetUsd: 10,
      budgetMode: 'gdp-10-monthly',
      artifactRegistryGb: 1.5,
      loadBalancerEnabled: false,
      vpcConnectorOrNatEnabled: false,
      cloudSqlHoursPerMonth: 0,
      nonUsGcsRegion: false,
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
      budgetMode: 'trial-300-onetime',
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
      budgetMode: 'trial-300-onetime',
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
      budgetMode: 'trial-300-onetime',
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
  'artifact-registry': 'Artifact Registry',
  'cloud-lb': 'Cloud Load Balancing',
  'vpc-nat': 'VPC Connector / Cloud NAT',
  'cloud-sql': 'Cloud SQL (Micro)',
};

/**
 * Estimates monthly GCP spend, credit runway, safety buffer, and emits concrete cost/architecture warnings.
 */
export function estimateGcpCost(config: GcpWorkloadConfig): GcpCostEstimate {
  const inferredMode: GcpBudgetMode =
    config.budgetMode ??
    (config.creditBudgetUsd !== undefined && config.creditBudgetUsd <= 25
      ? 'gdp-10-monthly'
      : 'trial-300-onetime');
  const creditBudgetUsd = Math.max(
    1,
    config.creditBudgetUsd ?? (inferredMode === 'gdp-10-monthly' ? 10 : 300),
  );
  const daysPerMonth = 30;
  const warnings: string[] = [];
  const optimizations: string[] = [];

  // 1. GCS: 5 GB Always Free in US regions (forfeited in non-US regions), then $0.02/GB-month
  const gcsFreeGb = config.nonUsGcsRegion ? 0 : 5;
  const billableGcsGb = Math.max(0, config.gcsStorageGb - gcsFreeGb);
  const gcsUsd = round2(billableGcsGb * 0.02);
  if (config.nonUsGcsRegion && config.gcsStorageGb > 0) {
    warnings.push(
      `Non-US GCS bucket forfeits the 5 GB US-region Always Free quota (billing all ${config.gcsStorageGb} GB at $0.02/GB-mo).`,
    );
    optimizations.push(
      'Place sandbox GCS buckets in us-central1, us-west1, or us-east1 to retain 5 GB Always Free storage.',
    );
  }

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
      'Cloud Composer runs a managed GKE Airflow control plane 24/7 (~$265/mo base), burning through free credits rapidly.',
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

  // 7. GKE Autopilot vs Standard + GPU (supports ephemeral gkeMonthlyHours override)
  let gkeUsd = 0;
  const gkeHours =
    config.gkeMonthlyHours !== undefined
      ? Math.max(0, Math.min(744, config.gkeMonthlyHours))
      : Math.min(24, Math.max(0, config.gkeHoursPerDay)) * daysPerMonth;
  if (config.gkeMode !== 'none' && config.gkeNodes > 0 && gkeHours > 0) {
    const totalVcpu = Math.max(0, config.gkeNodes) * Math.max(1, config.gkeVcpuPerNode);
    const totalMemGb = Math.max(0, config.gkeNodes) * Math.max(1, config.gkeMemoryGbPerNode);
    const vcpuRate = config.gkeMode === 'autopilot' ? 0.0445 : 0.033;
    const memRate = config.gkeMode === 'autopilot' ? 0.0049 : 0.004;
    const gpuHourly =
      config.gkeGpuType === 'l4' ? 0.72 : config.gkeGpuType === 't4' ? 0.35 : 0;
    const gpuTotal = Math.max(0, config.gkeGpuCount) * gpuHourly;
    gkeUsd = round2(gkeHours * (totalVcpu * vcpuRate + totalMemGb * memRate + gpuTotal));

    if (config.gkeMode === 'autopilot' && config.gkeGpuCount > 0 && gkeHours >= 360) {
      warnings.push(
        `GKE Autopilot with ${config.gkeGpuCount}x ${config.gkeGpuType.toUpperCase()} GPU(s) for ${Math.round(gkeHours)}h/mo burns $${gkeUsd}/mo quickly.`,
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

  // 9. Optional networking, registry & Cloud SQL micro add-ons
  const artifactRegistryGb = Math.max(0, config.artifactRegistryGb ?? 0);
  const billableArtifactGb = Math.max(0, artifactRegistryGb - 0.5);
  const artifactRegistryUsd = round2(billableArtifactGb * 0.1);

  const loadBalancerUsd = config.loadBalancerEnabled ? 18 : 0;
  if (config.loadBalancerEnabled) {
    warnings.push(
      'Global HTTP(S) Load Balancer forwarding rule incurs ~$18/mo fixed baseline even at zero traffic.',
    );
    optimizations.push(
      'Use Cloud Run managed *.run.app TLS endpoints instead of a dedicated Cloud Load Balancer in micro-budget labs.',
    );
  }

  const vpcNatUsd = config.vpcConnectorOrNatEnabled ? 15 : 0;
  if (config.vpcConnectorOrNatEnabled) {
    warnings.push(
      'Serverless VPC Access Connector / Cloud NAT gateway adds ~$15/mo of fixed idle hourly charges.',
    );
    optimizations.push(
      'Use Direct VPC Egress + Private Google Access instead of a Serverless VPC Connector or Cloud NAT.',
    );
  }

  const cloudSqlHours = Math.max(0, Math.min(744, config.cloudSqlHoursPerMonth ?? 0));
  const cloudSqlUsd = round2(cloudSqlHours * 0.025);
  if (cloudSqlHours >= 360) {
    warnings.push(
      `Always-on Cloud SQL db-f1-micro (${cloudSqlHours}h/mo) adds $${cloudSqlUsd}/mo fixed database runtime cost.`,
    );
    optimizations.push(
      'Stop Cloud SQL instances immediately after lab verification or run Postgres/pgvector locally in Docker.',
    );
  }

  const rawCosts: Array<{ serviceId: GcpServiceId; monthlyUsd: number; note: string }> = [
    {
      serviceId: 'gcs',
      monthlyUsd: gcsUsd,
      note: config.nonUsGcsRegion
        ? `${config.gcsStorageGb} GB in non-US region (forfeits 5 GB US Always Free).`
        : config.gcsStorageGb <= 5
          ? `${config.gcsStorageGb} GB within 5 GB US Always Free.`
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
        config.gkeMode === 'none' || gkeHours === 0 || config.gkeNodes === 0
          ? 'No active GKE compute provisioned.'
          : config.gkeMonthlyHours !== undefined
            ? `${config.gkeMode} (${config.gkeNodes} nodes, ${config.gkeGpuCount} GPU, ${gkeHours}h/mo burst).`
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

  if (artifactRegistryGb > 0) {
    rawCosts.push({
      serviceId: 'artifact-registry',
      monthlyUsd: artifactRegistryUsd,
      note:
        artifactRegistryGb <= 0.5
          ? `${artifactRegistryGb} GB within 0.5 GB free tier.`
          : `${round2(billableArtifactGb)} GB billable above 0.5 GB free tier ($0.10/GB).`,
    });
  }
  if (config.loadBalancerEnabled) {
    rawCosts.push({
      serviceId: 'cloud-lb',
      monthlyUsd: loadBalancerUsd,
      note: 'Global HTTP(S) Load Balancer forwarding rule ($18/mo fixed).',
    });
  }
  if (config.vpcConnectorOrNatEnabled) {
    rawCosts.push({
      serviceId: 'vpc-nat',
      monthlyUsd: vpcNatUsd,
      note: 'Serverless VPC Connector / Cloud NAT gateway ($15/mo fixed).',
    });
  }
  if (cloudSqlHours > 0) {
    rawCosts.push({
      serviceId: 'cloud-sql',
      monthlyUsd: cloudSqlUsd,
      note: `db-f1-micro running ${cloudSqlHours}h/mo (~$0.025/hr).`,
    });
  }

  const totalMonthlyUsd = round2(
    rawCosts.reduce((sum, item) => sum + item.monthlyUsd, 0),
  );
  const dailyUsd = round2(totalMonthlyUsd / daysPerMonth);
  const safetyBufferUsd = round2(creditBudgetUsd * 0.8);
  const withinSafetyBuffer = totalMonthlyUsd <= safetyBufferUsd;

  const creditRunwayMonths =
    totalMonthlyUsd <= 0 ? null : round2(creditBudgetUsd / totalMonthlyUsd);
  const creditRunwayDays =
    totalMonthlyUsd <= 0 ? null : Math.round((creditBudgetUsd / totalMonthlyUsd) * daysPerMonth);

  const isMicroMonthlyBudget =
    inferredMode === 'gdp-10-monthly' || creditBudgetUsd <= 25;
  const hasAlwaysOnTrap = Boolean(
    config.composerEnabled ||
      config.vertexEndpointGpuHoursPerDay > 0 ||
      config.vertexFeatureStoreGb > 0 ||
      cloudRunMinInstances > 0 ||
      config.loadBalancerEnabled ||
      config.vpcConnectorOrNatEnabled,
  );

  let riskLevel: GcpCostEstimate['riskLevel'] = 'safe';
  if (isMicroMonthlyBudget) {
    if (totalMonthlyUsd > 0.8 * creditBudgetUsd || hasAlwaysOnTrap) {
      riskLevel = 'burn-alert';
    } else if (totalMonthlyUsd > 0.5 * creditBudgetUsd) {
      riskLevel = 'watch';
    }
  } else if (totalMonthlyUsd > 150) {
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
      isMicroMonthlyBudget
        ? `Configuration stays lean within the $${safetyBufferUsd.toFixed(2)} safe ceiling (80% of $${creditBudgetUsd}/mo budget).`
        : 'Configuration stays lean and respects GCP Always Free / scale-to-zero credit guardrails.',
    );
  }

  return {
    totalMonthlyUsd,
    dailyUsd,
    creditBudgetUsd,
    budgetMode: inferredMode,
    safetyBufferUsd,
    withinSafetyBuffer,
    creditRunwayMonths,
    creditRunwayDays,
    riskLevel,
    breakdown,
    warnings,
    optimizations,
  };
}

// ============================================================================
// Cloud Networking (VPC CIDR, K8s NetworkPolicy, CoreDNS, PGA/PSC) & WIF OIDC
// ============================================================================

export type GoogleApiEgressMode =
  | 'private-google-access'
  | 'private-service-connect'
  | 'cloud-nat'
  | 'public-internet';

export type IamAuthMode = 'github-oidc-wif' | 'static-sa-json-key';

export interface CloudNetworkIamInput {
  vpcPrimaryCidr: string;
  gkePodCidr: string;
  gkeServiceCidr: string;
  k8sDefaultDenyEgress: boolean;
  allowCoreDnsUdp53: boolean;
  allowHttps443Egress: boolean;
  googleApiEgressMode: GoogleApiEgressMode;
  iamAuthMode: IamAuthMode;
  wifAttributeCondition: string;
  expectedRepo: string;
  expectedRef?: string;
  tokenRepo: string;
  tokenRef?: string;
  budgetMode?: GcpBudgetMode;
}

export interface NetworkIamHopResult {
  hopId: 'vpc-cidr' | 'k8s-dns-egress' | 'k8s-https-egress' | 'gcp-api-egress' | 'iam-oidc-wif';
  title: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface CloudNetworkIamTraceResult {
  overallAllowed: boolean;
  tokenAccepted: boolean;
  cidrConflict: boolean;
  dnsReachable: boolean;
  estimatedNetworkIdleUsd: number;
  hops: NetworkIamHopResult[];
  warnings: string[];
  remediations: string[];
}

interface ParsedCidr {
  raw: string;
  start: number;
  end: number;
  prefix: number;
  valid: boolean;
  hasHostBits: boolean;
}

function parseIpv4Cidr(cidr: string): ParsedCidr {
  const trimmed = cidr.trim();
  const match = trimmed.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/);
  if (!match) {
    return { raw: cidr, start: 0, end: 0, prefix: -1, valid: false, hasHostBits: false };
  }
  const octets = [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4])];
  const prefix = Number(match[5]);
  if (octets.some((o) => o < 0 || o > 255) || prefix < 0 || prefix > 32) {
    return { raw: cidr, start: 0, end: 0, prefix, valid: false, hasHostBits: false };
  }
  const ipInt =
    (((octets[0] << 24) >>> 0) +
      ((octets[1] << 16) >>> 0) +
      ((octets[2] << 8) >>> 0) +
      octets[3]) >>>
    0;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const networkStart = (ipInt & mask) >>> 0;
  const hostSpan = prefix === 32 ? 0 : (~mask >>> 0);
  const networkEnd = (networkStart + hostSpan) >>> 0;
  return {
    raw: trimmed,
    start: networkStart,
    end: networkEnd,
    prefix,
    valid: true,
    hasHostBits: ipInt !== networkStart,
  };
}

function cidrsOverlap(a: ParsedCidr, b: ParsedCidr): boolean {
  return a.start <= b.end && b.start <= a.end;
}

function evaluateWifCondition(
  condition: string,
  expectedRepo: string,
  tokenRepo: string,
  expectedRef: string | undefined,
  tokenRef: string | undefined,
): { passed: boolean; reason: string } {
  const normalized = condition.trim();
  if (!normalized) {
    return {
      passed: false,
      reason: 'Empty attribute_condition permits any public GitHub repository to impersonate your GCP service account.',
    };
  }

  if (/\|\||!|\.\s*matches\s*\(|\btrue\b/i.test(normalized)) {
    return {
      passed: false,
      reason:
        'Unsafe WIF CEL expression rejected: avoid logical OR (||), negation (!/!=), regex .matches(), or bare true literals; use strict && equality clauses.',
    };
  }

  const rawClauses = normalized.split('&&');
  const constraints = new Map<string, string>();
  const strictClauseRe = /^assertion\.([a-z_][a-z0-9_]*)\s*==\s*(['"])([^'"]+)\2$/;

  for (const rawClause of rawClauses) {
    let clause = rawClause.trim();
    if (!clause) {
      return {
        passed: false,
        reason: 'Malformed WIF attribute_condition with empty && clause.',
      };
    }
    if (clause.startsWith('(') && clause.endsWith(')')) {
      clause = clause.slice(1, -1).trim();
    }
    const match = clause.match(strictClauseRe);
    if (!match) {
      return {
        passed: false,
        reason:
          'attribute_condition clauses must use strict assertion.<claim> == "<literal>" equality combined with &&.',
      };
    }
    const field = match[1];
    const value = match[3];
    const existing = constraints.get(field);
    if (existing !== undefined && existing !== value) {
      return {
        passed: false,
        reason: `Contradictory WIF constraints for assertion.${field} ("${existing}" vs "${value}").`,
      };
    }
    constraints.set(field, value);
  }

  const conditionedRepo = constraints.get('repository');
  const conditionedOwner = constraints.get('repository_owner');

  if (!conditionedRepo) {
    if (conditionedOwner) {
      return {
        passed: false,
        reason: `Condition only checks repository_owner ("${conditionedOwner}") — pin full assertion.repository == "${expectedRepo}" to stop sibling-repo lateral movement.`,
      };
    }
    return {
      passed: false,
      reason: 'attribute_condition must explicitly constrain assertion.repository == "<org>/<repo>".',
    };
  }

  if (conditionedRepo !== expectedRepo) {
    return {
      passed: false,
      reason: `attribute_condition pins "${conditionedRepo}", which does not match expectedRepo "${expectedRepo}".`,
    };
  }

  if (tokenRepo !== conditionedRepo) {
    return {
      passed: false,
      reason: `STS rejected OIDC token: token repository "${tokenRepo}" != condition "${conditionedRepo}".`,
    };
  }

  const allowedRef = constraints.get('ref');
  if (allowedRef !== undefined) {
    if (!tokenRef || tokenRef !== allowedRef) {
      return {
        passed: false,
        reason: `STS rejected OIDC token: token ref "${tokenRef ?? 'unset'}" != required ref "${allowedRef}".`,
      };
    }
  } else if (expectedRef && tokenRef && tokenRef !== expectedRef) {
    return {
      passed: false,
      reason: `OIDC ref "${tokenRef}" does not match expected deploy branch "${expectedRef}" (add assertion.ref == "${expectedRef}").`,
    };
  }

  if (expectedRef && allowedRef !== undefined && allowedRef !== expectedRef) {
    return {
      passed: false,
      reason: `attribute_condition pins ref "${allowedRef}", which does not match expectedRef "${expectedRef}".`,
    };
  }

  return {
    passed: true,
    reason: `STS verified GitHub OIDC token for ${tokenRepo}${tokenRef ? ` (${tokenRef})` : ''} under WIF attribute_condition.`,
  };
}

export const CLOUD_NETWORK_IAM_PRESETS: Array<{
  id: string;
  title: string;
  input: CloudNetworkIamInput;
}> = [
  {
    id: 'secure-zero-idle-pga',
    title: 'Hardened VPC + CoreDNS + Private Google Access + Scoped WIF ($0/mo net)',
    input: {
      vpcPrimaryCidr: '10.10.0.0/20',
      gkePodCidr: '10.20.0.0/16',
      gkeServiceCidr: '10.30.0.0/20',
      k8sDefaultDenyEgress: true,
      allowCoreDnsUdp53: true,
      allowHttps443Egress: true,
      googleApiEgressMode: 'private-google-access',
      iamAuthMode: 'github-oidc-wif',
      wifAttributeCondition: "assertion.repository == 'acme/beelzebub-prod' && assertion.ref == 'refs/heads/main'",
      expectedRepo: 'acme/beelzebub-prod',
      expectedRef: 'refs/heads/main',
      tokenRepo: 'acme/beelzebub-prod',
      tokenRef: 'refs/heads/main',
      budgetMode: 'gdp-10-monthly',
    },
  },
  {
    id: 'broken-dns-and-overlap',
    title: 'Broken Default-Deny CoreDNS + Overlapping Pod CIDR + Cloud NAT Trap',
    input: {
      vpcPrimaryCidr: '10.10.0.0/16',
      gkePodCidr: '10.10.128.0/17',
      gkeServiceCidr: '10.30.0.0/20',
      k8sDefaultDenyEgress: true,
      allowCoreDnsUdp53: false,
      allowHttps443Egress: true,
      googleApiEgressMode: 'cloud-nat',
      iamAuthMode: 'static-sa-json-key',
      wifAttributeCondition: '',
      expectedRepo: 'acme/beelzebub-prod',
      expectedRef: 'refs/heads/main',
      tokenRepo: 'acme/beelzebub-prod',
      tokenRef: 'refs/heads/main',
      budgetMode: 'gdp-10-monthly',
    },
  },
];

/**
 * Simulates packet egress across VPC CIDR routing, K8s NetworkPolicy DNS/HTTPS rules,
 * Google API private connectivity, and GitHub Actions OIDC Workload Identity Federation.
 */
export function traceCloudNetworkAndIam(
  input: CloudNetworkIamInput,
): CloudNetworkIamTraceResult {
  const hops: NetworkIamHopResult[] = [];
  const warnings: string[] = [];
  const remediations: string[] = [];

  // Hop 1: VPC & GKE secondary CIDR non-overlap
  const vpc = parseIpv4Cidr(input.vpcPrimaryCidr);
  const pods = parseIpv4Cidr(input.gkePodCidr);
  const svcs = parseIpv4Cidr(input.gkeServiceCidr);
  let cidrConflict = false;

  if (!vpc.valid || !pods.valid || !svcs.valid) {
    cidrConflict = true;
    hops.push({
      hopId: 'vpc-cidr',
      title: '1. VPC & GKE Secondary CIDR Ranges',
      status: 'fail',
      detail: 'Invalid IPv4 CIDR syntax detected; verify X.X.X.X/prefix formatting.',
    });
    remediations.push('Use valid non-overlapping RFC1918 CIDRs (e.g. 10.10.0.0/20, 10.20.0.0/16, 10.30.0.0/20).');
  } else {
    const overlaps: string[] = [];
    if (cidrsOverlap(vpc, pods)) overlaps.push(`VPC (${vpc.raw}) overlaps Pod (${pods.raw})`);
    if (cidrsOverlap(vpc, svcs)) overlaps.push(`VPC (${vpc.raw}) overlaps Service (${svcs.raw})`);
    if (cidrsOverlap(pods, svcs)) overlaps.push(`Pod (${pods.raw}) overlaps Service (${svcs.raw})`);

    if (overlaps.length > 0) {
      cidrConflict = true;
      hops.push({
        hopId: 'vpc-cidr',
        title: '1. VPC & GKE Secondary CIDR Ranges',
        status: 'fail',
        detail: `CIDR collision: ${overlaps.join('; ')}. VPC-native Alias IPs fail provisioning or drop pod traffic.`,
      });
      remediations.push('Separate primary subnet, pod secondary range, and service secondary range into disjoint RFC1918 blocks.');
    } else if (vpc.hasHostBits || pods.hasHostBits || svcs.hasHostBits) {
      hops.push({
        hopId: 'vpc-cidr',
        title: '1. VPC & GKE Secondary CIDR Ranges',
        status: 'warn',
        detail: 'CIDR ranges are disjoint, though at least one range has non-zero host bits.',
      });
      warnings.push('Normalize CIDR base addresses so host bits equal 0.');
    } else {
      hops.push({
        hopId: 'vpc-cidr',
        title: '1. VPC & GKE Secondary CIDR Ranges',
        status: 'pass',
        detail: `Disjoint VPC-native Alias IP blocks verified (${vpc.raw}, pods ${pods.raw}, svc ${svcs.raw}).`,
      });
    }
  }

  // Hop 2: K8s NetworkPolicy -> kube-dns / CoreDNS UDP+TCP 53
  const dnsReachable = !input.k8sDefaultDenyEgress || input.allowCoreDnsUdp53;
  if (!dnsReachable) {
    hops.push({
      hopId: 'k8s-dns-egress',
      title: '2. K8s NetworkPolicy -> CoreDNS (UDP/TCP 53)',
      status: 'fail',
      detail: 'Default-deny egress blocks kube-dns port 53; pods fail all DNS lookups (Temporary failure in name resolution).',
    });
    remediations.push('Add a NetworkPolicy egress rule targeting kube-system/k8s-app=kube-dns on UDP 53 and TCP 53.');
  } else {
    hops.push({
      hopId: 'k8s-dns-egress',
      title: '2. K8s NetworkPolicy -> CoreDNS (UDP/TCP 53)',
      status: 'pass',
      detail: input.k8sDefaultDenyEgress
        ? 'Default-deny active with explicit UDP/TCP 53 egress allow to kube-dns.'
        : 'CoreDNS egress permitted (consider adding explicit default-deny + port 53 rule for zero-trust).',
    });
    if (!input.k8sDefaultDenyEgress) {
      warnings.push('Open pod egress permits lateral or exfiltration calls; adopt default-deny + explicit 53/443 allowlists.');
    }
  }

  // Hop 3: K8s NetworkPolicy -> HTTPS 443 egress
  const httpsReachable = !input.k8sDefaultDenyEgress || input.allowHttps443Egress;
  if (!httpsReachable) {
    hops.push({
      hopId: 'k8s-https-egress',
      title: '3. Pod Egress -> HTTPS 443 (Google APIs / TLS)',
      status: 'fail',
      detail: 'Default-deny egress blocks TCP 443; BigQuery, GCS, and Vertex AI gRPC/REST calls time out.',
    });
    remediations.push('Permit TCP 443 egress to Google API / Private Google Access VIPs (199.36.153.8/30).');
  } else {
    hops.push({
      hopId: 'k8s-https-egress',
      title: '3. Pod Egress -> HTTPS 443 (Google APIs / TLS)',
      status: 'pass',
      detail: 'Outbound TLS TCP 443 allowed for Vertex AI, GCS, and BigQuery endpoints.',
    });
  }

  // Hop 4: VPC Egress to Google APIs & FinOps idle cost
  let estimatedNetworkIdleUsd = 0;
  let apiHopStatus: NetworkIamHopResult['status'] = 'pass';
  let apiHopDetail = '';
  switch (input.googleApiEgressMode) {
    case 'private-google-access':
      estimatedNetworkIdleUsd = 0;
      apiHopStatus = 'pass';
      apiHopDetail = 'Private Google Access reaches restricted.googleapis.com / private VIPs with $0/mo gateway charge.';
      break;
    case 'private-service-connect':
      estimatedNetworkIdleUsd = 7;
      apiHopStatus = input.budgetMode === 'gdp-10-monthly' ? 'warn' : 'pass';
      apiHopDetail = 'Private Service Connect endpoint keeps traffic on Google backbone (~$7/mo forwarding rule).';
      if (input.budgetMode === 'gdp-10-monthly') {
        warnings.push('PSC endpoint (~$7/mo) leaves thin headroom under a $10/mo GDP budget; Private Google Access is $0/mo.');
      }
      break;
    case 'cloud-nat':
      estimatedNetworkIdleUsd = 15;
      apiHopStatus = input.budgetMode === 'gdp-10-monthly' ? 'fail' : 'warn';
      apiHopDetail = 'Cloud NAT adds ~$15/mo fixed idle gateway charge plus per-GB NAT processing.';
      warnings.push('Cloud NAT burns ~$15/mo fixed; unnecessary for reaching Google APIs when Private Google Access is enabled.');
      remediations.push('Switch from Cloud NAT to Private Google Access ($0/mo) for internal-IP workloads calling GCP APIs.');
      break;
    case 'public-internet':
      estimatedNetworkIdleUsd = 0;
      apiHopStatus = 'warn';
      apiHopDetail = 'Public internet egress requires external IPs on nodes and lacks VPC Service Controls perimeter.';
      warnings.push('Enable Private Google Access so private GKE/Cloud Run nodes reach GCP APIs without public IPs.');
      break;
  }
  hops.push({
    hopId: 'gcp-api-egress',
    title: '4. Google API Path & Network Idle Cost',
    status: apiHopStatus,
    detail: apiHopDetail,
  });

  // Hop 5: IAM / GitHub Actions OIDC Workload Identity Federation
  let tokenAccepted = false;
  if (input.iamAuthMode === 'static-sa-json-key') {
    tokenAccepted = false;
    hops.push({
      hopId: 'iam-oidc-wif',
      title: '5. CI/CD Auth -> Workload Identity Federation (OIDC)',
      status: 'fail',
      detail: 'Long-lived static Service Account JSON key violates keyless IAM policy (high leak & rotation risk).',
    });
    remediations.push('Delete static JSON keys and bind google-github-actions/auth to a WIF Provider with assertion.repository pinned.');
  } else {
    const wifEval = evaluateWifCondition(
      input.wifAttributeCondition,
      input.expectedRepo,
      input.tokenRepo,
      input.expectedRef,
      input.tokenRef,
    );
    tokenAccepted = wifEval.passed;
    hops.push({
      hopId: 'iam-oidc-wif',
      title: '5. CI/CD Auth -> Workload Identity Federation (OIDC)',
      status: wifEval.passed ? 'pass' : 'fail',
      detail: wifEval.reason,
    });
    if (!wifEval.passed) {
      remediations.push(`Set attribute_condition = "assertion.repository == '${input.expectedRepo}'${input.expectedRef ? ` && assertion.ref == '${input.expectedRef}'` : ''}".`);
    }
  }

  const overallAllowed =
    !cidrConflict &&
    dnsReachable &&
    httpsReachable &&
    tokenAccepted &&
    apiHopStatus !== 'fail';

  return {
    overallAllowed,
    tokenAccepted,
    cidrConflict,
    dnsReachable,
    estimatedNetworkIdleUsd,
    hops,
    warnings,
    remediations,
  };
}

export interface MultiCloudComparisonRow {
  domain: string;
  gcpService: string;
  awsService: string;
  azureService: string;
  gcpUsd: number;
  awsUsd: number;
  azureUsd: number;
  note: string;
}

export interface MultiCloudComparisonResult {
  gcpTotalUsd: number;
  awsTotalUsd: number;
  azureTotalUsd: number;
  cheapestProvider: 'GCP' | 'AWS' | 'Azure';
  rows: MultiCloudComparisonRow[];
  takeaways: string[];
}

/**
 * Crosswalks a GCP workload configuration into equivalent AWS and Azure services and monthly spend.
 */
export function compareMultiCloudWorkload(
  config: GcpWorkloadConfig,
): MultiCloudComparisonResult {
  const gcp = estimateGcpCost(config);
  const gcpById = new Map(gcp.breakdown.map((b) => [b.serviceId, b.monthlyUsd]));
  const daysPerMonth = 30;

  // Object Storage: S3 $0.023/GB (no Always Free), Azure Blob Hot $0.0184/GB
  const gcsUsd = gcpById.get('gcs') ?? 0;
  const s3Usd = round2(Math.max(0, config.gcsStorageGb) * 0.023);
  const blobUsd = round2(Math.max(0, config.gcsStorageGb) * 0.0184);

  // Warehouse: BQ 1TB free ($6.25/TB) vs Athena ($5/TB, no 1TB free) vs Synapse Serverless ($5/TB)
  const bqUsd = gcpById.get('bigquery') ?? 0;
  const effectiveTb = config.bqPartitionedAndClustered
    ? Math.max(0, config.bqMonthlyScanTb) * 0.25
    : Math.max(0, config.bqMonthlyScanTb);
  const athenaUsd = round2(effectiveTb * 5);
  const synapseUsd = round2(effectiveTb * 5);

  // Messaging: Pub/Sub 10GB free ($40/TB) vs SQS/SNS (~$0.035/GB) vs Service Bus (~$0.045/GB)
  const pubsubUsd = gcpById.get('pubsub') ?? 0;
  const sqsUsd = round2(Math.max(0, config.pubsubMonthlyGb) * 0.035);
  const serviceBusUsd = round2(Math.max(0, config.pubsubMonthlyGb) * 0.045);

  // Streaming & Orchestration: Dataflow vs Managed Flink vs Stream Analytics; Composer vs MWAA vs ADF
  const dataflowUsd = gcpById.get('dataflow') ?? 0;
  const flinkAwsUsd = round2(dataflowUsd * 1.15);
  const asaAzureUsd = round2(dataflowUsd * 1.1);
  const composerUsd = gcpById.get('composer') ?? 0;
  const mwaaUsd = config.composerEnabled ? 350 : 0;
  const adfUsd = config.composerEnabled ? 180 : 0;

  // Serverless Containers: Cloud Run (2M free) vs AWS App Runner/Fargate vs Azure Container Apps
  const cloudRunUsd = gcpById.get('cloudrun') ?? 0;
  const fargateUsd = round2(
    Math.max(0, config.cloudRunRequestsMillions) * 0.45 +
      Math.max(0, Math.floor(config.cloudRunMinInstances)) * 21,
  );
  const containerAppsUsd = round2(
    Math.max(0, config.cloudRunRequestsMillions - 2) * 0.4 +
      Math.max(0, Math.floor(config.cloudRunMinInstances)) * 17,
  );

  // Kubernetes: GKE (zonal control plane $0) vs EKS (+$73/mo control plane) vs AKS (free tier $0 control plane)
  const gkeUsd = gcpById.get('gke') ?? 0;
  const gkeHours =
    config.gkeMonthlyHours !== undefined
      ? Math.max(0, Math.min(744, config.gkeMonthlyHours))
      : Math.min(24, Math.max(0, config.gkeHoursPerDay)) * daysPerMonth;
  const gkeActive = config.gkeMode !== 'none' && config.gkeNodes > 0 && gkeHours > 0;
  const eksControlPlaneUsd = gkeActive ? round2((73 / 720) * Math.max(1, gkeHours)) : 0;
  const eksUsd = round2(gkeUsd * 1.05 + eksControlPlaneUsd);
  const aksUsd = round2(gkeUsd * 1.02);

  // Vertex AI vs AWS SageMaker/Bedrock vs Azure ML/Foundry
  const vertexMlUsd = round2(
    (gcpById.get('vertex-pipelines') ?? 0) +
      (gcpById.get('vertex-feature-store') ?? 0) +
      (gcpById.get('vertex-endpoints') ?? 0) +
      (gcpById.get('vertex-genai') ?? 0),
  );
  const sagemakerAwsUsd = round2(vertexMlUsd * 1.08);
  const azureMlUsd = round2(vertexMlUsd * 1.04);

  // Add-ons: Registry, LB, NAT, SQL
  const gcpAddonsUsd = round2(
    (gcpById.get('artifact-registry') ?? 0) +
      (gcpById.get('cloud-lb') ?? 0) +
      (gcpById.get('vpc-nat') ?? 0) +
      (gcpById.get('cloud-sql') ?? 0),
  );
  const cloudSqlHours = Math.max(0, Math.min(744, config.cloudSqlHoursPerMonth ?? 0));
  const awsAddonsUsd = round2(
    Math.max(0, config.artifactRegistryGb ?? 0) * 0.1 +
      (config.loadBalancerEnabled ? 18 : 0) +
      (config.vpcConnectorOrNatEnabled ? 32.4 : 0) +
      cloudSqlHours * 0.025,
  );
  const azureAddonsUsd = round2(
    Math.max(0, config.artifactRegistryGb ?? 0) * 0.167 +
      (config.loadBalancerEnabled ? 20 : 0) +
      (config.vpcConnectorOrNatEnabled ? 32.4 : 0) +
      cloudSqlHours * 0.024,
  );

  const rows: MultiCloudComparisonRow[] = [
    {
      domain: 'Object Lake',
      gcpService: 'Cloud Storage (5 GB US free)',
      awsService: 'Amazon S3 Standard',
      azureService: 'Azure Blob Storage',
      gcpUsd: gcsUsd,
      awsUsd: s3Usd,
      azureUsd: blobUsd,
      note: 'GCS US-region Always Free eliminates sub-5 GB micro-lab storage cost.',
    },
    {
      domain: 'Serverless Warehouse',
      gcpService: 'BigQuery (1 TB/mo free)',
      awsService: 'Amazon Athena',
      azureService: 'Synapse Serverless SQL',
      gcpUsd: bqUsd,
      awsUsd: athenaUsd,
      azureUsd: synapseUsd,
      note: 'BigQuery 1 TB monthly free tier zeroes out sub-1 TB partitioned analytics.',
    },
    {
      domain: 'Event Bus',
      gcpService: 'Cloud Pub/Sub (10 GB free)',
      awsService: 'SQS / SNS',
      azureService: 'Azure Service Bus',
      gcpUsd: pubsubUsd,
      awsUsd: sqsUsd,
      azureUsd: serviceBusUsd,
      note: 'Pub/Sub includes 10 GB/mo free; all three penalize poison-pill retry loops.',
    },
    {
      domain: 'Streaming & DAGs',
      gcpService: 'Dataflow / Composer',
      awsService: 'Managed Flink / MWAA',
      azureService: 'Stream Analytics / ADF',
      gcpUsd: round2(dataflowUsd + composerUsd),
      awsUsd: round2(flinkAwsUsd + mwaaUsd),
      azureUsd: round2(asaAzureUsd + adfUsd),
      note: 'Always-on managed Airflow (Composer / MWAA) dominates micro-budgets.',
    },
    {
      domain: 'Serverless Containers',
      gcpService: 'Cloud Run (2M reqs free)',
      awsService: 'App Runner / Fargate',
      azureService: 'Container Apps (2M free)',
      gcpUsd: cloudRunUsd,
      awsUsd: fargateUsd,
      azureUsd: containerAppsUsd,
      note: 'Scale-to-zero (min=0) keeps idle micro-services free on GCP & Azure.',
    },
    {
      domain: 'Managed Kubernetes',
      gcpService: 'GKE (Free 1 zonal CP)',
      awsService: 'EKS ($0.10/hr control plane)',
      azureService: 'AKS (Free tier CP)',
      gcpUsd: gkeUsd,
      awsUsd: eksUsd,
      azureUsd: aksUsd,
      note: 'EKS charges ~$73/mo pro-rated control plane even on idle micro-clusters.',
    },
    {
      domain: 'ML / GenAI Platform',
      gcpService: 'Vertex AI + Gemini API',
      awsService: 'SageMaker + Bedrock',
      azureService: 'Azure ML + AI Foundry',
      gcpUsd: vertexMlUsd,
      awsUsd: sagemakerAwsUsd,
      azureUsd: azureMlUsd,
      note: 'Token-metered LLM APIs have $0 idle cost vs 24/7 GPU inference endpoints.',
    },
    {
      domain: 'Registry, Net & SQL',
      gcpService: 'Artifact Reg / LB / PGA / SQL',
      awsService: 'ECR / ALB / NAT GW / RDS',
      azureService: 'ACR / AppGW / NAT / SQL',
      gcpUsd: gcpAddonsUsd,
      awsUsd: awsAddonsUsd,
      azureUsd: azureAddonsUsd,
      note: 'AWS/Azure NAT Gateways cost ~$32.40/mo; GCP Private Google Access is $0/mo.',
    },
  ];

  const gcpTotalUsd = round2(rows.reduce((sum, r) => sum + r.gcpUsd, 0));
  const awsTotalUsd = round2(rows.reduce((sum, r) => sum + r.awsUsd, 0));
  const azureTotalUsd = round2(rows.reduce((sum, r) => sum + r.azureUsd, 0));

  let cheapestProvider: MultiCloudComparisonResult['cheapestProvider'] = 'GCP';
  if (awsTotalUsd < gcpTotalUsd && awsTotalUsd <= azureTotalUsd) {
    cheapestProvider = 'AWS';
  } else if (azureTotalUsd < gcpTotalUsd && azureTotalUsd < awsTotalUsd) {
    cheapestProvider = 'Azure';
  }

  const takeaways: string[] = [
    `Estimated totals: GCP $${gcpTotalUsd.toFixed(2)}/mo vs AWS $${awsTotalUsd.toFixed(2)}/mo vs Azure $${azureTotalUsd.toFixed(2)}/mo (${cheapestProvider} lowest).`,
  ];
  if (config.vpcConnectorOrNatEnabled) {
    takeaways.push('NAT Gateways cost ~$15-$32/mo across clouds; Private Google Access / S3 Gateway Endpoints avoid NAT fees.');
  }
  if (gcpTotalUsd === 0 && (awsTotalUsd > 0 || azureTotalUsd > 0)) {
    takeaways.push('GCP Always Free quotas (5 GB US GCS, 1 TB BQ, 10 GB Pub/Sub, 2M Cloud Run reqs) keep micro-labs at $0/mo.');
  }

  return {
    gcpTotalUsd,
    awsTotalUsd,
    azureTotalUsd,
    cheapestProvider,
    rows,
    takeaways,
  };
}
