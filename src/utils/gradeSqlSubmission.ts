/**
 * Async execution-based SQL grading adapter.
 * Runs submitted SQL on fresh isolated SQLite WASM databases across the primary
 * example dataset plus lazily loaded held-out verification cases.
 * Uses a disposable local Web Worker with hard termination in browsers and direct
 * SQLite WASM execution in Node Vitest.
 */
import {
  SQL_CRUCIBLE_CHALLENGES,
  detectUnsupportedSqliteDialect,
  evaluateMandatorySqlConstraints,
  maskQuotedSqlLiterals,
  stripSqlComments,
  type SqlCrucibleChallenge,
  type SqlDiagnosticCategory,
  type SqlExecutionReceipt,
  type SqlExecutionSubmission,
  type SqlFixtureCase,
  type SqlFixtureCaseOutcome,
  type SqlGradeOutcome,
} from '../engines/sqlCrucibleEngine';
import {
  MAX_SQL_RESULT_ROWS,
  executeSqlFixtureCaseSync,
  getSqlJs,
  resolveLocalSqlWasmPath,
  validateUserSqlSafety,
} from './browserSqlRunner';
import type { SqlWorkerRequest, SqlWorkerResponse } from './sqlGraderWorker';
import type { ExamSqlTaskSpec } from '../data/graduationExamBank';

export const DEFAULT_SQL_TIMEOUT_MS = 3500;
export const ACTIVE_SQL_FIXTURE_VERSION = '2026.12.v1';

export interface SqlGraderOptions {
  timeoutMs?: number;
  maxRows?: number;
  useWorker?: boolean;
  forceRuntimeUnavailable?: boolean;
  wasmUrlOverride?: string;
}

export type SqlGraderFn = (
  submission: SqlExecutionSubmission,
  options?: SqlGraderOptions,
) => Promise<SqlExecutionReceipt>;

async function loadFixturesModule(): Promise<{
  SQL_CRUCIBLE_FIXTURE_VERSION: string;
  getFixtureCasesForChallenge: (challenge: SqlCrucibleChallenge) => SqlFixtureCase[];
}> {
  return import('../data/sqlCrucibleFixtures');
}

function makeReceiptBase(
  submission: SqlExecutionSubmission,
  startedAt: number,
  casesTotal: number,
): Omit<SqlExecutionReceipt, 'outcome' | 'passed' | 'diagnosticCategory' | 'feedback'> {
  return {
    attemptId: submission.attemptId,
    challengeId: submission.challengeId,
    submittedSql: submission.sql,
    fixtureVersion: submission.fixtureVersion,
    casesPassed: 0,
    casesTotal,
    caseResults: [],
    mandatoryConstraintsFailed: [],
    unsupportedDialectSignals: [],
    durationMs: Math.max(0, Date.now() - startedAt),
  };
}

function buildFinalReceipt(
  submission: SqlExecutionSubmission,
  cases: SqlFixtureCase[],
  caseResults: SqlFixtureCaseOutcome[],
  primaryRun: SqlExecutionReceipt['primaryRun'],
  mandatoryFailures: string[],
  dialectCheck: ReturnType<typeof detectUnsupportedSqliteDialect>,
  startedAt: number,
): SqlExecutionReceipt {
  const casesPassed = caseResults.filter((c) => c.passed).length;
  const casesTotal = cases.length;
  const primaryCase = caseResults[0];
  const heldOutCases = caseResults.slice(1);
  const firstFailedHeldOut = heldOutCases.find((c) => !c.passed);
  const firstErrorCase = caseResults.find((c) => Boolean(c.error));

  const durationMs = Math.max(0, Date.now() - startedAt);

  // 1. Result limit exceeded
  const limitExceeded = caseResults.find((c) => c.diagnosticCategory === 'result_limit_exceeded');
  if (limitExceeded) {
    return {
      attemptId: submission.attemptId,
      challengeId: submission.challengeId,
      submittedSql: submission.sql,
      fixtureVersion: submission.fixtureVersion,
      outcome: 'invalid_query',
      passed: false,
      diagnosticCategory: 'result_limit_exceeded',
      casesPassed,
      casesTotal,
      primaryRun,
      caseResults,
      mandatoryConstraintsFailed: mandatoryFailures,
      unsupportedDialectSignals: dialectCheck.matchedPatterns,
      feedback: limitExceeded.feedback,
      error: limitExceeded.error,
      durationMs,
    };
  }

  // 2. Execution failed and warehouse dialect syntax was detected -> explicit unsupported_dialect
  if (casesPassed < casesTotal && dialectCheck.unsupported) {
    return {
      attemptId: submission.attemptId,
      challengeId: submission.challengeId,
      submittedSql: submission.sql,
      fixtureVersion: submission.fixtureVersion,
      outcome: 'unsupported_dialect',
      passed: false,
      diagnosticCategory: 'unsupported_dialect',
      casesPassed,
      casesTotal,
      primaryRun,
      caseResults,
      mandatoryConstraintsFailed: mandatoryFailures,
      unsupportedDialectSignals: dialectCheck.matchedPatterns,
      feedback: `Unverified (unsupported dialect): ${dialectCheck.guidance}`,
      error: firstErrorCase?.error,
      durationMs,
    };
  }

  // 3. SQLite syntax / runtime query error (without warehouse dialect markers)
  if (firstErrorCase && primaryCase && !primaryCase.passed && primaryCase.error) {
    return {
      attemptId: submission.attemptId,
      challengeId: submission.challengeId,
      submittedSql: submission.sql,
      fixtureVersion: submission.fixtureVersion,
      outcome: 'invalid_query',
      passed: false,
      diagnosticCategory: 'syntax_error',
      casesPassed,
      casesTotal,
      primaryRun,
      caseResults,
      mandatoryConstraintsFailed: mandatoryFailures,
      unsupportedDialectSignals: dialectCheck.matchedPatterns,
      feedback: `Query execution error: ${primaryCase.error}`,
      error: primaryCase.error,
      durationMs,
    };
  }

  // 4. All fixture cases passed — check mandatory challenge constraints
  if (casesPassed === casesTotal && casesTotal > 0) {
    if (mandatoryFailures.length > 0) {
      return {
        attemptId: submission.attemptId,
        challengeId: submission.challengeId,
        submittedSql: submission.sql,
        fixtureVersion: submission.fixtureVersion,
        outcome: 'incorrect',
        passed: false,
        diagnosticCategory: 'mandatory_constraint_failed',
        casesPassed,
        casesTotal,
        primaryRun,
        caseResults,
        mandatoryConstraintsFailed: mandatoryFailures,
        unsupportedDialectSignals: dialectCheck.matchedPatterns,
        feedback: `Output matched ${casesPassed}/${casesTotal} cases, but failed a mandatory objective: ${mandatoryFailures[0]}`,
        durationMs,
      };
    }

    return {
      attemptId: submission.attemptId,
      challengeId: submission.challengeId,
      submittedSql: submission.sql,
      fixtureVersion: submission.fixtureVersion,
      outcome: 'correct',
      passed: true,
      diagnosticCategory: 'none',
      casesPassed,
      casesTotal,
      primaryRun,
      caseResults,
      mandatoryConstraintsFailed: [],
      unsupportedDialectSignals: [],
      feedback: `Verified in offline SQLite WASM: passed all ${casesPassed}/${casesTotal} cases (visible example + ${Math.max(0, casesTotal - 1)} held-out verification cases).`,
      durationMs,
    };
  }

  // 5. Primary case failed
  if (primaryCase && !primaryCase.passed) {
    return {
      attemptId: submission.attemptId,
      challengeId: submission.challengeId,
      submittedSql: submission.sql,
      fixtureVersion: submission.fixtureVersion,
      outcome: 'incorrect',
      passed: false,
      diagnosticCategory: primaryCase.diagnosticCategory,
      casesPassed,
      casesTotal,
      primaryRun,
      caseResults,
      mandatoryConstraintsFailed: mandatoryFailures,
      unsupportedDialectSignals: dialectCheck.matchedPatterns,
      feedback: `Failed visible dataset [${primaryCase.diagnosticCategory}]: ${primaryCase.feedback}`,
      error: primaryCase.error,
      durationMs,
    };
  }

  // 6. Primary case passed, but one or more held-out cases failed
  const failedHeldOutIdx = heldOutCases.findIndex((c) => !c.passed);
  const failedFixture = failedHeldOutIdx >= 0 ? cases[failedHeldOutIdx + 1] : undefined;
  const heldOutHint = failedFixture?.hint
    ? ` Hint: ${failedFixture.hint}`
    : ' Check for hardcoded IDs, tie-breakers, boundary timestamps, or missing deduplication.';
  const heldOutCat: SqlDiagnosticCategory = firstFailedHeldOut
    ? firstFailedHeldOut.diagnosticCategory
    : 'held_out_case_failed';

  return {
    attemptId: submission.attemptId,
    challengeId: submission.challengeId,
    submittedSql: submission.sql,
    fixtureVersion: submission.fixtureVersion,
    outcome: 'incorrect',
    passed: false,
    diagnosticCategory: 'held_out_case_failed',
    casesPassed,
    casesTotal,
    primaryRun,
    caseResults,
    mandatoryConstraintsFailed: mandatoryFailures,
    unsupportedDialectSignals: dialectCheck.matchedPatterns,
    feedback: `Passed the visible example, but failed held-out verification (${casesPassed}/${casesTotal} passed; category: ${heldOutCat}).${heldOutHint}`,
    error: firstFailedHeldOut?.error,
    durationMs,
  };
}

async function runCasesInDisposableWorker(
  statements: string[],
  challenge: SqlCrucibleChallenge,
  cases: SqlFixtureCase[],
  wasmUrl: string,
  timeoutMs: number,
  maxRows: number,
): Promise<{
  timedOut?: boolean;
  runtimeUnavailable?: boolean;
  error?: string;
  primaryRun?: SqlExecutionReceipt['primaryRun'];
  caseResults: SqlFixtureCaseOutcome[];
}> {
  return new Promise((resolve) => {
    let settled = false;
    let worker: Worker | null = null;
    const finish = (result: {
      timedOut?: boolean;
      runtimeUnavailable?: boolean;
      error?: string;
      primaryRun?: SqlExecutionReceipt['primaryRun'];
      caseResults: SqlFixtureCaseOutcome[];
    }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timerId);
      if (worker) {
        try {
          worker.terminate();
        } catch {
          // Ignore termination errors on already-closed workers
        }
        worker = null;
      }
      resolve(result);
    };

    const timerId = setTimeout(() => {
      finish({
        timedOut: true,
        error: `SQL execution exceeded the ${timeoutMs}ms time limit and the worker was terminated.`,
        caseResults: [],
      });
    }, timeoutMs);

    try {
      worker = new Worker(new URL('./sqlGraderWorker.ts', import.meta.url), {
        type: 'module',
      });
    } catch (err: unknown) {
      finish({
        runtimeUnavailable: true,
        error: err instanceof Error ? err.message : String(err),
        caseResults: [],
      });
      return;
    }

    worker.onmessage = (event: MessageEvent<SqlWorkerResponse>) => {
      const data = event.data;
      if (!data || !data.ok) {
        finish({
          runtimeUnavailable: Boolean(data?.runtimeUnavailable),
          error: data?.error ?? 'SQLite worker failed.',
          caseResults: [],
        });
        return;
      }
      finish({
        primaryRun: data.primaryRun,
        caseResults: data.caseResults,
      });
    };

    worker.onerror = (event: ErrorEvent) => {
      finish({
        runtimeUnavailable: true,
        error: event.message || 'Offline SQLite worker error.',
        caseResults: [],
      });
    };

    const payload: SqlWorkerRequest = {
      wasmUrl,
      statements,
      cases,
      options: {
        ordered: challenge.ordered,
        requireIndexSeek: challenge.requireIndexSeek,
        expectedIndexPlanPatternSource: challenge.expectedIndexPlanPattern?.source,
        expectedIndexPlanPatternFlags: challenge.expectedIndexPlanPattern?.flags,
        allowDml: challenge.allowDml,
        postVerificationSql: challenge.postVerificationSql,
        maxRows,
      },
    };
    worker.postMessage(payload);
  });
}

async function runCasesDirect(
  statements: string[],
  challenge: SqlCrucibleChallenge,
  cases: SqlFixtureCase[],
  maxRows: number,
  wasmUrlOverride?: string,
): Promise<{
  runtimeUnavailable?: boolean;
  error?: string;
  primaryRun?: SqlExecutionReceipt['primaryRun'];
  caseResults: SqlFixtureCaseOutcome[];
}> {
  let SQL;
  try {
    SQL = await getSqlJs(wasmUrlOverride);
  } catch (err: unknown) {
    return {
      runtimeUnavailable: true,
      error: err instanceof Error ? err.message : String(err),
      caseResults: [],
    };
  }

  const caseResults: SqlFixtureCaseOutcome[] = [];
  let primaryRun: SqlExecutionReceipt['primaryRun'];

  for (let i = 0; i < cases.length; i += 1) {
    const fixtureCase = cases[i];
    const run = executeSqlFixtureCaseSync(SQL, statements, fixtureCase, {
      ordered: challenge.ordered,
      requireIndexSeek: challenge.requireIndexSeek,
      expectedIndexPlanPattern: challenge.expectedIndexPlanPattern,
      allowDml: challenge.allowDml,
      postVerificationSql: challenge.postVerificationSql,
      maxRows,
    });
    if (i === 0) {
      primaryRun = {
        columns: run.columns,
        rows: run.rows,
        explainPlan: run.explainPlan,
        rowMatch: run.rowMatch,
        indexSeekUsed: run.indexSeekUsed,
        ...(run.truncated ? { truncated: true } : {}),
      };
    }
    caseResults.push({
      caseId: fixtureCase.id,
      label: fixtureCase.label,
      isHeldOut: fixtureCase.isHeldOut,
      passed: run.ok,
      diagnosticCategory: run.diagnosticCategory,
      expectedRowCount: fixtureCase.expectedRows.length,
      actualRowCount: run.rows.length,
      rowMatch: run.rowMatch,
      columnsMatch: run.columnsMatch,
      indexSeekUsed: run.indexSeekUsed,
      explainPlan: run.explainPlan,
      ...(run.error ? { error: run.error } : {}),
      feedback: run.feedback,
    });
  }

  return { primaryRun, caseResults };
}

/**
 * Primary async SQL execution grader for both the standalone SQL Crucible and
 * the timed 30-minute Interview Sprint.
 */
export async function gradeSqlSubmission(
  submission: SqlExecutionSubmission,
  options: SqlGraderOptions = {},
): Promise<SqlExecutionReceipt> {
  const startedAt = Date.now();
  const immutableSubmission: SqlExecutionSubmission = {
    attemptId: submission.attemptId,
    challengeId: submission.challengeId,
    sql: submission.sql,
    fixtureVersion: submission.fixtureVersion,
  };

  const challenge = SQL_CRUCIBLE_CHALLENGES.find(
    (c) => c.id === immutableSubmission.challengeId,
  );
  if (!challenge) {
    return {
      ...makeReceiptBase(immutableSubmission, startedAt, 0),
      outcome: 'invalid_query',
      passed: false,
      diagnosticCategory: 'syntax_error',
      feedback: `Unknown SQL challenge "${immutableSubmission.challengeId}".`,
      error: `Unknown SQL challenge "${immutableSubmission.challengeId}".`,
    };
  }

  if (options.forceRuntimeUnavailable) {
    return {
      ...makeReceiptBase(immutableSubmission, startedAt, 3),
      outcome: 'runtime_unavailable',
      passed: false,
      diagnosticCategory: 'runtime_unavailable',
      feedback: 'Offline SQLite WASM runtime is unavailable. Retry grading when ready.',
      error: 'Forced runtime unavailable.',
    };
  }

  const fixturesMod = await loadFixturesModule();
  if (immutableSubmission.fixtureVersion !== fixturesMod.SQL_CRUCIBLE_FIXTURE_VERSION) {
    return {
      ...makeReceiptBase(immutableSubmission, startedAt, 0),
      outcome: 'invalid_query',
      passed: false,
      diagnosticCategory: 'syntax_error',
      feedback: `Fixture version mismatch: expected ${fixturesMod.SQL_CRUCIBLE_FIXTURE_VERSION}, got ${immutableSubmission.fixtureVersion}.`,
      error: 'Fixture version mismatch.',
    };
  }

  const cases = fixturesMod.getFixtureCasesForChallenge(challenge);
  const dialectCheck = detectUnsupportedSqliteDialect(immutableSubmission.sql);
  const safety = validateUserSqlSafety(immutableSubmission.sql, Boolean(challenge.allowDml));

  if (!safety.valid) {
    // If blocked only because a warehouse dialect keyword (like MERGE INTO) triggered safety on DML
    if (dialectCheck.unsupported && safety.category !== 'empty_sql') {
      const maskedSql = maskQuotedSqlLiterals(stripSqlComments(immutableSubmission.sql));
      const hasHardForbidden =
        /(?:\b(?:DROP|ALTER|ATTACH|DETACH|PRAGMA|VACUUM|REINDEX|CREATE|TRUNCATE|DELETE)\b|\bREPLACE\s+INTO\b)/i.test(
          maskedSql,
        );
      if (!hasHardForbidden) {
        return {
          ...makeReceiptBase(immutableSubmission, startedAt, cases.length),
          outcome: 'unsupported_dialect',
          passed: false,
          diagnosticCategory: 'unsupported_dialect',
          unsupportedDialectSignals: dialectCheck.matchedPatterns,
          feedback: `Unverified (unsupported dialect): ${dialectCheck.guidance}`,
          error: safety.error,
        };
      }
    }
    const outcome: SqlGradeOutcome = 'invalid_query';
    return {
      ...makeReceiptBase(immutableSubmission, startedAt, cases.length),
      outcome,
      passed: false,
      diagnosticCategory: safety.category ?? 'blocked_statement',
      feedback: safety.error ?? 'SQL submission failed sandbox safety validation.',
      error: safety.error,
    };
  }

  const mandatoryFailures = evaluateMandatorySqlConstraints(
    challenge.id,
    immutableSubmission.sql,
  );
  const timeoutMs = Math.max(250, options.timeoutMs ?? DEFAULT_SQL_TIMEOUT_MS);
  const maxRows = Math.max(1, options.maxRows ?? MAX_SQL_RESULT_ROWS);
  const canUseWorker =
    options.useWorker !== false &&
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined';

  if (canUseWorker) {
    const wasmUrl = await resolveLocalSqlWasmPath(options.wasmUrlOverride);
    const workerOutcome = await runCasesInDisposableWorker(
      safety.statements,
      challenge,
      cases,
      wasmUrl,
      timeoutMs,
      maxRows,
    );

    if (workerOutcome.timedOut) {
      return {
        ...makeReceiptBase(immutableSubmission, startedAt, cases.length),
        outcome: 'timeout',
        passed: false,
        diagnosticCategory: 'execution_timeout',
        feedback: `SQL execution timed out after ${timeoutMs}ms and was cancelled safely. Simplify your query and retry.`,
        error: workerOutcome.error,
      };
    }

    if (workerOutcome.runtimeUnavailable) {
      return {
        ...makeReceiptBase(immutableSubmission, startedAt, cases.length),
        outcome: 'runtime_unavailable',
        passed: false,
        diagnosticCategory: 'runtime_unavailable',
        feedback:
          'Offline SQLite WASM runtime could not execute this query. Retry with your saved submission.',
        error: workerOutcome.error,
      };
    }

    return buildFinalReceipt(
      immutableSubmission,
      cases,
      workerOutcome.caseResults,
      workerOutcome.primaryRun,
      mandatoryFailures,
      dialectCheck,
      startedAt,
    );
  }

  const directOutcome = await runCasesDirect(
    safety.statements,
    challenge,
    cases,
    maxRows,
    options.wasmUrlOverride,
  );

  if (directOutcome.runtimeUnavailable) {
    return {
      ...makeReceiptBase(immutableSubmission, startedAt, cases.length),
      outcome: 'runtime_unavailable',
      passed: false,
      diagnosticCategory: 'runtime_unavailable',
      feedback:
        'Offline SQLite WASM runtime could not be initialized. Retry with your saved submission.',
      error: directOutcome.error,
    };
  }

  return buildFinalReceipt(
    immutableSubmission,
    cases,
    directOutcome.caseResults,
    directOutcome.primaryRun,
    mandatoryFailures,
    dialectCheck,
    startedAt,
  );
}

/**
 * Executes an unseen Graduation Exam SQL task against its two isolated SQLite fixtures
 * using the same disposable Web Worker (browser) / direct SQLite WASM (Node) pipeline.
 */
export async function gradeExamSqlTask(
  task: ExamSqlTaskSpec,
  userSql: string,
  attemptId: string,
  fixtureVersion = ACTIVE_SQL_FIXTURE_VERSION,
  options: SqlGraderOptions = {},
): Promise<{
  fixture1Passed: boolean;
  fixture2Passed: boolean;
  receipt: SqlExecutionReceipt;
}> {
  const startedAt = Date.now();
  const submission: SqlExecutionSubmission = {
    attemptId,
    challengeId: task.taskId,
    sql: userSql,
    fixtureVersion,
  };
  const cases: SqlFixtureCase[] = [...task.fixtures];
  const syntheticChallenge: SqlCrucibleChallenge = {
    id: task.taskId,
    title: task.title,
    difficulty: 'senior',
    dialect: 'SQLite',
    prompt: task.prompt,
    schemaSql: task.schemaSql,
    starterSql: task.starterSql,
    requiredChecks: [],
    forbiddenChecks: [],
    referenceSql: task.referenceSql,
    sqliteReferenceSql: task.referenceSql,
    sqliteSchemaSql: task.fixtures[0].sqliteSchemaSql,
    expectedColumns: task.fixtures[0].expectedColumns,
    expectedRows: task.fixtures[0].expectedRows,
    ordered: task.orderSensitive,
    requireIndexSeek: task.requiresIndexScan,
    allowDml: false,
    explanation: task.coachingNote,
  };

  if (options.forceRuntimeUnavailable) {
    return {
      fixture1Passed: false,
      fixture2Passed: false,
      receipt: {
        ...makeReceiptBase(submission, startedAt, cases.length),
        outcome: 'runtime_unavailable',
        passed: false,
        diagnosticCategory: 'runtime_unavailable',
        feedback: 'Offline SQLite WASM runtime is unavailable.',
      },
    };
  }

  const dialectCheck = detectUnsupportedSqliteDialect(userSql);
  const safety = validateUserSqlSafety(userSql, false);
  if (!safety.valid) {
    return {
      fixture1Passed: false,
      fixture2Passed: false,
      receipt: {
        ...makeReceiptBase(submission, startedAt, cases.length),
        outcome: dialectCheck.unsupported ? 'unsupported_dialect' : 'invalid_query',
        passed: false,
        diagnosticCategory: dialectCheck.unsupported
          ? 'unsupported_dialect'
          : (safety.category ?? 'blocked_statement'),
        feedback: dialectCheck.unsupported
          ? `Unverified (unsupported dialect): ${dialectCheck.guidance}`
          : (safety.error ?? 'SQL submission failed sandbox safety validation.'),
        error: safety.error,
      },
    };
  }

  const timeoutMs = Math.max(250, options.timeoutMs ?? DEFAULT_SQL_TIMEOUT_MS);
  const maxRows = Math.max(1, options.maxRows ?? MAX_SQL_RESULT_ROWS);
  const canUseWorker =
    options.useWorker !== false &&
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined';

  if (canUseWorker) {
    const wasmUrl = await resolveLocalSqlWasmPath(options.wasmUrlOverride);
    const workerOutcome = await runCasesInDisposableWorker(
      safety.statements,
      syntheticChallenge,
      cases,
      wasmUrl,
      timeoutMs,
      maxRows,
    );
    if (workerOutcome.timedOut) {
      return {
        fixture1Passed: false,
        fixture2Passed: false,
        receipt: {
          ...makeReceiptBase(submission, startedAt, cases.length),
          outcome: 'timeout',
          passed: false,
          diagnosticCategory: 'execution_timeout',
          feedback: `SQL execution timed out after ${timeoutMs}ms.`,
          error: workerOutcome.error,
        },
      };
    }
    if (workerOutcome.runtimeUnavailable) {
      return {
        fixture1Passed: false,
        fixture2Passed: false,
        receipt: {
          ...makeReceiptBase(submission, startedAt, cases.length),
          outcome: 'runtime_unavailable',
          passed: false,
          diagnosticCategory: 'runtime_unavailable',
          feedback: 'Offline SQLite WASM runtime could not execute this query.',
          error: workerOutcome.error,
        },
      };
    }
    const receipt = buildFinalReceipt(
      submission,
      cases,
      workerOutcome.caseResults,
      workerOutcome.primaryRun,
      [],
      dialectCheck,
      startedAt,
    );
    return {
      fixture1Passed: Boolean(workerOutcome.caseResults[0]?.passed),
      fixture2Passed: Boolean(workerOutcome.caseResults[1]?.passed),
      receipt,
    };
  }

  const directOutcome = await runCasesDirect(
    safety.statements,
    syntheticChallenge,
    cases,
    maxRows,
    options.wasmUrlOverride,
  );
  if (directOutcome.runtimeUnavailable) {
    return {
      fixture1Passed: false,
      fixture2Passed: false,
      receipt: {
        ...makeReceiptBase(submission, startedAt, cases.length),
        outcome: 'runtime_unavailable',
        passed: false,
        diagnosticCategory: 'runtime_unavailable',
        feedback: 'Offline SQLite WASM runtime could not be initialized.',
        error: directOutcome.error,
      },
    };
  }
  const receipt = buildFinalReceipt(
    submission,
    cases,
    directOutcome.caseResults,
    directOutcome.primaryRun,
    [],
    dialectCheck,
    startedAt,
  );
  return {
    fixture1Passed: Boolean(directOutcome.caseResults[0]?.passed),
    fixture2Passed: Boolean(directOutcome.caseResults[1]?.passed),
    receipt,
  };
}
