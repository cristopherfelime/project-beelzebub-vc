import { describe, it, expect } from 'vitest';
import {
  computeMasteryStats,
  createInitialProgress,
  exportProgressJson,
  getDueCards,
  getQuizPassThreshold,
  getUnlockedCards,
  importProgressJson,
  loadProgress,
  saveProgress,
  scheduleReview,
  validateCapstoneGradeJson,
  validateCloudAuditJson,
} from '../state/progressStore';
import type {
  CapstoneGradeRecord,
  CardReviewState,
  Flashcard,
} from '../types/sandbox';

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

describe('progressStore v2 SM-2, migration & validation', () => {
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

  it('filters cards via getUnlockedCards unless unlockAll is true', () => {
    const unlockedIds = new Set<string>(['card-1', 'card-3']);
    const gated = getUnlockedCards(SAMPLE_CARDS, unlockedIds, false);
    expect(gated.map((c) => c.id)).toEqual(['card-1', 'card-3']);

    const all = getUnlockedCards(SAMPLE_CARDS, unlockedIds, true);
    expect(all.map((c) => c.id)).toEqual(['card-1', 'card-2', 'card-3']);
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

  it('migrates version 1 progress JSON cleanly into version 2', () => {
    const v1Payload = JSON.stringify({
      version: 1,
      completedActivities: ['de-kafka-dlq', 'de-kafka-dlq', 'mlops-vram-budget'],
      solvedDrills: {
        'drill-1': { attempts: 3, solvedAt: 1_700_000_111 },
      },
      cardReviews: {
        'card-1': {
          cardId: 'card-1',
          repetitions: 2,
          intervalDays: 6,
          easeFactor: 2.5,
          dueAt: 1_700_500_000,
          lastRating: 'good',
        },
      },
      updatedAt: 1_700_000_999,
    });

    const migrated = importProgressJson(v1Payload);
    expect(migrated).toEqual({
      version: 2,
      completedActivities: ['de-kafka-dlq', 'mlops-vram-budget'],
      solvedDrills: {
        'drill-1': { attempts: 3, solvedAt: 1_700_000_111 },
      },
      cardReviews: {
        'card-1': {
          cardId: 'card-1',
          repetitions: 2,
          intervalDays: 6,
          easeFactor: 2.5,
          dueAt: 1_700_500_000,
          lastRating: 'good',
        },
      },
      completedChapters: [],
      quizScores: {},
      capstoneGrades: {},
      unlockAllCards: false,
      updatedAt: 1_700_000_999,
    });
  });

  it('round-trips valid v2 JSON and rejects malformed or schema-invalid JSON', () => {
    const snap = createInitialProgress(123456789);
    snap.completedActivities = ['de-kafka-dlq'];
    snap.solvedDrills['c1'] = { attempts: 2, solvedAt: 123456789 };
    snap.cardReviews['card-1'] = scheduleReview(undefined, 'card-1', 'good', 123456789);
    snap.completedChapters = ['ch-01-git', 'ch-02-storage'];
    snap.quizScores['ch-01-git'] = { score: 4, total: 5, passedAt: 123456789 };
    snap.unlockAllCards = true;
    snap.lastChapterId = 'ch-02-storage';
    snap.capstoneGrades['cap-act-1'] = {
      capstoneId: 'cap-act-1',
      mode: 'collab-local',
      graderAgent: 'asmodeus-grader-v2',
      totalScore: 92,
      maxScore: 100,
      passed: true,
      summary: 'Clean rebase history and passing contract tests.',
      rubricScores: [
        {
          criterionId: 'git-hygiene',
          label: 'Git History & Commits',
          score: 24,
          maxScore: 25,
          passed: true,
          notes: 'Atomic commits on feature branch.',
        },
      ],
      gitHygieneNotes: ['No force-push to main'],
      revisionRequests: [],
      gradedAt: 123456999,
    };

    const json = exportProgressJson(snap);
    const parsed = importProgressJson(json);
    expect(parsed).toEqual(snap);

    expect(() => importProgressJson('')).toThrow();
    expect(() => importProgressJson('{bad json')).toThrow();
    expect(() => importProgressJson(JSON.stringify({ version: 99 }))).toThrow();
    expect(() =>
      importProgressJson(
        JSON.stringify({
          version: 2,
          completedActivities: 'not-an-array',
          solvedDrills: {},
          cardReviews: {},
          completedChapters: [],
          quizScores: {},
          capstoneGrades: {},
          unlockAllCards: false,
          updatedAt: 1,
        }),
      ),
    ).toThrow();
    expect(() =>
      importProgressJson(
        JSON.stringify({
          version: 2,
          completedActivities: [],
          solvedDrills: {},
          cardReviews: {},
          completedChapters: [],
          quizScores: {
            'ch-1': { score: 6, total: 5, passedAt: 100 },
          },
          capstoneGrades: {},
          unlockAllCards: false,
          updatedAt: 1,
        }),
      ),
    ).toThrow();
    expect(() =>
      importProgressJson(
        JSON.stringify({
          version: 2,
          completedActivities: [],
          solvedDrills: {},
          cardReviews: {},
          completedChapters: [],
          quizScores: {},
          capstoneGrades: {},
          unlockAllCards: 'yes',
          updatedAt: 1,
        }),
      ),
    ).toThrow();
    expect(() =>
      importProgressJson(
        JSON.stringify({
          version: 2,
          completedActivities: [],
          solvedDrills: {},
          cardReviews: {},
          completedChapters: [],
          quizScores: {},
          capstoneGrades: {},
          unlockAllCards: false,
          lastChapterId: '',
          updatedAt: 1,
        }),
      ),
    ).toThrow();
  });

  it('validates CapstoneGradeJson payloads including optional markdown fences', () => {
    const validGrade: CapstoneGradeRecord = {
      capstoneId: 'cap-act-2',
      mode: 'collab-github',
      graderAgent: 'claude-reviewer',
      totalScore: 88,
      maxScore: 100,
      passed: true,
      summary: 'Strong partitioned Parquet + BigQuery layout.',
      rubricScores: [
        {
          criterionId: 'schema-design',
          label: 'Partitioned Schema',
          score: 45,
          maxScore: 50,
          passed: true,
          notes: 'Proper event_date partitioning.',
        },
      ],
      gitHygieneNotes: ['PR review resolved cleanly'],
      revisionRequests: ['Add DLQ replay test'],
      gradedAt: 1_700_000_500,
    };

    const parsedPlain = validateCapstoneGradeJson(JSON.stringify(validGrade));
    expect(parsedPlain).toEqual(validGrade);

    const fenced = '```json\n' + JSON.stringify(validGrade, null, 2) + '\n```';
    const parsedFenced = validateCapstoneGradeJson(fenced);
    expect(parsedFenced).toEqual(validGrade);

    expect(() => validateCapstoneGradeJson('')).toThrow();
    expect(() => validateCapstoneGradeJson('{invalid')).toThrow();
    expect(() =>
      validateCapstoneGradeJson(
        JSON.stringify({
          ...validGrade,
          rubricScores: [],
        }),
      ),
    ).toThrow();
    expect(() =>
      validateCapstoneGradeJson(
        JSON.stringify({
          ...validGrade,
          mode: 'invalid-mode',
        }),
      ),
    ).toThrow();
    expect(() =>
      validateCapstoneGradeJson(
        JSON.stringify({
          ...validGrade,
          capstoneId: '   ',
        }),
      ),
    ).toThrow();
  });

  it('handles missing window/localStorage gracefully in Node environment', () => {
    const loaded = loadProgress();
    expect(loaded.version).toBe(2);
    expect(loaded.completedChapters).toEqual([]);
    expect(loaded.unlockAllCards).toBe(false);
    expect(() => saveProgress(loaded)).not.toThrow();
  });

  it('enforces shared quiz pass thresholds, score bounds, and safe map keys', () => {
    expect(getQuizPassThreshold(0)).toBe(0);
    expect(getQuizPassThreshold(3)).toBe(2);
    expect(getQuizPassThreshold(50)).toBe(34);

    const overScored = {
      capstoneId: 'cap-01',
      mode: 'solo',
      graderAgent: 'ezra-reviewer',
      totalScore: 105,
      maxScore: 100,
      passed: true,
      summary: 'Over max score',
      rubricScores: [
        {
          criterionId: 'tests',
          label: 'Tests',
          score: 20,
          maxScore: 20,
          passed: true,
          notes: 'ok',
        },
      ],
      gradedAt: 1_700_000_000,
    };
    expect(() => validateCapstoneGradeJson(JSON.stringify(overScored))).toThrow(/exceeds "maxScore"/);

    const overItem = {
      ...overScored,
      totalScore: 90,
      rubricScores: [
        {
          criterionId: 'tests',
          label: 'Tests',
          score: 25,
          maxScore: 20,
          passed: true,
          notes: 'bad item score',
        },
      ],
    };
    expect(() => validateCapstoneGradeJson(JSON.stringify(overItem))).toThrow(/maxScore/);

    const protoPayload =
      '{"version":2,"completedActivities":[],"solvedDrills":{"__proto__":{"attempts":1,"solvedAt":100}},' +
      '"cardReviews":{},"completedChapters":[],"quizScores":{},"capstoneGrades":{},"unlockAllCards":false,"updatedAt":1}';
    expect(() => importProgressJson(protoPayload)).toThrow(/Invalid key/);

    const constructorPayload = JSON.stringify({
      version: 2,
      completedActivities: [],
      solvedDrills: {
        constructor: { attempts: 1, solvedAt: 100 },
      },
      cardReviews: {},
      completedChapters: [],
      quizScores: {},
      capstoneGrades: {},
      unlockAllCards: false,
      updatedAt: 1,
    });
    expect(() => importProgressJson(constructorPayload)).toThrow(/Invalid key/);

    const mismatchedCapstoneKey = JSON.stringify({
      version: 2,
      completedActivities: [],
      solvedDrills: {},
      cardReviews: {},
      completedChapters: [],
      quizScores: {},
      capstoneGrades: {
        'cap-01': {
          capstoneId: 'cap-02',
          mode: 'solo',
          graderAgent: 'ezra',
          totalScore: 85,
          maxScore: 100,
          passed: true,
          summary: 'ok',
          rubricScores: [
            {
              criterionId: 'c1',
              label: 'C1',
              score: 85,
              maxScore: 100,
              passed: true,
              notes: 'ok',
            },
          ],
          gitHygieneNotes: [],
          revisionRequests: [],
          gradedAt: 1_700_000_000,
        },
      },
      unlockAllCards: false,
      updatedAt: 1,
    });
    expect(() => importProgressJson(mismatchedCapstoneKey)).toThrow(/does not match capstoneId/);
  });

  it('enforces strict expectedCapstone rubric alignment, score sums, passingScore, and frugalLabProfile round-trip', () => {
    const contract = {
      id: 'cap-01',
      passingScore: 80,
      rubric: [
        { id: 'c1', maxScore: 60 },
        { id: 'c2', maxScore: 40 },
      ],
    };

    const validStrict = {
      capstoneId: 'cap-01',
      mode: 'solo' as const,
      graderAgent: 'ezra-reviewer',
      totalScore: 85,
      maxScore: 100,
      passed: true,
      summary: 'Solid pipeline and audit.',
      rubricScores: [
        { criterionId: 'c1', label: 'Core', score: 50, maxScore: 60, passed: true, notes: 'ok' },
        { criterionId: 'c2', label: 'Git', score: 35, maxScore: 40, passed: true, notes: 'ok' },
      ],
      gitHygieneNotes: [],
      revisionRequests: [],
      gradedAt: 1_700_000_000,
    };

    expect(validateCapstoneGradeJson(JSON.stringify(validStrict), contract).totalScore).toBe(85);

    expect(() =>
      validateCapstoneGradeJson(JSON.stringify({ ...validStrict, capstoneId: 'cap-99' }), contract),
    ).toThrow(/does not match expected/);

    expect(() =>
      validateCapstoneGradeJson(JSON.stringify({ ...validStrict, totalScore: 95 }), contract),
    ).toThrow(/does not equal sum of rubricScores/);

    expect(() =>
      validateCapstoneGradeJson(
        JSON.stringify({
          ...validStrict,
          totalScore: 70,
          passed: true,
          rubricScores: [
            { criterionId: 'c1', label: 'Core', score: 40, maxScore: 60, passed: false, notes: 'low' },
            { criterionId: 'c2', label: 'Git', score: 30, maxScore: 40, passed: true, notes: 'ok' },
          ],
        }),
        contract,
      ),
    ).toThrow(/below passing threshold/);

    expect(() =>
      validateCapstoneGradeJson(
        JSON.stringify({
          ...validStrict,
          rubricScores: [
            { criterionId: 'c1', label: 'Core', score: 50, maxScore: 60, passed: true, notes: 'ok' },
            { criterionId: 'unknown', label: 'Bad', score: 35, maxScore: 40, passed: true, notes: 'ok' },
          ],
        }),
        contract,
      ),
    ).toThrow(/Unknown criterionId/);

    const snap = createInitialProgress(1_700_000_123);
    snap.frugalLabProfile = false;
    const roundTripped = importProgressJson(exportProgressJson(snap));
    expect(roundTripped.frugalLabProfile).toBe(false);

    expect(() =>
      importProgressJson(
        JSON.stringify({
          ...createInitialProgress(1),
          frugalLabProfile: 'enterprise',
        }),
      ),
    ).toThrow(/frugalLabProfile/);
  });

  it('round-trips role tracks, GCP budget mode, diagnostic results, interview history & cloud audits while blocking invalid/prototype-polluting payloads', () => {
    const snap = createInitialProgress(1_700_000_555);
    snap.activeRoleTrack = 'applied-genai';
    snap.gcpBudgetMode = 'gdp-10-monthly';
    snap.diagnosticResult = {
      takenAt: 1_700_000_600,
      totalCorrect: 13,
      totalQuestions: 16,
      actScores: {
        'act-0': { correct: 2, total: 2 },
        'act-6': { correct: 1, total: 2 },
      },
      recommendedChapters: ['ch-6-2', 'ch-6-4'],
    };
    snap.interviewHistory = [
      {
        takenAt: 1_700_000_700,
        durationSec: 1420,
        scorePct: 86,
        drillsPassed: 2,
        sqlPassed: 2,
        designPassed: 1,
        cardsReviewed: 4,
      },
    ];
    snap.cloudLabAudits = {
      'lab-01-zero-idle': {
        labId: 'lab-01-zero-idle',
        projectId: 'beelzebub-gdp-sandbox',
        zeroBillableIdle: true,
        auditedAt: 1_700_000_800,
        auditDigest: 'sha256:abc123def456',
        violationsCount: 0,
      },
    };

    const roundTripped = importProgressJson(exportProgressJson(snap));
    expect(roundTripped).toEqual(snap);

    expect(() =>
      importProgressJson(
        JSON.stringify({
          ...snap,
          activeRoleTrack: 'vp-engineering',
        }),
      ),
    ).toThrow(/activeRoleTrack/);

    expect(() =>
      importProgressJson(
        JSON.stringify({
          ...snap,
          gcpBudgetMode: 'unlimited-enterprise',
        }),
      ),
    ).toThrow(/gcpBudgetMode/);

    expect(() =>
      importProgressJson(
        JSON.stringify({
          ...snap,
          diagnosticResult: {
            ...snap.diagnosticResult,
            totalQuestions: 0,
          },
        }),
      ),
    ).toThrow(/totalQuestions/);

    expect(() =>
      importProgressJson(
        JSON.stringify({
          ...snap,
          diagnosticResult: {
            ...snap.diagnosticResult,
            actScores: { 'act-0': { correct: 3, total: 2 } },
          },
        }),
      ),
    ).toThrow(/diagnosticResult\.actScores/);

    expect(() =>
      importProgressJson(
        JSON.stringify({
          ...snap,
          interviewHistory: [
            {
              ...snap.interviewHistory![0],
              durationSec: -10,
            },
          ],
        }),
      ),
    ).toThrow(/durationSec/);

    expect(() =>
      importProgressJson(
        JSON.stringify({
          ...snap,
          cloudLabAudits: {
            'lab-01-zero-idle': {
              ...snap.cloudLabAudits!['lab-01-zero-idle'],
              labId: 'lab-99-mismatch',
            },
          },
        }),
      ),
    ).toThrow(/does not match labId/);

    // Prototype pollution guards inside diagnosticResult.actScores & cloudLabAudits
    const protoActPayload =
      '{"version":2,"completedActivities":[],"solvedDrills":{},"cardReviews":{},' +
      '"completedChapters":[],"quizScores":{},"capstoneGrades":{},"unlockAllCards":false,' +
      '"diagnosticResult":{"takenAt":100,"totalCorrect":1,"totalQuestions":2,' +
      '"actScores":{"__proto__":{"correct":1,"total":2}},"recommendedChapters":[]},"updatedAt":1}';
    expect(() => importProgressJson(protoActPayload)).toThrow(/Invalid key/);

    expect(() =>
      importProgressJson(
        JSON.stringify({
          ...snap,
          diagnosticResult: {
            ...snap.diagnosticResult!,
            actScores: { constructor: { correct: 1, total: 2 } },
          },
        }),
      ),
    ).toThrow(/Invalid key/);

    const protoAuditPayload =
      '{"version":2,"completedActivities":[],"solvedDrills":{},"cardReviews":{},' +
      '"completedChapters":[],"quizScores":{},"capstoneGrades":{},"unlockAllCards":false,' +
      '"cloudLabAudits":{"__proto__":{"labId":"__proto__","projectId":"p","zeroBillableIdle":true,"auditedAt":1,"auditDigest":"d","violationsCount":0}},"updatedAt":1}';
    expect(() => importProgressJson(protoAuditPayload)).toThrow(/Invalid key/);

    expect(() =>
      importProgressJson(
        JSON.stringify({
          ...snap,
          cloudLabAudits: {
            prototype: {
              labId: 'prototype',
              projectId: 'p',
              zeroBillableIdle: true,
              auditedAt: 1,
              auditDigest: 'd',
              violationsCount: 0,
            },
          },
        }),
      ),
    ).toThrow(/Invalid key/);
  });

  it('validates CLOUD_AUDIT.json in raw camelCase and fenced snake_case formats with expectedLabId checks', () => {
    const rawCamel = JSON.stringify({
      labId: 'lab-01-zero-idle',
      projectId: 'beelzebub-gdp-10',
      zeroBillableIdle: true,
      auditedAt: 1_700_000_900,
      auditDigest: 'sha256:00112233',
      violationsCount: 0,
    });
    const parsedCamel = validateCloudAuditJson(rawCamel, 'lab-01-zero-idle');
    expect(parsedCamel).toEqual({
      labId: 'lab-01-zero-idle',
      projectId: 'beelzebub-gdp-10',
      zeroBillableIdle: true,
      auditedAt: 1_700_000_900,
      auditDigest: 'sha256:00112233',
      violationsCount: 0,
    });

    const fencedSnake =
      '```json\n' +
      JSON.stringify(
        {
          lab_id: 'lab-02-bq-rag',
          project_id: 'beelzebub-gdp-10',
          zero_billable_idle: false,
          audited_at: '2026-11-24T01:00:00.000Z',
          audit_digest: 'sha256:deadbeef',
          violations: ['Cloud Run min-instances=1 detected', 'NAT gateway active'],
        },
        null,
        2,
      ) +
      '\n```';
    const parsedSnake = validateCloudAuditJson(fencedSnake, 'lab-02-bq-rag');
    expect(parsedSnake.labId).toBe('lab-02-bq-rag');
    expect(parsedSnake.projectId).toBe('beelzebub-gdp-10');
    expect(parsedSnake.zeroBillableIdle).toBe(false);
    expect(parsedSnake.auditDigest).toBe('sha256:deadbeef');
    expect(parsedSnake.violationsCount).toBe(2);
    expect(parsedSnake.auditedAt).toBe(Date.parse('2026-11-24T01:00:00.000Z'));

    expect(() => validateCloudAuditJson(fencedSnake, 'lab-01-zero-idle')).toThrow(
      /does not match expected/,
    );
    expect(() =>
      validateCloudAuditJson(
        JSON.stringify({
          labId: 'lab-01-zero-idle',
          projectId: 'beelzebub-gdp-10',
          zeroBillableIdle: true,
          auditedAt: 1_700_000_900,
          auditDigest: 'sha256:bad',
          violationsCount: 2,
        }),
      ),
    ).toThrow(/zeroBillableIdle|violations/i);
    expect(() =>
      validateCloudAuditJson(
        JSON.stringify({
          labId: 'lab-01-zero-idle',
          projectId: 'beelzebub-gdp-10',
          zeroBillableIdle: false,
          auditedAt: 1_700_000_900,
          auditDigest: 'sha256:bad',
          violationsCount: 1,
          violations: ['v1', 'v2'],
        }),
      ),
    ).toThrow(/violations/i);
    expect(() =>
      validateCloudAuditJson(
        '{"labId":"__proto__","projectId":"p","zeroBillableIdle":true,"auditedAt":1,"auditDigest":"d","violationsCount":0}',
      ),
    ).toThrow(/Invalid key/);
    expect(() => validateCloudAuditJson('')).toThrow();
    expect(() => validateCloudAuditJson('{bad')).toThrow();
  });
});
