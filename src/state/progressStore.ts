import type {
  CapstoneGradeRecord,
  CapstoneRubricScore,
  CardReviewState,
  ChapterQuizRecord,
  CloudLabAuditRecord,
  DiagnosticResultRecord,
  Flashcard,
  GcpBudgetMode,
  InterviewAttemptRecord,
  ProgressSnapshot,
  ReviewRating,
  RoleTrackId,
  SolvedDrillRecord,
} from '../types/sandbox';

export const STORAGE_KEY = 'beelzebub.sandbox.progress.v1';

const DAY_MS = 86_400_000;
const MIN_EASE_FACTOR = 1.3;
const DEFAULT_EASE_FACTOR = 2.5;
const VALID_RATINGS: readonly ReviewRating[] = ['again', 'hard', 'good', 'easy'];
const VALID_ROLE_TRACKS: readonly RoleTrackId[] = [
  'full-staff',
  'data-engineer',
  'mlops',
  'applied-genai',
  'platform-sre',
];
const VALID_GCP_BUDGET_MODES: readonly GcpBudgetMode[] = [
  'gdp-10-monthly',
  'trial-300-onetime',
];
const VALID_CAPSTONE_MODES: readonly CapstoneGradeRecord['mode'][] = [
  'solo',
  'collab-local',
  'collab-github',
];

function roundEase(value: number): number {
  return Math.round(value * 100) / 100;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const FORBIDDEN_MAP_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function assertSafeMapKey(key: string, fieldName: string): void {
  if (key.trim().length === 0 || FORBIDDEN_MAP_KEYS.has(key)) {
    throw new Error(`Invalid key "${key}" in progress map "${fieldName}".`);
  }
}

export function getQuizPassThreshold(total: number): number {
  if (!Number.isFinite(total) || total <= 0) {
    return 0;
  }
  return Math.min(total, Math.max(1, Math.ceil((total * 2) / 3)));
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof globalThis === 'undefined') {
      return null;
    }
    const maybeStorage = (globalThis as { localStorage?: Storage }).localStorage;
    if (
      !maybeStorage ||
      typeof maybeStorage.getItem !== 'function' ||
      typeof maybeStorage.setItem !== 'function'
    ) {
      return null;
    }
    return maybeStorage;
  } catch {
    return null;
  }
}

function stripMarkdownJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*\r?\n?([\s\S]*?)\r?\n?```$/i);
  return match ? match[1].trim() : trimmed;
}

function validateStringArray(
  value: unknown,
  fieldName: string,
  context: string,
): string[] {
  if (!Array.isArray(value)) {
    throw new Error(`${context} field "${fieldName}" must be an array of strings.`);
  }
  const result: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') {
      throw new Error(`Every entry in ${context} "${fieldName}" must be a string.`);
    }
    result.push(entry);
  }
  return result;
}

function validateCapstoneGradeRecord(
  value: unknown,
  context: string,
  options: {
    allowMissingOptionalArrays: boolean;
    allowMissingGradedAt: boolean;
  },
): CapstoneGradeRecord {
  if (!isPlainRecord(value)) {
    throw new Error(`${context} must be a JSON object.`);
  }

  if (typeof value.capstoneId !== 'string' || value.capstoneId.trim().length === 0) {
    throw new Error(`${context} field "capstoneId" must be a non-empty string.`);
  }

  if (
    typeof value.mode !== 'string' ||
    !VALID_CAPSTONE_MODES.includes(value.mode as CapstoneGradeRecord['mode'])
  ) {
    throw new Error(
      `${context} field "mode" must be one of: ${VALID_CAPSTONE_MODES.join(', ')}.`,
    );
  }

  if (typeof value.graderAgent !== 'string' || value.graderAgent.trim().length === 0) {
    throw new Error(`${context} field "graderAgent" must be a non-empty string.`);
  }

  if (
    typeof value.totalScore !== 'number' ||
    !Number.isFinite(value.totalScore) ||
    value.totalScore < 0
  ) {
    throw new Error(`${context} field "totalScore" must be a finite number >= 0.`);
  }

  if (
    typeof value.maxScore !== 'number' ||
    !Number.isFinite(value.maxScore) ||
    value.maxScore <= 0
  ) {
    throw new Error(`${context} field "maxScore" must be a finite number > 0.`);
  }

  if (value.totalScore > value.maxScore) {
    throw new Error(
      `${context} field "totalScore" (${value.totalScore}) exceeds "maxScore" (${value.maxScore}).`,
    );
  }

  if (typeof value.passed !== 'boolean') {
    throw new Error(`${context} field "passed" must be a boolean.`);
  }

  if (typeof value.summary !== 'string') {
    throw new Error(`${context} field "summary" must be a string.`);
  }

  if (!Array.isArray(value.rubricScores) || value.rubricScores.length === 0) {
    throw new Error(`${context} field "rubricScores" must be a non-empty array.`);
  }

  const rubricScores: CapstoneRubricScore[] = value.rubricScores.map((item, idx) => {
    const itemContext = `${context} rubricScores[${idx}]`;
    if (!isPlainRecord(item)) {
      throw new Error(`${itemContext} must be an object.`);
    }
    if (typeof item.criterionId !== 'string' || item.criterionId.trim().length === 0) {
      throw new Error(`${itemContext}.criterionId must be a non-empty string.`);
    }
    if (typeof item.label !== 'string' || item.label.trim().length === 0) {
      throw new Error(`${itemContext}.label must be a non-empty string.`);
    }
    if (typeof item.score !== 'number' || !Number.isFinite(item.score) || item.score < 0) {
      throw new Error(`${itemContext}.score must be a finite number >= 0.`);
    }
    if (
      typeof item.maxScore !== 'number' ||
      !Number.isFinite(item.maxScore) ||
      item.maxScore <= 0
    ) {
      throw new Error(`${itemContext}.maxScore must be a finite number > 0.`);
    }
    if (item.score > item.maxScore) {
      throw new Error(
        `${itemContext}.score (${item.score}) exceeds ${itemContext}.maxScore (${item.maxScore}).`,
      );
    }
    if (typeof item.passed !== 'boolean') {
      throw new Error(`${itemContext}.passed must be a boolean.`);
    }
    if (typeof item.notes !== 'string') {
      throw new Error(`${itemContext}.notes must be a string.`);
    }
    return {
      criterionId: item.criterionId,
      label: item.label,
      score: item.score,
      maxScore: item.maxScore,
      passed: item.passed,
      notes: item.notes,
    };
  });

  const gitHygieneNotes =
    value.gitHygieneNotes === undefined && options.allowMissingOptionalArrays
      ? []
      : validateStringArray(value.gitHygieneNotes, 'gitHygieneNotes', context);

  const revisionRequests =
    value.revisionRequests === undefined && options.allowMissingOptionalArrays
      ? []
      : validateStringArray(value.revisionRequests, 'revisionRequests', context);

  let gradedAt: number;
  if (value.gradedAt === undefined && options.allowMissingGradedAt) {
    gradedAt = Date.now();
  } else if (typeof value.gradedAt === 'number' && Number.isFinite(value.gradedAt)) {
    gradedAt = value.gradedAt;
  } else {
    throw new Error(`${context} field "gradedAt" must be a finite timestamp.`);
  }

  return {
    capstoneId: value.capstoneId.trim(),
    mode: value.mode as CapstoneGradeRecord['mode'],
    graderAgent: value.graderAgent.trim(),
    totalScore: value.totalScore,
    maxScore: value.maxScore,
    passed: value.passed,
    summary: value.summary,
    rubricScores,
    gitHygieneNotes,
    revisionRequests,
    gradedAt,
  };
}

export interface ExpectedCapstoneContract {
  id: string;
  rubric: ReadonlyArray<{ id: string; maxScore: number }>;
  passingScore?: number;
}

/**
 * Parses and strictly validates a pasted Capstone Grader JSON payload.
 * Accepts optional surrounding markdown ```json code fences.
 * When `expectedCapstone` is provided, also enforces ID match, criterion alignment,
 * exact score sums, and passingScore integrity.
 */
export function validateCapstoneGradeJson(
  raw: string,
  expectedCapstone?: ExpectedCapstoneContract,
): CapstoneGradeRecord {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    throw new Error('Capstone grade JSON payload is empty.');
  }

  const cleaned = stripMarkdownJsonFence(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid JSON syntax';
    throw new Error(`Malformed capstone grade JSON: ${message}`);
  }

  const record = validateCapstoneGradeRecord(parsed, 'Capstone grade', {
    allowMissingOptionalArrays: true,
    allowMissingGradedAt: true,
  });

  if (expectedCapstone) {
    if (record.capstoneId !== expectedCapstone.id) {
      throw new Error(
        `Capstone grade capstoneId "${record.capstoneId}" does not match expected "${expectedCapstone.id}".`,
      );
    }

    if (record.rubricScores.length !== expectedCapstone.rubric.length) {
      throw new Error(
        `Capstone grade rubricScores length (${record.rubricScores.length}) does not match expected rubric (${expectedCapstone.rubric.length}).`,
      );
    }

    const expectedById = new Map<string, number>();
    for (const criterion of expectedCapstone.rubric) {
      expectedById.set(criterion.id, criterion.maxScore);
    }

    const seenCriteria = new Set<string>();
    let scoreSum = 0;
    let maxScoreSum = 0;

    for (const item of record.rubricScores) {
      if (seenCriteria.has(item.criterionId)) {
        throw new Error(`Duplicate criterionId "${item.criterionId}" in rubricScores.`);
      }
      seenCriteria.add(item.criterionId);

      const expectedMax = expectedById.get(item.criterionId);
      if (expectedMax === undefined) {
        throw new Error(
          `Unknown criterionId "${item.criterionId}" for capstone "${expectedCapstone.id}".`,
        );
      }
      if (item.maxScore !== expectedMax) {
        throw new Error(
          `Criterion "${item.criterionId}" maxScore (${item.maxScore}) does not match expected (${expectedMax}).`,
        );
      }
      scoreSum += item.score;
      maxScoreSum += item.maxScore;
    }

    if (scoreSum !== record.totalScore) {
      throw new Error(
        `Capstone grade totalScore (${record.totalScore}) does not equal sum of rubricScores (${scoreSum}).`,
      );
    }
    if (maxScoreSum !== record.maxScore) {
      throw new Error(
        `Capstone grade maxScore (${record.maxScore}) does not equal sum of rubric maxScores (${maxScoreSum}).`,
      );
    }

    const minPass = expectedCapstone.passingScore ?? 80;
    if (record.passed && record.totalScore < minPass) {
      throw new Error(
        `Capstone grade claims passed=true with totalScore ${record.totalScore} below passing threshold ${minPass}.`,
      );
    }
  }

  return record;
}

function validateCloudAuditRecord(value: unknown, context: string): CloudLabAuditRecord {
  if (!isPlainRecord(value)) {
    throw new Error(`${context} must be a JSON object.`);
  }

  const rawLabId =
    typeof value.labId === 'string' && value.labId.trim().length > 0
      ? value.labId.trim()
      : typeof value.lab_id === 'string' && value.lab_id.trim().length > 0
        ? value.lab_id.trim()
        : '';
  if (!rawLabId) {
    throw new Error(`${context} field "labId" (or "lab_id") must be a non-empty string.`);
  }
  assertSafeMapKey(rawLabId, 'cloudLabAudits');

  const rawProjectId =
    typeof value.projectId === 'string' && value.projectId.trim().length > 0
      ? value.projectId.trim()
      : typeof value.project_id === 'string' && value.project_id.trim().length > 0
        ? value.project_id.trim()
        : '';
  if (!rawProjectId) {
    throw new Error(`${context} field "projectId" (or "project_id") must be a non-empty string.`);
  }

  const rawZeroIdle =
    typeof value.zeroBillableIdle === 'boolean'
      ? value.zeroBillableIdle
      : typeof value.zero_billable_idle === 'boolean'
        ? value.zero_billable_idle
        : null;
  if (rawZeroIdle === null) {
    throw new Error(
      `${context} field "zeroBillableIdle" (or "zero_billable_idle") must be a boolean.`,
    );
  }

  const rawDigest =
    typeof value.auditDigest === 'string' && value.auditDigest.trim().length > 0
      ? value.auditDigest.trim()
      : typeof value.audit_digest === 'string' && value.audit_digest.trim().length > 0
        ? value.audit_digest.trim()
        : '';
  if (!rawDigest) {
    throw new Error(
      `${context} field "auditDigest" (or "audit_digest") must be a non-empty string.`,
    );
  }

  let parsedCount: number | null = null;
  if (value.violationsCount !== undefined) {
    if (
      typeof value.violationsCount !== 'number' ||
      !Number.isFinite(value.violationsCount) ||
      value.violationsCount < 0
    ) {
      throw new Error(`${context} field "violationsCount" must be a finite number >= 0.`);
    }
    parsedCount = Math.floor(value.violationsCount);
  }

  let arrayCount: number | null = null;
  if (value.violations !== undefined) {
    if (!Array.isArray(value.violations)) {
      throw new Error(`${context} field "violations" must be an array when provided.`);
    }
    arrayCount = value.violations.length;
  }

  if (parsedCount !== null && arrayCount !== null && parsedCount !== arrayCount) {
    throw new Error(
      `${context} field "violationsCount" (${parsedCount}) does not match "violations" length (${arrayCount}).`,
    );
  }

  let violationsCount: number;
  if (parsedCount !== null) {
    violationsCount = parsedCount;
  } else if (arrayCount !== null) {
    violationsCount = arrayCount;
  } else {
    throw new Error(
      `${context} must provide a valid "violationsCount" (>= 0) or "violations" array.`,
    );
  }

  if (rawZeroIdle !== (violationsCount === 0)) {
    throw new Error(
      `${context} field "zeroBillableIdle" (${String(rawZeroIdle)}) contradicts violationsCount (${violationsCount}).`,
    );
  }

  let auditedAt: number;
  if (typeof value.auditedAt === 'number' && Number.isFinite(value.auditedAt)) {
    auditedAt = value.auditedAt;
  } else if (typeof value.audited_at === 'string' && value.audited_at.trim().length > 0) {
    const parsedTs = Date.parse(value.audited_at);
    auditedAt = Number.isFinite(parsedTs) ? parsedTs : Date.now();
  } else {
    auditedAt = Date.now();
  }

  return {
    labId: rawLabId,
    projectId: rawProjectId,
    zeroBillableIdle: rawZeroIdle,
    auditedAt,
    auditDigest: rawDigest,
    violationsCount,
  };
}

/**
 * Parses and strictly validates CLOUD_AUDIT.json emitted by `cloud-labs/tools/cloud_audit.py`.
 */
export function validateCloudAuditJson(raw: string, expectedLabId?: string): CloudLabAuditRecord {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    throw new Error('Cloud audit JSON payload is empty.');
  }
  const cleaned = stripMarkdownJsonFence(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid JSON syntax';
    throw new Error(`Malformed cloud audit JSON: ${message}`);
  }
  const record = validateCloudAuditRecord(parsed, 'Cloud audit');
  if (expectedLabId && record.labId !== expectedLabId) {
    throw new Error(
      `Cloud audit labId "${record.labId}" does not match expected "${expectedLabId}".`,
    );
  }
  return record;
}

/**
 * Schedules the next spaced-repetition review using an SM-2 inspired algorithm.
 */
export function scheduleReview(
  prev: CardReviewState | undefined,
  cardId: string,
  rating: ReviewRating,
  now = Date.now(),
): CardReviewState {
  const prevReps = prev?.repetitions ?? 0;
  const prevInterval = prev?.intervalDays ?? 0;
  const prevEase = Math.max(MIN_EASE_FACTOR, prev?.easeFactor ?? DEFAULT_EASE_FACTOR);

  let repetitions: number;
  let intervalDays: number;
  let easeFactor: number;

  switch (rating) {
    case 'again':
      repetitions = 0;
      intervalDays = 1;
      easeFactor = roundEase(Math.max(MIN_EASE_FACTOR, prevEase - 0.2));
      break;
    case 'hard':
      repetitions = prevReps === 0 ? 1 : prevReps + 1;
      intervalDays = prevReps === 0 ? 1 : Math.max(1, Math.round(prevInterval * 1.2));
      easeFactor = roundEase(Math.max(MIN_EASE_FACTOR, prevEase - 0.15));
      break;
    case 'good':
      repetitions = prevReps + 1;
      if (prevReps === 0) {
        intervalDays = 1;
      } else if (prevReps === 1) {
        intervalDays = 6;
      } else {
        intervalDays = Math.max(1, Math.round(prevInterval * prevEase));
      }
      easeFactor = roundEase(prevEase);
      break;
    case 'easy':
      easeFactor = roundEase(prevEase + 0.15);
      repetitions = prevReps + 1;
      if (prevReps === 0) {
        intervalDays = 4;
      } else if (prevReps === 1) {
        intervalDays = 8;
      } else {
        intervalDays = Math.max(1, Math.round(prevInterval * easeFactor * 1.3));
      }
      break;
  }

  return {
    cardId,
    repetitions,
    intervalDays,
    easeFactor,
    dueAt: now + intervalDays * DAY_MS,
    lastRating: rating,
  };
}

export function createInitialProgress(now = Date.now()): ProgressSnapshot {
  return {
    version: 2,
    completedActivities: [],
    solvedDrills: {},
    cardReviews: {},
    completedChapters: [],
    quizScores: {},
    capstoneGrades: {},
    unlockAllCards: false,
    updatedAt: now,
  };
}

export function loadProgress(): ProgressSnapshot {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return createInitialProgress();
  }
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      return createInitialProgress();
    }
    return importProgressJson(raw);
  } catch {
    return createInitialProgress();
  }
}

export function saveProgress(snapshot: ProgressSnapshot): void {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(STORAGE_KEY, exportProgressJson(snapshot));
  } catch {
    // Ignore storage quota or private-mode failures so UI stays responsive.
  }
}

export function exportProgressJson(snapshot: ProgressSnapshot): string {
  return JSON.stringify(snapshot, null, 2);
}

export function importProgressJson(raw: string): ProgressSnapshot {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    throw new Error('Progress JSON payload is empty.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid JSON syntax';
    throw new Error(`Malformed progress JSON: ${message}`);
  }

  if (!isPlainRecord(parsed)) {
    throw new Error('Progress snapshot must be a JSON object.');
  }

  if (parsed.version !== 1 && parsed.version !== 2) {
    throw new Error(
      `Unsupported progress version: ${String(parsed.version)}. Expected 1 or 2.`,
    );
  }

  if (!Array.isArray(parsed.completedActivities)) {
    throw new Error('Progress field "completedActivities" must be an array of activity IDs.');
  }

  const seenActivities = new Set<string>();
  const completedActivities: string[] = [];
  for (const item of parsed.completedActivities) {
    if (typeof item !== 'string' || item.trim().length === 0) {
      throw new Error('Every entry in "completedActivities" must be a non-empty string.');
    }
    if (!seenActivities.has(item)) {
      seenActivities.add(item);
      completedActivities.push(item);
    }
  }

  if (!isPlainRecord(parsed.solvedDrills)) {
    throw new Error('Progress field "solvedDrills" must be an object map.');
  }

  const solvedDrills: Record<string, SolvedDrillRecord> = {};
  for (const [drillId, value] of Object.entries(parsed.solvedDrills)) {
    assertSafeMapKey(drillId, 'solvedDrills');
    if (!isPlainRecord(value)) {
      throw new Error(`Invalid solvedDrills entry for "${drillId}".`);
    }
    if (
      typeof value.attempts !== 'number' ||
      !Number.isFinite(value.attempts) ||
      value.attempts < 0
    ) {
      throw new Error(`Invalid "attempts" count for drill "${drillId}".`);
    }
    if (typeof value.solvedAt !== 'number' || !Number.isFinite(value.solvedAt)) {
      throw new Error(`Invalid "solvedAt" timestamp for drill "${drillId}".`);
    }
    solvedDrills[drillId] = {
      attempts: Math.floor(value.attempts),
      solvedAt: value.solvedAt,
    };
  }

  if (!isPlainRecord(parsed.cardReviews)) {
    throw new Error('Progress field "cardReviews" must be an object map.');
  }

  const cardReviews: Record<string, CardReviewState> = {};
  for (const [cardKey, value] of Object.entries(parsed.cardReviews)) {
    assertSafeMapKey(cardKey, 'cardReviews');
    if (!isPlainRecord(value)) {
      throw new Error(`Invalid cardReviews entry for "${cardKey}".`);
    }
    if (typeof value.cardId !== 'string' || value.cardId.length === 0) {
      throw new Error(`Invalid "cardId" in cardReviews["${cardKey}"].`);
    }
    if (
      typeof value.repetitions !== 'number' ||
      !Number.isFinite(value.repetitions) ||
      value.repetitions < 0
    ) {
      throw new Error(`Invalid "repetitions" in cardReviews["${cardKey}"].`);
    }
    if (
      typeof value.intervalDays !== 'number' ||
      !Number.isFinite(value.intervalDays) ||
      value.intervalDays < 0
    ) {
      throw new Error(`Invalid "intervalDays" in cardReviews["${cardKey}"].`);
    }
    if (
      typeof value.easeFactor !== 'number' ||
      !Number.isFinite(value.easeFactor) ||
      value.easeFactor < MIN_EASE_FACTOR
    ) {
      throw new Error(`Invalid "easeFactor" in cardReviews["${cardKey}"].`);
    }
    if (typeof value.dueAt !== 'number' || !Number.isFinite(value.dueAt)) {
      throw new Error(`Invalid "dueAt" in cardReviews["${cardKey}"].`);
    }

    let lastRating: ReviewRating | undefined;
    if (value.lastRating !== undefined) {
      if (
        typeof value.lastRating !== 'string' ||
        !VALID_RATINGS.includes(value.lastRating as ReviewRating)
      ) {
        throw new Error(`Invalid "lastRating" in cardReviews["${cardKey}"].`);
      }
      lastRating = value.lastRating as ReviewRating;
    }

    cardReviews[cardKey] = {
      cardId: value.cardId,
      repetitions: Math.floor(value.repetitions),
      intervalDays: value.intervalDays,
      easeFactor: roundEase(value.easeFactor),
      dueAt: value.dueAt,
      ...(lastRating !== undefined ? { lastRating } : {}),
    };
  }

  if (typeof parsed.updatedAt !== 'number' || !Number.isFinite(parsed.updatedAt)) {
    throw new Error('Progress field "updatedAt" must be a finite timestamp.');
  }

  if (parsed.version === 1) {
    return {
      version: 2,
      completedActivities,
      solvedDrills,
      cardReviews,
      completedChapters: [],
      quizScores: {},
      capstoneGrades: {},
      unlockAllCards: false,
      updatedAt: parsed.updatedAt,
    };
  }

  // Strict v2 field validation
  if (!Array.isArray(parsed.completedChapters)) {
    throw new Error('Progress field "completedChapters" must be an array of chapter IDs.');
  }

  const seenChapters = new Set<string>();
  const completedChapters: string[] = [];
  for (const chapterId of parsed.completedChapters) {
    if (typeof chapterId !== 'string' || chapterId.trim().length === 0) {
      throw new Error('Every entry in "completedChapters" must be a non-empty string.');
    }
    if (!seenChapters.has(chapterId)) {
      seenChapters.add(chapterId);
      completedChapters.push(chapterId);
    }
  }

  if (!isPlainRecord(parsed.quizScores)) {
    throw new Error('Progress field "quizScores" must be an object map.');
  }

  const quizScores: Record<string, ChapterQuizRecord> = {};
  for (const [chapterId, value] of Object.entries(parsed.quizScores)) {
    assertSafeMapKey(chapterId, 'quizScores');
    if (!isPlainRecord(value)) {
      throw new Error(`Invalid quizScores entry for "${chapterId}".`);
    }
    if (typeof value.score !== 'number' || !Number.isFinite(value.score) || value.score < 0) {
      throw new Error(`Invalid "score" in quizScores["${chapterId}"].`);
    }
    if (typeof value.total !== 'number' || !Number.isFinite(value.total) || value.total < 0) {
      throw new Error(`Invalid "total" in quizScores["${chapterId}"].`);
    }
    if (value.score > value.total) {
      throw new Error(
        `Invalid quizScores["${chapterId}"]: score (${value.score}) exceeds total (${value.total}).`,
      );
    }
    if (typeof value.passedAt !== 'number' || !Number.isFinite(value.passedAt)) {
      throw new Error(`Invalid "passedAt" in quizScores["${chapterId}"].`);
    }
    quizScores[chapterId] = {
      score: Math.floor(value.score),
      total: Math.floor(value.total),
      passedAt: value.passedAt,
    };
  }

  if (!isPlainRecord(parsed.capstoneGrades)) {
    throw new Error('Progress field "capstoneGrades" must be an object map.');
  }

  const capstoneGrades: Record<string, CapstoneGradeRecord> = {};
  for (const [capstoneKey, value] of Object.entries(parsed.capstoneGrades)) {
    assertSafeMapKey(capstoneKey, 'capstoneGrades');
    const validated = validateCapstoneGradeRecord(
      value,
      `capstoneGrades["${capstoneKey}"]`,
      {
        allowMissingOptionalArrays: false,
        allowMissingGradedAt: false,
      },
    );
    if (capstoneKey !== validated.capstoneId) {
      throw new Error(
        `Invalid capstoneGrades["${capstoneKey}"]: key does not match capstoneId "${validated.capstoneId}".`,
      );
    }
    capstoneGrades[capstoneKey] = validated;
  }

  if (typeof parsed.unlockAllCards !== 'boolean') {
    throw new Error('Progress field "unlockAllCards" must be a boolean.');
  }

  let frugalLabProfile: boolean | undefined;
  if (parsed.frugalLabProfile !== undefined) {
    if (typeof parsed.frugalLabProfile !== 'boolean') {
      throw new Error('Progress field "frugalLabProfile" must be a boolean when present.');
    }
    frugalLabProfile = parsed.frugalLabProfile;
  }

  let lastChapterId: string | undefined;
  if (parsed.lastChapterId !== undefined) {
    if (typeof parsed.lastChapterId !== 'string' || parsed.lastChapterId.trim().length === 0) {
      throw new Error('Progress field "lastChapterId" must be a non-empty string when present.');
    }
    lastChapterId = parsed.lastChapterId;
  }

  let activeRoleTrack: RoleTrackId | undefined;
  if (parsed.activeRoleTrack !== undefined) {
    if (
      typeof parsed.activeRoleTrack !== 'string' ||
      !VALID_ROLE_TRACKS.includes(parsed.activeRoleTrack as RoleTrackId)
    ) {
      throw new Error(
        `Progress field "activeRoleTrack" must be one of: ${VALID_ROLE_TRACKS.join(', ')}.`,
      );
    }
    activeRoleTrack = parsed.activeRoleTrack as RoleTrackId;
  }

  let gcpBudgetMode: GcpBudgetMode | undefined;
  if (parsed.gcpBudgetMode !== undefined) {
    if (
      typeof parsed.gcpBudgetMode !== 'string' ||
      !VALID_GCP_BUDGET_MODES.includes(parsed.gcpBudgetMode as GcpBudgetMode)
    ) {
      throw new Error(
        `Progress field "gcpBudgetMode" must be one of: ${VALID_GCP_BUDGET_MODES.join(', ')}.`,
      );
    }
    gcpBudgetMode = parsed.gcpBudgetMode as GcpBudgetMode;
  }

  let diagnosticResult: DiagnosticResultRecord | undefined;
  if (parsed.diagnosticResult !== undefined) {
    if (!isPlainRecord(parsed.diagnosticResult)) {
      throw new Error('Progress field "diagnosticResult" must be an object when present.');
    }
    const diag = parsed.diagnosticResult;
    if (typeof diag.takenAt !== 'number' || !Number.isFinite(diag.takenAt)) {
      throw new Error('diagnosticResult.takenAt must be a finite timestamp.');
    }
    if (
      typeof diag.totalCorrect !== 'number' ||
      !Number.isFinite(diag.totalCorrect) ||
      diag.totalCorrect < 0
    ) {
      throw new Error('diagnosticResult.totalCorrect must be >= 0.');
    }
    if (
      typeof diag.totalQuestions !== 'number' ||
      !Number.isFinite(diag.totalQuestions) ||
      diag.totalQuestions <= 0
    ) {
      throw new Error('diagnosticResult.totalQuestions must be > 0.');
    }
    if (!isPlainRecord(diag.actScores)) {
      throw new Error('diagnosticResult.actScores must be an object map.');
    }
    const actScores: Record<string, { correct: number; total: number }> = {};
    for (const [actKey, scoreVal] of Object.entries(diag.actScores)) {
      assertSafeMapKey(actKey, 'diagnosticResult.actScores');
      if (
        !isPlainRecord(scoreVal) ||
        typeof scoreVal.correct !== 'number' ||
        !Number.isFinite(scoreVal.correct) ||
        scoreVal.correct < 0 ||
        typeof scoreVal.total !== 'number' ||
        !Number.isFinite(scoreVal.total) ||
        scoreVal.total < 0 ||
        scoreVal.correct > scoreVal.total
      ) {
        throw new Error(`Invalid diagnosticResult.actScores entry for "${actKey}".`);
      }
      actScores[actKey] = {
        correct: Math.floor(scoreVal.correct),
        total: Math.floor(scoreVal.total),
      };
    }
    const recommendedChapters = validateStringArray(
      diag.recommendedChapters ?? [],
      'recommendedChapters',
      'diagnosticResult',
    );
    diagnosticResult = {
      takenAt: diag.takenAt,
      totalCorrect: Math.floor(diag.totalCorrect),
      totalQuestions: Math.floor(diag.totalQuestions),
      actScores,
      recommendedChapters,
    };
  }

  let interviewHistory: InterviewAttemptRecord[] | undefined;
  if (parsed.interviewHistory !== undefined) {
    if (!Array.isArray(parsed.interviewHistory)) {
      throw new Error('Progress field "interviewHistory" must be an array when present.');
    }
    interviewHistory = parsed.interviewHistory.map((item, idx) => {
      if (!isPlainRecord(item)) {
        throw new Error(`interviewHistory[${idx}] must be an object.`);
      }
      const numFields = [
        'takenAt',
        'durationSec',
        'scorePct',
        'drillsPassed',
        'sqlPassed',
        'designPassed',
        'cardsReviewed',
      ] as const;
      for (const field of numFields) {
        const v = item[field];
        if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
          throw new Error(`interviewHistory[${idx}].${field} must be a finite number >= 0.`);
        }
      }
      return {
        takenAt: item.takenAt as number,
        durationSec: Math.floor(item.durationSec as number),
        scorePct: Math.min(100, Math.round(item.scorePct as number)),
        drillsPassed: Math.floor(item.drillsPassed as number),
        sqlPassed: Math.floor(item.sqlPassed as number),
        designPassed: Math.floor(item.designPassed as number),
        cardsReviewed: Math.floor(item.cardsReviewed as number),
      };
    });
  }

  let cloudLabAudits: Record<string, CloudLabAuditRecord> | undefined;
  if (parsed.cloudLabAudits !== undefined) {
    if (!isPlainRecord(parsed.cloudLabAudits)) {
      throw new Error('Progress field "cloudLabAudits" must be an object map.');
    }
    cloudLabAudits = {};
    for (const [labKey, auditVal] of Object.entries(parsed.cloudLabAudits)) {
      assertSafeMapKey(labKey, 'cloudLabAudits');
      const validated = validateCloudAuditRecord(auditVal, `cloudLabAudits["${labKey}"]`);
      if (labKey !== validated.labId) {
        throw new Error(
          `Invalid cloudLabAudits["${labKey}"]: key does not match labId "${validated.labId}".`,
        );
      }
      cloudLabAudits[labKey] = validated;
    }
  }

  return {
    version: 2,
    completedActivities,
    solvedDrills,
    cardReviews,
    completedChapters,
    quizScores,
    capstoneGrades,
    unlockAllCards: parsed.unlockAllCards,
    ...(frugalLabProfile !== undefined ? { frugalLabProfile } : {}),
    ...(activeRoleTrack !== undefined ? { activeRoleTrack } : {}),
    ...(gcpBudgetMode !== undefined ? { gcpBudgetMode } : {}),
    ...(diagnosticResult !== undefined ? { diagnosticResult } : {}),
    ...(interviewHistory !== undefined ? { interviewHistory } : {}),
    ...(cloudLabAudits !== undefined ? { cloudLabAudits } : {}),
    ...(lastChapterId !== undefined ? { lastChapterId } : {}),
    updatedAt: parsed.updatedAt,
  };
}

/**
 * Returns cards whose review is overdue (`dueAt <= now`) or unseen (`reviews[id]` missing),
 * ordered with overdue reviewed cards first (earliest dueAt first), then unseen cards.
 */
export function getDueCards(
  cards: Flashcard[],
  reviews: Record<string, CardReviewState>,
  now = Date.now(),
): Flashcard[] {
  const overdue: Array<{ card: Flashcard; dueAt: number }> = [];
  const unseen: Flashcard[] = [];

  for (const card of cards) {
    const state = reviews[card.id];
    if (!state) {
      unseen.push(card);
    } else if (state.dueAt <= now) {
      overdue.push({ card, dueAt: state.dueAt });
    }
  }

  overdue.sort((a, b) => a.dueAt - b.dueAt);
  return [...overdue.map((item) => item.card), ...unseen];
}

/**
 * Filters flashcards to the learner's unlocked academy chapters unless `unlockAll` is enabled.
 */
export function getUnlockedCards(
  allCards: Flashcard[],
  unlockedCardIds: Set<string>,
  unlockAll: boolean,
): Flashcard[] {
  if (unlockAll) {
    return [...allCards];
  }
  return allCards.filter((card) => unlockedCardIds.has(card.id));
}

export function computeMasteryStats(
  snapshot: ProgressSnapshot,
  allCards: Flashcard[],
  totalDrills: number,
  now = Date.now(),
): {
  activitiesCount: number;
  drillsSolvedCount: number;
  reviewedCardsCount: number;
  dueCardsCount: number;
  masteredCardsCount: number;
} {
  const activitiesCount = snapshot.completedActivities.length;
  const drillsSolvedCount = Math.min(
    Object.keys(snapshot.solvedDrills).length,
    Math.max(0, totalDrills),
  );

  let reviewedCardsCount = 0;
  let masteredCardsCount = 0;

  for (const card of allCards) {
    const review = snapshot.cardReviews[card.id];
    if (review) {
      reviewedCardsCount += 1;
      if (review.repetitions >= 2 && review.intervalDays >= 6) {
        masteredCardsCount += 1;
      }
    }
  }

  const dueCardsCount = getDueCards(allCards, snapshot.cardReviews, now).length;

  return {
    activitiesCount,
    drillsSolvedCount,
    reviewedCardsCount,
    dueCardsCount,
    masteredCardsCount,
  };
}
