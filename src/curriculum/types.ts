import type { ChaosDrill, Flashcard, RoleTrackId, TrackId } from '../types/sandbox';

export type ProfessionTag =
  | 'foundations'
  | 'git'
  | 'de'
  | 'gcp'
  | 'k8s'
  | 'systems'
  | 'mlops'
  | 'genai';

export type FormulaId =
  | 'bigquery-scan-cost'
  | 'kv-cache-memory'
  | 'littles-law-queue'
  | 'pr-threshold-matrix'
  | 'spark-shuffle-skew'
  | 'rrf-hybrid-fusion'
  | 'storage-io-scan'
  | 'k8s-pod-sizing'
  | 'sharding-replication-sizing';

export type EmbeddedSimId =
  | 'git-dag'
  | 'gcp-blueprint'
  | 'gcp-net-iam'
  | 'de-kafka'
  | 'de-dns'
  | 'de-airflow-flink'
  | 'de-lakehouse'
  | 'mlops-vram'
  | 'mlops-rag'
  | 'mlops-manglish'
  | 'mlops-ab-cuped'
  | 'mlops-drift-slo'
  | 'mlops-rag-eval'
  | 'rust-ownership'
  | 'go-concurrency'
  | 'spark-dag'
  | 'scala-types'
  | 'dist-systems';

export interface FlowNode {
  id: string;
  label: string;
  sublabel: string;
  lane: 0 | 1 | 2;
  badge?: string;
  gcpService?: string;
  accent?: 'orange' | 'blue' | 'green' | 'purple' | 'red' | 'yellow';
  detail: string;
}

export interface FlowEdge {
  from: string;
  to: string;
  label?: string;
  animated?: boolean;
  dashed?: boolean;
}

export interface FlowStep {
  title: string;
  activeNodeIds: string[];
  activeEdgeIndices?: number[];
  caption: string;
}

export interface AnimatedFlowVisualSpec {
  kind: 'animated-flow';
  id: string;
  title: string;
  subtitle: string;
  nodes: FlowNode[];
  edges: FlowEdge[];
  steps: FlowStep[];
}

export interface FormulaVisualSpec {
  kind: 'formula-explorer';
  id: string;
  formulaId: FormulaId;
  title: string;
  subtitle: string;
}

export interface EmbeddedSimVisualSpec {
  kind: 'embedded-sim';
  id: string;
  simId: EmbeddedSimId;
  title: string;
  subtitle: string;
  targetTrack: TrackId;
}

export type VisualSpec =
  | AnimatedFlowVisualSpec
  | FormulaVisualSpec
  | EmbeddedSimVisualSpec;

export interface CodeComparison {
  title: string;
  language: string;
  badLabel: string;
  badCode: string;
  goodLabel: string;
  goodCode: string;
  explanation: string;
}

export interface InternalsCallout {
  title: string;
  summary: string;
  formula?: string;
  deepDive: string[];
}

export interface CloudCrosswalk {
  aws: string;
  azure: string;
  altDataStack?: string;
}

export interface GcpChapterNote {
  services: string[];
  pattern: string;
  creditGuardrail: string;
  cloudCrosswalk?: CloudCrosswalk;
}

export interface ChapterQuizQuestion {
  id: string;
  question: string;
  codeSnippet?: string;
  options: { id: string; label: string; explanation: string }[];
  correctOptionId: string;
}

export interface ChapterSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  takeaway?: string;
}

export interface ChapterDefinition {
  id: string;
  actId: string;
  number: string;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  professions: ProfessionTag[];
  painFirst: {
    headline: string;
    scenario: string;
    failureCost: string;
  };
  sections: ChapterSection[];
  visuals: VisualSpec[];
  codeComparisons: CodeComparison[];
  internalsCallouts: InternalsCallout[];
  gcpNotes?: GcpChapterNote;
  quiz: ChapterQuizQuestion[];
  unlocksFlashcardIds: string[];
  relatedDrillIds: string[];
  relatedExercisePath?: string;
  relatedIncidentPaths?: string[];
  relatedDsaKatas?: string[];
  roleCoreTracks?: Exclude<RoleTrackId, 'full-staff'>[];
  relatedLabTrack?: TrackId;
}

export interface CapstoneCloudLabMode {
  labId: string;
  labPath: string;
  title: string;
  estMonthlyUsd: string;
  deployCmd: string;
  auditCmd: string;
  teardownCmd: string;
  guardrails: string[];
}

export interface CapstoneRubricItem {
  id: string;
  label: string;
  maxScore: number;
  description: string;
}

export interface CapstoneDefinition {
  id: string;
  actId: string;
  title: string;
  mode: 'solo' | 'collab-1' | 'collab-2';
  difficulty: 'foundation' | 'intermediate' | 'advanced' | 'staff';
  estimatedHours: string;
  summary: string;
  passingScore?: number;
  verifierCmd?: string;
  asmodeusScaffoldCmd?: string;
  gcpOptionalExtension?: string;
  cloudLabMode?: CapstoneCloudLabMode;
  gitRequirements: string[];
  acceptanceCriteria: string[];
  rubric: CapstoneRubricItem[];
  localSimCommand?: string;
  githubModeSteps: string[];
  graderPrompt: string;
  teammatePrompt?: string;
  specPath: string;
}

export interface ActDefinition {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  accent: string;
  professions: ProfessionTag[];
  summary: string;
  prerequisites: string[];
  chapters: ChapterDefinition[];
  capstoneId: string;
}

export interface ExtraContentPack {
  flashcards: Flashcard[];
  drills: ChaosDrill[];
}
