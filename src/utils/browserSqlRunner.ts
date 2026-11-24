/// <reference types="vite/client" />
import initSqlJs, { type SqlJsStatic } from 'sql.js';
import {
  maskQuotedSqlLiterals,
  stripSqlComments,
  type SqlCrucibleChallenge,
} from '../engines/sqlCrucibleEngine';

export interface BrowserSqlRunResult {
  ok: boolean;
  columns: string[];
  rows: Array<Array<string | number | null>>;
  explainPlan: string[];
  rowMatch: boolean;
  indexSeekUsed: boolean | null;
  error?: string;
  feedback: string;
}

let sqlJsPromise: Promise<SqlJsStatic> | null = null;

async function resolveLocalSqlWasmPath(): Promise<string> {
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
  return `${base}sql-wasm.wasm`;
}

async function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlJsPromise) {
    sqlJsPromise = (async () => {
      const wasmPath = await resolveLocalSqlWasmPath();
      return initSqlJs({
        locateFile: () => wasmPath,
      });
    })().catch((err: unknown) => {
      sqlJsPromise = null;
      throw err;
    });
  }
  return sqlJsPromise;
}

/**
 * Quote-aware SQL statement splitter preserving `'...'`, `"..."`, `--`, and `/* ... *\/`.
 */
function splitSqlStatements(sql: string): string[] {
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

function validateUserSqlSafety(
  userSql: string,
  allowDml: boolean,
): { valid: boolean; statements: string[]; error?: string } {
  const strippedAll = stripSqlComments(userSql);
  if (!strippedAll) {
    return { valid: false, statements: [], error: 'SQL editor is empty.' };
  }

  const maskedAll = maskQuotedSqlLiterals(strippedAll);
  if (ALWAYS_FORBIDDEN_SQL.test(maskedAll)) {
    return {
      valid: false,
      statements: [],
      error:
        'Destructive or DDL/PRAGMA SQL (DROP, ALTER, CREATE, DELETE, ATTACH, PRAGMA, etc.) is blocked in the sandbox.',
    };
  }

  const statements = splitSqlStatements(userSql);
  if (statements.length === 0) {
    return { valid: false, statements: [], error: 'No executable SQL statement found.' };
  }

  if (!allowDml) {
    if (statements.length > 1) {
      return {
        valid: false,
        statements: [],
        error: 'Multi-statement SQL is only permitted on transactional DML challenges.',
      };
    }
    const head = stripSqlComments(statements[0]);
    const maskedHead = maskQuotedSqlLiterals(head);
    if (!/^(?:SELECT|WITH|EXPLAIN)\b/i.test(maskedHead)) {
      return {
        valid: false,
        statements: [],
        error: 'Read-only query challenges require a SELECT or WITH statement.',
      };
    }
    if (/\b(?:INSERT|UPDATE|BEGIN|COMMIT|ROLLBACK)\b/i.test(maskedHead)) {
      return {
        valid: false,
        statements: [],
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

function compareRows(
  actual: Array<Array<string | number | null>>,
  expected: Array<Array<string | number | null>>,
  ordered: boolean,
): boolean {
  if (actual.length !== expected.length) {
    return false;
  }
  if (ordered) {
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

  const actualSigs = actual.map(rowSignature).sort();
  const expectedSigs = expected.map(rowSignature).sort();
  for (let i = 0; i < expectedSigs.length; i += 1) {
    if (actualSigs[i] !== expectedSigs[i]) {
      return false;
    }
  }
  return true;
}

/**
 * Executes a SQL Crucible query inside a fresh isolated in-memory SQLite WASM database,
 * validates deterministic output rows, and optionally inspects EXPLAIN QUERY PLAN for index seeks.
 */
export async function runSqlChallengeInSqlite(
  challenge: SqlCrucibleChallenge,
  userSql: string,
): Promise<BrowserSqlRunResult> {
  const safety = validateUserSqlSafety(userSql, Boolean(challenge.allowDml));
  if (!safety.valid) {
    return {
      ok: false,
      columns: [],
      rows: [],
      explainPlan: [],
      rowMatch: false,
      indexSeekUsed: challenge.requireIndexSeek ? false : null,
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
      indexSeekUsed: challenge.requireIndexSeek ? false : null,
      error: `Failed to load local SQLite WASM runtime: ${msg}`,
      feedback: 'Could not initialize offline SQLite WASM runtime.',
    };
  }

  const db = new SQL.Database();
  try {
    // 1. Seed per-challenge schema + deterministic fixture rows
    db.run(challenge.sqliteSchemaSql);

    // 2. Execute user SQL statements
    let lastExecResults = [] as ReturnType<typeof db.exec>;
    for (const stmt of safety.statements) {
      lastExecResults = db.exec(stmt);
    }

    // For transactional DML challenges, read back the verified table state
    if (challenge.allowDml && challenge.postVerificationSql) {
      lastExecResults = db.exec(challenge.postVerificationSql);
    }

    const finalResult =
      lastExecResults.length > 0
        ? lastExecResults[lastExecResults.length - 1]
        : { columns: [], values: [] };

    const columns = finalResult.columns;
    const rows = finalResult.values.map((row) => row.map(normalizeCell));

    const columnsMatch =
      columns.length === challenge.expectedColumns.length &&
      columns.every(
        (col, idx) => col.toLowerCase() === challenge.expectedColumns[idx].toLowerCase(),
      );
    const rowsEqual = compareRows(
      rows,
      challenge.expectedRows,
      Boolean(challenge.ordered),
    );
    const rowMatch = columnsMatch && rowsEqual;

    // 3. Optional EXPLAIN QUERY PLAN check for B-Tree sargable index seek
    const explainPlan: string[] = [];
    let indexSeekUsed: boolean | null = null;
    if (challenge.requireIndexSeek) {
      const targetStmt = stripSqlComments(safety.statements[safety.statements.length - 1]);
      if (!/^EXPLAIN\b/i.test(targetStmt)) {
        const eqpRes = db.exec(`EXPLAIN QUERY PLAN ${targetStmt}`);
        const planRows = eqpRes[0]?.values ?? [];
        for (const pRow of planRows) {
          explainPlan.push(String(pRow[pRow.length - 1] ?? ''));
        }
      }
      const joinedPlan = explainPlan.join('\n');
      const usesIndex = /\bSEARCH\b[\s\S]*\bUSING\s+(?:COVERING\s+)?INDEX\b/i.test(joinedPlan);
      const hasTableScan = /\bSCAN\b/i.test(joinedPlan);
      const matchesExpectedPattern = challenge.expectedIndexPlanPattern
        ? challenge.expectedIndexPlanPattern.test(joinedPlan)
        : true;
      indexSeekUsed = usesIndex && !hasTableScan && matchesExpectedPattern;
    }

    const ok = rowMatch && (indexSeekUsed === null || indexSeekUsed);
    let feedback: string;
    if (ok) {
      feedback = challenge.requireIndexSeek
        ? `SQLite execution verified: ${rows.length} expected row(s) returned via composite B-Tree index seek.`
        : `SQLite execution verified: returned exact ${rows.length} expected row(s) (${columns.join(', ')}).`;
    } else if (!columnsMatch) {
      feedback = `Column mismatch: expected [${challenge.expectedColumns.join(', ')}], got [${columns.join(', ') || 'none'}].`;
    } else if (!rowsEqual) {
      feedback = `Row mismatch: expected ${challenge.expectedRows.length} row(s), got ${rows.length} row(s). Check filter bounds, dedup rank, or aggregation logic.`;
    } else {
      feedback = `Correct rows returned, but SQLite performed a suboptimal scan instead of using the composite index (${explainPlan.join(' | ')}).`;
    }

    return {
      ok,
      columns,
      rows,
      explainPlan,
      rowMatch,
      indexSeekUsed,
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
      indexSeekUsed: challenge.requireIndexSeek ? false : null,
      error: msg,
      feedback: `SQLite execution error: ${msg}`,
    };
  } finally {
    db.close();
  }
}
