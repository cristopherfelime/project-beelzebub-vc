import type { EmbeddedSimId } from './types';
import type { DeTab } from '../labs/DataEngineeringLab';
import type { MlOpsTab } from '../labs/MlOpsGenAiLab';
import type { SystemsTab } from '../labs/RustGoLab';
import type { ScalaSparkTab } from '../labs/ScalaSparkLab';
import type { GitCloudTab } from '../labs/GitCloudLab';

type SimTarget =
  | { track: 'de'; tab: DeTab }
  | { track: 'mlops'; tab: MlOpsTab }
  | { track: 'rust-go'; tab: SystemsTab }
  | { track: 'scala-spark'; tab: ScalaSparkTab }
  | { track: 'git-cloud'; tab: GitCloudTab };

export const simTargets = {
  'git-dag': { track: 'git-cloud', tab: 'git' },
  'gcp-blueprint': { track: 'git-cloud', tab: 'gcp' },
  'gcp-net-iam': { track: 'git-cloud', tab: 'net-iam' },
  'gcp-privacy': { track: 'git-cloud', tab: 'privacy' },
  'de-kafka': { track: 'de', tab: 'kafka' },
  'de-dns': { track: 'de', tab: 'dns' },
  'de-airflow-flink': { track: 'de', tab: 'airflow-flink' },
  'de-lakehouse': { track: 'de', tab: 'lakehouse' },
  'mlops-vram': { track: 'mlops', tab: 'vram' },
  'mlops-rag': { track: 'mlops', tab: 'rag' },
  'mlops-manglish': { track: 'mlops', tab: 'eval-pit' },
  'mlops-ab-cuped': { track: 'mlops', tab: 'ab-cuped' },
  'mlops-drift-slo': { track: 'mlops', tab: 'drift-slo' },
  'mlops-rag-eval': { track: 'mlops', tab: 'rag-eval' },
  'rust-ownership': { track: 'rust-go', tab: 'rust' },
  'go-concurrency': { track: 'rust-go', tab: 'go' },
  'spark-dag': { track: 'scala-spark', tab: 'spark' },
  'scala-types': { track: 'scala-spark', tab: 'scala' },
  'dist-systems': { track: 'scala-spark', tab: 'theory' },
} satisfies Record<EmbeddedSimId, SimTarget>;

// The two sandbox-only tabs are also valid destinations for practice links.
const tabLabels: Record<SimTarget['tab'], string> = {
  kafka: 'Kafka offsets',
  dns: 'Docker DNS',
  'airflow-flink': 'Airflow & Flink',
  lakehouse: 'Lakehouse',
  crucible: 'SQL & design',
  vram: 'VRAM budget',
  rag: 'Hybrid RAG',
  'eval-pit': 'Evaluation & point-in-time joins',
  'ab-cuped': 'A/B testing',
  'drift-slo': 'Drift & SLOs',
  'rag-eval': 'RAG evaluation',
  rust: 'Rust ownership',
  go: 'Go concurrency',
  memory: 'Language comparisons',
  spark: 'Spark stages',
  scala: 'Scala types',
  theory: 'Distributed systems',
  git: 'Git history',
  gcp: 'Cloud budget',
  'net-iam': 'Networking & IAM',
  privacy: 'Data privacy',
};

export function practiceLabel(tab?: string) {
  return tab && Object.prototype.hasOwnProperty.call(tabLabels, tab)
    ? tabLabels[tab as SimTarget['tab']]
    : undefined;
}
