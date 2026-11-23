import { describe, it, expect } from 'vitest';
import {
  computeMasteryStats,
  createInitialProgress,
  exportProgressJson,
  getDueCards,
  importProgressJson,
  loadProgress,
  saveProgress,
  scheduleReview,
} from '../state/progressStore';
import type { CardReviewState, Flashcard } from '../types/sandbox';

const SAMPLE_CARDS: Flashcard[] = [
  {
    id: 'card-1',
    tag: 'de',
    prompt: 'What does load_dotenv(override=False) prevent?',
    hint: 'Docker Compose precedence',
    answer: 'It prevents .env from overwriting container environment variables.',
    pitfall: 'Using override=True clobbers redpanda:9092 with localhost:19092.',
  },
  {
    id: 'card-2',
    tag: 'mlops',
    prompt: 'What is the pgvector HNSW max dimension for vector vs halfvec?',
    hint: '2k vs 4k',
    answer: '2,000 for vector and 4,000 for halfvec.',
    pitfall: 'Trying to index 3072-dim text-embedding-3-large in vector fails.',
  },
  {
    id: 'card-3',
    tag: 'genai',
    prompt: 'What must follow Matryoshka (MRL) embedding truncation?',
    hint: 'Cosine similarity assumption',
    answer: 'L2 re-normalization to restore unit norm.',
    pitfall: 'Comparing unnormalized sliced vectors skews dot-product rankings.',
  },
];

describe('progressStore SM-2 & persistence', () => {
  it('computes SM-2 intervals across good, easy, hard, and again ratings', () => {
    const t0 = 1_700_000_000_000;
    const dayMs = 86_400_000;

    const firstGood = scheduleReview(undefined, 'card-1', 'good', t0);
    expect(firstGood.repetitions).toBe(1);
    expect(firstGood.intervalDays).toBe(1);
    expect(firstGood.easeFactor).toBe(2.5);
    expect(firstGood.dueAt).toBe(t0 + 1 * dayMs);

    const secondGood = scheduleReview(firstGood, 'card-1', 'good', t0 + dayMs);
    expect(secondGood.repetitions).toBe(2);
    expect(secondGood.intervalDays).toBe(6);

    const thirdGood = scheduleReview(secondGood, 'card-1', 'good', t0 + 7 * dayMs);
    expect(thirdGood.repetitions).toBe(3);
    expect(thirdGood.intervalDays).toBe(15);

    const easyFresh = scheduleReview(undefined, 'card-2', 'easy', t0);
    expect(easyFresh.intervalDays).toBe(4);
    expect(easyFresh.easeFactor).toBe(2.65);

    const hardFromSecond = scheduleReview(secondGood, 'card-2', 'hard', t0);
    expect(hardFromSecond.repetitions).toBe(3);
    expect(hardFromSecond.intervalDays).toBe(7);
    expect(hardFromSecond.easeFactor).toBe(2.35);

    let lapsed: CardReviewState | undefined = thirdGood;
    for (let i = 0; i < 10; i += 1) {
      lapsed = scheduleReview(lapsed, 'card-1', 'again', t0);
    }
    expect(lapsed.repetitions).toBe(0);
    expect(lapsed.intervalDays).toBe(1);
    expect(lapsed.easeFactor).toBe(1.3);
  });

  it('orders overdue due cards before unseen cards and skips future cards', () => {
    const now = 10_000_000;
    const reviews: Record<string, CardReviewState> = {
      'card-1': {
        cardId: 'card-1',
        repetitions: 1,
        intervalDays: 1,
        easeFactor: 2.5,
        dueAt: now + 50_000,
      },
      'card-3': {
        cardId: 'card-3',
        repetitions: 1,
        intervalDays: 1,
        easeFactor: 2.5,
        dueAt: now - 1_000,
      },
    };

    const due = getDueCards(SAMPLE_CARDS, reviews, now);
    expect(due.map((c) => c.id)).toEqual(['card-3', 'card-2']);
  });

  it('computes mastery stats accurately', () => {
    const now = 50_000_000;
    const snapshot = createInitialProgress(now);
    snapshot.completedActivities = ['de-kafka-dlq', 'mlops-vram-budget'];
    snapshot.solvedDrills = {
      'drill-1': { attempts: 1, solvedAt: now },
      'drill-2': { attempts: 2, solvedAt: now },
    };
    snapshot.cardReviews = {
      'card-1': {
        cardId: 'card-1',
        repetitions: 2,
        intervalDays: 6,
        easeFactor: 2.5,
        dueAt: now + 100_000,
      },
      'card-2': {
        cardId: 'card-2',
        repetitions: 1,
        intervalDays: 1,
        easeFactor: 2.5,
        dueAt: now - 10,
      },
    };

    const stats = computeMasteryStats(snapshot, SAMPLE_CARDS, 10, now);
    expect(stats).toEqual({
      activitiesCount: 2,
      drillsSolvedCount: 2,
      reviewedCardsCount: 2,
      dueCardsCount: 2,
      masteredCardsCount: 1,
    });
  });

  it('round-trips valid JSON and rejects malformed or schema-invalid JSON', () => {
    const snap = createInitialProgress(123456789);
    snap.completedActivities = ['de-kafka-dlq'];
    snap.solvedDrills['c1'] = { attempts: 2, solvedAt: 123456789 };
    snap.cardReviews['card-1'] = scheduleReview(undefined, 'card-1', 'good', 123456789);

    const json = exportProgressJson(snap);
    const parsed = importProgressJson(json);
    expect(parsed).toEqual(snap);

    expect(() => importProgressJson('')).toThrow();
    expect(() => importProgressJson('{bad json')).toThrow();
    expect(() => importProgressJson(JSON.stringify({ version: 99 }))).toThrow();
    expect(() =>
      importProgressJson(
        JSON.stringify({
          version: 1,
          completedActivities: 'not-an-array',
          solvedDrills: {},
          cardReviews: {},
          updatedAt: 1,
        }),
      ),
    ).toThrow();
    expect(() =>
      importProgressJson(
        JSON.stringify({
          version: 1,
          completedActivities: [],
          solvedDrills: {},
          cardReviews: {
            'card-1': {
              cardId: 'card-1',
              repetitions: 1,
              intervalDays: 1,
              easeFactor: 0.5,
              dueAt: 100,
            },
          },
          updatedAt: 1,
        }),
      ),
    ).toThrow();
  });

  it('handles missing window/localStorage gracefully in Node environment', () => {
    const loaded = loadProgress();
    expect(loaded.version).toBe(1);
    expect(() => saveProgress(loaded)).not.toThrow();
  });
});
