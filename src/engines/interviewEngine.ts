import type { ChapterDefinition, ChapterQuizQuestion } from '../curriculum/types';
import type {
  ChaosDrill,
  ChaosDrillOption,
  Flashcard,
  InterviewAttemptRecord,
  RoleTrackId,
} from '../types/sandbox';
import { deterministicShuffleOptions } from './assessmentEngine';
import {
  evaluateDesignDefense,
  evaluateSqlAttempt,
  type DesignPushbackScenario,
  type SqlCrucibleChallenge,
} from './sqlCrucibleEngine';

export interface RoleTrackMeta {
  id: RoleTrackId;
  title: string;
  subtitle: string;
  summary: string;
  coreChapterIds: string[];
  coreCapstones: string[];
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
      'ch-5-5', 'ch-5-6', 'ch-5-7',
      'ch-6-3',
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
      'ch-1-1', 'ch-1-3', 'ch-1-4', 'ch-1-8', 'ch-1-9',
      'ch-2-7',
      'ch-4-1', 'ch-4-2', 'ch-4-3', 'ch-4-4', 'ch-4-5', 'ch-4-6', 'ch-4-7',
      'ch-5-1', 'ch-5-2', 'ch-5-3', 'ch-5-4', 'ch-5-5', 'ch-5-6', 'ch-5-7',
      'ch-6-1', 'ch-6-2', 'ch-6-3', 'ch-6-5', 'ch-6-6',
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
      'ch-1-9',
      'ch-2-7',
      'ch-4-3', 'ch-4-7',
      'ch-5-2', 'ch-5-5',
      'ch-6-1', 'ch-6-2', 'ch-6-3', 'ch-6-4', 'ch-6-5', 'ch-6-6',
      'ch-7-1', 'ch-7-2', 'ch-7-3', 'ch-7-4', 'ch-7-5', 'ch-7-6', 'ch-7-7',
    ],
    coreCapstones: ['cap-03', 'cap-05', 'cap-06', 'cap-07'],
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
      'ch-1-6', 'ch-1-9',
      'ch-2-1', 'ch-2-2', 'ch-2-6', 'ch-2-7',
      'ch-3-1', 'ch-3-2', 'ch-3-3', 'ch-3-4', 'ch-3-5',
      'ch-5-1', 'ch-5-2', 'ch-5-3', 'ch-5-4', 'ch-5-5', 'ch-5-6', 'ch-5-7',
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
// 30-Minute Mixed Interview Sprint Builder & Scorer
// ============================================================================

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
  drillAnswers: Record<string, string>;
  sqlAnswers: Record<string, string>;
  designAnswer: string | Record<number, string>;
  flashcardRecallCorrectIds: string[];
  durationSec: number;
  takenAt?: number;
}

export interface InterviewSprintScoreResult extends InterviewAttemptRecord {
  readinessBand: 'Hire / Staff Ready' | 'Borderline / Needs Targeted Drills' | 'Not Ready';
  sectionBreakdown: {
    drills: { passed: number; total: number };
    sql: { passed: number; total: number };
    design: { passed: number; total: number; scorePct: number };
    flashcards: { passed: number; total: number };
  };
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
  const feedback: string[] = [];

  // 1. Chaos Drills (2)
  let drillsPassed = 0;
  for (const item of sprint.drills) {
    const chosen = submission.drillAnswers[item.drill.id];
    if (chosen && chosen === item.drill.correctOptionId) {
      drillsPassed += 1;
    } else {
      feedback.push(`Chaos Drill missed (${item.drill.id}): ${item.drill.rootCause}`);
    }
  }

  // 2. SQL Crucible (2)
  let sqlPassed = 0;
  for (const challenge of sprint.sqlChallenges) {
    const sql = submission.sqlAnswers[challenge.id] ?? '';
    const res = evaluateSqlAttempt(challenge.id, sql);
    if (res.passed) {
      sqlPassed += 1;
    } else {
      feedback.push(`SQL Crucible missed (${challenge.id}): ${res.summary}`);
    }
  }

  // 3. System Design Pushback (1)
  let designPassed = 0;
  let designScorePct = 0;
  const designTotal = sprint.designScenario ? 1 : 0;
  if (sprint.designScenario) {
    const dRes = evaluateDesignDefense(sprint.designScenario.id, submission.designAnswer);
    designScorePct = dRes.scorePct;
    if (dRes.passed) {
      designPassed = 1;
    } else {
      feedback.push(`Design Defense (${sprint.designScenario.id}): ${dRes.feedback}`);
    }
  }

  // 4. Active-Recall Flashcards (5)
  const sprintCardIds = new Set(sprint.flashcards.map((c) => c.id));
  const recalledSet = new Set(
    submission.flashcardRecallCorrectIds.filter((id) => sprintCardIds.has(id)),
  );
  const cardsReviewed = recalledSet.size;
  const cardsTotal = sprint.flashcards.length;

  // Weighted composite readiness score renormalized across non-empty sections only
  const sectionScores: Array<{ weight: number; ratio: number }> = [];
  if (sprint.drills.length > 0) {
    sectionScores.push({ weight: 0.25, ratio: drillsPassed / sprint.drills.length });
  }
  if (sprint.sqlChallenges.length > 0) {
    sectionScores.push({ weight: 0.35, ratio: sqlPassed / sprint.sqlChallenges.length });
  }
  if (designTotal > 0) {
    sectionScores.push({ weight: 0.25, ratio: designScorePct / 100 });
  }
  if (cardsTotal > 0) {
    sectionScores.push({ weight: 0.15, ratio: cardsReviewed / cardsTotal });
  }

  const activeWeightSum = sectionScores.reduce((acc, s) => acc + s.weight, 0);
  const scorePct =
    activeWeightSum > 0
      ? Math.round(
          (sectionScores.reduce((acc, s) => acc + s.weight * s.ratio, 0) / activeWeightSum) * 100,
        )
      : 0;

  if (activeWeightSum === 0) {
    feedback.push('Sprint contains no scored sections.');
  }

  const readinessBand: InterviewSprintScoreResult['readinessBand'] =
    scorePct >= 80
      ? 'Hire / Staff Ready'
      : scorePct >= 55
        ? 'Borderline / Needs Targeted Drills'
        : 'Not Ready';

  if (feedback.length === 0) {
    feedback.push('Clean sweep across Chaos triage, SQL crucible, Staff design defense, and Active Recall.');
  }

  return {
    takenAt: submission.takenAt ?? Date.now(),
    durationSec: Math.max(0, Math.round(submission.durationSec)),
    scorePct,
    drillsPassed,
    sqlPassed,
    designPassed,
    cardsReviewed,
    readinessBand,
    sectionBreakdown: {
      drills: { passed: drillsPassed, total: sprint.drills.length },
      sql: { passed: sqlPassed, total: sprint.sqlChallenges.length },
      design: { passed: designPassed, total: designTotal, scorePct: designScorePct },
      flashcards: { passed: cardsReviewed, total: cardsTotal },
    },
    feedback,
  };
}
