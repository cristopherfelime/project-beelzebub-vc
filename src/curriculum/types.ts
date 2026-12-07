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
  | 'gcp-privacy'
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

export type StructuralAccent = 'orange' | 'blue' | 'green' | 'purple' | 'red' | 'yellow';

export type StructuralStatus = 'nominal' | 'watch' | 'critical';

export interface ChapterIntuition {
  analogy: string;
  plainEnglish: string;
  keyTermIds: string[];
}

export interface MemoryBudgetSegment {
  id: string;
  label: string;
  value: number;
  accent?: StructuralAccent;
  detail?: string;
}

export interface MemoryBudgetPreset {
  id: string;
  label: string;
  totalCapacity: number;
  unit: string;
  softThreshold?: number;
  hardThreshold?: number;
  softLabel?: string;
  hardLabel?: string;
  status: StructuralStatus;
  statusLabel: string;
  caption: string;
  segments: MemoryBudgetSegment[];
}

export interface MemoryBudgetVisualSpec {
  kind: 'structural-diagram';
  variant: 'memory-budget';
  id: string;
  title: string;
  subtitle: string;
  presets: MemoryBudgetPreset[];
}

export interface RingQuorumNode {
  id: string;
  label: string;
  angleDeg: number;
  role?: 'primary' | 'replica' | 'added' | 'down' | 'quorum';
  accent?: StructuralAccent;
  detail?: string;
}

export interface RingQuorumPreset {
  id: string;
  label: string;
  mode: 'hash-ring' | 'quorum';
  status: StructuralStatus;
  statusLabel: string;
  caption: string;
  ringSummary?: string;
  replicationFactorN?: number;
  writeQuorumW?: number;
  readQuorumR?: number;
  movedFractionLabel?: string;
  nodes: RingQuorumNode[];
  highlightedArcStartDeg?: number;
  highlightedArcEndDeg?: number;
}

export interface RingQuorumVisualSpec {
  kind: 'structural-diagram';
  variant: 'ring-quorum';
  id: string;
  title: string;
  subtitle: string;
  presets: RingQuorumPreset[];
}

export interface TimelineLaneEvent {
  id: string;
  laneIndex: number;
  label: string;
  startPct: number;
  endPct: number;
  accent?: StructuralAccent;
  detail?: string;
}

export interface TimelineMarker {
  id: string;
  label: string;
  atPct: number;
  accent?: StructuralAccent;
}

export interface TimelineLanesPreset {
  id: string;
  label: string;
  xAxisLabel: string;
  status: StructuralStatus;
  statusLabel: string;
  caption: string;
  lanes: { id: string; label: string }[];
  events: TimelineLaneEvent[];
  markers?: TimelineMarker[];
}

export interface TimelineLanesVisualSpec {
  kind: 'structural-diagram';
  variant: 'timeline-lanes';
  id: string;
  title: string;
  subtitle: string;
  presets: TimelineLanesPreset[];
}

export interface ResponseCurvePoint {
  x: number;
  y: number;
  label?: string;
}

export interface ResponseCurvePreset {
  id: string;
  label: string;
  xLabel: string;
  yLabel: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  dangerStartX?: number;
  dangerLabel?: string;
  focusX: number;
  focusY: number;
  focusLabel: string;
  status: StructuralStatus;
  statusLabel: string;
  caption: string;
  points: ResponseCurvePoint[];
}

export interface ResponseCurveVisualSpec {
  kind: 'structural-diagram';
  variant: 'response-curve';
  id: string;
  title: string;
  subtitle: string;
  presets: ResponseCurvePreset[];
}

export interface MatrixGridCell {
  row: number;
  col: number;
  label?: string;
  valueLabel?: string;
  state: 'active' | 'pruned' | 'skew' | 'idle';
  accent?: StructuralAccent;
  detail?: string;
}

export interface MatrixGridPreset {
  id: string;
  label: string;
  rowLabels: string[];
  colLabels: string[];
  status: StructuralStatus;
  statusLabel: string;
  caption: string;
  cells: MatrixGridCell[];
}

export interface MatrixGridVisualSpec {
  kind: 'structural-diagram';
  variant: 'matrix-grid';
  id: string;
  title: string;
  subtitle: string;
  presets: MatrixGridPreset[];
}

export type StructuralDiagramVisualSpec =
  | MemoryBudgetVisualSpec
  | RingQuorumVisualSpec
  | TimelineLanesVisualSpec
  | ResponseCurveVisualSpec
  | MatrixGridVisualSpec;

export type VisualSpec =
  | AnimatedFlowVisualSpec
  | FormulaVisualSpec
  | EmbeddedSimVisualSpec
  | StructuralDiagramVisualSpec;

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
  intuition?: ChapterIntuition;
  step1AnchorVisualId?: string;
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
  relatedLabTab?: string;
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
