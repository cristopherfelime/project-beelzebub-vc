/**
 * Disposable local Web Worker that runs SQLite WASM off the main UI thread so
 * runaway queries can be genuinely interrupted via worker.terminate().
 */
import initSqlJs from 'sql.js';
import type { SqlFixtureCase, SqlFixtureCaseOutcome } from '../engines/sqlCrucibleEngine';
import { executeSqlFixtureCaseSync } from './browserSqlRunner';

export interface SqlWorkerRequest {
  wasmUrl: string;
  statements: string[];
  cases: SqlFixtureCase[];
  options: {
    ordered?: boolean;
    requireIndexSeek?: boolean;
    expectedIndexPlanPatternSource?: string;
    expectedIndexPlanPatternFlags?: string;
    allowDml?: boolean;
    postVerificationSql?: string;
    maxRows: number;
  };
}

export interface SqlWorkerResponse {
  ok: boolean;
  runtimeUnavailable?: boolean;
  error?: string;
  primaryRun?: {
    columns: string[];
    rows: Array<Array<string | number | null>>;
    explainPlan: string[];
    rowMatch: boolean;
    indexSeekUsed: boolean | null;
    truncated?: boolean;
  };
  caseResults: SqlFixtureCaseOutcome[];
}

self.onmessage = async (event: MessageEvent<SqlWorkerRequest>) => {
  const { wasmUrl, statements, cases, options } = event.data;
  try {
    const SQL = await initSqlJs({
      locateFile: () => wasmUrl,
    });

    const expectedIndexPlanPattern = options.expectedIndexPlanPatternSource
      ? new RegExp(
          options.expectedIndexPlanPatternSource,
          options.expectedIndexPlanPatternFlags ?? 'i',
        )
      : undefined;

    const caseResults: SqlFixtureCaseOutcome[] = [];
    let primaryRun: SqlWorkerResponse['primaryRun'];

    for (let i = 0; i < cases.length; i += 1) {
      const fixtureCase = cases[i];
      const run = executeSqlFixtureCaseSync(SQL, statements, fixtureCase, {
        ordered: options.ordered,
        requireIndexSeek: options.requireIndexSeek,
        expectedIndexPlanPattern,
        allowDml: options.allowDml,
        postVerificationSql: options.postVerificationSql,
        maxRows: options.maxRows,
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

    const response: SqlWorkerResponse = {
      ok: true,
      primaryRun,
      caseResults,
    };
    self.postMessage(response);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const response: SqlWorkerResponse = {
      ok: false,
      runtimeUnavailable: true,
      error: msg,
      caseResults: [],
    };
    self.postMessage(response);
  }
};
