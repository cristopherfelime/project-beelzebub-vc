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
  INTERVIEW_SPRINT_SCORING_VERSION,
  ROLE_TRACKS,
  ROLE_TRACK_LIST,
  buildDiagnosticExam,
  buildInterviewSprint,
  createSprintAttemptCoordinator,
  evaluateSprintOutcomePolicy,
  resolveRoleTrackChapters,
  scoreDiagnosticExam,
  scoreInterviewSprint,
} from '../engines/interviewEngine';
import {
  DESIGN_PUSHBACK_SCENARIOS,
  SQL_CRUCIBLE_CHALLENGES,
  detectUnsupportedSqliteDialect,
  evaluateDesignDefense,
  evaluateSqlAttempt,
  stripSqlComments,
} from '../engines/sqlCrucibleEngine';
import {
  SQL_CRUCIBLE_FIXTURE_VERSION,
  SQL_CRUCIBLE_HELD_OUT_FIXTURES,
} from '../data/sqlCrucibleFixtures';
import { runSqlChallengeInSqlite } from '../utils/browserSqlRunner';
import {
  ACTIVE_SQL_FIXTURE_VERSION,
  gradeSqlSubmission,
} from '../utils/gradeSqlSubmission';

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
      // Prerequisite-complete role plans (capstone prep paths) leave >= 10 true electives per role.
      expect(electives.length).toBeGreaterThanOrEqual(10);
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

  it('A1 execution grader verifies all 8 references across held-out fixtures, passes equivalent SQL, and catches every defect class', async () => {
    expect(ACTIVE_SQL_FIXTURE_VERSION).toBe(SQL_CRUCIBLE_FIXTURE_VERSION);

    for (const ch of SQL_CRUCIBLE_CHALLENGES) {
      expect(SQL_CRUCIBLE_HELD_OUT_FIXTURES[ch.id]?.length ?? 0).toBeGreaterThanOrEqual(2);

      const refReceipt = await gradeSqlSubmission({
        attemptId: `test-ref:${ch.id}`,
        challengeId: ch.id,
        sql: ch.sqliteReferenceSql,
        fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
      });
      expect(refReceipt.outcome, `${ch.id}: ${refReceipt.feedback}`).toBe('correct');
      expect(refReceipt.passed).toBe(true);
      expect(refReceipt.casesPassed).toBe(refReceipt.casesTotal);
      expect(refReceipt.casesTotal).toBeGreaterThanOrEqual(3);

      // All 7 read-only challenges truncated with LIMIT 1 must fail execution grading
      if (!ch.allowDml) {
        const truncated = `${ch.sqliteReferenceSql.trim().replace(/;+\s*$/, '')} LIMIT 1;`;
        const truncReceipt = await gradeSqlSubmission({
          attemptId: `test-limit1:${ch.id}`,
          challengeId: ch.id,
          sql: truncated,
          fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
        });
        expect(truncReceipt.outcome, `${ch.id} LIMIT 1 must fail`).toBe('incorrect');
        expect(truncReceipt.passed).toBe(false);
        expect(truncReceipt.diagnosticCategory).toBe('row_count_mismatch');
      }
    }

    // Equivalent SQL rewrite without ROW_NUMBER() passes execution grading on all 3 cases
    const equivalentDedup = `
      SELECT e.event_id, e.order_id, e.version, e.status, e.event_ts
      FROM order_cdc_events e
      WHERE NOT EXISTS (
        SELECT 1
        FROM order_cdc_events newer
        WHERE newer.order_id = e.order_id
          AND (
            newer.version > e.version
            OR (newer.version = e.version AND newer.event_ts > e.event_ts)
          )
      );
    `;
    const equivReceipt = await gradeSqlSubmission({
      attemptId: 'test-equiv-dedup',
      challengeId: 'sql-window-dedup',
      sql: equivalentDedup,
      fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
    });
    expect(equivReceipt.outcome, equivReceipt.feedback).toBe('correct');
    expect(equivReceipt.passed).toBe(true);
    expect(equivReceipt.casesPassed).toBe(3);

    // Hardcoding primary example rows passes Case 0 but fails held-out cases
    const hardcodedPrimary = `
      SELECT 'ev-103' AS event_id, 'ord-A' AS order_id, 3 AS version, 'SETTLED' AS status, '2026-11-20 10:05:00' AS event_ts
      UNION ALL
      SELECT 'ev-202', 'ord-B', 2, 'REFUNDED', '2026-11-20 11:10:00';
    `;
    const hardcodedReceipt = await gradeSqlSubmission({
      attemptId: 'test-hardcoded',
      challengeId: 'sql-window-dedup',
      sql: hardcodedPrimary,
      fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
    });
    expect(hardcodedReceipt.outcome).toBe('incorrect');
    expect(hardcodedReceipt.passed).toBe(false);
    expect(hardcodedReceipt.diagnosticCategory).toBe('held_out_case_failed');
    expect(hardcodedReceipt.casesPassed).toBe(1);

    // Exact columns & row count with one wrong value must fail
    const wrongValueSql = `
      WITH ranked AS (
        SELECT event_id, order_id, version,
               CASE WHEN order_id = 'ord-A' THEN 'WRONG_STATUS' ELSE status END AS status,
               event_ts,
               ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY version DESC, event_ts DESC) AS rn
        FROM order_cdc_events
      )
      SELECT event_id, order_id, version, status, event_ts FROM ranked WHERE rn = 1;
    `;
    const wrongValReceipt = await gradeSqlSubmission({
      attemptId: 'test-wrong-val',
      challengeId: 'sql-window-dedup',
      sql: wrongValueSql,
      fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
    });
    expect(wrongValReceipt.outcome).toBe('incorrect');
    expect(wrongValReceipt.diagnosticCategory).toBe('value_or_null_mismatch');

    // Wrong column alias fails with column_mismatch
    const wrongColReceipt = await gradeSqlSubmission({
      attemptId: 'test-wrong-col',
      challengeId: 'sql-window-dedup',
      sql: 'SELECT event_id AS id, order_id, version, status, event_ts FROM order_cdc_events LIMIT 2;',
      fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
    });
    expect(wrongColReceipt.diagnosticCategory).toBe('column_mismatch');

    // Duplicate rows fail with duplicate_rows
    const dupRowsReceipt = await gradeSqlSubmission({
      attemptId: 'test-dups',
      challengeId: 'sql-window-dedup',
      sql: 'SELECT event_id, order_id, version, status, event_ts FROM order_cdc_events UNION ALL SELECT event_id, order_id, version, status, event_ts FROM order_cdc_events;',
      fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
    });
    expect(dupRowsReceipt.diagnosticCategory).toBe('duplicate_rows');

    // Wrong ordering on ordered challenge fails with order_mismatch
    const wrongOrderGaps = SQL_CRUCIBLE_CHALLENGES.find((c) => c.id === 'sql-gaps-islands')!
      .sqliteReferenceSql.replace(
        'ORDER BY merchant_id, streak_start;',
        'ORDER BY merchant_id DESC, streak_start DESC;',
      );
    const orderReceipt = await gradeSqlSubmission({
      attemptId: 'test-wrong-order',
      challengeId: 'sql-gaps-islands',
      sql: wrongOrderGaps,
      fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
    });
    expect(orderReceipt.diagnosticCategory).toBe('order_mismatch');

    // Correct rows without B-Tree index seek fails with index_scan_missing
    const noIndexBtree = `
      SELECT entry_id, merchant_id, created_at, amount_cents
      FROM ledger_entries
      WHERE merchant_id = 'm_8842'
        AND substr(created_at, 1, 10) = '2026-11-20';
    `;
    const noIndexReceipt = await gradeSqlSubmission({
      attemptId: 'test-no-index',
      challengeId: 'sql-sargable-btree',
      sql: noIndexBtree,
      fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
    });
    expect(noIndexReceipt.passed).toBe(false);
    expect(noIndexReceipt.diagnosticCategory).toBe('index_scan_missing');

    // 8th challenge (SCD2 DML): wrong post-transaction state fails cleanly; non-atomic fails mandatory constraint
    const badDmlReceipt = await gradeSqlSubmission({
      attemptId: 'test-bad-scd2',
      challengeId: 'sql-scd2-multichange',
      sql: `BEGIN;
        INSERT INTO dim_customer_scd2 (customer_id, tier, valid_from, valid_to, is_current)
        SELECT customer_id, tier, updated_at, NULL, 1 FROM stg_customer_updates;
      COMMIT;`,
      fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
    });
    expect(badDmlReceipt.passed).toBe(false);
    expect(badDmlReceipt.diagnosticCategory).toBe('dml_postcondition_mismatch');

    const nonAtomicScd2 = SQL_CRUCIBLE_CHALLENGES.find((c) => c.id === 'sql-scd2-multichange')!
      .sqliteReferenceSql.replace(/\bBEGIN;\s*/i, '')
      .replace(/\bCOMMIT;\s*/i, '');
    const nonAtomicReceipt = await gradeSqlSubmission({
      attemptId: 'test-nonatomic-scd2',
      challengeId: 'sql-scd2-multichange',
      sql: nonAtomicScd2,
      fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
    });
    expect(nonAtomicReceipt.passed).toBe(false);
    expect(nonAtomicReceipt.diagnosticCategory).toBe('mandatory_constraint_failed');

    // Warehouse dialect examples accepted by structural coaching are marked unsupported_dialect (never passed)
    const dialectCases: Array<[string, string]> = [
      [
        'sql-window-dedup',
        `SELECT event_id, order_id, version, status, event_ts
         FROM order_cdc_events
         QUALIFY ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY version DESC, event_ts DESC) = 1;`,
      ],
      [
        'sql-window-dedup',
        `SELECT DISTINCT ON (order_id) event_id, order_id, version, status, event_ts
         FROM order_cdc_events
         ORDER BY order_id, version DESC, event_ts DESC;`,
      ],
      [
        'sql-asof-pit-ttl',
        SQL_CRUCIBLE_CHALLENGES.find((c) => c.id === 'sql-asof-pit-ttl')!.referenceSql,
      ],
      [
        'sql-gaps-islands',
        SQL_CRUCIBLE_CHALLENGES.find((c) => c.id === 'sql-gaps-islands')!.referenceSql,
      ],
      [
        'sql-retention-cohort',
        SQL_CRUCIBLE_CHALLENGES.find((c) => c.id === 'sql-retention-cohort')!.referenceSql,
      ],
    ];
    for (const [chId, sql] of dialectCases) {
      expect(evaluateSqlAttempt(chId, sql).passed, `${chId} structural coaching`).toBe(true);
      expect(detectUnsupportedSqliteDialect(sql).unsupported, `${chId} dialect detect`).toBe(true);
      const dReceipt = await gradeSqlSubmission({
        attemptId: `test-dialect:${chId}`,
        challengeId: chId,
        sql,
        fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
      });
      expect(dReceipt.outcome, `${chId} dialect outcome`).toBe('unsupported_dialect');
      expect(dReceipt.passed).toBe(false);
    }

    // Bounded result size stops runaway recursive CTE safely
    const runawayReceipt = await gradeSqlSubmission(
      {
        attemptId: 'test-runaway',
        challengeId: 'sql-window-dedup',
        sql: `WITH RECURSIVE cnt(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM cnt)
              SELECT CAST(n AS TEXT) AS event_id, 'o' AS order_id, n AS version, 'S' AS status, '2026-01-01' AS event_ts FROM cnt;`,
        fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
      },
      { maxRows: 25 },
    );
    expect(runawayReceipt.passed).toBe(false);
    expect(runawayReceipt.diagnosticCategory).toBe('result_limit_exceeded');

    // Runtime unavailable returns explicit typed outcome
    const unavailableReceipt = await gradeSqlSubmission(
      {
        attemptId: 'test-unavailable',
        challengeId: 'sql-window-dedup',
        sql: SQL_CRUCIBLE_CHALLENGES[0].sqliteReferenceSql,
        fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
      },
      { forceRuntimeUnavailable: true },
    );
    expect(unavailableReceipt.outcome).toBe('runtime_unavailable');
    expect(unavailableReceipt.passed).toBe(false);
  });

  it('builds deterministic 30-minute mixed interview sprints and scores execution-backed attempts strictly', async () => {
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
      sqlAnswers[ch.id] = ch.sqliteReferenceSql;
    }
    const attemptId = 'sprint-7-perfect';
    const receipts = await Promise.all(
      sprint.sqlChallenges.map((ch) =>
        gradeSqlSubmission({
          attemptId,
          challengeId: ch.id,
          sql: sqlAnswers[ch.id],
          fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
        }),
      ),
    );

    const perfectResult = scoreInterviewSprint({
      sprint,
      attemptId,
      expectedFixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
      drillAnswers,
      sqlAnswers,
      sqlExecutionReceipts: receipts,
      designAnswer: sprint.designScenario!.modelAnswer,
      flashcardRecallCorrectIds: sprint.flashcards.map((c) => c.id),
      durationSec: 1200,
      takenAt: 1_700_000_500,
    });
    expect(perfectResult.scorePct).toBe(100);
    expect(perfectResult.rawScorePct).toBe(100);
    expect(perfectResult.scoringVersion).toBe(INTERVIEW_SPRINT_SCORING_VERSION);
    expect(perfectResult.outcome).toBe('practice_target_met');
    expect(perfectResult.outcomeLabel).toBe('Practice target met');
    expect(perfectResult.reasonCodes).toEqual([]);
    expect(perfectResult.sectionBreakdown.drills).toEqual({ passed: 2, total: 2 });
    expect(perfectResult.sectionBreakdown.sql.passed).toBe(2);
    expect(perfectResult.sectionBreakdown.sql.verified).toBe(2);
    expect(perfectResult.sectionBreakdown.design).toEqual({
      passed: 1,
      total: 1,
      scorePct: 100,
      rubricCoverageOnly: true,
    });
    expect(perfectResult.sectionBreakdown.flashcards).toEqual({
      passed: 5,
      total: 5,
      selfRated: true,
    });

    // Empty / invalid SQL receipts fail cleanly as needs_practice
    const emptySqlReceipts = await Promise.all(
      sprint.sqlChallenges.map((ch) =>
        gradeSqlSubmission({
          attemptId: 'sprint-7-fail',
          challengeId: ch.id,
          sql: '',
          fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
        }),
      ),
    );
    const failingResult = scoreInterviewSprint({
      sprint,
      attemptId: 'sprint-7-fail',
      expectedFixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
      drillAnswers: {},
      sqlAnswers: {},
      sqlExecutionReceipts: emptySqlReceipts,
      designAnswer: 'too short',
      flashcardRecallCorrectIds: [],
      durationSec: 300,
      takenAt: 1_700_000_600,
    });
    expect(failingResult.scorePct).toBeLessThan(55);
    expect(failingResult.outcome).toBe('needs_practice');
    expect(failingResult.remediationActions.length).toBeGreaterThanOrEqual(4);
  });

  it('A1/A2 regression: seed-1 and pinned SQL LIMIT 1 truncated answers fail with zero SQL passes and targeted remediation', async () => {
    const sprint = buildInterviewSprint(
      1,
      CHAOS_DRILLS,
      SQL_CRUCIBLE_CHALLENGES,
      DESIGN_PUSHBACK_SCENARIOS,
      FLASHCARDS,
    );
    expect(sprint.sqlChallenges.map((c) => c.id)).toEqual([
      'sql-sargable-btree',
      'sql-window-dedup',
    ]);
    expect(sprint.designScenario?.id).toBe('design-hybrid-rag-enterprise');

    const drillAnswers = Object.fromEntries(
      sprint.drills.map((d) => [d.drill.id, d.drill.correctOptionId]),
    );
    const sqlAnswers = Object.fromEntries(
      sprint.sqlChallenges.map((c) => [
        c.id,
        `${(c.sqliteReferenceSql ?? c.referenceSql).trim().replace(/;+\s*$/, '')} LIMIT 1;`,
      ]),
    );
    const attemptId = 'sprint-1-truncated';
    const receipts = await Promise.all(
      sprint.sqlChallenges.map((c) =>
        gradeSqlSubmission({
          attemptId,
          challengeId: c.id,
          sql: sqlAnswers[c.id],
          fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
        }),
      ),
    );

    const res = scoreInterviewSprint({
      sprint,
      attemptId,
      expectedFixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
      drillAnswers,
      sqlAnswers,
      sqlExecutionReceipts: receipts,
      designAnswer: { 0: sprint.designScenario!.modelAnswer },
      flashcardRecallCorrectIds: sprint.flashcards.map((c) => c.id),
      durationSec: 900,
      takenAt: 1_700_000_700,
    });

    expect(res.sqlPassed).toBe(0);
    expect(res.designPassed).toBe(0);
    expect(res.outcome).toBe('needs_practice');
    expect(res.outcomeLabel).toBe('Needs practice');
    expect(res.reasonCodes).toContain('sql_minimum_not_met');
    expect(res.reasonCodes).toContain('design_rubric_minimum_not_met');
    expect(res.remediationActions.some((a) => a.section === 'sql')).toBe(true);
    expect(res.remediationActions.some((a) => a.section === 'design')).toBe(true);

    // Explicitly pinned challenge IDs independent of seed-1 shuffle order
    const pinnedChallenges = ['sql-sargable-btree', 'sql-window-dedup'].map(
      (id) => SQL_CRUCIBLE_CHALLENGES.find((c) => c.id === id)!,
    );
    const pinnedSprint = { ...sprint, sqlChallenges: pinnedChallenges };
    const pinnedRes = scoreInterviewSprint({
      sprint: pinnedSprint,
      attemptId,
      expectedFixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
      drillAnswers,
      sqlAnswers,
      sqlExecutionReceipts: receipts,
      designAnswer: { 0: sprint.designScenario!.modelAnswer },
      flashcardRecallCorrectIds: sprint.flashcards.map((c) => c.id),
      durationSec: 900,
      takenAt: 1_700_000_701,
    });
    expect(pinnedRes.sqlPassed).toBe(0);
    expect(pinnedRes.outcome).toBe('needs_practice');
  });

  it('A2 scoring policy enforces compulsory minima, 79.5 vs 80 before rounding, empty bundles, duplicate recall IDs, stale/missing/unavailable receipts', async () => {
    const sprint = buildInterviewSprint(
      3,
      CHAOS_DRILLS,
      SQL_CRUCIBLE_CHALLENGES,
      DESIGN_PUSHBACK_SCENARIOS,
      FLASHCARDS,
    );
    const drillAnswers = Object.fromEntries(
      sprint.drills.map((d) => [d.drill.id, d.drill.correctOptionId]),
    );
    const sqlAnswers = Object.fromEntries(
      sprint.sqlChallenges.map((c) => [c.id, c.sqliteReferenceSql]),
    );
    const attemptId = 'sprint-3-policy';
    const validReceipts = await Promise.all(
      sprint.sqlChallenges.map((c) =>
        gradeSqlSubmission({
          attemptId,
          challengeId: c.id,
          sql: sqlAnswers[c.id],
          fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
        }),
      ),
    );

    // 1. High aggregate (88%) with failed compulsory recall section (1/5) + duplicated recall IDs -> needs_practice
    const dupRecall = scoreInterviewSprint({
      sprint,
      attemptId,
      expectedFixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
      drillAnswers,
      sqlAnswers,
      sqlExecutionReceipts: validReceipts,
      designAnswer: sprint.designScenario!.modelAnswer,
      flashcardRecallCorrectIds: [
        sprint.flashcards[0].id,
        sprint.flashcards[0].id,
        sprint.flashcards[0].id,
        sprint.flashcards[0].id,
        sprint.flashcards[0].id,
      ],
      durationSec: 600,
    });
    expect(dupRecall.cardsReviewed).toBe(1);
    expect(dupRecall.scorePct).toBeGreaterThanOrEqual(85);
    expect(dupRecall.outcome).toBe('needs_practice');
    expect(dupRecall.reasonCodes).toContain('recall_minimum_not_met');

    // 2. 79.5 vs 80.0 evaluated strictly BEFORE rounding
    const at795 = evaluateSprintOutcomePolicy({
      rawScorePct: 79.5,
      hasUnverifiedExecution: false,
      isEmptyOrMissingRequiredSection: false,
      drillsPassed: 2,
      drillsTotal: 2,
      sqlPassed: 2,
      sqlTotal: 2,
      designPassed: 1,
      designTotal: 1,
      cardsReviewed: 3,
      cardsTotal: 5,
      recallMinimum: 3,
    });
    expect(at795.outcome).toBe('needs_practice');
    expect(at795.reasonCodes).toContain('total_below_80_unrounded');

    const at80 = evaluateSprintOutcomePolicy({
      rawScorePct: 80.0,
      hasUnverifiedExecution: false,
      isEmptyOrMissingRequiredSection: false,
      drillsPassed: 2,
      drillsTotal: 2,
      sqlPassed: 2,
      sqlTotal: 2,
      designPassed: 1,
      designTotal: 1,
      cardsReviewed: 3,
      cardsTotal: 5,
      recallMinimum: 3,
    });
    expect(at80.outcome).toBe('practice_target_met');

    // 3. Empty bundle never earns a pass
    const emptyBundleRes = scoreInterviewSprint({
      sprint: {
        seed: 99,
        timeBudgetSec: 1800,
        drills: [],
        sqlChallenges: [],
        designScenario: null,
        flashcards: [],
      },
      drillAnswers: {},
      sqlAnswers: {},
      sqlExecutionReceipts: [],
      designAnswer: {},
      flashcardRecallCorrectIds: [],
      durationSec: 10,
    });
    expect(emptyBundleRes.outcome).toBe('needs_practice');
    expect(emptyBundleRes.scorePct).toBe(0);
    expect(emptyBundleRes.reasonCodes).toContain('required_section_missing');

    // 4. Stale SQL edit after receipt generated -> incomplete, zero credit for edited SQL
    const staleRes = scoreInterviewSprint({
      sprint,
      attemptId,
      expectedFixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
      drillAnswers,
      sqlAnswers: {
        ...sqlAnswers,
        [sprint.sqlChallenges[0].id]: `${sqlAnswers[sprint.sqlChallenges[0].id]}\n-- edited`,
      },
      sqlExecutionReceipts: validReceipts,
      designAnswer: sprint.designScenario!.modelAnswer,
      flashcardRecallCorrectIds: sprint.flashcards.map((c) => c.id),
      durationSec: 600,
    });
    expect(staleRes.outcome).toBe('incomplete');
    expect(staleRes.sqlPassed).toBe(1);
    expect(staleRes.reasonCodes).toContain('sql_stale_submission_mismatch');

    // 5. Runtime unavailable receipt -> incomplete
    const unavailableReceipt = await gradeSqlSubmission(
      {
        attemptId,
        challengeId: sprint.sqlChallenges[0].id,
        sql: sqlAnswers[sprint.sqlChallenges[0].id],
        fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
      },
      { forceRuntimeUnavailable: true },
    );
    const unavailableRes = scoreInterviewSprint({
      sprint,
      attemptId,
      expectedFixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
      drillAnswers,
      sqlAnswers,
      sqlExecutionReceipts: [unavailableReceipt, validReceipts[1]],
      designAnswer: sprint.designScenario!.modelAnswer,
      flashcardRecallCorrectIds: sprint.flashcards.map((c) => c.id),
      durationSec: 600,
    });
    expect(unavailableRes.outcome).toBe('incomplete');
    expect(unavailableRes.reasonCodes).toContain('sql_runtime_unavailable');

    // 6. Missing / partial / duplicate / unknown receipts -> incomplete
    const partialRes = scoreInterviewSprint({
      sprint,
      attemptId,
      expectedFixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
      drillAnswers,
      sqlAnswers,
      sqlExecutionReceipts: [validReceipts[0]],
      designAnswer: sprint.designScenario!.modelAnswer,
      flashcardRecallCorrectIds: sprint.flashcards.map((c) => c.id),
      durationSec: 600,
    });
    expect(partialRes.outcome).toBe('incomplete');
    expect(partialRes.reasonCodes).toContain('sql_missing_receipt');

    const dupReceiptsRes = scoreInterviewSprint({
      sprint,
      attemptId,
      expectedFixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
      drillAnswers,
      sqlAnswers,
      sqlExecutionReceipts: [validReceipts[0], validReceipts[0], validReceipts[1]],
      designAnswer: sprint.designScenario!.modelAnswer,
      flashcardRecallCorrectIds: sprint.flashcards.map((c) => c.id),
      durationSec: 600,
    });
    expect(dupReceiptsRes.outcome).toBe('incomplete');
    expect(dupReceiptsRes.reasonCodes).toContain('sql_duplicate_receipt');
  });

  it('A2 async race safety: deferred-promise coordinator prevents double submit, ignores closed/replaced results, and retries frozen incomplete submissions once', async () => {
    const sprint = buildInterviewSprint(
      5,
      CHAOS_DRILLS,
      SQL_CRUCIBLE_CHALLENGES,
      DESIGN_PUSHBACK_SCENARIOS,
      FLASHCARDS,
    );
    const drillAnswers = Object.fromEntries(
      sprint.drills.map((d) => [d.drill.id, d.drill.correctOptionId]),
    );
    const sqlAnswers = Object.fromEntries(
      sprint.sqlChallenges.map((c) => [c.id, c.sqliteReferenceSql]),
    );

    const makeDeferred = <T,>() => {
      let resolve!: (val: T) => void;
      const promise = new Promise<T>((r) => {
        resolve = r;
      });
      return { promise, resolve };
    };

    // 1. Rapid double submit / expiry race records exactly once
    const coord1 = createSprintAttemptCoordinator();
    const deferreds: Array<ReturnType<typeof makeDeferred<Awaited<ReturnType<typeof gradeSqlSubmission>>>>> = [];
    const recorded1: string[] = [];

    const firstSubmit = coord1.submit(
      {
        sprint,
        fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
        drillAnswers,
        sqlAnswers,
        designAnswer: sprint.designScenario!.modelAnswer,
        flashcardRecallCorrectIds: sprint.flashcards.map((c) => c.id),
        durationSec: 1200,
      },
      async (sub) => {
        const d = makeDeferred<Awaited<ReturnType<typeof gradeSqlSubmission>>>();
        deferreds.push(d);
        const real = await gradeSqlSubmission(sub);
        await d.promise;
        return real;
      },
      (res) => recorded1.push(res.outcome),
    );

    // Concurrent second submit (e.g. double click or expiry race) must be ignored synchronously
    const secondSubmit = coord1.submit(
      {
        sprint,
        fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
        drillAnswers,
        sqlAnswers,
        designAnswer: sprint.designScenario!.modelAnswer,
        flashcardRecallCorrectIds: sprint.flashcards.map((c) => c.id),
        durationSec: 1201,
      },
      async (sub) => gradeSqlSubmission(sub),
      (res) => recorded1.push(res.outcome),
    );
    expect(await secondSubmit).toBeNull();
    expect(coord1.getPhase()).toBe('grading');

    // Mutating caller's sqlAnswers after freeze cannot alter the frozen grading payload
    sqlAnswers[sprint.sqlChallenges[0].id] = 'SELECT 1;';
    for (const d of deferreds) {
      d.resolve(undefined as never);
    }
    const res1 = await firstSubmit;
    expect(res1?.outcome).toBe('practice_target_met');
    expect(recorded1).toEqual(['practice_target_met']);
    expect(coord1.getPhase()).toBe('graded');

    // 2. Close / cancel while grading ignores late resolution completely
    const coord2 = createSprintAttemptCoordinator();
    const lateDeferred = makeDeferred<void>();
    const recorded2: string[] = [];
    const freshSqlAnswers = Object.fromEntries(
      sprint.sqlChallenges.map((c) => [c.id, c.sqliteReferenceSql]),
    );
    const pendingClose = coord2.submit(
      {
        sprint,
        fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
        drillAnswers,
        sqlAnswers: freshSqlAnswers,
        designAnswer: sprint.designScenario!.modelAnswer,
        flashcardRecallCorrectIds: sprint.flashcards.map((c) => c.id),
        durationSec: 800,
      },
      async (sub) => {
        await lateDeferred.promise;
        return gradeSqlSubmission(sub);
      },
      (res) => recorded2.push(res.outcome),
    );
    coord2.cancelOrReset();
    lateDeferred.resolve();
    expect(await pendingClose).toBeNull();
    expect(recorded2).toEqual([]);

    // 3. Runtime unavailable leaves incomplete with 0 recordings, then retry on frozen input succeeds & records once
    const coord3 = createSprintAttemptCoordinator();
    const recorded3: string[] = [];
    const firstTry = await coord3.submit(
      {
        sprint,
        fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
        drillAnswers,
        sqlAnswers: freshSqlAnswers,
        designAnswer: sprint.designScenario!.modelAnswer,
        flashcardRecallCorrectIds: sprint.flashcards.map((c) => c.id),
        durationSec: 950,
      },
      async (sub) => gradeSqlSubmission(sub, { forceRuntimeUnavailable: true }),
      (res) => recorded3.push(res.outcome),
    );
    expect(firstTry?.outcome).toBe('incomplete');
    expect(coord3.getPhase()).toBe('incomplete');
    expect(recorded3).toEqual([]);

    const retryTry = await coord3.retryIncomplete(
      async (sub) => gradeSqlSubmission(sub),
      (res) => recorded3.push(res.outcome),
    );
    expect(retryTry?.outcome).toBe('practice_target_met');
    expect(coord3.getPhase()).toBe('graded');
    expect(recorded3).toEqual(['practice_target_met']);
  });
});
