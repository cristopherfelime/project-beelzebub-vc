import type { ChapterDefinition, ChapterQuizQuestion } from '../curriculum/types';
import type {
  ChaosDrill,
  ChaosDrillOption,
  Flashcard,
  InterviewAttemptRecord,
  InterviewAttemptSectionSummary,
  RoleTrackId,
  SprintOutcome,
  SqlAttemptOutcomeSummary,
  TrackId,
} from '../types/sandbox';
import { deterministicShuffleOptions } from './assessmentEngine';
import {
  evaluateDesignDefense,
  type DesignPushbackScenario,
  type SqlCrucibleChallenge,
  type SqlExecutionReceipt,
} from './sqlCrucibleEngine';

export interface RoleTrackMeta {
  id: RoleTrackId;
  title: string;
  subtitle: string;
  summary: string;
  coreChapterIds: string[];
  coreCapstones: string[];
  /** Optional systems-practice capstones: encouraged, never required for the role's exit evidence. */
  electiveCapstones?: string[];
  keyIncidents: string[];
}

export const ROLE_TRACKS: Record<RoleTrackId, RoleTrackMeta> = {
  'full-staff': {
    id: 'full-staff',
    title: 'Full Staff Track (All 8 Acts)',
    subtitle: 'Complete end-to-end DE, Systems, MLOps, GenAI & Principal Architecture path.',
    summary:
      'Covers every core and advanced unit from Linux/Python/SQL foundations through Distributed Streaming, Rust/Go, Production ML, Kubernetes/IaC, Hybrid RAG, and Staff System Design.',
    coreChapterIds: [
      'ch-0-1', 'ch-0-2', 'ch-0-3', 'ch-0-4', 'ch-0-5', 'ch-0-6',
      'ch-1-1', 'ch-1-2', 'ch-1-3', 'ch-1-4', 'ch-1-5', 'ch-1-6', 'ch-1-7', 'ch-1-8', 'ch-1-9',
      'ch-2-1', 'ch-2-2', 'ch-2-3', 'ch-2-4', 'ch-2-5', 'ch-2-6', 'ch-2-7',
      'ch-3-1', 'ch-3-2', 'ch-3-3', 'ch-3-4', 'ch-3-5',
      'ch-4-1', 'ch-4-2', 'ch-4-3', 'ch-4-4', 'ch-4-5', 'ch-4-6', 'ch-4-7',
      'ch-5-1', 'ch-5-2', 'ch-5-3', 'ch-5-4', 'ch-5-5', 'ch-5-6', 'ch-5-7',
      'ch-6-1', 'ch-6-2', 'ch-6-3', 'ch-6-4', 'ch-6-5', 'ch-6-6',
      'ch-7-1', 'ch-7-2', 'ch-7-3', 'ch-7-4', 'ch-7-5', 'ch-7-6', 'ch-7-7',
    ],
    coreCapstones: [
      'cap-00', 'cap-01', 'cap-02', 'cap-03', 'cap-04', 'cap-05', 'cap-06', 'cap-07',
    ],
    keyIncidents: [
      'inc-01-oom-exit137',
      'inc-02-sql-seqscan-scd2',
      'inc-03-kafka-poison-dlq',
      'inc-04-pit-leakage-ttl',
      'inc-05-rag-injection-mrl',
      'inc-06-k8s-rolling-502',
      'inc-07-iac-wif-drift',
      'inc-08-airflow-backfill-idempotency',
      'inc-09-db-deadlock-migration-lock',
      'inc-10-docker-dns-split-listener',
      'inc-11-privacy-pii-erasure-leak',
      'inc-12-revenue-reconciliation',
    ],
  },
  'data-engineer': {
    id: 'data-engineer',
    title: 'Senior / Staff Data Engineer',
    subtitle: 'SQL internals, Lakehouse/dbt/CDC, Streaming Kafka/Flink/Spark & Sharding.',
    summary:
      'Focuses on relational query plans, columnar Parquet/DuckDB/Polars execution, dimensional SCD2/dbt contracts, Debezium CDC, Kafka/Flink watermarks, Spark skew, and database sharding.',
    coreChapterIds: [
      'ch-0-1', 'ch-0-2', 'ch-0-3', 'ch-0-4', 'ch-0-5', 'ch-0-6',
      'ch-1-1', 'ch-1-2', 'ch-1-3', 'ch-1-4', 'ch-1-5', 'ch-1-6', 'ch-1-7', 'ch-1-8', 'ch-1-9',
      'ch-2-1', 'ch-2-2', 'ch-2-3', 'ch-2-4', 'ch-2-5', 'ch-2-6', 'ch-2-7',
      'ch-4-1', 'ch-4-4', 'ch-4-5', 'ch-4-6',
      // cap-07 deployment tier: containers, serving, Kubernetes, release ops, IaC/WIF.
      'ch-5-1', 'ch-5-2', 'ch-5-3', 'ch-5-5', 'ch-5-6', 'ch-5-7',
      'ch-6-3', 'ch-6-4',
      'ch-7-1', 'ch-7-2', 'ch-7-3', 'ch-7-4', 'ch-7-5', 'ch-7-6', 'ch-7-7',
    ],
    coreCapstones: ['cap-00', 'cap-01', 'cap-02', 'cap-07'],
    keyIncidents: [
      'inc-01-oom-exit137',
      'inc-02-sql-seqscan-scd2',
      'inc-03-kafka-poison-dlq',
      'inc-08-airflow-backfill-idempotency',
      'inc-09-db-deadlock-migration-lock',
      'inc-10-docker-dns-split-listener',
      'inc-11-privacy-pii-erasure-leak',
      'inc-12-revenue-reconciliation',
    ],
  },
  mlops: {
    id: 'mlops',
    title: 'Production MLOps & Platform Engineer',
    subtitle: 'Leakage-free PIT Feature Stores, Calibration, Online A/B, Drift/SLO & K8s Serving.',
    summary:
      'Targets temporal splits, deterministic GBDTs, cost-weighted PR-AUC/calibration, Feast ASOF joins, MLflow/Vertex Pipelines, CUPED A/B testing, PSI/KS drift, and zero-502 Kubernetes serving.',
    coreChapterIds: [
      'ch-0-1', 'ch-0-2', 'ch-0-3', 'ch-0-4', 'ch-0-5', 'ch-0-6',
      // ch-1-2 (SCD2/medallion) is required by cap-01; ch-6-4 (structured outputs/guardrails) by cap-07.
      'ch-1-1', 'ch-1-2', 'ch-1-3', 'ch-1-4', 'ch-1-8', 'ch-1-9',
      'ch-2-7',
      'ch-4-1', 'ch-4-2', 'ch-4-3', 'ch-4-4', 'ch-4-5', 'ch-4-6', 'ch-4-7',
      'ch-5-1', 'ch-5-2', 'ch-5-3', 'ch-5-4', 'ch-5-5', 'ch-5-6', 'ch-5-7',
      'ch-6-1', 'ch-6-2', 'ch-6-3', 'ch-6-4', 'ch-6-5', 'ch-6-6',
      'ch-7-1', 'ch-7-2', 'ch-7-3', 'ch-7-4', 'ch-7-5', 'ch-7-6', 'ch-7-7',
    ],
    coreCapstones: ['cap-01', 'cap-04', 'cap-05', 'cap-07'],
    keyIncidents: [
      'inc-01-oom-exit137',
      'inc-04-pit-leakage-ttl',
      'inc-06-k8s-rolling-502',
      'inc-11-privacy-pii-erasure-leak',
    ],
  },
  'applied-genai': {
    id: 'applied-genai',
    title: 'Applied GenAI & Search Architect',
    subtitle: 'KV-Cache Math, QLoRA GPU Budgets, Hybrid RRF RAG, Guardrails & Golden Evals.',
    summary:
      'Focuses on Transformer inference internals, GQA/quantization math, BM25 + dense RRF + MRL pgvector/Qdrant, structured outputs/MCP tool boundaries, OWASP LLM security, and CI eval gates.',
    coreChapterIds: [
      'ch-0-1', 'ch-0-2', 'ch-0-3', 'ch-0-4', 'ch-0-5', 'ch-0-6',
      // cap-01 data path: storage, SCD2/medallion, DuckDB/Polars, orchestration.
      'ch-1-1', 'ch-1-2', 'ch-1-3', 'ch-1-4', 'ch-1-9',
      'ch-2-7',
      // cap-07 PIT-feature tier (ch-4-4 needs ch-4-1) plus existing GenAI-relevant ML units.
      'ch-4-1', 'ch-4-3', 'ch-4-4', 'ch-4-7',
      // cap-05/cap-07 container, serving, Kubernetes, CI/CD and IaC/WIF path.
      'ch-5-1', 'ch-5-2', 'ch-5-3', 'ch-5-4', 'ch-5-5', 'ch-5-6',
      'ch-6-1', 'ch-6-2', 'ch-6-3', 'ch-6-4', 'ch-6-5', 'ch-6-6',
      'ch-7-1', 'ch-7-2', 'ch-7-3', 'ch-7-4', 'ch-7-5', 'ch-7-6', 'ch-7-7',
    ],
    // cap-03 (Go/Rust) has no GenAI-path Act 3 preparation; it is elective systems practice.
    coreCapstones: ['cap-01', 'cap-05', 'cap-06', 'cap-07'],
    electiveCapstones: ['cap-03'],
    keyIncidents: [
      'inc-05-rag-injection-mrl',
      'inc-06-k8s-rolling-502',
      'inc-11-privacy-pii-erasure-leak',
    ],
  },
  'platform-sre': {
    id: 'platform-sre',
    title: 'Platform / SRE & Systems Architect',
    subtitle: 'Linux cgroups, Go/Rust Concurrency, K8s Probes, Terraform/WIF & Multi-Region DR.',
    summary:
      'Builds mastery in Linux diagnostics, HTTP/JWT auth, Raft consensus, Go/Rust systems concurrency, Kubernetes QoS/HPA/graceful drains, OTel burn rates, Terraform/OIDC WIF, FinOps, and Staff RFCs.',
    coreChapterIds: [
      'ch-0-1', 'ch-0-2', 'ch-0-3', 'ch-0-4', 'ch-0-5', 'ch-0-6',
      // ch-1-1/ch-1-3 + ch-4-1/ch-4-4 + ch-6-3/ch-6-4 cover the cap-07 lakehouse, PIT-feature and RAG/serving tiers;
      // ch-2-3 covers the cap-02 event-time windowing requirement.
      'ch-1-1', 'ch-1-3', 'ch-1-6', 'ch-1-9',
      'ch-2-1', 'ch-2-2', 'ch-2-3', 'ch-2-6', 'ch-2-7',
      'ch-3-1', 'ch-3-2', 'ch-3-3', 'ch-3-4', 'ch-3-5',
      'ch-4-1', 'ch-4-4',
      'ch-5-1', 'ch-5-2', 'ch-5-3', 'ch-5-4', 'ch-5-5', 'ch-5-6', 'ch-5-7',
      'ch-6-3', 'ch-6-4',
      'ch-7-1', 'ch-7-2', 'ch-7-3', 'ch-7-4', 'ch-7-5', 'ch-7-6', 'ch-7-7',
    ],
    coreCapstones: ['cap-02', 'cap-03', 'cap-05', 'cap-07'],
    keyIncidents: [
      'inc-01-oom-exit137',
      'inc-03-kafka-poison-dlq',
      'inc-06-k8s-rolling-502',
      'inc-07-iac-wif-drift',
      'inc-09-db-deadlock-migration-lock',
      'inc-10-docker-dns-split-listener',
      'inc-11-privacy-pii-erasure-leak',
    ],
  },
};

export const ROLE_TRACK_LIST: RoleTrackMeta[] = Object.values(ROLE_TRACKS);

/**
 * Filters a Role Track's chapter list against currently loaded curriculum chapters
 * so forward-referenced chapters (e.g. ch-1-8, ch-4-7, ch-5-7, ch-7-6) degrade gracefully.
 */
export function resolveRoleTrackChapters(
  trackId: RoleTrackId,
  loadedChapters: readonly ChapterDefinition[],
): ChapterDefinition[] {
  const track = ROLE_TRACKS[trackId] ?? ROLE_TRACKS['full-staff'];
  const byId = new Map(loadedChapters.map((ch) => [ch.id, ch]));
  const result: ChapterDefinition[] = [];
  for (const chId of track.coreChapterIds) {
    const found = byId.get(chId);
    if (found) {
      result.push(found);
    }
  }
  return result;
}

// ============================================================================
// Prerequisite Graph (single source of truth for role-path ordering & audits)
// ============================================================================

/**
 * Chapter-level prerequisite. `required` chapters must all precede the chapter;
 * `alternatives` lists interchangeable prerequisite sets of which at least one
 * must be fully satisfied (e.g. Scala/JVM foundations OR single-node pipelines).
 * Prerequisites only shape the RECOMMENDED order and role audits; browsing every
 * chapter in any order stays fully unrestricted in the UI.
 */
export interface ChapterPrerequisite {
  required: string[];
  alternatives?: string[][];
}

export interface CapstoneAlternativeTrack {
  id: string;
  label: string;
  chapterIds: string[];
}

/**
 * Capstone-level prerequisite. `requiredChapters` must all be in a role's core
 * chapters; if `alternativeTracks` is present, at least one track's chapters must
 * also be fully covered (e.g. Go OR Rust for cap-03).
 */
export interface CapstonePrerequisite {
  requiredChapters: string[];
  alternativeTracks?: CapstoneAlternativeTrack[];
}

export const CHAPTER_PREREQUISITES: Record<string, ChapterPrerequisite> = {
  // Act 0
  'ch-0-1': { required: [] },
  'ch-0-2': { required: [] },
  'ch-0-3': { required: [] },
  'ch-0-4': { required: [] },
  'ch-0-5': { required: ['ch-0-4'] },
  'ch-0-6': { required: ['ch-0-1', 'ch-0-2'] },
  // Act 1
  'ch-1-1': { required: ['ch-0-3'] },
  'ch-1-2': { required: ['ch-1-1'] },
  'ch-1-3': { required: ['ch-0-2', 'ch-1-1'] },
  'ch-1-4': { required: ['ch-1-3'] },
  'ch-1-5': { required: ['ch-1-1'] },
  'ch-1-6': { required: ['ch-0-3'] },
  'ch-1-7': { required: ['ch-1-2', 'ch-1-3'] },
  'ch-1-8': { required: ['ch-1-2'] },
  'ch-1-9': { required: [] },
  // Act 2
  'ch-2-1': { required: ['ch-0-1'] },
  'ch-2-2': { required: ['ch-2-1'] },
  'ch-2-3': { required: ['ch-2-2'] },
  'ch-2-4': { required: [] },
  'ch-2-5': { required: [], alternatives: [['ch-2-4'], ['ch-1-3']] },
  'ch-2-6': { required: ['ch-0-3'] },
  'ch-2-7': { required: ['ch-0-4', 'ch-0-5'] },
  // Act 3
  'ch-3-1': { required: [] },
  'ch-3-2': { required: ['ch-3-1'] },
  'ch-3-3': { required: ['ch-3-2'] },
  'ch-3-4': { required: ['ch-3-1'] },
  'ch-3-5': { required: ['ch-3-4'] },
  // Act 4
  'ch-4-1': { required: ['ch-0-3'] },
  'ch-4-2': { required: ['ch-4-1'] },
  'ch-4-3': { required: ['ch-4-1'] },
  'ch-4-4': { required: ['ch-4-1', 'ch-1-3'] },
  'ch-4-5': { required: ['ch-4-1'] },
  'ch-4-6': { required: ['ch-4-1'] },
  'ch-4-7': { required: ['ch-0-2'] },
  // Act 5
  'ch-5-1': { required: ['ch-0-1'] },
  'ch-5-2': { required: ['ch-5-1'] },
  'ch-5-3': { required: ['ch-5-1'] },
  'ch-5-4': { required: ['ch-5-2'] },
  'ch-5-5': { required: ['ch-2-7'] },
  'ch-5-6': { required: ['ch-5-1'] },
  'ch-5-7': { required: ['ch-0-1'] },
  // Act 6
  'ch-6-1': { required: [] },
  'ch-6-2': { required: ['ch-6-1'] },
  'ch-6-3': { required: ['ch-0-3'] },
  'ch-6-4': { required: ['ch-0-2'] },
  'ch-6-5': { required: ['ch-6-3'] },
  'ch-6-6': { required: ['ch-6-4'] },
  // Act 7
  'ch-7-1': { required: [] },
  'ch-7-2': { required: ['ch-7-1'] },
  'ch-7-3': { required: ['ch-0-1'] },
  'ch-7-4': { required: ['ch-7-1'] },
  'ch-7-5': { required: ['ch-7-1'] },
  'ch-7-6': { required: [] },
  'ch-7-7': { required: ['ch-7-3'] },
};

export const CAPSTONE_PREREQUISITES: Record<string, CapstonePrerequisite> = {
  'cap-00': { requiredChapters: ['ch-0-2', 'ch-0-3', 'ch-0-4', 'ch-0-5'] },
  'cap-01': {
    requiredChapters: ['ch-0-2', 'ch-0-3', 'ch-1-1', 'ch-1-2', 'ch-1-3', 'ch-1-4'],
  },
  'cap-02': {
    requiredChapters: ['ch-0-2', 'ch-2-1', 'ch-2-2', 'ch-2-3', 'ch-2-6', 'ch-2-7'],
  },
  'cap-03': {
    requiredChapters: ['ch-3-1'],
    alternativeTracks: [
      { id: 'go', label: 'Track A (Go)', chapterIds: ['ch-3-2', 'ch-3-3'] },
      { id: 'rust', label: 'Track B (Rust)', chapterIds: ['ch-3-4', 'ch-3-5'] },
    ],
  },
  'cap-04': {
    requiredChapters: ['ch-0-3', 'ch-1-3', 'ch-4-1', 'ch-4-2', 'ch-4-3', 'ch-4-4', 'ch-4-5'],
  },
  'cap-05': {
    requiredChapters: ['ch-0-1', 'ch-2-7', 'ch-5-1', 'ch-5-2', 'ch-5-3', 'ch-5-4', 'ch-5-5'],
  },
  'cap-06': {
    requiredChapters: ['ch-0-2', 'ch-6-1', 'ch-6-3', 'ch-6-4', 'ch-6-5', 'ch-6-6'],
  },
  'cap-07': {
    requiredChapters: [
      'ch-0-2', 'ch-1-1', 'ch-1-3', 'ch-2-7', 'ch-4-4',
      'ch-5-1', 'ch-5-2', 'ch-5-3', 'ch-5-5', 'ch-5-6',
      'ch-6-3', 'ch-6-4',
      'ch-7-1', 'ch-7-2', 'ch-7-3', 'ch-7-4',
    ],
  },
};

export interface RoleCapstoneGap {
  roleId: RoleTrackId;
  capstoneId: string;
  missingChapters: string[];
}

export interface PrerequisiteGraphReport {
  valid: boolean;
  cycles: string[][];
  missingIds: string[];
  roleGaps: RoleCapstoneGap[];
}

/**
 * Returns the chapters a role is still missing for one capstone. For capstones with
 * alternative tracks, the cheapest track (fewest missing chapters) is reported when
 * no track is fully covered. Unknown capstones report themselves as the gap.
 */
function computeCapstoneGap(
  coreChapterIds: readonly string[],
  capstoneId: string,
): string[] {
  const spec = CAPSTONE_PREREQUISITES[capstoneId];
  if (!spec) {
    return [capstoneId];
  }
  const owned = new Set(coreChapterIds);
  const missing = spec.requiredChapters.filter((id) => !owned.has(id));
  if (spec.alternativeTracks && spec.alternativeTracks.length > 0) {
    let best: string[] | null = null;
    for (const track of spec.alternativeTracks) {
      const trackMissing = track.chapterIds.filter((id) => !owned.has(id));
      if (best === null || trackMissing.length < best.length) {
        best = trackMissing;
      }
    }
    missing.push(...(best ?? []));
  }
  return missing;
}

/**
 * DFS cycle finder over an adjacency map (node -> prerequisites).
 * Pure and exported so the detector itself can be exercised with synthetic graphs.
 */
export function detectPrerequisiteCycles(
  graph: Readonly<Record<string, readonly string[]>>,
): string[][] {
  const cycles: string[][] = [];
  const state = new Map<string, 1 | 2>();
  const stack: string[] = [];

  const visit = (node: string): void => {
    state.set(node, 1);
    stack.push(node);
    for (const next of graph[node] ?? []) {
      const seen = state.get(next);
      if (seen === 1) {
        const start = stack.indexOf(next);
        cycles.push([...stack.slice(start), next]);
      } else if (seen === undefined) {
        visit(next);
      }
    }
    stack.pop();
    state.set(node, 2);
  };

  for (const node of Object.keys(graph)) {
    if (state.get(node) === undefined) {
      visit(node);
    }
  }
  return cycles;
}

function flattenChapterPrerequisites(spec: ChapterPrerequisite): string[] {
  return [...spec.required, ...(spec.alternatives ?? []).flat()];
}

/**
 * Audits the single prerequisite map plus every role plan: cycles, unknown chapter /
 * capstone ids (relative to `allChapterIds`), and role capstones whose required
 * preparation is not reachable from the role's core chapters.
 */
export function validatePrerequisiteGraph(
  allChapterIds: readonly string[],
): PrerequisiteGraphReport {
  const known = new Set(allChapterIds);
  const missing = new Set<string>();
  const noteChapter = (id: string): void => {
    if (!known.has(id)) {
      missing.add(id);
    }
  };

  const adjacency: Record<string, string[]> = {};
  for (const [chapterId, spec] of Object.entries(CHAPTER_PREREQUISITES)) {
    noteChapter(chapterId);
    const deps = flattenChapterPrerequisites(spec);
    deps.forEach(noteChapter);
    adjacency[chapterId] = deps;
  }
  for (const spec of Object.values(CAPSTONE_PREREQUISITES)) {
    spec.requiredChapters.forEach(noteChapter);
    for (const track of spec.alternativeTracks ?? []) {
      track.chapterIds.forEach(noteChapter);
    }
  }

  const roleGaps: RoleCapstoneGap[] = [];
  for (const role of Object.values(ROLE_TRACKS)) {
    role.coreChapterIds.forEach(noteChapter);
    for (const capstoneId of [...role.coreCapstones, ...(role.electiveCapstones ?? [])]) {
      if (!CAPSTONE_PREREQUISITES[capstoneId]) {
        missing.add(capstoneId);
      }
    }
    for (const capstoneId of role.coreCapstones) {
      const gap = computeCapstoneGap(role.coreChapterIds, capstoneId);
      if (gap.length > 0) {
        roleGaps.push({ roleId: role.id, capstoneId, missingChapters: gap });
      }
    }
  }

  const cycles = detectPrerequisiteCycles(adjacency);
  const missingIds = [...missing].sort();
  return {
    valid: cycles.length === 0 && missingIds.length === 0 && roleGaps.length === 0,
    cycles,
    missingIds,
    roleGaps,
  };
}

/**
 * Orders a role's loaded chapters so every in-scope prerequisite precedes its
 * dependents (stable Kahn topological sort keyed on the role's curriculum order).
 * Prerequisites outside the loaded/role subset are ignored, alternatives constrain
 * order only when one alternative set is fully in scope, and any residual cycle
 * falls back to the original order so the list is never truncated.
 */
export function generateRecommendedRoleOrder(
  trackId: RoleTrackId,
  allChapters: readonly ChapterDefinition[],
): ChapterDefinition[] {
  const scoped = resolveRoleTrackChapters(trackId, allChapters);
  const inScope = new Set(scoped.map((ch) => ch.id));
  const position = new Map(scoped.map((ch, idx) => [ch.id, idx]));
  const incoming = new Map<string, Set<string>>();
  const outgoing = new Map<string, string[]>();

  for (const ch of scoped) {
    const spec = CHAPTER_PREREQUISITES[ch.id];
    const deps = new Set<string>();
    if (spec) {
      for (const dep of spec.required) {
        if (inScope.has(dep) && dep !== ch.id) {
          deps.add(dep);
        }
      }
      const chosen = (spec.alternatives ?? []).find((set) => set.every((id) => inScope.has(id)));
      for (const dep of chosen ?? []) {
        if (dep !== ch.id) {
          deps.add(dep);
        }
      }
    }
    incoming.set(ch.id, deps);
    for (const dep of deps) {
      const list = outgoing.get(dep) ?? [];
      list.push(ch.id);
      outgoing.set(dep, list);
    }
  }

  const byId = new Map(scoped.map((ch) => [ch.id, ch]));
  const ordered: ChapterDefinition[] = [];
  const emitted = new Set<string>();
  const remaining = new Set(scoped.map((ch) => ch.id));
  while (remaining.size > 0) {
    let next: string | undefined;
    for (const id of remaining) {
      const deps = incoming.get(id);
      const ready = !deps || [...deps].every((dep) => emitted.has(dep));
      if (ready && (next === undefined || (position.get(id) ?? 0) < (position.get(next) ?? 0))) {
        next = id;
      }
    }
    if (next === undefined) {
      // Residual cycle: keep curriculum order for whatever is left.
      for (const id of [...remaining].sort((a, b) => (position.get(a) ?? 0) - (position.get(b) ?? 0))) {
        ordered.push(byId.get(id)!);
      }
      break;
    }
    remaining.delete(next);
    emitted.add(next);
    ordered.push(byId.get(next)!);
  }
  return ordered;
}

// ============================================================================
// Deterministic PRNG Helpers
// ============================================================================

function fnv1aHash32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function deterministicPick<T>(items: readonly T[], count: number, seedKey: string): T[] {
  const copy = [...items];
  const rng = createMulberry32(fnv1aHash32(seedKey));
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy.slice(0, Math.min(count, copy.length));
}

// ============================================================================
// Diagnostic Exam Builder & Scorer (<= 2 questions per Act, max 16 total)
// ============================================================================

export interface DiagnosticQuestionItem {
  examQuestionId: string;
  actId: string;
  chapterId: string;
  chapterNumber: string;
  chapterTitle: string;
  question: string;
  codeSnippet?: string;
  options: ChapterQuizQuestion['options'];
  correctOptionId: string;
}

export interface DiagnosticActScore {
  actId: string;
  correct: number;
  total: number;
  accuracyPct: number;
}

export interface DiagnosticScoreResult {
  takenAt: number;
  totalCorrect: number;
  totalQuestions: number;
  readinessScorePct: number;
  actScores: Record<string, { correct: number; total: number }>;
  actBreakdown: DiagnosticActScore[];
  recommendedChapters: string[];
  summary: string;
}

export function buildDiagnosticExam(
  chapters: readonly ChapterDefinition[],
  seed = 1,
): DiagnosticQuestionItem[] {
  const byAct = new Map<string, ChapterDefinition[]>();
  for (const ch of chapters) {
    if (!ch.quiz || ch.quiz.length === 0) {
      continue;
    }
    const list = byAct.get(ch.actId) ?? [];
    list.push(ch);
    byAct.set(ch.actId, list);
  }

  const sortedActIds = Array.from(byAct.keys()).sort();
  const exam: DiagnosticQuestionItem[] = [];

  for (const actId of sortedActIds) {
    const actChapters = byAct.get(actId) ?? [];
    if (actChapters.length === 0) continue;

    const pickedChapters = deterministicPick(
      actChapters,
      Math.min(2, actChapters.length),
      `diag-act:${actId}:${seed}`,
    );

    const candidates: Array<{ ch: ChapterDefinition; q: ChapterQuizQuestion }> = [];
    for (const ch of pickedChapters) {
      const pickedQ = deterministicPick(ch.quiz, 1, `diag-q:${ch.id}:${seed}`)[0];
      if (pickedQ) {
        candidates.push({ ch, q: pickedQ });
      }
    }

    // If an act has only 1 chapter, sample a 2nd distinct question from it
    if (candidates.length < 2 && actChapters[0].quiz.length >= 2) {
      const ch = actChapters[0];
      const twoQs = deterministicPick(ch.quiz, 2, `diag-q2:${ch.id}:${seed}`);
      candidates.length = 0;
      for (const q of twoQs) {
        candidates.push({ ch, q });
      }
    }

    for (const { ch, q } of candidates.slice(0, 2)) {
      exam.push({
        examQuestionId: `${ch.id}::${q.id}`,
        actId,
        chapterId: ch.id,
        chapterNumber: ch.number,
        chapterTitle: ch.title,
        question: q.question,
        codeSnippet: q.codeSnippet,
        options: deterministicShuffleOptions(`diag:${seed}:${ch.id}:${q.id}`, q.options),
        correctOptionId: q.correctOptionId,
      });
      if (exam.length >= 16) {
        return exam;
      }
    }
  }

  return exam;
}

export function scoreDiagnosticExam(
  questions: readonly DiagnosticQuestionItem[],
  selectedAnswers: Record<string, string>,
  allChapters: readonly ChapterDefinition[],
  takenAt = Date.now(),
): DiagnosticScoreResult {
  const actScores: Record<string, { correct: number; total: number }> = {};
  const missedChapters = new Set<string>();
  let totalCorrect = 0;

  for (const item of questions) {
    const bucket = actScores[item.actId] ?? { correct: 0, total: 0 };
    bucket.total += 1;
    const chosen = selectedAnswers[item.examQuestionId];
    if (chosen && chosen === item.correctOptionId) {
      bucket.correct += 1;
      totalCorrect += 1;
    } else {
      missedChapters.add(item.chapterId);
    }
    actScores[item.actId] = bucket;
  }

  const totalQuestions = questions.length;
  const readinessScorePct =
    totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;

  const actBreakdown: DiagnosticActScore[] = Object.entries(actScores)
    .map(([actId, rec]) => ({
      actId,
      correct: rec.correct,
      total: rec.total,
      accuracyPct: rec.total > 0 ? Math.round((rec.correct / rec.total) * 100) : 0,
    }))
    .sort((a, b) => a.accuracyPct - b.accuracyPct || a.actId.localeCompare(b.actId));

  // Prioritize missed chapters inside weak (<100%) Acts first, then up to 2 anchor chapters per weak Act
  const weakActIds = actBreakdown.filter((a) => a.accuracyPct < 100).map((a) => a.actId);
  const weakActSet = new Set(weakActIds);
  const recommendedChapters: string[] = [];
  const seen = new Set<string>();

  for (const actEntry of actBreakdown) {
    if (!weakActSet.has(actEntry.actId)) continue;
    for (const ch of allChapters) {
      if (ch.actId === actEntry.actId && missedChapters.has(ch.id) && !seen.has(ch.id)) {
        seen.add(ch.id);
        recommendedChapters.push(ch.id);
      }
    }
  }

  for (const actEntry of actBreakdown) {
    if (!weakActSet.has(actEntry.actId)) continue;
    let addedAnchors = 0;
    for (const ch of allChapters) {
      if (ch.actId === actEntry.actId && !seen.has(ch.id)) {
        seen.add(ch.id);
        recommendedChapters.push(ch.id);
        addedAnchors += 1;
        if (addedAnchors >= 2) {
          break;
        }
      }
    }
  }

  const summary =
    weakActIds.length === 0
      ? `Diagnostic complete: ${totalCorrect}/${totalQuestions} (${readinessScorePct}%). All sampled units passed cleanly.`
      : `Diagnostic complete: ${totalCorrect}/${totalQuestions} (${readinessScorePct}%). Focus first on ${weakActIds.slice(0, 3).join(', ')}.`;

  return {
    takenAt,
    totalCorrect,
    totalQuestions,
    readinessScorePct,
    actScores,
    actBreakdown,
    recommendedChapters,
    summary,
  };
}

// ============================================================================
// 30-Minute Mixed Interview Sprint Builder & Scorer (Execution-Backed Policy)
// ============================================================================

export const INTERVIEW_SPRINT_SCORING_VERSION = 'v2-exec-sql' as const;

export type SprintBundlePolicy = 'standard-30m' | 'short-test-bundle';

export interface InterviewSprintDrillItem {
  drill: ChaosDrill;
  shuffledOptions: ChaosDrillOption[];
}

export interface InterviewSprintBundle {
  seed: number;
  timeBudgetSec: number;
  drills: InterviewSprintDrillItem[];
  sqlChallenges: SqlCrucibleChallenge[];
  designScenario: DesignPushbackScenario | null;
  flashcards: Flashcard[];
}

export interface InterviewSprintSubmission {
  sprint: InterviewSprintBundle;
  attemptId?: string;
  expectedFixtureVersion?: string;
  bundlePolicy?: SprintBundlePolicy;
  drillAnswers: Record<string, string>;
  sqlAnswers: Record<string, string>;
  /**
   * Execution receipts produced by `gradeSqlSubmission`.
   * Matched strictly by challengeId, attemptId, exact submittedSql, and fixtureVersion.
   * Missing, stale, partial, duplicate, unknown, or infrastructure-failed receipts
   * never earn a SQL pass and mark the sprint attempt as `incomplete`.
   */
  sqlExecutionReceipts?: readonly SqlExecutionReceipt[];
  designAnswer: string | Record<number, string>;
  flashcardRecallCorrectIds: string[];
  durationSec: number;
  takenAt?: number;
}

export interface SprintRemediationAction {
  section: 'drills' | 'sql' | 'design' | 'recall' | 'runtime';
  code: string;
  title: string;
  action: string;
  targetTrack?: TrackId;
  targetTab?: string;
  drillId?: string;
}

export interface SprintPolicyEvaluationInput {
  rawScorePct: number;
  hasUnverifiedExecution: boolean;
  isEmptyOrMissingRequiredSection: boolean;
  drillsPassed: number;
  drillsTotal: number;
  sqlPassed: number;
  sqlTotal: number;
  designPassed: number;
  designTotal: number;
  cardsReviewed: number;
  cardsTotal: number;
  recallMinimum: number;
}

export interface SprintPolicyEvaluationResult {
  outcome: SprintOutcome;
  outcomeLabel: string;
  reasonCodes: string[];
}

export function formatSprintOutcomeLabel(outcome: SprintOutcome): string {
  switch (outcome) {
    case 'incomplete':
      return 'Incomplete (execution unverified)';
    case 'needs_practice':
      return 'Needs practice';
    case 'practice_target_met':
      return 'Practice target met';
  }
}

/**
 * Pure sprint scoring precedence policy evaluated BEFORE rounding `rawScorePct`.
 * 1. `incomplete` when required execution could not be verified.
 * 2. `needs_practice` if bundle is empty/missing required sections, rawScorePct < 80,
 *    either drill fails, either SQL task fails, design fails its 70%+substance bar,
 *    or fewer than the minimum recall cards were recalled (3 of 5 for standard sprints).
 * 3. `practice_target_met` otherwise (practice signal only; no graduation or hiring claim).
 */
export function evaluateSprintOutcomePolicy(
  input: SprintPolicyEvaluationInput,
): SprintPolicyEvaluationResult {
  const reasonCodes: string[] = [];

  if (input.hasUnverifiedExecution) {
    reasonCodes.push('sql_execution_unverified');
  }
  if (input.isEmptyOrMissingRequiredSection) {
    reasonCodes.push('required_section_missing');
  }
  if (input.drillsTotal > 0 && input.drillsPassed < input.drillsTotal) {
    reasonCodes.push('drill_minimum_not_met');
  }
  if (input.sqlTotal > 0 && input.sqlPassed < input.sqlTotal) {
    reasonCodes.push('sql_minimum_not_met');
  }
  if (input.designTotal > 0 && input.designPassed < input.designTotal) {
    reasonCodes.push('design_rubric_minimum_not_met');
  }
  if (input.cardsTotal > 0 && input.cardsReviewed < input.recallMinimum) {
    reasonCodes.push('recall_minimum_not_met');
  }
  if (!Number.isFinite(input.rawScorePct) || input.rawScorePct < 80) {
    reasonCodes.push('total_below_80_unrounded');
  }

  let outcome: SprintOutcome;
  if (input.hasUnverifiedExecution) {
    outcome = 'incomplete';
  } else if (reasonCodes.length > 0) {
    outcome = 'needs_practice';
  } else {
    outcome = 'practice_target_met';
  }

  return {
    outcome,
    outcomeLabel: formatSprintOutcomeLabel(outcome),
    reasonCodes,
  };
}

export interface InterviewSprintScoreResult extends InterviewAttemptRecord {
  scoringVersion: 'v2-exec-sql';
  rawScorePct: number;
  outcome: SprintOutcome;
  outcomeLabel: string;
  reasonCodes: string[];
  sectionSummary: InterviewAttemptSectionSummary;
  sectionBreakdown: {
    drills: { passed: number; total: number };
    sql: {
      passed: number;
      total: number;
      verified: number;
      outcomes: SqlAttemptOutcomeSummary[];
    };
    design: {
      passed: number;
      total: number;
      scorePct: number;
      rubricCoverageOnly: true;
    };
    flashcards: {
      passed: number;
      total: number;
      selfRated: true;
    };
  };
  remediationActions: SprintRemediationAction[];
  feedback: string[];
}

export function buildInterviewSprint(
  seed: number,
  drills: readonly ChaosDrill[],
  sqlChallenges: readonly SqlCrucibleChallenge[],
  designScenarios: readonly DesignPushbackScenario[],
  flashcards: readonly Flashcard[],
): InterviewSprintBundle {
  const pickedDrills = deterministicPick(drills, 2, `sprint-drills:${seed}`).map((drill) => ({
    drill,
    shuffledOptions: deterministicShuffleOptions(`sprint:${seed}:drill:${drill.id}`, drill.options),
  }));
  const pickedSql = deterministicPick(sqlChallenges, 2, `sprint-sql:${seed}`);
  const pickedDesign =
    deterministicPick(designScenarios, 1, `sprint-design:${seed}`)[0] ?? null;
  const pickedCards = deterministicPick(flashcards, 5, `sprint-cards:${seed}`);

  return {
    seed,
    timeBudgetSec: 1800,
    drills: pickedDrills,
    sqlChallenges: pickedSql,
    designScenario: pickedDesign,
    flashcards: pickedCards,
  };
}

export function scoreInterviewSprint(
  submission: InterviewSprintSubmission,
): InterviewSprintScoreResult {
  const { sprint } = submission;
  const bundlePolicy: SprintBundlePolicy = submission.bundlePolicy ?? 'standard-30m';
  const feedback: string[] = [];
  const detailReasonCodes: string[] = [];
  const remediationActions: SprintRemediationAction[] = [];

  // 1. Chaos Drills (25%)
  let drillsPassed = 0;
  for (const item of sprint.drills) {
    const chosen = submission.drillAnswers[item.drill.id];
    if (chosen && chosen === item.drill.correctOptionId) {
      drillsPassed += 1;
    } else {
      feedback.push(`Chaos Drill missed (${item.drill.id}): ${item.drill.rootCause}`);
      remediationActions.push({
        section: 'drills',
        code: `drill:${item.drill.id}`,
        title: `Retry Chaos Drill: ${item.drill.title}`,
        action: `Open Chaos Drills and diagnose ${item.drill.id} from the artifact log before looking at options.`,
        targetTrack: 'chaos',
        drillId: item.drill.id,
      });
    }
  }

  // 2. Executed SQL Crucible (35%) — matched strictly from execution receipts
  let sqlPassed = 0;
  let sqlVerified = 0;
  let hasUnverifiedSql = false;
  const sqlOutcomes: SqlAttemptOutcomeSummary[] = [];
  const receipts = submission.sqlExecutionReceipts ?? [];
  const sprintChallengeIds = new Set(sprint.sqlChallenges.map((c) => c.id));

  // Flag unknown receipts that do not belong to this sprint
  for (const receipt of receipts) {
    if (!sprintChallengeIds.has(receipt.challengeId)) {
      hasUnverifiedSql = true;
      detailReasonCodes.push('sql_unknown_receipt');
      feedback.push(
        `SQL grading integrity mismatch: unexpected receipt for "${receipt.challengeId}". Retry grading.`,
      );
      break;
    }
  }

  for (const challenge of sprint.sqlChallenges) {
    const submittedSql = submission.sqlAnswers[challenge.id] ?? '';
    const matching = receipts.filter((r) => r.challengeId === challenge.id);

    if (matching.length === 0) {
      hasUnverifiedSql = true;
      detailReasonCodes.push('sql_missing_receipt');
      sqlOutcomes.push({
        challengeId: challenge.id,
        outcome: 'runtime_unavailable',
        diagnosticCategory: 'runtime_unavailable',
      });
      feedback.push(
        `SQL execution missing (${challenge.id}): no SQLite execution receipt was recorded. Retry grading.`,
      );
      remediationActions.push({
        section: 'runtime',
        code: `sql-missing:${challenge.id}`,
        title: `Re-run SQL execution for ${challenge.title}`,
        action: 'Retry offline SQLite WASM grading on your frozen submission.',
      });
      continue;
    }

    if (matching.length > 1) {
      hasUnverifiedSql = true;
      detailReasonCodes.push('sql_duplicate_receipt');
      sqlOutcomes.push({
        challengeId: challenge.id,
        outcome: 'runtime_unavailable',
        diagnosticCategory: 'runtime_unavailable',
      });
      feedback.push(
        `SQL grading integrity mismatch (${challenge.id}): duplicate execution receipts received. Retry grading.`,
      );
      continue;
    }

    const receipt = matching[0];
    if (submission.attemptId && receipt.attemptId !== submission.attemptId) {
      hasUnverifiedSql = true;
      detailReasonCodes.push('sql_attempt_mismatch');
      sqlOutcomes.push({
        challengeId: challenge.id,
        outcome: 'runtime_unavailable',
        diagnosticCategory: 'runtime_unavailable',
      });
      feedback.push(
        `SQL execution stale (${challenge.id}): receipt belonged to a different attempt. Retry grading.`,
      );
      continue;
    }

    if (
      !receipt.fixtureVersion ||
      (submission.expectedFixtureVersion &&
        receipt.fixtureVersion !== submission.expectedFixtureVersion)
    ) {
      hasUnverifiedSql = true;
      detailReasonCodes.push('sql_fixture_version_mismatch');
      sqlOutcomes.push({
        challengeId: challenge.id,
        outcome: 'runtime_unavailable',
        diagnosticCategory: 'runtime_unavailable',
      });
      feedback.push(
        `SQL execution stale (${challenge.id}): fixture version mismatch (${receipt.fixtureVersion || 'none'}). Retry grading.`,
      );
      continue;
    }

    if (receipt.submittedSql !== submittedSql) {
      hasUnverifiedSql = true;
      detailReasonCodes.push('sql_stale_submission_mismatch');
      sqlOutcomes.push({
        challengeId: challenge.id,
        outcome: 'runtime_unavailable',
        diagnosticCategory: 'runtime_unavailable',
      });
      feedback.push(
        `SQL execution stale (${challenge.id}): editor draft changed after grading ran. Re-run execution grading.`,
      );
      continue;
    }

    if (receipt.outcome === 'runtime_unavailable' || receipt.outcome === 'timeout') {
      hasUnverifiedSql = true;
      detailReasonCodes.push(
        receipt.outcome === 'timeout' ? 'sql_execution_timeout' : 'sql_runtime_unavailable',
      );
      sqlOutcomes.push({
        challengeId: challenge.id,
        outcome: receipt.outcome,
        diagnosticCategory: receipt.diagnosticCategory,
      });
      feedback.push(`SQL execution incomplete (${challenge.id}): ${receipt.feedback}`);
      remediationActions.push({
        section: 'runtime',
        code: `sql-retry:${challenge.id}`,
        title: `Retry offline SQLite grading for ${challenge.title}`,
        action:
          receipt.outcome === 'timeout'
            ? 'Simplify any runaway join or recursive CTE, then re-run SQLite execution.'
            : 'Retry grading with the same frozen submission once the offline SQLite WASM runtime initializes.',
      });
      continue;
    }

    sqlVerified += 1;
    const receiptConsistentPass =
      receipt.outcome === 'correct' &&
      receipt.passed === true &&
      receipt.casesTotal > 0 &&
      receipt.casesPassed === receipt.casesTotal &&
      receipt.mandatoryConstraintsFailed.length === 0;

    sqlOutcomes.push({
      challengeId: challenge.id,
      outcome: receiptConsistentPass ? 'correct' : receipt.outcome === 'correct' ? 'incorrect' : receipt.outcome,
      diagnosticCategory: receipt.diagnosticCategory,
    });

    if (receiptConsistentPass) {
      sqlPassed += 1;
    } else {
      if (receipt.outcome === 'unsupported_dialect') {
        detailReasonCodes.push('sql_unsupported_dialect');
      } else if (receipt.outcome === 'invalid_query') {
        detailReasonCodes.push('sql_invalid_query');
      } else {
        detailReasonCodes.push('sql_execution_failed');
      }
      feedback.push(`SQL execution failed (${challenge.id}): ${receipt.feedback}`);
      remediationActions.push({
        section: 'sql',
        code: `sql:${challenge.id}`,
        title: `Practice SQL: ${challenge.title}`,
        action:
          receipt.outcome === 'unsupported_dialect'
            ? `Open Data Engineering -> SQL Crucible and rewrite ${challenge.id} in SQLite-compatible SQL so every fixture case executes.`
            : `Open Data Engineering -> SQL Crucible and fix ${challenge.id} (diagnostic: ${receipt.diagnosticCategory}).`,
        targetTrack: 'de',
        targetTab: 'crucible',
      });
    }
  }

  // 3. System Design Pushback (25% — heuristic rubric coverage only)
  let designPassed = 0;
  let designScorePct = 0;
  const designTotal = sprint.designScenario ? 1 : 0;
  if (sprint.designScenario) {
    const dRes = evaluateDesignDefense(sprint.designScenario.id, submission.designAnswer);
    designScorePct = dRes.scorePct;
    if (dRes.passed) {
      designPassed = 1;
    } else {
      feedback.push(
        `Design rubric coverage (${sprint.designScenario.id}): ${dRes.feedback} (Note: rubric coverage is a heuristic check and cannot certify design correctness.)`,
      );
      remediationActions.push({
        section: 'design',
        code: `design:${sprint.designScenario.id}`,
        title: `Revise Design Defense: ${sprint.designScenario.title}`,
        action:
          dRes.missingPrompts.length > 0
            ? `Open Data Engineering -> SQL & Design Crucible (Design tab) and address: ${dRes.missingPrompts[0]}`
            : 'Open Data Engineering -> SQL & Design Crucible (Design tab) and strengthen concrete mechanisms, invariants, and failure-mode trade-offs across every pushback question.',
        targetTrack: 'de',
        targetTab: 'crucible',
      });
    }
  }

  // 4. Self-Rated Active-Recall Flashcards (15%)
  const sprintCardIds = new Set(sprint.flashcards.map((c) => c.id));
  const recalledSet = new Set(
    submission.flashcardRecallCorrectIds.filter((id) => sprintCardIds.has(id)),
  );
  const cardsReviewed = recalledSet.size;
  const cardsTotal = sprint.flashcards.length;
  const recallMinimum = cardsTotal > 0 ? Math.min(3, cardsTotal) : 0;
  if (cardsTotal > 0 && cardsReviewed < recallMinimum) {
    feedback.push(
      `Self-rated recall below target (${cardsReviewed}/${cardsTotal}, minimum ${recallMinimum}/${cardsTotal}). Review missed cards in Spaced Repetition.`,
    );
    remediationActions.push({
      section: 'recall',
      code: 'recall:spaced-repetition',
      title: 'Review missed concepts in Flashcards',
      action: `Open Flashcards (Refresh Callback) and run active recall on the ${cardsTotal - cardsReviewed} missed concept(s).`,
      targetTrack: 'refresh',
    });
  }

  // Weighted composite score evaluated BEFORE rounding
  const hasAllStandardSections =
    sprint.drills.length > 0 &&
    sprint.sqlChallenges.length > 0 &&
    designTotal > 0 &&
    cardsTotal > 0;
  const hasAnySection =
    sprint.drills.length > 0 ||
    sprint.sqlChallenges.length > 0 ||
    designTotal > 0 ||
    cardsTotal > 0;

  let rawScorePct = 0;
  if (bundlePolicy === 'standard-30m') {
    // Keep full 100% denominator — never silently drop a required section
    const drillsRatio = sprint.drills.length > 0 ? drillsPassed / sprint.drills.length : 0;
    const sqlRatio = sprint.sqlChallenges.length > 0 ? sqlPassed / sprint.sqlChallenges.length : 0;
    const designRatio = designTotal > 0 ? designScorePct / 100 : 0;
    const recallRatio = cardsTotal > 0 ? cardsReviewed / cardsTotal : 0;
    rawScorePct =
      (drillsRatio * 0.25 + sqlRatio * 0.35 + designRatio * 0.25 + recallRatio * 0.15) * 100;
  } else {
    const presentSections: Array<{ weight: number; ratio: number }> = [];
    if (sprint.drills.length > 0) {
      presentSections.push({ weight: 0.25, ratio: drillsPassed / sprint.drills.length });
    }
    if (sprint.sqlChallenges.length > 0) {
      presentSections.push({ weight: 0.35, ratio: sqlPassed / sprint.sqlChallenges.length });
    }
    if (designTotal > 0) {
      presentSections.push({ weight: 0.25, ratio: designScorePct / 100 });
    }
    if (cardsTotal > 0) {
      presentSections.push({ weight: 0.15, ratio: cardsReviewed / cardsTotal });
    }
    const presentWeight = presentSections.reduce((acc, s) => acc + s.weight, 0);
    rawScorePct =
      presentWeight > 0
        ? (presentSections.reduce((acc, s) => acc + s.weight * s.ratio, 0) / presentWeight) * 100
        : 0;
  }

  const isEmptyOrMissingRequiredSection =
    bundlePolicy === 'standard-30m' ? !hasAllStandardSections : !hasAnySection;

  if (isEmptyOrMissingRequiredSection) {
    feedback.push('Sprint bundle is empty or missing required sections and cannot earn a pass.');
  }

  const policyResult = evaluateSprintOutcomePolicy({
    rawScorePct,
    hasUnverifiedExecution: hasUnverifiedSql,
    isEmptyOrMissingRequiredSection,
    drillsPassed,
    drillsTotal: sprint.drills.length,
    sqlPassed,
    sqlTotal: sprint.sqlChallenges.length,
    designPassed,
    designTotal,
    cardsReviewed,
    cardsTotal,
    recallMinimum,
  });

  const reasonCodes = Array.from(new Set([...policyResult.reasonCodes, ...detailReasonCodes]));
  const scorePct = Math.round(rawScorePct);

  if (feedback.length === 0 && policyResult.outcome === 'practice_target_met') {
    feedback.push(
      'Practice target met across chaos triage, executed SQLite queries, design rubric coverage, and self-rated recall. (Practice signal only — does not grant graduation or employment certification.)',
    );
  }

  const sectionSummary: InterviewAttemptSectionSummary = {
    drills: { passed: drillsPassed, total: sprint.drills.length },
    sql: {
      passed: sqlPassed,
      total: sprint.sqlChallenges.length,
      verified: sqlVerified,
      outcomes: sqlOutcomes,
    },
    design: {
      passed: designPassed,
      total: designTotal,
      scorePct: designScorePct,
      rubricCoverageOnly: true,
    },
    flashcards: {
      passed: cardsReviewed,
      total: cardsTotal,
      selfRated: true,
    },
  };

  return {
    takenAt: submission.takenAt ?? Date.now(),
    durationSec: Math.max(0, Math.round(submission.durationSec)),
    scorePct,
    rawScorePct: Math.round(rawScorePct * 100) / 100,
    drillsPassed,
    sqlPassed,
    designPassed,
    cardsReviewed,
    ...(submission.attemptId ? { attemptId: submission.attemptId } : {}),
    scoringVersion: INTERVIEW_SPRINT_SCORING_VERSION,
    ...(submission.expectedFixtureVersion
      ? { fixtureVersion: submission.expectedFixtureVersion }
      : {}),
    outcome: policyResult.outcome,
    outcomeLabel: policyResult.outcomeLabel,
    reasonCodes,
    sectionSummary,
    sectionBreakdown: sectionSummary,
    remediationActions,
    feedback,
  };
}

// ============================================================================
// Pure Async Sprint Attempt Coordinator (race-safe for UI & deferred-promise tests)
// ============================================================================

export type SprintAttemptPhase = 'editing' | 'grading' | 'graded' | 'incomplete';

export interface FrozenSprintInput {
  sprint: InterviewSprintBundle;
  fixtureVersion: string;
  drillAnswers: Record<string, string>;
  sqlAnswers: Record<string, string>;
  designAnswer: string | Record<number, string>;
  flashcardRecallCorrectIds: string[];
  durationSec: number;
}

export interface SprintAttemptCoordinator {
  getPhase(): SprintAttemptPhase;
  getFrozenInput(): FrozenSprintInput | null;
  submit(
    input: FrozenSprintInput,
    gradeSql: (sub: {
      attemptId: string;
      challengeId: string;
      sql: string;
      fixtureVersion: string;
    }) => Promise<SqlExecutionReceipt>,
    onRecorded: (result: InterviewSprintScoreResult, receipts: SqlExecutionReceipt[]) => void,
  ): Promise<InterviewSprintScoreResult | null>;
  retryIncomplete(
    gradeSql: (sub: {
      attemptId: string;
      challengeId: string;
      sql: string;
      fixtureVersion: string;
    }) => Promise<SqlExecutionReceipt>,
    onRecorded: (result: InterviewSprintScoreResult, receipts: SqlExecutionReceipt[]) => void,
  ): Promise<InterviewSprintScoreResult | null>;
  cancelOrReset(): void;
}

export function createSprintAttemptCoordinator(): SprintAttemptCoordinator {
  let phase: SprintAttemptPhase = 'editing';
  let activeToken = 0;
  let seq = 0;
  let frozen: FrozenSprintInput | null = null;
  let recordedForCurrentFrozen = false;

  const runGrading = async (
    target: FrozenSprintInput,
    gradeSql: (sub: {
      attemptId: string;
      challengeId: string;
      sql: string;
      fixtureVersion: string;
    }) => Promise<SqlExecutionReceipt>,
    onRecorded: (result: InterviewSprintScoreResult, receipts: SqlExecutionReceipt[]) => void,
  ): Promise<InterviewSprintScoreResult | null> => {
    const token = ++activeToken;
    const attemptId = `sprint-${target.sprint.seed}-attempt-${++seq}`;
    phase = 'grading';

    const receipts = await Promise.all(
      target.sprint.sqlChallenges.map((ch) =>
        gradeSql({
          attemptId,
          challengeId: ch.id,
          sql: target.sqlAnswers[ch.id] ?? '',
          fixtureVersion: target.fixtureVersion,
        }).catch(
          (err: unknown): SqlExecutionReceipt => ({
            attemptId,
            challengeId: ch.id,
            submittedSql: target.sqlAnswers[ch.id] ?? '',
            fixtureVersion: target.fixtureVersion,
            outcome: 'runtime_unavailable',
            passed: false,
            diagnosticCategory: 'runtime_unavailable',
            casesPassed: 0,
            casesTotal: 3,
            caseResults: [],
            mandatoryConstraintsFailed: [],
            unsupportedDialectSignals: [],
            feedback: 'SQLite grader failed unexpectedly. Retry grading.',
            error: err instanceof Error ? err.message : String(err),
            durationMs: 0,
          }),
        ),
      ),
    );

    if (token !== activeToken) {
      return null;
    }

    const result = scoreInterviewSprint({
      sprint: target.sprint,
      attemptId,
      expectedFixtureVersion: target.fixtureVersion,
      drillAnswers: target.drillAnswers,
      sqlAnswers: target.sqlAnswers,
      sqlExecutionReceipts: receipts,
      designAnswer: target.designAnswer,
      flashcardRecallCorrectIds: target.flashcardRecallCorrectIds,
      durationSec: target.durationSec,
    });

    if (result.outcome === 'incomplete') {
      phase = 'incomplete';
      return result;
    }

    phase = 'graded';
    if (!recordedForCurrentFrozen) {
      recordedForCurrentFrozen = true;
      onRecorded(result, receipts);
    }
    return result;
  };

  return {
    getPhase: () => phase,
    getFrozenInput: () => frozen,
    async submit(input, gradeSql, onRecorded) {
      if (phase !== 'editing') {
        return null;
      }
      frozen = {
        sprint: input.sprint,
        fixtureVersion: input.fixtureVersion,
        drillAnswers: { ...input.drillAnswers },
        sqlAnswers: { ...input.sqlAnswers },
        designAnswer:
          typeof input.designAnswer === 'string'
            ? input.designAnswer
            : { ...input.designAnswer },
        flashcardRecallCorrectIds: [...input.flashcardRecallCorrectIds],
        durationSec: input.durationSec,
      };
      recordedForCurrentFrozen = false;
      return runGrading(frozen, gradeSql, onRecorded);
    },
    async retryIncomplete(gradeSql, onRecorded) {
      if (phase !== 'incomplete' || !frozen) {
        return null;
      }
      return runGrading(frozen, gradeSql, onRecorded);
    },
    cancelOrReset() {
      activeToken += 1;
      phase = 'editing';
      frozen = null;
      recordedForCurrentFrozen = false;
    },
  };
}
