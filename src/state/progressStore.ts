import type {
  CapstoneGradeRecord,
  CapstoneRubricScore,
  CardReviewState,
  ChapterQuizRecord,
  Flashcard,
  ProgressSnapshot,
  ReviewRating,
  SolvedDrillRecord,
} from '../types/sandbox';

export const STORAGE_KEY = 'beelzebub.sandbox.progress.v1';

const DAY_MS = 86_400_000;
const MIN_EASE_FACTOR = 1.3;
const DEFAULT_EASE_FACTOR = 2.5;
const VALID_RATINGS: readonly ReviewRating[] = ['again', 'hard', 'good', 'easy'];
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

/**
 * Parses and strictly validates a pasted Capstone Grader JSON payload.
 * Accepts optional surrounding markdown ```json code fences.
 */
export function validateCapstoneGradeJson(raw: string): CapstoneGradeRecord {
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

  return validateCapstoneGradeRecord(parsed, 'Capstone grade', {
    allowMissingOptionalArrays: true,
    allowMissingGradedAt: true,
  });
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

  let lastChapterId: string | undefined;
  if (parsed.lastChapterId !== undefined) {
    if (typeof parsed.lastChapterId !== 'string' || parsed.lastChapterId.trim().length === 0) {
      throw new Error('Progress field "lastChapterId" must be a non-empty string when present.');
    }
    lastChapterId = parsed.lastChapterId;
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
