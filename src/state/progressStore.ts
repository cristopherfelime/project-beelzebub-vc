import type {
  CardReviewState,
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

function roundEase(value: number): number {
  return Math.round(value * 100) / 100;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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
    version: 1,
    completedActivities: [],
    solvedDrills: {},
    cardReviews: {},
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

  if (parsed.version !== 1) {
    throw new Error(`Unsupported progress version: ${String(parsed.version)}. Expected 1.`);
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

  return {
    version: 1,
    completedActivities,
    solvedDrills,
    cardReviews,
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
