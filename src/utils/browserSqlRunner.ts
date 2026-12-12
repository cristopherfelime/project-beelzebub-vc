/// <reference types="vite/client" />
import initSqlJs, { type SqlJsDatabase, type SqlJsStatic } from 'sql.js';
import {
  maskQuotedSqlLiterals,
  stripSqlComments,
  type SqlCrucibleChallenge,
  type SqlDiagnosticCategory,
  type SqlFixtureCase,
} from '../engines/sqlCrucibleEngine';

export const MAX_SQL_RESULT_ROWS = 500;

export interface BrowserSqlRunResult {
  ok: boolean;
  columns: string[];
  rows: Array<Array<string | number | null>>;
  explainPlan: string[];
  rowMatch: boolean;
  columnsMatch: boolean;
  indexSeekUsed: boolean | null;
  diagnosticCategory: SqlDiagnosticCategory;
  truncated?: boolean;
  error?: string;
  feedback: string;
}

export interface SqlSafetyValidation {
  valid: boolean;
  statements: string[];
  category?: SqlDiagnosticCategory;
  error?: string;
}

let sqlJsPromise: Promise<SqlJsStatic> | null = null;
let cachedWasmPath: string | null = null;

export async function resolveLocalSqlWasmPath(override?: string): Promise<string> {
  if (override) {
    return override;
  }
  // Strictly local same-origin WASM in browsers/workers; resolved filesystem path in Node Vitest.
  if (typeof window === 'undefined' && typeof self === 'undefined') {
    try {
      const nodeUrlSpecifier: string = 'node:url';
      const { fileURLToPath } = (await import(/* @vite-ignore */ nodeUrlSpecifier)) as {
        fileURLToPath: (u: URL | string) => string;
      };
      const relativeWasmUrl = '../../public/sql-wasm.wasm';
      return fileURLToPath(new URL(relativeWasmUrl, import.meta.url));
    } catch {
      return './public/sql-wasm.wasm';
    }
  }
  const base = (import.meta.env?.BASE_URL ?? '/').replace(/\/?$/, '/');
  if (typeof window !== 'undefined' && window.location?.href) {
    try {
      return new URL(`${base}sql-wasm.wasm`, window.location.href).href;
    } catch {
      return `${base}sql-wasm.wasm`;
    }
  }
  return `${base}sql-wasm.wasm`;
}

export async function getSqlJs(wasmPathOverride?: string): Promise<SqlJsStatic> {
  const wasmPath = await resolveLocalSqlWasmPath(wasmPathOverride);
  if (!sqlJsPromise || cachedWasmPath !== wasmPath) {
    cachedWasmPath = wasmPath;
    sqlJsPromise = initSqlJs({
      locateFile: () => wasmPath,
    }).catch((err: unknown) => {
      sqlJsPromise = null;
      cachedWasmPath = null;
      throw err;
    });
  }
  return sqlJsPromise;
}

/**
 * Quote-aware SQL statement splitter preserving `'...'`, `"..."`, `--`, and `/* ... *\/`.
 */
export function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let start = 0;
  let i = 0;
  const n = sql.length;

  while (i < n) {
    const ch = sql[i];
    const next = i + 1 < n ? sql[i + 1] : '';

    if (ch === "'") {
      i += 1;
      while (i < n) {
        if (sql[i] === "'") {
          if (i + 1 < n && sql[i + 1] === "'") {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    if (ch === '"') {
      i += 1;
      while (i < n) {
        if (sql[i] === '"') {
          if (i + 1 < n && sql[i + 1] === '"') {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    if (ch === '-' && next === '-') {
      i += 2;
      while (i < n && sql[i] !== '\n') i += 1;
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(sql[i] === '*' && i + 1 < n && sql[i + 1] === '/')) {
        i += 1;
      }
      i += 2;
      continue;
    }

    if (ch === ';') {
      const piece = sql.slice(start, i).trim();
      if (stripSqlComments(piece).length > 0) {
        statements.push(piece);
      }
      start = i + 1;
    }
    i += 1;
  }

  const tail = sql.slice(start).trim();
  if (stripSqlComments(tail).length > 0) {
    statements.push(tail);
  }
  return statements;
}

const ALWAYS_FORBIDDEN_SQL =
  /(?:\b(?:DROP|ALTER|ATTACH|DETACH|PRAGMA|VACUUM|REINDEX|CREATE|TRUNCATE|DELETE)\b|\bREPLACE\s+INTO\b)/i;

export function validateUserSqlSafety(userSql: string, allowDml: boolean): SqlSafetyValidation {
  const strippedAll = stripSqlComments(userSql);
  if (!strippedAll) {
    return {
      valid: false,
      statements: [],
      category: 'empty_sql',
      error: 'SQL editor is empty.',
    };
  }

  const maskedAll = maskQuotedSqlLiterals(strippedAll);
  if (ALWAYS_FORBIDDEN_SQL.test(maskedAll)) {
    return {
      valid: false,
      statements: [],
      category: 'blocked_statement',
      error:
        'Destructive or DDL/PRAGMA SQL (DROP, ALTER, CREATE, DELETE, ATTACH, PRAGMA, etc.) is blocked in the sandbox.',
    };
  }

  const statements = splitSqlStatements(userSql);
  if (statements.length === 0) {
    return {
      valid: false,
      statements: [],
      category: 'empty_sql',
      error: 'No executable SQL statement found.',
    };
  }

  if (!allowDml) {
    if (statements.length > 1) {
      return {
        valid: false,
        statements: [],
        category: 'blocked_statement',
        error: 'Multi-statement SQL is only permitted on transactional DML challenges.',
      };
    }
    const head = stripSqlComments(statements[0]);
    const maskedHead = maskQuotedSqlLiterals(head);
    if (!/^(?:SELECT|WITH|EXPLAIN)\b/i.test(maskedHead)) {
      return {
        valid: false,
        statements: [],
        category: 'blocked_statement',
        error: 'Read-only query challenges require a SELECT or WITH statement.',
      };
    }
    if (/\b(?:INSERT|UPDATE|BEGIN|COMMIT|ROLLBACK)\b/i.test(maskedHead)) {
      return {
        valid: false,
        statements: [],
        category: 'blocked_statement',
        error: 'DML statements (INSERT/UPDATE) are blocked on read-only challenges.',
      };
    }
  } else {
    for (const stmt of statements) {
      const head = stripSqlComments(stmt);
      const maskedHead = maskQuotedSqlLiterals(head);
      if (!/^(?:BEGIN|COMMIT|WITH|SELECT|UPDATE|INSERT|EXPLAIN)\b/i.test(maskedHead)) {
        return {
          valid: false,
          statements: [],
          category: 'blocked_statement',
          error: `Unsupported statement in DML sandbox: "${head.slice(0, 48)}".`,
        };
      }
    }
  }

  return { valid: true, statements };
}

function normalizeCell(cell: unknown): string | number | null {
  if (cell === null || cell === undefined) {
    return null;
  }
  if (typeof cell === 'number') {
    return Number.isFinite(cell) ? cell : null;
  }
  if (typeof cell === 'string') {
    return cell;
  }
  if (cell instanceof Uint8Array) {
    return `[blob:${cell.length}B]`;
  }
  return String(cell);
}

function cellsEqual(a: string | number | null, b: string | number | null): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  if (typeof a === 'number' && typeof b === 'number') {
    return Math.abs(a - b) <= 1e-4;
  }
  return String(a).trim() === String(b).trim();
}

function rowSignature(row: Array<string | number | null>): string {
  return JSON.stringify(
    row.map((v) => (typeof v === 'number' ? Math.round(v * 10_000) / 10_000 : v)),
  );
}

function compareRowsUnordered(
  actual: Array<Array<string | number | null>>,
  expected: Array<Array<string | number | null>>,
): boolean {
  if (actual.length !== expected.length) {
    return false;
  }
  const actualSigs = actual.map(rowSignature).sort();
  const expectedSigs = expected.map(rowSignature).sort();
  for (let i = 0; i < expectedSigs.length; i += 1) {
    if (actualSigs[i] !== expectedSigs[i]) {
      return false;
    }
  }
  return true;
}

function compareRowsOrdered(
  actual: Array<Array<string | number | null>>,
  expected: Array<Array<string | number | null>>,
): boolean {
  if (actual.length !== expected.length) {
    return false;
  }
  for (let r = 0; r < expected.length; r += 1) {
    if (actual[r].length !== expected[r].length) {
      return false;
    }
    for (let c = 0; c < expected[r].length; c += 1) {
      if (!cellsEqual(actual[r][c], expected[r][c])) {
        return false;
      }
    }
  }
  return true;
}

function classifyRowMismatch(
  actual: Array<Array<string | number | null>>,
  expected: Array<Array<string | number | null>>,
  ordered: boolean,
  allowDml: boolean,
): SqlDiagnosticCategory {
  if (allowDml) {
    return 'dml_postcondition_mismatch';
  }
  if (actual.length === expected.length) {
    if (ordered && compareRowsUnordered(actual, expected)) {
      return 'order_mismatch';
    }
    return 'value_or_null_mismatch';
  }
  if (actual.length > expected.length) {
    const actualSigs = actual.map(rowSignature);
    const expectedSigs = expected.map(rowSignature);
    const actualUnique = new Set(actualSigs).size;
    const expectedUnique = new Set(expectedSigs).size;
    if (actualUnique < actualSigs.length && expectedUnique === expectedSigs.length) {
      return 'duplicate_rows';
    }
    // Also detect duplicated primary key / leading key column when expected keys are unique
    if (actual.length > 0 && expected.length > 0 && expected[0].length > 0) {
      const expectedFirstKeys = new Set(expected.map((r) => String(r[0])));
      const actualFirstKeys = new Set(actual.map((r) => String(r[0])));
      if (expectedFirstKeys.size === expected.length && actualFirstKeys.size < actual.length) {
        return 'duplicate_rows';
      }
    }
  }
  return 'row_count_mismatch';
}

function executeBoundedStatement(
  db: SqlJsDatabase,
  sql: string,
  maxRows: number,
): {
  columns: string[];
  rows: Array<Array<string | number | null>>;
  truncated: boolean;
} {
  const stmt = db.prepare(sql);
  try {
    const columns = stmt.getColumnNames();
    const rows: Array<Array<string | number | null>> = [];
    let truncated = false;
    while (stmt.step()) {
      if (rows.length >= maxRows) {
        truncated = true;
        break;
      }
      const rawRow = stmt.get();
      rows.push(rawRow.map(normalizeCell));
    }
    return { columns, rows, truncated };
  } finally {
    stmt.free();
  }
}

export interface SqlFixtureExecutionOptions {
  ordered?: boolean;
  requireIndexSeek?: boolean;
  expectedIndexPlanPattern?: RegExp;
  allowDml?: boolean;
  postVerificationSql?: string;
  maxRows?: number;
}

/**
 * Runs a single pre-validated SQL submission on a fresh isolated SQLite database
 * seeded with the supplied fixture case. Always closes the database even on error.
 */
export function executeSqlFixtureCaseSync(
  SQL: SqlJsStatic,
  statements: readonly string[],
  fixtureCase: SqlFixtureCase,
  options: SqlFixtureExecutionOptions,
): BrowserSqlRunResult {
  const maxRows = Math.max(1, options.maxRows ?? MAX_SQL_RESULT_ROWS);
  const db = new SQL.Database();
  try {
    db.run(fixtureCase.sqliteSchemaSql);

    let columns: string[] = [];
    let rows: Array<Array<string | number | null>> = [];
    let truncated = false;

    for (let i = 0; i < statements.length; i += 1) {
      const stmt = statements[i];
      const isLast = i === statements.length - 1;
      if (!options.allowDml || (isLast && !options.postVerificationSql)) {
        const res = executeBoundedStatement(db, stmt, maxRows);
        columns = res.columns;
        rows = res.rows;
        truncated = res.truncated;
      } else {
        db.run(stmt);
      }
    }

    if (options.allowDml && options.postVerificationSql) {
      const res = executeBoundedStatement(db, options.postVerificationSql, maxRows);
      columns = res.columns;
      rows = res.rows;
      truncated = res.truncated;
    }

    if (truncated) {
      return {
        ok: false,
        columns,
        rows,
        explainPlan: [],
        rowMatch: false,
        columnsMatch: false,
        indexSeekUsed: options.requireIndexSeek ? false : null,
        diagnosticCategory: 'result_limit_exceeded',
        truncated: true,
        error: `Query exceeded maximum result row cap (${maxRows} rows). Check for unconstrained joins or infinite recursion.`,
        feedback: `Result exceeded the ${maxRows}-row execution cap. Check join conditions or recursion stop bounds.`,
      };
    }

    const columnsMatch =
      columns.length === fixtureCase.expectedColumns.length &&
      columns.every(
        (col, idx) => col.toLowerCase() === fixtureCase.expectedColumns[idx].toLowerCase(),
      );
    const rowsEqual = options.ordered
      ? compareRowsOrdered(rows, fixtureCase.expectedRows)
      : compareRowsUnordered(rows, fixtureCase.expectedRows);
    const rowMatch = columnsMatch && rowsEqual;

    const explainPlan: string[] = [];
    let indexSeekUsed: boolean | null = null;
    if (options.requireIndexSeek) {
      const targetStmt = stripSqlComments(statements[statements.length - 1]);
      if (!/^EXPLAIN\b/i.test(targetStmt)) {
        const eqpRes = executeBoundedStatement(db, `EXPLAIN QUERY PLAN ${targetStmt}`, 100);
        for (const pRow of eqpRes.rows) {
          explainPlan.push(String(pRow[pRow.length - 1] ?? ''));
        }
      }
      const joinedPlan = explainPlan.join('\n');
      const usesIndex = /\bSEARCH\b[\s\S]*\bUSING\s+(?:COVERING\s+)?INDEX\b/i.test(joinedPlan);
      const hasTableScan = /\bSCAN\b/i.test(joinedPlan);
      const matchesExpectedPattern = options.expectedIndexPlanPattern
        ? options.expectedIndexPlanPattern.test(joinedPlan)
        : true;
      indexSeekUsed = usesIndex && !hasTableScan && matchesExpectedPattern;
    }

    const ok = rowMatch && (indexSeekUsed === null || indexSeekUsed);
    let diagnosticCategory: SqlDiagnosticCategory = 'none';
    let feedback: string;
    if (ok) {
      feedback = options.requireIndexSeek
        ? `SQLite execution verified: ${rows.length} expected row(s) returned via composite B-Tree index seek.`
        : `SQLite execution verified: returned exact ${rows.length} expected row(s) (${columns.join(', ')}).`;
    } else if (!columnsMatch) {
      diagnosticCategory = 'column_mismatch';
      feedback = `Column mismatch: expected [${fixtureCase.expectedColumns.join(', ')}], got [${columns.join(', ') || 'none'}].`;
    } else if (!rowsEqual) {
      diagnosticCategory = classifyRowMismatch(
        rows,
        fixtureCase.expectedRows,
        Boolean(options.ordered),
        Boolean(options.allowDml),
      );
      if (diagnosticCategory === 'dml_postcondition_mismatch') {
        feedback = `Post-transaction table state mismatch: expected ${fixtureCase.expectedRows.length} row(s), got ${rows.length} row(s). Check SCD2 expiration, deduplication, and current-row invariants.`;
      } else if (diagnosticCategory === 'duplicate_rows') {
        feedback = `Duplicate rows detected: expected ${fixtureCase.expectedRows.length} row(s), got ${rows.length} row(s). Check deduplication or join cardinality.`;
      } else if (diagnosticCategory === 'order_mismatch') {
        feedback = `Row order mismatch: rows match as an unordered set (${rows.length} row(s)) but ORDER BY sequence does not match the contract.`;
      } else if (diagnosticCategory === 'value_or_null_mismatch') {
        feedback = `Value or NULL mismatch across ${rows.length} row(s). Check boundary comparisons, tie-breakers, TTL CASE logic, or aggregations.`;
      } else {
        feedback = `Row count mismatch: expected ${fixtureCase.expectedRows.length} row(s), got ${rows.length} row(s). Check filter bounds, LIMIT truncation, or LEFT JOIN preservation.`;
      }
    } else {
      diagnosticCategory = 'index_scan_missing';
      feedback = `Correct rows returned, but SQLite performed a suboptimal scan instead of using the composite index (${explainPlan.join(' | ')}).`;
    }

    return {
      ok,
      columns,
      rows,
      explainPlan,
      rowMatch,
      columnsMatch,
      indexSeekUsed,
      diagnosticCategory,
      feedback,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      columns: [],
      rows: [],
      explainPlan: [],
      rowMatch: false,
      columnsMatch: false,
      indexSeekUsed: options.requireIndexSeek ? false : null,
      diagnosticCategory: 'syntax_error',
      error: msg,
      feedback: `SQLite execution error: ${msg}`,
    };
  } finally {
    db.close();
  }
}

/**
 * Executes a SQL Crucible query inside a fresh isolated in-memory SQLite WASM database,
 * validates deterministic output rows, and optionally inspects EXPLAIN QUERY PLAN for index seeks.
 */
export async function runSqlChallengeInSqlite(
  challenge: SqlCrucibleChallenge,
  userSql: string,
  maxRows = MAX_SQL_RESULT_ROWS,
): Promise<BrowserSqlRunResult> {
  const safety = validateUserSqlSafety(userSql, Boolean(challenge.allowDml));
  if (!safety.valid) {
    return {
      ok: false,
      columns: [],
      rows: [],
      explainPlan: [],
      rowMatch: false,
      columnsMatch: false,
      indexSeekUsed: challenge.requireIndexSeek ? false : null,
      diagnosticCategory: safety.category ?? 'blocked_statement',
      error: safety.error,
      feedback: safety.error ?? 'Invalid SQL.',
    };
  }

  let SQL: SqlJsStatic;
  try {
    SQL = await getSqlJs();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      columns: [],
      rows: [],
      explainPlan: [],
      rowMatch: false,
      columnsMatch: false,
      indexSeekUsed: challenge.requireIndexSeek ? false : null,
      diagnosticCategory: 'runtime_unavailable',
      error: `Failed to load local SQLite WASM runtime: ${msg}`,
      feedback: 'Could not initialize offline SQLite WASM runtime.',
    };
  }

  return executeSqlFixtureCaseSync(
    SQL,
    safety.statements,
    {
      id: `${challenge.id}:primary`,
      label: 'Visible example dataset',
      isHeldOut: false,
      sqliteSchemaSql: challenge.sqliteSchemaSql,
      expectedColumns: challenge.expectedColumns,
      expectedRows: challenge.expectedRows,
    },
    {
      ordered: challenge.ordered,
      requireIndexSeek: challenge.requireIndexSeek,
      expectedIndexPlanPattern: challenge.expectedIndexPlanPattern,
      allowDml: challenge.allowDml,
      postVerificationSql: challenge.postVerificationSql,
      maxRows,
    },
  );
}
