import { describe, it, expect } from 'vitest';
import { ALL_CHAPTERS } from '../curriculum/registry';
import { CHAOS_DRILLS } from '../data/chaosDrills';
import { FLASHCARDS } from '../data/flashcards';
import {
  deterministicShuffleOptions,
  evaluateDiagnosticHypothesis,
  extractFallbackKeywords,
} from '../engines/assessmentEngine';
import {
  ROLE_TRACKS,
  ROLE_TRACK_LIST,
  buildDiagnosticExam,
  buildInterviewSprint,
  resolveRoleTrackChapters,
  scoreDiagnosticExam,
  scoreInterviewSprint,
} from '../engines/interviewEngine';
import {
  DESIGN_PUSHBACK_SCENARIOS,
  SQL_CRUCIBLE_CHALLENGES,
  evaluateDesignDefense,
  evaluateSqlAttempt,
  stripSqlComments,
} from '../engines/sqlCrucibleEngine';
import { runSqlChallengeInSqlite } from '../utils/browserSqlRunner';

describe('assessmentEngine deterministic shuffle & diagnostic hypothesis evaluation', () => {
  const sampleOptions = [
    { id: 'a', label: 'First option' },
    { id: 'b', label: 'Second option' },
    { id: 'c', label: 'Third option' },
    { id: 'd', label: 'Fourth option' },
  ];

  it('shuffles options deterministically without mutating input and varies order across seeds', () => {
    const first = deterministicShuffleOptions('ch-0-1:q-1:0', sampleOptions);
    const second = deterministicShuffleOptions('ch-0-1:q-1:0', sampleOptions);
    expect(first).toEqual(second);
    expect(first).not.toBe(sampleOptions);
    expect(sampleOptions.map((o) => o.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(first.map((o) => o.id).sort()).toEqual(['a', 'b', 'c', 'd']);

    const orders = new Set<string>();
    for (let seed = 0; seed < 12; seed += 1) {
      orders.add(
        deterministicShuffleOptions(`ch-0-1:q-1:${seed}`, sampleOptions)
          .map((o) => o.id)
          .join(','),
      );
    }
    expect(orders.size).toBeGreaterThanOrEqual(4);
  });

  it('extracts domain keywords and gates short or vague hypotheses before unlocking options', () => {
    const fallback = extractFallbackKeywords(
      'Single listener advertises internal Docker DNS kafka hostname instead of localhost.',
    );
    expect(fallback).toContain('listener');
    expect(fallback).toContain('docker');
    expect(fallback).not.toContain('instead');

    const tooShort = evaluateDiagnosticHypothesis('bad dns', fallback);
    expect(tooShort.passed).toBe(false);
    expect(tooShort.minCharsMet).toBe(false);

    const vague = evaluateDiagnosticHypothesis(
      'Something is broken with the network configuration right now.',
      fallback,
    );
    expect(vague.passed).toBe(false);
    expect(vague.minCharsMet).toBe(true);
    expect(vague.matchedKeywords).toEqual([]);

    const specific = evaluateDiagnosticHypothesis(
      'The broker advertised listener points host producers at internal Docker DNS instead of localhost.',
      ['advertised', 'listener', 'docker'],
    );
    expect(specific.passed).toBe(true);
    expect(specific.matchedKeywords.length).toBeGreaterThanOrEqual(2);
  });
});

describe('sqlCrucibleEngine SQL & System-Design pushback assessment', () => {
  it('strips SQL comments while preserving string literals', () => {
    const stripped = stripSqlComments(
      `SELECT '-- not a comment' AS tag -- real comment\n/* block ROW_NUMBER() */ FROM orders`,
    );
    expect(stripped).toContain("'-- not a comment'");
    expect(stripped).not.toContain('real comment');
    expect(stripped).not.toContain('ROW_NUMBER()');
  });

  it('rejects all 8 starter/comment-bypass SQL attempts and passes all 8 reference solutions', () => {
    expect(SQL_CRUCIBLE_CHALLENGES).toHaveLength(8);
    for (const ch of SQL_CRUCIBLE_CHALLENGES) {
      const starterRes = evaluateSqlAttempt(ch.id, ch.starterSql);
      expect(starterRes.passed, `${ch.id} starter should fail`).toBe(false);

      const commentOnly = `-- ${ch.referenceSql.replace(/\n/g, '\n-- ')}\nSELECT 1;`;
      const bypassRes = evaluateSqlAttempt(ch.id, commentOnly);
      expect(bypassRes.passed, `${ch.id} comment bypass should fail`).toBe(false);

      const refRes = evaluateSqlAttempt(ch.id, ch.referenceSql);
      expect(refRes.passed, `${ch.id} reference should pass: ${refRes.summary}`).toBe(true);
      expect(refRes.scorePct).toBe(100);
      expect(refRes.antiPatternsTriggered).toEqual([]);

      const sqliteRefRes = evaluateSqlAttempt(ch.id, ch.sqliteReferenceSql);
      expect(
        sqliteRefRes.passed,
        `${ch.id} sqliteReference should pass: ${sqliteRefRes.summary}`,
      ).toBe(true);
      expect(sqliteRefRes.scorePct).toBe(100);
      expect(sqliteRefRes.antiPatternsTriggered).toEqual([]);
    }
  });

  it('rejects short drafts and scores all 5 Staff system-design pushback model answers', () => {
    expect(DESIGN_PUSHBACK_SCENARIOS).toHaveLength(5);
    for (const sc of DESIGN_PUSHBACK_SCENARIOS) {
      const shortRes = evaluateDesignDefense(sc.id, 'Use Postgres and Redis with Kubernetes.');
      expect(shortRes.passed, `${sc.id} short response should fail`).toBe(false);

      const modelRes = evaluateDesignDefense(sc.id, sc.modelAnswer);
      expect(modelRes.passed, `${sc.id} model answer should pass: ${modelRes.feedback}`).toBe(true);
      expect(modelRes.scorePct).toBeGreaterThanOrEqual(80);
      expect(modelRes.missingPrompts).toEqual([]);
    }
  });

  it('rejects malformed SQL and supports QUALIFY, DISTINCT ON, nested parens, DATE literals, and CTE joins', () => {
    const missingFromRes = evaluateSqlAttempt(
      'sql-window-dedup',
      'WITH x AS (SELECT ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY version DESC)) WHERE rn = 1',
    );
    expect(missingFromRes.passed).toBe(false);
    expect(missingFromRes.failedChecks.length).toBeGreaterThan(0);

    const qualifyRes = evaluateSqlAttempt(
      'sql-window-dedup',
      `SELECT event_id, order_id, version, status, event_ts
       FROM order_cdc_events
       QUALIFY ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY version DESC, event_ts DESC) = 1;`,
    );
    expect(qualifyRes.passed, qualifyRes.summary).toBe(true);
    expect(qualifyRes.scorePct).toBe(100);

    const distinctOnRes = evaluateSqlAttempt(
      'sql-window-dedup',
      `SELECT DISTINCT ON (order_id)
         event_id, order_id, version, status, event_ts
       FROM order_cdc_events
       ORDER BY order_id, version DESC, event_ts DESC;`,
    );
    expect(distinctOnRes.passed, distinctOnRes.summary).toBe(true);
    expect(distinctOnRes.scorePct).toBe(100);

    const nestedSessionRes = evaluateSqlAttempt(
      'sql-sessionization-30m',
      `WITH lagged AS (
         SELECT
           event_id,
           user_id,
           event_ts,
           page,
           LAG(event_ts) OVER (PARTITION BY user_id ORDER BY event_ts) AS prev_ts
         FROM clickstream
       )
       SELECT
         event_id,
         user_id,
         event_ts,
         page,
         SUM(CASE WHEN prev_ts IS NULL OR (event_ts - prev_ts) > INTERVAL '30 minutes' THEN 1 ELSE 0 END) OVER (PARTITION BY user_id ORDER BY event_ts) AS session_seq
       FROM lagged;`,
    );
    expect(nestedSessionRes.passed, nestedSessionRes.summary).toBe(true);
    expect(nestedSessionRes.scorePct).toBe(100);

    const dateLiteralBtreeRes = evaluateSqlAttempt(
      'sql-sargable-btree',
      `SELECT entry_id, merchant_id, created_at, amount_cents
       FROM ledger_entries
       WHERE merchant_id = 'm_8842'
         AND created_at >= DATE '2026-11-20'
         AND created_at < DATE '2026-11-21';`,
    );
    expect(dateLiteralBtreeRes.passed, dateLiteralBtreeRes.summary).toBe(true);
    expect(dateLiteralBtreeRes.scorePct).toBe(100);

    const cteJoinCohortRes = evaluateSqlAttempt(
      'sql-retention-cohort',
      `WITH cohorts AS (
         SELECT user_id, DATE_TRUNC('month', signup_ts) AS cohort_month
         FROM users
       ),
       ev AS (
         SELECT user_id, DATE_TRUNC('month', event_ts) AS activity_month
         FROM user_events
       )
       SELECT
         c.cohort_month,
         ev.activity_month,
         COUNT(DISTINCT c.user_id) AS cohort_users,
         COUNT(DISTINCT ev.user_id) AS retained_users
       FROM cohorts c
       LEFT JOIN ev
         ON c.user_id = ev.user_id
         AND ev.activity_month >= c.cohort_month
       GROUP BY c.cohort_month, ev.activity_month;`,
    );
    expect(cteJoinCohortRes.passed, cteJoinCohortRes.summary).toBe(true);
    expect(cteJoinCohortRes.scorePct).toBe(100);
  });

  it('executes all 8 SQL Crucible challenges in SQLite WASM, verifies B-Tree index seek, and blocks DDL', async () => {
    for (const ch of SQL_CRUCIBLE_CHALLENGES) {
      const refRun = await runSqlChallengeInSqlite(ch, ch.sqliteReferenceSql);
      expect(refRun.ok, `${ch.id} SQLite reference failed: ${refRun.feedback} (${refRun.error ?? ''})`).toBe(true);
      expect(refRun.rowMatch, `${ch.id} rowMatch`).toBe(true);
      if (ch.id === 'sql-sargable-btree') {
        expect(refRun.indexSeekUsed).toBe(true);
        expect(refRun.explainPlan.length).toBeGreaterThan(0);
      }
      if (ch.id === 'sql-retention-cohort') {
        const octRows = refRun.rows.filter((row) => row[0] === '2026-10-01');
        expect(octRows).toHaveLength(3);
        for (const row of octRows) {
          expect(row[2]).toBe(3);
        }
      }

      const starterRun = await runSqlChallengeInSqlite(ch, ch.starterSql);
      expect(starterRun.ok, `${ch.id} starterSql must not pass in SQLite`).toBe(false);
    }

    const dropAttempt = await runSqlChallengeInSqlite(
      SQL_CRUCIBLE_CHALLENGES[0],
      'DROP TABLE order_cdc_events;',
    );
    expect(dropAttempt.ok).toBe(false);
    expect(dropAttempt.error).toMatch(/blocked/i);

    const safeStringLiteral = await runSqlChallengeInSqlite(
      SQL_CRUCIBLE_CHALLENGES[0],
      `-- DROP TABLE mentioned in comment only\nSELECT REPLACE('DROP TABLE safe', 'DROP', 'KEEP') AS note;`,
    );
    expect(safeStringLiteral.error ?? '').not.toMatch(/blocked/i);
    expect(safeStringLiteral.rows).toEqual([['KEEP TABLE safe']]);

    const materializedCte = evaluateSqlAttempt(
      'sql-window-dedup',
      `WITH ranked AS MATERIALIZED (
         SELECT event_id, order_id, version, status, event_ts,
                ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY version DESC, event_ts DESC) AS rn
         FROM order_cdc_events
       )
       SELECT event_id, order_id, version, status, event_ts FROM ranked WHERE rn = 1;`,
    );
    expect(materializedCte.passed, materializedCte.summary).toBe(true);
  });

  it('blocks keyword-stuffed and duplicate structured design defense responses while passing substantive ones', () => {
    const stuffed = evaluateDesignDefense(
      'design-fintech-ledger',
      'idempotency decimal outbox shard rpo ' + 'a'.repeat(60),
    );
    expect(stuffed.passed).toBe(false);
    expect(stuffed.scorePct).toBeLessThanOrEqual(40);
    expect((stuffed.qualityFlags ?? []).length).toBeGreaterThan(0);

    const duplicatedStructured = evaluateDesignDefense('design-fintech-ledger', {
      0: 'Enforce idempotency keys using a unique constraint so retries never double-post and decimal minor units avoid rounding drift.',
      1: 'Enforce idempotency keys using a unique constraint so retries never double-post and decimal minor units avoid rounding drift.',
      2: 'Enforce idempotency keys using a unique constraint so retries never double-post and decimal minor units avoid rounding drift.',
    });
    expect(duplicatedStructured.passed).toBe(false);
    expect(duplicatedStructured.scorePct).toBeLessThanOrEqual(40);
    expect(duplicatedStructured.qualityFlags?.some((f) => /Duplicate/i.test(f))).toBe(true);

    const substantiveStructured = evaluateDesignDefense('design-fintech-ledger', {
      0: 'Enforce a client-supplied idempotency key backed by a unique constraint inside the database transaction so concurrent 4G retries return the stored receipt instead of double-posting.',
      1: 'Binary floats introduce rounding errors under base-10 arithmetic, whereas storing amounts as integer minor units (cents) or fixed-point DECIMAL(18,4) ensures exact audit reconciliation.',
      2: 'Write domain mutations and an outbox row atomically in the same commit, tail WAL changes via Debezium CDC, shard horizontally by consistent hashing on account_id, and maintain synchronous quorum replicas with continuous WAL PITR for sub-minute RPO and rapid RTO.',
    });
    expect(substantiveStructured.passed, substantiveStructured.feedback).toBe(true);
    expect(substantiveStructured.scorePct).toBe(100);
    expect(substantiveStructured.qualityFlags).toEqual([]);
  });
});

describe('interviewEngine role tracks, diagnostic exam & sprint', () => {
  it('separates core vs elective chapters cleanly across all 5 ROLE_TRACKS', () => {
    expect(ROLE_TRACK_LIST).toHaveLength(5);
    const fullStaff = resolveRoleTrackChapters('full-staff', ALL_CHAPTERS);
    expect(fullStaff).toHaveLength(ALL_CHAPTERS.length);

    const specializedIds = ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'] as const;
    for (const trackId of specializedIds) {
      const core = resolveRoleTrackChapters(trackId, ALL_CHAPTERS);
      const coreSet = new Set(core.map((c) => c.id));
      const electives = ALL_CHAPTERS.filter((c) => !coreSet.has(c.id));

      expect(core.length).toBe(ROLE_TRACKS[trackId].coreChapterIds.length);
      expect(core.length).toBeGreaterThan(15);
      expect(electives.length).toBeGreaterThan(15);
      expect(core.length + electives.length).toBe(ALL_CHAPTERS.length);
    }
  });

  it('builds deterministic 16-question diagnostic exams and recommends weak chapters', () => {
    const examA = buildDiagnosticExam(ALL_CHAPTERS, 42);
    const examB = buildDiagnosticExam(ALL_CHAPTERS, 42);
    expect(examA).toHaveLength(16);
    expect(examA).toEqual(examB);

    const allCorrect: Record<string, string> = {};
    const partialAnswers: Record<string, string> = {};
    examA.forEach((item, idx) => {
      allCorrect[item.examQuestionId] = item.correctOptionId;
      if (idx >= 4) {
        partialAnswers[item.examQuestionId] = item.correctOptionId;
      } else {
        const wrong = item.options.find((o) => o.id !== item.correctOptionId)!;
        partialAnswers[item.examQuestionId] = wrong.id;
      }
    });

    const perfectScore = scoreDiagnosticExam(examA, allCorrect, ALL_CHAPTERS, 1_700_000_000);
    expect(perfectScore.totalCorrect).toBe(16);
    expect(perfectScore.totalQuestions).toBe(16);
    expect(perfectScore.readinessScorePct).toBe(100);
    expect(perfectScore.recommendedChapters).toEqual([]);

    const partialScore = scoreDiagnosticExam(examA, partialAnswers, ALL_CHAPTERS, 1_700_000_000);
    expect(partialScore.totalCorrect).toBe(12);
    expect(partialScore.readinessScorePct).toBe(75);
    expect(Object.keys(partialScore.actScores)).toHaveLength(8);
    expect(partialScore.recommendedChapters.length).toBeGreaterThan(0);
    expect(partialScore.recommendedChapters).toContain(examA[0].chapterId);
  });

  it('builds deterministic 30-minute mixed interview sprints and scores them accurately', () => {
    const sprint = buildInterviewSprint(
      7,
      CHAOS_DRILLS,
      SQL_CRUCIBLE_CHALLENGES,
      DESIGN_PUSHBACK_SCENARIOS,
      FLASHCARDS,
    );
    const sprintDup = buildInterviewSprint(
      7,
      CHAOS_DRILLS,
      SQL_CRUCIBLE_CHALLENGES,
      DESIGN_PUSHBACK_SCENARIOS,
      FLASHCARDS,
    );
    expect(sprint).toEqual(sprintDup);
    expect(sprint.timeBudgetSec).toBe(1800);
    expect(sprint.drills).toHaveLength(2);
    expect(sprint.sqlChallenges).toHaveLength(2);
    expect(sprint.designScenario).not.toBeNull();
    expect(sprint.flashcards).toHaveLength(5);

    const drillAnswers: Record<string, string> = {};
    for (const item of sprint.drills) {
      drillAnswers[item.drill.id] = item.drill.correctOptionId;
    }
    const sqlAnswers: Record<string, string> = {};
    for (const ch of sprint.sqlChallenges) {
      sqlAnswers[ch.id] = ch.referenceSql;
    }

    const perfectResult = scoreInterviewSprint({
      sprint,
      drillAnswers,
      sqlAnswers,
      designAnswer: sprint.designScenario!.modelAnswer,
      flashcardRecallCorrectIds: sprint.flashcards.map((c) => c.id),
      durationSec: 1200,
      takenAt: 1_700_000_500,
    });
    expect(perfectResult.scorePct).toBe(100);
    expect(perfectResult.readinessBand).toBe('Hire / Staff Ready');
    expect(perfectResult.sectionBreakdown.drills).toEqual({ passed: 2, total: 2 });
    expect(perfectResult.sectionBreakdown.sql).toEqual({ passed: 2, total: 2 });
    expect(perfectResult.sectionBreakdown.design).toEqual({ passed: 1, total: 1, scorePct: 100 });
    expect(perfectResult.sectionBreakdown.flashcards).toEqual({ passed: 5, total: 5 });

    const failingResult = scoreInterviewSprint({
      sprint,
      drillAnswers: {},
      sqlAnswers: {},
      designAnswer: 'too short',
      flashcardRecallCorrectIds: [],
      durationSec: 300,
      takenAt: 1_700_000_600,
    });
    expect(failingResult.scorePct).toBeLessThan(55);
    expect(failingResult.readinessBand).toBe('Not Ready');
    expect(failingResult.feedback.length).toBeGreaterThanOrEqual(4);
  });
});
