/**
 * Pure Node-safe SQL & System-Design Crucible assessment engine.
 * Zero React or DOM dependencies so Vitest suites can run cleanly in Node.
 */

export interface SqlPatternCheck {
  id: string;
  description: string;
  pattern: RegExp;
}

export interface SqlForbiddenCheck {
  id: string;
  hint: string;
  pattern: RegExp;
}

export interface SqlCrucibleChallenge {
  id: string;
  title: string;
  difficulty: 'mid' | 'senior';
  dialect: string;
  prompt: string;
  schemaSql: string;
  starterSql: string;
  requiredChecks: SqlPatternCheck[];
  forbiddenChecks: SqlForbiddenCheck[];
  referenceSql: string;
  sqliteReferenceSql: string;
  sqliteSchemaSql: string;
  expectedColumns: string[];
  expectedRows: Array<Array<string | number | null>>;
  ordered?: boolean;
  requireIndexSeek?: boolean;
  expectedIndexPlanPattern?: RegExp;
  allowDml?: boolean;
  postVerificationSql?: string;
  explanation: string;
}

export interface SqlEvaluationResult {
  passed: boolean;
  scorePct: number;
  passedChecks: string[];
  failedChecks: string[];
  antiPatternsTriggered: string[];
  summary: string;
}

export type SqlGradeOutcome =
  | 'correct'
  | 'incorrect'
  | 'unsupported_dialect'
  | 'invalid_query'
  | 'timeout'
  | 'runtime_unavailable';

export type SqlDiagnosticCategory =
  | 'none'
  | 'empty_sql'
  | 'blocked_statement'
  | 'unsupported_dialect'
  | 'syntax_error'
  | 'column_mismatch'
  | 'row_count_mismatch'
  | 'duplicate_rows'
  | 'order_mismatch'
  | 'value_or_null_mismatch'
  | 'index_scan_missing'
  | 'dml_postcondition_mismatch'
  | 'mandatory_constraint_failed'
  | 'held_out_case_failed'
  | 'result_limit_exceeded'
  | 'execution_timeout'
  | 'runtime_unavailable';

export interface SqlFixtureCase {
  id: string;
  label: string;
  isHeldOut: boolean;
  sqliteSchemaSql: string;
  expectedColumns: string[];
  expectedRows: Array<Array<string | number | null>>;
  hint?: string;
}

export interface SqlFixtureCaseOutcome {
  caseId: string;
  label: string;
  isHeldOut: boolean;
  passed: boolean;
  diagnosticCategory: SqlDiagnosticCategory;
  expectedRowCount: number;
  actualRowCount: number;
  rowMatch: boolean;
  columnsMatch: boolean;
  indexSeekUsed: boolean | null;
  explainPlan: string[];
  error?: string;
  feedback: string;
}

export interface SqlExecutionSubmission {
  attemptId: string;
  challengeId: string;
  sql: string;
  fixtureVersion: string;
}

export interface SqlExecutionReceipt {
  attemptId: string;
  challengeId: string;
  submittedSql: string;
  fixtureVersion: string;
  outcome: SqlGradeOutcome;
  passed: boolean;
  diagnosticCategory: SqlDiagnosticCategory;
  casesPassed: number;
  casesTotal: number;
  primaryRun?: {
    columns: string[];
    rows: Array<Array<string | number | null>>;
    explainPlan: string[];
    rowMatch: boolean;
    indexSeekUsed: boolean | null;
    truncated?: boolean;
  };
  caseResults: SqlFixtureCaseOutcome[];
  mandatoryConstraintsFailed: string[];
  unsupportedDialectSignals: string[];
  feedback: string;
  error?: string;
  durationMs: number;
}

export interface SqlDialectCheckResult {
  unsupported: boolean;
  matchedPatterns: string[];
  guidance: string;
}

const WAREHOUSE_DIALECT_PATTERNS: ReadonlyArray<{
  id: string;
  label: string;
  pattern: RegExp;
  sqliteTip: string;
}> = [
  {
    id: 'asof-join',
    label: 'ASOF JOIN',
    pattern: /\bASOF\s+(?:LEFT\s+(?:OUTER\s+)?|INNER\s+)?JOIN\b/i,
    sqliteTip: 'Emulate ASOF LEFT JOIN in SQLite with LEFT JOIN + ROW_NUMBER() OVER (PARTITION BY ... ORDER BY feature_ts DESC) and WHERE rn = 1.',
  },
  {
    id: 'qualify',
    label: 'QUALIFY',
    pattern: /\bQUALIFY\b/i,
    sqliteTip: 'Wrap the window function in a CTE or subquery and filter WHERE rn = 1 in the outer SELECT.',
  },
  {
    id: 'distinct-on',
    label: 'DISTINCT ON',
    pattern: /\bDISTINCT\s+ON\b/i,
    sqliteTip: 'Use a CTE with ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ...) and filter WHERE rn = 1.',
  },
  {
    id: 'date-trunc',
    label: 'DATE_TRUNC()',
    pattern: /\bDATE_TRUNC\s*\(/i,
    sqliteTip: "Use strftime('%Y-%m-01', ts) in SQLite instead of DATE_TRUNC('month', ts).",
  },
  {
    id: 'extract-epoch',
    label: 'EXTRACT(EPOCH ...)',
    pattern: /\bEXTRACT\s*\(\s*EPOCH\b/i,
    sqliteTip: 'Use (unixepoch(event_ts) - unixepoch(prev_ts)) in SQLite.',
  },
  {
    id: 'interval-literal',
    label: "INTERVAL '...'",
    pattern: /\bINTERVAL\s+(?:'[^']+'|\d+\s+(?:MINUTE|HOUR|DAY|SECOND))/i,
    sqliteTip: 'Compare seconds via unixepoch(...) in SQLite instead of INTERVAL literals.',
  },
  {
    id: 'typed-date-literal',
    label: "DATE/TIMESTAMP literal",
    pattern: /\b(?:TIMESTAMP(?:TZ)?|DATE)\s+'/i,
    sqliteTip: "Use plain ISO-8601 string literals like '2026-11-20 00:00:00' or '2026-11-01' in SQLite.",
  },
  {
    id: 'is-distinct-from',
    label: 'IS DISTINCT FROM',
    pattern: /\bIS\s+(?:NOT\s+)?DISTINCT\s+FROM\b/i,
    sqliteTip: 'Use SQLite null-safe inequality `IS NOT` instead of `IS DISTINCT FROM`.',
  },
  {
    id: 'merge-into',
    label: 'MERGE INTO',
    pattern: /\bMERGE\s+INTO\b/i,
    sqliteTip: 'Use an atomic `BEGIN; UPDATE ...; INSERT ...; COMMIT;` transaction in SQLite.',
  },
  {
    id: 'pg-cast-op',
    label: '::type cast',
    pattern: /::\s*[a-z_]\w*/i,
    sqliteTip: 'Use standard `CAST(expr AS type)` instead of PostgreSQL `::type` casts.',
  },
  {
    id: 'date-sub-add',
    label: 'DATE_SUB / DATEADD / FORMAT_DATE',
    pattern: /\b(?:DATE_SUB|DATEADD|FORMAT_DATE)\s*\(/i,
    sqliteTip: 'Use SQLite `julianday()`, `strftime()`, or sargable ISO string comparisons.',
  },
  {
    id: 'date-minus-rank',
    label: 'DATE arithmetic (`activity_date - rank`)',
    pattern: /(?:\w+\.)?activity_date\s*-\s*(?:CAST\s*\(|ROW_NUMBER\b|DENSE_RANK\b|[a-z_]\w*|\()/i,
    sqliteTip: 'SQLite stores dates as TEXT; compute `CAST(julianday(activity_date) AS INTEGER) - ROW_NUMBER() OVER (...)`.',
  },
];

/**
 * Detects PostgreSQL/DuckDB/BigQuery dialect syntax that is not executable (or silently
 * mis-evaluated via text-to-int coercion) in offline SQLite WASM.
 * Pure Node-safe helper; NEVER substitutes for execution.
 */
export function detectUnsupportedSqliteDialect(sql: string): SqlDialectCheckResult {
  const stripped = stripSqlComments(sql);
  if (!stripped) {
    return { unsupported: false, matchedPatterns: [], guidance: '' };
  }
  const masked = maskQuotedSqlLiterals(stripped);
  const matched: string[] = [];
  const tips: string[] = [];
  for (const rule of WAREHOUSE_DIALECT_PATTERNS) {
    const target = rule.id === 'typed-date-literal' || rule.id === 'interval-literal' ? stripped : masked;
    if (rule.pattern.test(target)) {
      matched.push(rule.label);
      tips.push(rule.sqliteTip);
    }
  }
  if (matched.length === 0) {
    return { unsupported: false, matchedPatterns: [], guidance: '' };
  }
  return {
    unsupported: true,
    matchedPatterns: matched,
    guidance: `Warehouse-specific SQL (${matched.join(', ')}) cannot be verified in offline SQLite WASM. ${tips[0]}`,
  };
}

/**
 * Mandatory challenge objectives that cannot be inferred from output rows alone
 * (distinct from structural coaching hints so valid equivalent SQL rewrites pass).
 */
export function evaluateMandatorySqlConstraints(challengeId: string, sql: string): string[] {
  const stripped = stripSqlComments(sql);
  if (!stripped) {
    return [];
  }
  const masked = maskQuotedSqlLiterals(stripped);
  const failures: string[] = [];

  if (challengeId === 'sql-bq-partitioned') {
    if (/\bSELECT\s+(?:DISTINCT\s+)?(?:\w+\.)?\*/i.test(masked)) {
      failures.push(
        'Mandatory cost constraint: replace SELECT * with explicit column projections (event_date, merchant_id, SUM(amount_myr) AS total_amount_myr).',
      );
    }
    if (/\b(?:FORMAT_DATE|EXTRACT|DATE_TRUNC|CAST|SUBSTR|STRING|strftime)\s*\([^)]*\bevent_date\b/i.test(masked)) {
      failures.push(
        'Mandatory partition pruning constraint: filter raw event_date directly with sargable bounds instead of wrapping event_date in a function.',
      );
    }
  } else if (challengeId === 'sql-scd2-multichange') {
    if (!/\bBEGIN\b[\s\S]*\bCOMMIT\b/i.test(masked)) {
      failures.push(
        'Mandatory atomicity constraint: wrap the multi-step SCD Type 2 UPDATE and INSERT inside BEGIN; ... COMMIT;.',
      );
    }
  }

  return failures;
}

export interface DesignRubricDimension {
  id: string;
  label: string;
  keywords: string[];
  weight: number;
}

export interface DesignPushbackScenario {
  id: string;
  title: string;
  roleBar: string;
  prompt: string;
  pushbackQuestions: string[];
  rubricDimensions: DesignRubricDimension[];
  modelAnswer: string;
}

export interface DesignDimensionResult {
  id: string;
  label: string;
  matched: boolean;
  matchedTerms: string[];
}

export interface DesignDefenseResult {
  passed: boolean;
  scorePct: number;
  dimensionResults: DesignDimensionResult[];
  missingPrompts: string[];
  qualityFlags?: string[];
  feedback: string;
}

/**
 * Strips single-line `-- ...` and block `/* ... *\/` SQL comments while preserving
 * single-quoted string literals and double-quoted identifiers.
 */
export function stripSqlComments(sql: string): string {
  const out: string[] = [];
  let i = 0;
  const n = sql.length;

  while (i < n) {
    const ch = sql[i];
    const next = i + 1 < n ? sql[i + 1] : '';

    // Preserve single-quoted string literals (handling escaped '')
    if (ch === "'") {
      out.push(ch);
      i += 1;
      while (i < n) {
        const inner = sql[i];
        out.push(inner);
        i += 1;
        if (inner === "'") {
          if (i < n && sql[i] === "'") {
            out.push(sql[i]);
            i += 1;
          } else {
            break;
          }
        }
      }
      continue;
    }

    // Preserve double-quoted identifiers (handling escaped "")
    if (ch === '"') {
      out.push(ch);
      i += 1;
      while (i < n) {
        const inner = sql[i];
        out.push(inner);
        i += 1;
        if (inner === '"') {
          if (i < n && sql[i] === '"') {
            out.push(sql[i]);
            i += 1;
          } else {
            break;
          }
        }
      }
      continue;
    }

    // Line comment -- ...
    if (ch === '-' && next === '-') {
      i += 2;
      while (i < n && sql[i] !== '\n') {
        i += 1;
      }
      out.push(' ');
      continue;
    }

    // Block comment /* ... */
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n) {
        if (sql[i] === '*' && i + 1 < n && sql[i + 1] === '/') {
          i += 2;
          break;
        }
        i += 1;
      }
      out.push(' ');
      continue;
    }

    out.push(ch);
    i += 1;
  }

  return out.join('').replace(/\s+/g, ' ').trim();
}

/**
 * Replaces quoted string literals and double-quoted identifiers with placeholders
 * so parenthesis and keyword validation never gets confused by string contents.
 */
export function maskQuotedSqlLiterals(sql: string): string {
  const out: string[] = [];
  let i = 0;
  const n = sql.length;

  while (i < n) {
    const ch = sql[i];
    if (ch === "'") {
      out.push("''");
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
      out.push('""');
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
    out.push(ch);
    i += 1;
  }

  return out.join('');
}

const CHALLENGE_EXPECTED_TABLES: Record<string, string[]> = {
  'sql-window-dedup': ['order_cdc_events'],
  'sql-gaps-islands': ['merchant_daily_activity'],
  'sql-retention-cohort': ['users', 'user_events'],
  'sql-sessionization-30m': ['clickstream'],
  'sql-scd2-multichange': ['dim_customer_scd2', 'stg_customer_updates'],
  'sql-asof-pit-ttl': ['fraud_labels', 'user_features'],
  'sql-bq-partitioned': ['payments_fact'],
  'sql-sargable-btree': ['ledger_entries'],
};

/**
 * Performs quote-aware SQL structure checks: balanced parens, valid CTE outer query,
 * non-empty SELECT ... FROM clauses, and expected challenge table references.
 */
function validateSqlStructure(
  stripped: string,
  challenge: SqlCrucibleChallenge,
): string[] {
  const issues: string[] = [];
  const masked = maskQuotedSqlLiterals(stripped);

  // 1. Check balanced parentheses
  let depth = 0;
  for (let i = 0; i < masked.length; i += 1) {
    if (masked[i] === '(') depth += 1;
    else if (masked[i] === ')') {
      depth -= 1;
      if (depth < 0) {
        issues.push('Unbalanced closing parenthesis ")" in SQL.');
        return issues;
      }
    }
  }
  if (depth !== 0) {
    issues.push('Unclosed parenthesis "(" in SQL.');
    return issues;
  }

  // 2. Check each semicolon-delimited statement for SELECT ... FROM & valid CTE structure
  const statements = masked
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  for (const stmt of statements) {
    if (/^(?:BEGIN|COMMIT|START\s+TRANSACTION)\b/i.test(stmt)) {
      continue;
    }

    // If statement begins with WITH, walk past comma-separated CTEs and confirm an outer query keyword exists
    const cteBodyRanges: Array<{ start: number; end: number }> = [];
    if (/^WITH\b/i.test(stmt)) {
      let idx = 4; // after WITH
      if (/^\s+RECURSIVE\b/i.test(stmt.slice(idx))) {
        idx += stmt.slice(idx).match(/^\s+RECURSIVE\b/i)![0].length;
      }

      let validCteChain = true;
      while (idx < stmt.length) {
        const rest = stmt.slice(idx);
        const cteHead = rest.match(
          /^\s*[a-zA-Z_][\w$]*\s*(?:\([^)]*\)\s*)?AS(?:\s+(?:NOT\s+)?MATERIALIZED)?\s*\(/i,
        );
        if (!cteHead) {
          validCteChain = false;
          break;
        }
        idx += cteHead[0].length;
        const bodyStart = idx;
        let pDepth = 1;
        while (idx < stmt.length && pDepth > 0) {
          if (stmt[idx] === '(') pDepth += 1;
          else if (stmt[idx] === ')') pDepth -= 1;
          idx += 1;
        }
        if (pDepth !== 0) {
          validCteChain = false;
          break;
        }
        cteBodyRanges.push({ start: bodyStart, end: idx - 1 });
        const afterParen = stmt.slice(idx);
        const commaMatch = afterParen.match(/^\s*,/);
        if (commaMatch) {
          idx += commaMatch[0].length;
          continue;
        }
        break;
      }

      const outerRest = stmt.slice(idx).trim();
      const validOuterPattern = challenge.allowDml
        ? /^(?:SELECT|UPDATE|INSERT|MERGE)\b/i
        : /^SELECT\b/i;
      if (!validCteChain || !validOuterPattern.test(outerRest)) {
        issues.push(
          'Malformed WITH CTE: every CTE must be followed by a valid outer SELECT (e.g., WITH ranked AS (...) SELECT ... FROM ranked WHERE ...).',
        );
      }
    }

    // Check every SELECT keyword in this statement has a matching FROM at the same paren depth
    const selectRegex = /\bSELECT\b/gi;
    let m: RegExpExecArray | null;
    while ((m = selectRegex.exec(stmt)) !== null) {
      const selectStart = m.index;
      let localDepth = 0;
      let cursor = selectStart + m[0].length;
      let foundFrom = false;
      let hasProjection = false;

      while (cursor < stmt.length) {
        const ch = stmt[cursor];
        if (ch === '(') {
          localDepth += 1;
          hasProjection = true;
          cursor += 1;
          continue;
        }
        if (ch === ')') {
          if (localDepth === 0) {
            break;
          }
          localDepth -= 1;
          cursor += 1;
          continue;
        }
        if (localDepth === 0) {
          const prevChar = cursor > 0 ? stmt[cursor - 1] : ' ';
          if (!/[a-zA-Z0-9_$]/.test(prevChar)) {
            const tail = stmt.slice(cursor);
            if (/^FROM\b/i.test(tail)) {
              foundFrom = true;
              const afterFrom = tail.slice(4).trim();
              if (
                !afterFrom ||
                /^(?:(?:WHERE|GROUP|HAVING|ORDER|LIMIT|QUALIFY|UNION|EXCEPT|INTERSECT)\b|\)|;|$)/i.test(
                  afterFrom,
                )
              ) {
                issues.push('SELECT ... FROM is missing a table or subquery target after FROM.');
              }
              break;
            }
            if (/^(?:UNION|INTERSECT|EXCEPT)\b/i.test(tail)) {
              break;
            }
          }
        }
        if (!/\s/.test(ch)) {
          hasProjection = true;
        }
        cursor += 1;
      }

      if (!hasProjection || !foundFrom) {
        const insideCteBody = cteBodyRanges.some(
          (range) => selectStart >= range.start && cursor <= range.end,
        );
        const selectTail = stmt.slice(selectStart + m[0].length, cursor);
        const isConstantSelect =
          insideCteBody &&
          hasProjection &&
          !foundFrom &&
          !/\b(?:OVER|WHERE|GROUP|HAVING|QUALIFY|JOIN)\b/i.test(selectTail) &&
          !/\*/.test(selectTail);
        if (!isConstantSelect) {
          issues.push('Invalid SQL SELECT clause: missing projection columns or FROM <table> clause.');
          break;
        }
      }
    }
  }

  // 3. Confirm expected domain tables are referenced
  const requiredTables = CHALLENGE_EXPECTED_TABLES[challenge.id] ?? [];
  for (const tbl of requiredTables) {
    const tblRe = new RegExp(`\\b${tbl}\\b`, 'i');
    if (!tblRe.test(masked)) {
      issues.push(`Query must reference required table "${tbl}".`);
    }
  }

  return issues;
}

export const SQL_CRUCIBLE_CHALLENGES: SqlCrucibleChallenge[] = [
  {
    id: 'sql-window-dedup',
    title: '1. Window Deduplication of Out-of-Order CDC Events',
    difficulty: 'mid',
    dialect: 'PostgreSQL / DuckDB / SQLite',
    prompt:
      'Deduplicate `order_cdc_events` so each `order_id` keeps only its latest `version` (highest version number; break version ties by latest `event_ts`). Fix the starter query so it is valid SQL (CTE/subquery, DuckDB `QUALIFY`, or Postgres `DISTINCT ON`) and keeps the newest version rather than the oldest.',
    schemaSql: `CREATE TABLE order_cdc_events (
  event_id   TEXT PRIMARY KEY,
  order_id   TEXT NOT NULL,
  version    INTEGER NOT NULL,
  status     TEXT NOT NULL,
  event_ts   TIMESTAMPTZ NOT NULL
);`,
    sqliteSchemaSql: `CREATE TABLE order_cdc_events (
  event_id   TEXT PRIMARY KEY,
  order_id   TEXT NOT NULL,
  version    INTEGER NOT NULL,
  status     TEXT NOT NULL,
  event_ts   TEXT NOT NULL
);
INSERT INTO order_cdc_events (event_id, order_id, version, status, event_ts) VALUES
  ('ev-101', 'ord-A', 1, 'CREATED',  '2026-11-20 10:00:00'),
  ('ev-103', 'ord-A', 3, 'SETTLED',  '2026-11-20 10:05:00'),
  ('ev-102', 'ord-A', 2, 'AUTH',     '2026-11-20 10:02:00'),
  ('ev-201', 'ord-B', 1, 'CREATED',  '2026-11-20 11:00:00'),
  ('ev-202', 'ord-B', 2, 'REFUNDED', '2026-11-20 11:10:00');`,
    expectedColumns: ['event_id', 'order_id', 'version', 'status', 'event_ts'],
    expectedRows: [
      ['ev-103', 'ord-A', 3, 'SETTLED', '2026-11-20 10:05:00'],
      ['ev-202', 'ord-B', 2, 'REFUNDED', '2026-11-20 11:10:00'],
    ],
    ordered: false,
    starterSql: `-- Buggy: window functions cannot sit directly in WHERE, and ASC picks oldest
SELECT
  event_id,
  order_id,
  version,
  status,
  event_ts
FROM order_cdc_events
WHERE ROW_NUMBER() OVER (
  PARTITION BY order_id
  ORDER BY version ASC
) = 1;`,
    requiredChecks: [
      {
        id: 'dedup-ranking-or-distinct-on',
        description:
          'Deduplicate per order_id using ROW_NUMBER() OVER (...) or SELECT DISTINCT ON (order_id)',
        pattern:
          /(?:\bROW_NUMBER\s*\(\s*\)\s+OVER\s*\(|\bSELECT\s+DISTINCT\s+ON\s*\(\s*(?:\w+\.)?order_id\s*\))/i,
      },
      {
        id: 'partition-order-desc',
        description: 'Group/partition by order_id and order by version DESC',
        pattern:
          /(?:\bPARTITION\s+BY\s+(?:\w+\.)?order_id\b[\s\S]*\bORDER\s+BY\s+(?:\w+\.)?version\s+DESC\b|\bDISTINCT\s+ON\s*\(\s*(?:\w+\.)?order_id\s*\)[\s\S]*\bORDER\s+BY\s+(?:\w+\.)?order_id\b[^;]*,\s*(?:\w+\.)?version\s+DESC\b)/i,
      },
      {
        id: 'valid-filter-scope',
        description:
          'Filter via outer CTE/subquery WHERE <alias> = 1, DuckDB QUALIFY ... = 1, or DISTINCT ON',
        pattern:
          /(?:(?:\bWITH\s+\w+\s*(?:\([^)]*\)\s*)?AS(?:\s+(?:NOT\s+)?MATERIALIZED)?\s*\(|\bFROM\s*\(\s*SELECT\b)[\s\S]*\bSELECT\b[\s\S]*\bFROM\b[\s\S]*\bWHERE\b[\s\S]*\b\w+\s*=\s*1\b|\bQUALIFY\b[\s\S]*(?:\bROW_NUMBER\s*\(\s*\)\s+OVER\s*\([\s\S]*\)|\b\w+)\s*=\s*1\b|\bSELECT\s+DISTINCT\s+ON\s*\(\s*(?:\w+\.)?order_id\s*\)[\s\S]*\bFROM\s+order_cdc_events\b)/i,
      },
    ],
    forbiddenChecks: [
      {
        id: 'window-in-where',
        hint: 'SQL evaluates WHERE before window functions; move ROW_NUMBER() into a CTE, subquery, or QUALIFY clause.',
        pattern: /\bWHERE\b(?:(?!\bQUALIFY\b)[^;])*\bROW_NUMBER\s*\(\s*\)\s+OVER\b/i,
      },
      {
        id: 'version-asc',
        hint: 'ORDER BY version ASC picks the stale initial CDC record instead of the latest version DESC.',
        pattern: /\bORDER\s+BY\s+(?:(?:\w+\.)?order_id\s*,\s*)?(?:\w+\.)?version\s+ASC\b/i,
      },
    ],
    referenceSql: `WITH ranked_events AS (
  SELECT
    event_id,
    order_id,
    version,
    status,
    event_ts,
    ROW_NUMBER() OVER (
      PARTITION BY order_id
      ORDER BY version DESC, event_ts DESC
    ) AS rn
  FROM order_cdc_events
)
SELECT
  event_id,
  order_id,
  version,
  status,
  event_ts
FROM ranked_events
WHERE rn = 1;`,
    sqliteReferenceSql: `WITH ranked_events AS (
  SELECT
    event_id,
    order_id,
    version,
    status,
    event_ts,
    ROW_NUMBER() OVER (
      PARTITION BY order_id
      ORDER BY version DESC, event_ts DESC
    ) AS rn
  FROM order_cdc_events
)
SELECT
  event_id,
  order_id,
  version,
  status,
  event_ts
FROM ranked_events
WHERE rn = 1;`,
    explanation:
      'SQL logical query processing evaluates WHERE before SELECT window functions. Wrapping ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY version DESC) inside a CTE/subquery (or using DuckDB QUALIFY / PostgreSQL DISTINCT ON) guarantees deterministic latest-version deduplication.',
  },
  {
    id: 'sql-gaps-islands',
    title: '2. Gaps & Islands: Consecutive Merchant Activity Streaks',
    difficulty: 'senior',
    dialect: 'PostgreSQL / DuckDB / SQLite',
    prompt:
      'Compute each consecutive active-day streak (`streak_start`, `streak_end`, `streak_days`) per `merchant_id` from `merchant_daily_activity` instead of collapsing gaps into a single min/max span.',
    schemaSql: `CREATE TABLE merchant_daily_activity (
  merchant_id    TEXT NOT NULL,
  activity_date  DATE NOT NULL
);`,
    sqliteSchemaSql: `CREATE TABLE merchant_daily_activity (
  merchant_id    TEXT NOT NULL,
  activity_date  TEXT NOT NULL
);
INSERT INTO merchant_daily_activity (merchant_id, activity_date) VALUES
  ('m_01', '2026-11-01'),
  ('m_01', '2026-11-02'),
  ('m_01', '2026-11-03'),
  ('m_01', '2026-11-03'),
  ('m_01', '2026-11-06'),
  ('m_01', '2026-11-07'),
  ('m_02', '2026-11-10'),
  ('m_02', '2026-11-12');`,
    expectedColumns: ['merchant_id', 'streak_start', 'streak_end', 'streak_days'],
    expectedRows: [
      ['m_01', '2026-11-01', '2026-11-03', 3],
      ['m_01', '2026-11-06', '2026-11-07', 2],
      ['m_02', '2026-11-10', '2026-11-10', 1],
      ['m_02', '2026-11-12', '2026-11-12', 1],
    ],
    ordered: true,
    starterSql: `-- Buggy: GROUP BY merchant_id collapses separate streaks across inactive gap days
SELECT
  merchant_id,
  MIN(activity_date) AS streak_start,
  MAX(activity_date) AS streak_end,
  COUNT(*) AS streak_days
FROM merchant_daily_activity
GROUP BY merchant_id;`,
    requiredChecks: [
      {
        id: 'row-number-merchant-date',
        description: 'Number consecutive days per merchant_id ordered by activity_date',
        pattern:
          /\b(?:ROW_NUMBER|DENSE_RANK)\s*\(\s*\)\s+OVER\s*\(\s*PARTITION\s+BY\s+(?:\w+\.)?merchant_id\s+ORDER\s+BY\s+(?:\w+\.)?activity_date\b/i,
      },
      {
        id: 'island-date-diff',
        description: 'Build an invariant island key by subtracting sequence rank from activity_date',
        pattern:
          /(?:\b(?:\w+\.)?activity_date\s*-\s*(?:INTERVAL|CAST|\(?ROW_NUMBER|\(?DENSE_RANK|\(?[a-z_]\w*)|(?:CAST\s*\(\s*)?julianday\s*\(\s*(?:\w+\.)?activity_date\s*\)[\s\S]*-\s*(?:CAST\s*\()?|\bDATE_SUB\s*\(\s*(?:\w+\.)?activity_date|\bDATEADD\s*\(|\bdate\s*\(\s*(?:\w+\.)?activity_date\s*,)/i,
      },
      {
        id: 'streak-bounds-count',
        description: 'Aggregate MIN(activity_date), MAX(activity_date), and COUNT(*)',
        pattern:
          /\bMIN\s*\(\s*(?:\w+\.)?activity_date\s*\)[\s\S]*\bMAX\s*\(\s*(?:\w+\.)?activity_date\s*\)[\s\S]*\bCOUNT\s*\(/i,
      },
      {
        id: 'group-by-island',
        description: 'Group by both merchant_id and the derived island key',
        pattern: /\bGROUP\s+BY\s+(?:(?:\w+\.)?merchant_id\s*,\s*[\w.]+|1\s*,\s*2)\b/i,
      },
    ],
    forbiddenChecks: [
      {
        id: 'group-by-merchant-only',
        hint: 'Grouping only by merchant_id merges disconnected streaks separated by idle days.',
        pattern: /\bGROUP\s+BY\s+(?:\w+\.)?merchant_id\s*(?:;|ORDER|HAVING|$)/i,
      },
    ],
    referenceSql: `WITH distinct_days AS (
  SELECT DISTINCT
    merchant_id,
    activity_date
  FROM merchant_daily_activity
),
islands AS (
  SELECT
    merchant_id,
    activity_date,
    activity_date - CAST(
      ROW_NUMBER() OVER (
        PARTITION BY merchant_id
        ORDER BY activity_date
      ) AS INTEGER
    ) AS island_key
  FROM distinct_days
)
SELECT
  merchant_id,
  MIN(activity_date) AS streak_start,
  MAX(activity_date) AS streak_end,
  COUNT(*) AS streak_days
FROM islands
GROUP BY merchant_id, island_key
ORDER BY merchant_id, streak_start;`,
    sqliteReferenceSql: `WITH distinct_days AS (
  SELECT DISTINCT
    merchant_id,
    activity_date
  FROM merchant_daily_activity
),
islands AS (
  SELECT
    merchant_id,
    activity_date,
    CAST(julianday(activity_date) AS INTEGER) - ROW_NUMBER() OVER (
      PARTITION BY merchant_id
      ORDER BY activity_date
    ) AS island_key
  FROM distinct_days
)
SELECT
  merchant_id,
  MIN(activity_date) AS streak_start,
  MAX(activity_date) AS streak_end,
  COUNT(*) AS streak_days
FROM islands
GROUP BY merchant_id, island_key
ORDER BY merchant_id, streak_start;`,
    explanation:
      'When consecutive dates increase by 1 day and ROW_NUMBER() increases by 1, their difference (`activity_date - rn`) stays constant across every contiguous island and jumps whenever a gap day occurs.',
  },
  {
    id: 'sql-retention-cohort',
    title: '3. Monthly Signup Retention Cohort Without Drop or Duplication',
    difficulty: 'mid',
    dialect: 'PostgreSQL / DuckDB / BigQuery / SQLite',
    prompt:
      'Build a monthly signup cohort retention query across `users` and `user_events` outputting exact columns (`cohort_month`, `activity_month`, `cohort_users`, `retained_users`). Compute each cohort denominator (`cohort_users` via `cohort_sizes` CTE), preserve signups that never return (`LEFT JOIN`, including CTE-aliased joins), filter `e.event_ts >= c.signup_ts`, and count unique retained users (`COUNT(DISTINCT ...)`) rather than raw event clicks.',
    schemaSql: `CREATE TABLE users (
  user_id    TEXT PRIMARY KEY,
  signup_ts  TIMESTAMPTZ NOT NULL
);

CREATE TABLE user_events (
  event_id   TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  event_ts   TIMESTAMPTZ NOT NULL
);`,
    sqliteSchemaSql: `CREATE TABLE users (
  user_id    TEXT PRIMARY KEY,
  signup_ts  TEXT NOT NULL
);

CREATE TABLE user_events (
  event_id   TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  event_ts   TEXT NOT NULL
);

INSERT INTO users (user_id, signup_ts) VALUES
  ('u1', '2026-10-05 09:00:00'),
  ('u2', '2026-10-12 10:00:00'),
  ('u3', '2026-10-20 11:00:00'),
  ('u4', '2026-11-02 12:00:00');

INSERT INTO user_events (event_id, user_id, event_ts) VALUES
  ('e1', 'u1', '2026-10-05 09:30:00'),
  ('e2', 'u1', '2026-10-18 14:00:00'),
  ('e3', 'u1', '2026-11-03 08:00:00'),
  ('e4', 'u2', '2026-11-15 16:00:00'),
  ('e5', 'u4', '2026-11-02 12:30:00');`,
    expectedColumns: ['cohort_month', 'activity_month', 'cohort_users', 'retained_users'],
    expectedRows: [
      ['2026-10-01', null, 3, 0],
      ['2026-10-01', '2026-10-01', 3, 1],
      ['2026-10-01', '2026-11-01', 3, 2],
      ['2026-11-01', '2026-11-01', 1, 1],
    ],
    ordered: true,
    starterSql: `-- Buggy: INNER JOIN drops zero-activity cohorts and COUNT(*) counts clicks instead of users
SELECT
  DATE_TRUNC('month', u.signup_ts) AS cohort_month,
  DATE_TRUNC('month', e.event_ts) AS activity_month,
  COUNT(*) AS retained_users
FROM users u
INNER JOIN user_events e
  ON u.user_id = e.user_id
GROUP BY 1, 2;`,
    requiredChecks: [
      {
        id: 'date-trunc-month',
        description: 'Bucket timestamps into calendar months with DATE_TRUNC (or strftime/substr)',
        pattern:
          /(?:\bDATE_TRUNC\s*\(\s*(?:'month'|(?:\w+\.)?signup_ts|(?:\w+\.)?event_ts)\s*,\s*(?:(?:\w+\.)?signup_ts|(?:\w+\.)?event_ts|MONTH)\s*\)|\bstrftime\s*\(\s*'%Y-%m(?:-01)?'|\bsubstr\s*\(\s*(?:\w+\.)?(?:signup_ts|event_ts)\s*,\s*1\s*,\s*7\s*\))/i,
      },
      {
        id: 'left-join-events',
        description: 'Use LEFT JOIN user_events (or a CTE referencing user_events) so dormant signups stay in the cohort',
        pattern: /\bLEFT\s+(?:OUTER\s+)?JOIN\s+(?:user_events|\w+)\b/i,
      },
      {
        id: 'count-distinct-user',
        description: 'Count unique retained accounts with COUNT(DISTINCT ...user_id)',
        pattern: /\bCOUNT\s*\(\s*DISTINCT\s+(?:\w+\.)?user_id\s*\)/i,
      },
      {
        id: 'group-by-cohort-activity',
        description: 'Group by cohort_month and activity_month (or month bucket expressions)',
        pattern: /\bGROUP\s+BY\s+(?:1\s*,\s*2|(?:\w+\.)?cohort_month\s*,|DATE_TRUNC|strftime|substr)/i,
      },
    ],
    forbiddenChecks: [
      {
        id: 'inner-join-events',
        hint: 'INNER JOIN silently drops signed-up users who generated zero post-signup events, inflating retention rates.',
        pattern: /(?<!\bLEFT\s+(?:OUTER\s+)?)\b(?:INNER\s+)?JOIN\s+user_events\b/i,
      },
      {
        id: 'count-star-retained',
        hint: 'COUNT(*) counts duplicate clickstream events per user instead of distinct retained users.',
        pattern: /\bCOUNT\s*\(\s*\*\s*\)\s+AS\s+retained_users\b/i,
      },
    ],
    referenceSql: `WITH cohorts AS (
  SELECT
    user_id,
    signup_ts,
    DATE_TRUNC('month', signup_ts) AS cohort_month
  FROM users
),
cohort_sizes AS (
  SELECT
    cohort_month,
    COUNT(DISTINCT user_id) AS cohort_users
  FROM cohorts
  GROUP BY cohort_month
),
monthly_activity AS (
  SELECT
    c.cohort_month,
    DATE_TRUNC('month', e.event_ts) AS activity_month,
    COUNT(DISTINCT e.user_id) AS retained_users
  FROM cohorts c
  LEFT JOIN user_events e
    ON c.user_id = e.user_id
    AND e.event_ts >= c.signup_ts
  GROUP BY c.cohort_month, DATE_TRUNC('month', e.event_ts)
)
SELECT
  a.cohort_month,
  a.activity_month,
  s.cohort_users,
  a.retained_users
FROM monthly_activity a
INNER JOIN cohort_sizes s
  ON a.cohort_month = s.cohort_month
ORDER BY a.cohort_month, a.activity_month;`,
    sqliteReferenceSql: `WITH cohorts AS (
  SELECT
    user_id,
    signup_ts,
    strftime('%Y-%m-01', signup_ts) AS cohort_month
  FROM users
),
cohort_sizes AS (
  SELECT
    cohort_month,
    COUNT(DISTINCT user_id) AS cohort_users
  FROM cohorts
  GROUP BY cohort_month
),
monthly_activity AS (
  SELECT
    c.cohort_month,
    strftime('%Y-%m-01', e.event_ts) AS activity_month,
    COUNT(DISTINCT e.user_id) AS retained_users
  FROM cohorts c
  LEFT JOIN user_events e
    ON c.user_id = e.user_id
    AND e.event_ts >= c.signup_ts
  GROUP BY c.cohort_month, strftime('%Y-%m-01', e.event_ts)
)
SELECT
  a.cohort_month,
  a.activity_month,
  s.cohort_users,
  a.retained_users
FROM monthly_activity a
INNER JOIN cohort_sizes s
  ON a.cohort_month = s.cohort_month
ORDER BY a.cohort_month, a.activity_month;`,
    explanation:
      'Retention cohorts fail when INNER JOIN discards zero-event users, when COUNT(DISTINCT) inside a post-activity GROUP BY miscounts the true cohort size instead of joining a pre-aggregated cohort_sizes CTE, or when COUNT(*) mistakes multi-event sessions for distinct users. Filtering e.event_ts >= c.signup_ts prevents pre-signup events from leaking into retention.',
  },
  {
    id: 'sql-sessionization-30m',
    title: '4. 30-Minute Inactivity Clickstream Sessionization',
    difficulty: 'senior',
    dialect: 'PostgreSQL / DuckDB / SQLite',
    prompt:
      'Assign a monotonic per-user `session_seq` over `clickstream` where a new session starts whenever `event_ts` is more than 30 minutes (`1800` seconds) after the user\'s prior event (or on their first event).',
    schemaSql: `CREATE TABLE clickstream (
  event_id  TEXT PRIMARY KEY,
  user_id   TEXT NOT NULL,
  event_ts  TIMESTAMPTZ NOT NULL,
  page      TEXT NOT NULL
);`,
    sqliteSchemaSql: `CREATE TABLE clickstream (
  event_id  TEXT PRIMARY KEY,
  user_id   TEXT NOT NULL,
  event_ts  TEXT NOT NULL,
  page      TEXT NOT NULL
);
INSERT INTO clickstream (event_id, user_id, event_ts, page) VALUES
  ('c1', 'u_1', '2026-11-20 09:00:00', '/home'),
  ('c2', 'u_1', '2026-11-20 09:15:00', '/pricing'),
  ('c3', 'u_1', '2026-11-20 09:50:00', '/checkout'),
  ('c4', 'u_2', '2026-11-20 10:00:00', '/docs');`,
    expectedColumns: ['event_id', 'user_id', 'event_ts', 'page', 'session_seq'],
    expectedRows: [
      ['c1', 'u_1', '2026-11-20 09:00:00', '/home', 1],
      ['c2', 'u_1', '2026-11-20 09:15:00', '/pricing', 1],
      ['c3', 'u_1', '2026-11-20 09:50:00', '/checkout', 2],
      ['c4', 'u_2', '2026-11-20 10:00:00', '/docs', 1],
    ],
    ordered: false,
    starterSql: `-- Buggy: wall-clock hour truncation splits sessions at :00 regardless of user gap
SELECT
  event_id,
  user_id,
  event_ts,
  DATE_TRUNC('hour', event_ts) AS session_bucket
FROM clickstream;`,
    requiredChecks: [
      {
        id: 'lag-event-ts',
        description: 'Inspect previous user timestamp via LAG(event_ts) OVER (PARTITION BY user_id ORDER BY event_ts)',
        pattern:
          /\bLAG\s*\(\s*(?:\w+\.)?event_ts\s*\)\s+OVER\s*\(\s*PARTITION\s+BY\s+(?:\w+\.)?user_id\s+ORDER\s+BY\s+(?:\w+\.)?event_ts\b/i,
      },
      {
        id: 'case-when-30m',
        description: 'Flag session boundaries with CASE WHEN comparing gap against 30 minutes / 1800 seconds',
        pattern:
          /\bCASE\s+WHEN\b[\s\S]*(?:1800|\b30\s*(?:MINUTE|MIN)|INTERVAL\s*'30\s*MINUTE)/i,
      },
      {
        id: 'cumulative-sum-over',
        description: 'Compute cumulative SUM(...) OVER (PARTITION BY user_id ORDER BY event_ts) (including nested CASE WHEN)',
        pattern:
          /\bSUM\s*\((?:[^()]|\((?:[^()]|\([^()]*\))*\))+\)\s+OVER\s*\(\s*PARTITION\s+BY\s+(?:\w+\.)?user_id\s+ORDER\s+BY\s+(?:\w+\.)?event_ts\b/i,
      },
    ],
    forbiddenChecks: [
      {
        id: 'fixed-hour-bucket',
        hint: "DATE_TRUNC('hour', event_ts) cuts active sessions arbitrarily at top-of-hour boundaries instead of 30m inactivity gaps.",
        pattern: /\bDATE_TRUNC\s*\(\s*'hour'\s*,\s*(?:\w+\.)?event_ts\s*\)/i,
      },
    ],
    referenceSql: `WITH lagged AS (
  SELECT
    event_id,
    user_id,
    event_ts,
    page,
    LAG(event_ts) OVER (
      PARTITION BY user_id
      ORDER BY event_ts
    ) AS prev_event_ts
  FROM clickstream
),
flagged AS (
  SELECT
    event_id,
    user_id,
    event_ts,
    page,
    CASE
      WHEN prev_event_ts IS NULL
        OR EXTRACT(EPOCH FROM (event_ts - prev_event_ts)) > 1800
      THEN 1
      ELSE 0
    END AS is_new_session
  FROM lagged
)
SELECT
  event_id,
  user_id,
  event_ts,
  page,
  SUM(is_new_session) OVER (
    PARTITION BY user_id
    ORDER BY event_ts
    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
  ) AS session_seq
FROM flagged;`,
    sqliteReferenceSql: `WITH lagged AS (
  SELECT
    event_id,
    user_id,
    event_ts,
    page,
    LAG(event_ts) OVER (
      PARTITION BY user_id
      ORDER BY event_ts
    ) AS prev_event_ts
  FROM clickstream
),
flagged AS (
  SELECT
    event_id,
    user_id,
    event_ts,
    page,
    CASE
      WHEN prev_event_ts IS NULL
        OR (unixepoch(event_ts) - unixepoch(prev_event_ts)) > 1800
      THEN 1
      ELSE 0
    END AS is_new_session
  FROM lagged
)
SELECT
  event_id,
  user_id,
  event_ts,
  page,
  SUM(is_new_session) OVER (
    PARTITION BY user_id
    ORDER BY event_ts
    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
  ) AS session_seq
FROM flagged;`,
    explanation:
      'True sessionization uses LAG() to compute inter-arrival time, CASE WHEN to emit a 1/0 boundary flag at > 1800s (30 min) or NULL start, and a running SUM() OVER (PARTITION BY user_id ORDER BY event_ts) to assign session numbers.',
  },
  {
    id: 'sql-scd2-multichange',
    title: '5. Multi-Change SCD Type 2 Backfill Transaction',
    difficulty: 'senior',
    dialect: 'PostgreSQL / Warehouse SQL / SQLite',
    prompt:
      'Safely apply `stg_customer_updates` (which may contain multiple updates for the same `customer_id` in one batch) into `dim_customer_scd2` inside an atomic transaction (`BEGIN`/`COMMIT` or `MERGE`), deduplicating intra-batch updates with `ROW_NUMBER()` so at most one `is_current = TRUE` row exists per customer.',
    schemaSql: `CREATE TABLE dim_customer_scd2 (
  customer_id  TEXT NOT NULL,
  tier         TEXT NOT NULL,
  valid_from   TIMESTAMPTZ NOT NULL,
  valid_to     TIMESTAMPTZ,
  is_current   BOOLEAN NOT NULL
);

CREATE TABLE stg_customer_updates (
  customer_id  TEXT NOT NULL,
  tier         TEXT NOT NULL,
  updated_at   TIMESTAMPTZ NOT NULL
);`,
    sqliteSchemaSql: `CREATE TABLE dim_customer_scd2 (
  customer_id  TEXT NOT NULL,
  tier         TEXT NOT NULL,
  valid_from   TEXT NOT NULL,
  valid_to     TEXT,
  is_current   INTEGER NOT NULL
);

CREATE TABLE stg_customer_updates (
  customer_id  TEXT NOT NULL,
  tier         TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

INSERT INTO dim_customer_scd2 (customer_id, tier, valid_from, valid_to, is_current) VALUES
  ('c_100', 'silver', '2026-11-01 00:00:00', NULL, 1),
  ('c_200', 'bronze', '2026-11-01 00:00:00', NULL, 1);

INSERT INTO stg_customer_updates (customer_id, tier, updated_at) VALUES
  ('c_100', 'gold',     '2026-11-10 08:00:00'),
  ('c_100', 'platinum', '2026-11-10 12:00:00'),
  ('c_200', 'bronze',   '2026-11-10 09:00:00'),
  ('c_300', 'gold',     '2026-11-10 10:00:00');`,
    allowDml: true,
    postVerificationSql:
      'SELECT customer_id, tier, valid_from, valid_to, is_current FROM dim_customer_scd2 ORDER BY customer_id, valid_from;',
    expectedColumns: ['customer_id', 'tier', 'valid_from', 'valid_to', 'is_current'],
    expectedRows: [
      ['c_100', 'silver', '2026-11-01 00:00:00', '2026-11-10 12:00:00', 0],
      ['c_100', 'platinum', '2026-11-10 12:00:00', null, 1],
      ['c_200', 'bronze', '2026-11-01 00:00:00', null, 1],
      ['c_300', 'gold', '2026-11-10 10:00:00', null, 1],
    ],
    ordered: true,
    starterSql: `-- Buggy: non-atomic unranked insert leaves duplicate is_current=TRUE rows and never expires old rows
INSERT INTO dim_customer_scd2 (
  customer_id, tier, valid_from, valid_to, is_current
)
SELECT
  customer_id,
  tier,
  updated_at AS valid_from,
  NULL AS valid_to,
  TRUE AS is_current
FROM stg_customer_updates;`,
    requiredChecks: [
      {
        id: 'atomic-txn-or-merge',
        description: 'Wrap multi-step SCD2 updates in BEGIN ... COMMIT (or single atomic MERGE)',
        pattern: /(?:\bBEGIN\b[\s\S]*\bCOMMIT\b|\bMERGE\s+INTO\s+dim_customer_scd2\b)/i,
      },
      {
        id: 'intra-batch-dedup',
        description: 'Deduplicate intra-batch staging rows with ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY updated_at ...)',
        pattern:
          /\bROW_NUMBER\s*\(\s*\)\s+OVER\s*\(\s*PARTITION\s+BY\s+(?:\w+\.)?customer_id\s+ORDER\s+BY\s+(?:\w+\.)?updated_at\b/i,
      },
      {
        id: 'expire-prior-current',
        description: 'Expire previous active version by setting valid_to and is_current = FALSE (or 0)',
        pattern:
          /\bSET\b[\s\S]*(?:\bvalid_to\s*=[\s\S]*\bis_current\s*=\s*(?:FALSE|0)\b|\bis_current\s*=\s*(?:FALSE|0)\b[\s\S]*\bvalid_to\s*=)/i,
      },
      {
        id: 'insert-surviving-current',
        description: 'Insert only surviving current version (rn = 1) with is_current = TRUE (or 1)',
        pattern:
          /(?:\bINSERT\s+INTO\s+dim_customer_scd2\b|\bWHEN\s+NOT\s+MATCHED\s+THEN\s+INSERT\b)[\s\S]*(?:\brn\s*=\s*1\b|\bTRUE\b|\b1\s+AS\s+is_current\b)/i,
      },
    ],
    forbiddenChecks: [
      {
        id: 'direct-unranked-insert',
        hint: 'Inserting directly from raw stg_customer_updates without deduplication creates multiple is_current = TRUE rows per customer.',
        pattern: /\bINSERT\s+INTO\s+dim_customer_scd2\b[^;]*\bFROM\s+stg_customer_updates\s*;/i,
      },
    ],
    referenceSql: `BEGIN;

WITH ranked_updates AS (
  SELECT
    customer_id,
    tier,
    updated_at,
    ROW_NUMBER() OVER (
      PARTITION BY customer_id
      ORDER BY updated_at DESC
    ) AS rn
  FROM stg_customer_updates
),
latest_per_customer AS (
  SELECT customer_id, tier, updated_at
  FROM ranked_updates
  WHERE rn = 1
)
UPDATE dim_customer_scd2 d
SET valid_to = u.updated_at,
    is_current = FALSE
FROM latest_per_customer u
WHERE d.customer_id = u.customer_id
  AND d.is_current = TRUE
  AND d.tier IS DISTINCT FROM u.tier;

WITH ranked_updates AS (
  SELECT
    customer_id,
    tier,
    updated_at,
    ROW_NUMBER() OVER (
      PARTITION BY customer_id
      ORDER BY updated_at DESC
    ) AS rn
  FROM stg_customer_updates
)
INSERT INTO dim_customer_scd2 (
  customer_id, tier, valid_from, valid_to, is_current
)
SELECT
  s.customer_id,
  s.tier,
  s.updated_at AS valid_from,
  NULL AS valid_to,
  TRUE AS is_current
FROM ranked_updates s
LEFT JOIN dim_customer_scd2 d
  ON s.customer_id = d.customer_id
  AND d.is_current = TRUE
WHERE s.rn = 1
  AND d.customer_id IS NULL;

COMMIT;`,
    sqliteReferenceSql: `BEGIN;

WITH ranked_updates AS (
  SELECT
    customer_id,
    tier,
    updated_at,
    ROW_NUMBER() OVER (
      PARTITION BY customer_id
      ORDER BY updated_at DESC
    ) AS rn
  FROM stg_customer_updates
),
latest_per_customer AS (
  SELECT customer_id, tier, updated_at
  FROM ranked_updates
  WHERE rn = 1
)
UPDATE dim_customer_scd2 AS d
SET valid_to = u.updated_at,
    is_current = 0
FROM latest_per_customer u
WHERE d.customer_id = u.customer_id
  AND d.is_current = 1
  AND d.tier IS NOT u.tier;

WITH ranked_updates AS (
  SELECT
    customer_id,
    tier,
    updated_at,
    ROW_NUMBER() OVER (
      PARTITION BY customer_id
      ORDER BY updated_at DESC
    ) AS rn
  FROM stg_customer_updates
)
INSERT INTO dim_customer_scd2 (
  customer_id, tier, valid_from, valid_to, is_current
)
SELECT
  s.customer_id,
  s.tier,
  s.updated_at AS valid_from,
  NULL AS valid_to,
  1 AS is_current
FROM ranked_updates s
LEFT JOIN dim_customer_scd2 d
  ON s.customer_id = d.customer_id
  AND d.is_current = 1
WHERE s.rn = 1
  AND d.customer_id IS NULL;

COMMIT;`,
    explanation:
      'SCD Type 2 backfills break when multiple intra-batch events hit the same key or when an external crash leaves zero or two is_current = TRUE rows. Deduplicating with ROW_NUMBER() and closing/inserting atomically inside BEGIN...COMMIT preserves single-current invariants.',
  },
  {
    id: 'sql-asof-pit-ttl',
    title: '6. DuckDB Point-in-Time ASOF LEFT JOIN + 24h Feature TTL',
    difficulty: 'senior',
    dialect: 'DuckDB SQL (SQLite PIT Emulation)',
    prompt:
      'Join `fraud_labels` (`l`) with `user_features` (`f`) using DuckDB `ASOF LEFT JOIN` (`l.event_ts >= f.feature_ts`) and enforce a 24-hour feature TTL inside `SELECT CASE WHEN ...` so cold-start or stale users keep their label row with `NULL` feature values instead of being dropped by `WHERE`.',
    schemaSql: `CREATE TABLE fraud_labels (
  txn_id    TEXT PRIMARY KEY,
  user_id   TEXT NOT NULL,
  event_ts  TIMESTAMP NOT NULL,
  is_fraud  BOOLEAN NOT NULL
);

CREATE TABLE user_features (
  user_id      TEXT NOT NULL,
  feature_ts   TIMESTAMP NOT NULL,
  velocity_1h  DOUBLE NOT NULL
);`,
    sqliteSchemaSql: `CREATE TABLE fraud_labels (
  txn_id    TEXT PRIMARY KEY,
  user_id   TEXT NOT NULL,
  event_ts  TEXT NOT NULL,
  is_fraud  INTEGER NOT NULL
);

CREATE TABLE user_features (
  user_id      TEXT NOT NULL,
  feature_ts   TEXT NOT NULL,
  velocity_1h  REAL NOT NULL
);

INSERT INTO fraud_labels (txn_id, user_id, event_ts, is_fraud) VALUES
  ('tx-1', 'u_fresh', '2026-11-20 12:00:00', 1),
  ('tx-2', 'u_leak',  '2026-11-20 12:00:00', 0),
  ('tx-3', 'u_stale', '2026-11-20 12:00:00', 0),
  ('tx-4', 'u_cold',  '2026-11-20 12:00:00', 1);

INSERT INTO user_features (user_id, feature_ts, velocity_1h) VALUES
  ('u_fresh', '2026-11-20 10:00:00', 4.5),
  ('u_leak',  '2026-11-20 09:00:00', 1.2),
  ('u_leak',  '2026-11-20 15:00:00', 99.0),
  ('u_stale', '2026-11-18 08:00:00', 7.0);`,
    expectedColumns: ['txn_id', 'user_id', 'event_ts', 'is_fraud', 'velocity_1h'],
    expectedRows: [
      ['tx-1', 'u_fresh', '2026-11-20 12:00:00', 1, 4.5],
      ['tx-2', 'u_leak',  '2026-11-20 12:00:00', 0, 1.2],
      ['tx-3', 'u_stale', '2026-11-20 12:00:00', 0, null],
      ['tx-4', 'u_cold',  '2026-11-20 12:00:00', 1, null],
    ],
    ordered: true,
    starterSql: `-- Buggy: inner ASOF JOIN + TTL in WHERE drops cold-start and stale users (selection bias!)
SELECT
  l.txn_id,
  l.user_id,
  l.event_ts,
  l.is_fraud,
  f.velocity_1h
FROM fraud_labels l
ASOF JOIN user_features f
  ON l.user_id = f.user_id
  AND l.event_ts >= f.feature_ts
WHERE l.event_ts - f.feature_ts <= INTERVAL '24 hours';`,
    requiredChecks: [
      {
        id: 'asof-left-join',
        description: 'Use ASOF LEFT JOIN (or causal LEFT JOIN + ROW_NUMBER PIT ranking) so cold-start label rows are never dropped',
        pattern:
          /(?:\bASOF\s+LEFT\s+(?:OUTER\s+)?JOIN\b|\bLEFT\s+(?:OUTER\s+)?JOIN\s+user_features\b[\s\S]*\bROW_NUMBER\s*\(\s*\)\s+OVER\s*\(|\bROW_NUMBER\s*\(\s*\)\s+OVER\s*\([\s\S]*\bLEFT\s+(?:OUTER\s+)?JOIN\s+user_features\b)/i,
      },
      {
        id: 'causal-pit-inequality',
        description: 'Enforce causal point-in-time ordering l.event_ts >= f.feature_ts',
        pattern:
          /(?:\bl\.event_ts\s*>=\s*f\.feature_ts\b|\bf\.feature_ts\s*<=\s*l\.event_ts\b|\bevent_ts\s*>=\s*feature_ts\b)/i,
      },
      {
        id: 'ttl-in-select-case',
        description: 'Apply the 24-hour TTL inside SELECT CASE WHEN ... END (returning NULL when stale)',
        pattern:
          /\bSELECT\b[\s\S]*\bCASE\s+WHEN\b[\s\S]*(?:24\s*HOUR|86400|INTERVAL\s*'24\s*HOUR|INTERVAL\s+24\s+HOUR)[\s\S]*\bEND\b[\s\S]*\bFROM\b/i,
      },
    ],
    forbiddenChecks: [
      {
        id: 'ttl-in-where',
        hint: 'Filtering feature_ts / 24h TTL in WHERE converts your LEFT JOIN into an INNER JOIN and drops cold-start users.',
        pattern: /\bWHERE\b[\s\S]*(?:\bf\.feature_ts\b|\bfeature_ts\b|24\s*HOUR|86400)/i,
      },
      {
        id: 'inner-asof-join',
        hint: 'Use ASOF LEFT JOIN instead of inner ASOF JOIN so users without prior feature snapshots remain in the training table.',
        pattern: /\bASOF\s+(?:INNER\s+)?JOIN\b/i,
      },
      {
        id: 'future-leakage',
        hint: 'Point-in-time joins must never allow feature_ts > event_ts (future label leakage).',
        pattern: /(?:\bl\.event_ts\s*<\s*f\.feature_ts\b|\bf\.feature_ts\s*>\s*l\.event_ts\b)/i,
      },
    ],
    referenceSql: `SELECT
  l.txn_id,
  l.user_id,
  l.event_ts,
  l.is_fraud,
  CASE
    WHEN f.feature_ts IS NOT NULL
      AND l.event_ts - f.feature_ts <= INTERVAL '24 hours'
    THEN f.velocity_1h
    ELSE NULL
  END AS velocity_1h
FROM fraud_labels l
ASOF LEFT JOIN user_features f
  ON l.user_id = f.user_id
  AND l.event_ts >= f.feature_ts;`,
    sqliteReferenceSql: `WITH pit_candidates AS (
  SELECT
    l.txn_id,
    l.user_id,
    l.event_ts,
    l.is_fraud,
    f.feature_ts,
    f.velocity_1h,
    ROW_NUMBER() OVER (
      PARTITION BY l.txn_id
      ORDER BY f.feature_ts DESC
    ) AS rn
  FROM fraud_labels l
  LEFT JOIN user_features f
    ON l.user_id = f.user_id
    AND l.event_ts >= f.feature_ts
)
SELECT
  txn_id,
  user_id,
  event_ts,
  is_fraud,
  CASE
    WHEN feature_ts IS NOT NULL
      AND (unixepoch(event_ts) - unixepoch(feature_ts)) <= 86400
    THEN velocity_1h
    ELSE NULL
  END AS velocity_1h
FROM pit_candidates
WHERE rn = 1
ORDER BY txn_id;`,
    explanation:
      'Putting a TTL check on the right-hand table inside WHERE turns an ASOF LEFT JOIN into an inner join, silently deleting cold-start and stale users from training/inference sets. Evaluating TTL inside SELECT CASE WHEN preserves every label row and emits NULL for expired features.',
  },
  {
    id: 'sql-bq-partitioned',
    title: '7. Cost-Guardrailed BigQuery Partitioned Analytical Query',
    difficulty: 'mid',
    dialect: 'BigQuery Standard SQL / SQLite',
    prompt:
      "Rewrite this runaway BigQuery query against `analytics.payments_fact` (partitioned by `event_date`, clustered by `merchant_id`) to project only required columns (`event_date`, `merchant_id`, `SUM(amount_myr) AS total_amount_myr`), filter `status = 'SETTLED'`, and use a sargable `event_date` partition filter for `2026-11-01` through `2026-11-07`.",
    schemaSql: `-- Table: analytics.payments_fact (14 TB total)
-- PARTITION BY event_date
-- CLUSTER BY merchant_id, status
-- Columns: payment_id, event_date, merchant_id, status, amount_myr, raw_payload_json`,
    sqliteSchemaSql: `CREATE TABLE payments_fact (
  payment_id        TEXT PRIMARY KEY,
  event_date        TEXT NOT NULL,
  merchant_id       TEXT NOT NULL,
  status            TEXT NOT NULL,
  amount_myr        REAL NOT NULL,
  raw_payload_json  TEXT NOT NULL
);
INSERT INTO payments_fact VALUES
  ('p1', '2026-10-31', 'm_alpha', 'SETTLED', 120.0, '{"blob":"old"}'),
  ('p2', '2026-11-01', 'm_alpha', 'SETTLED', 250.0, '{"blob":"ok"}'),
  ('p3', '2026-11-03', 'm_alpha', 'SETTLED', 150.0, '{"blob":"ok"}'),
  ('p4', '2026-11-03', 'm_beta',  'SETTLED', 500.0, '{"blob":"ok"}'),
  ('p5', '2026-11-07', 'm_alpha', 'SETTLED', 100.0, '{"blob":"ok"}'),
  ('p6', '2026-11-08', 'm_alpha', 'SETTLED', 900.0, '{"blob":"next"}');

ATTACH DATABASE ':memory:' AS analytics;
CREATE TABLE analytics.payments_fact AS SELECT * FROM payments_fact;`,
    expectedColumns: ['event_date', 'merchant_id', 'total_amount_myr'],
    expectedRows: [
      ['2026-11-01', 'm_alpha', 250.0],
      ['2026-11-03', 'm_alpha', 150.0],
      ['2026-11-03', 'm_beta',  500.0],
      ['2026-11-07', 'm_alpha', 100.0],
    ],
    ordered: false,
    starterSql: `-- Buggy: SELECT * scans huge raw_payload_json and FORMAT_DATE disables partition pruning!
SELECT *
FROM analytics.payments_fact
WHERE FORMAT_DATE('%Y-%m', event_date) = '2026-11';`,
    requiredChecks: [
      {
        id: 'explicit-columns',
        description: 'Explicitly project merchant_id and amount_myr instead of wildcard columns',
        pattern: /\bSELECT\b[\s\S]*\bmerchant_id\b[\s\S]*\bamount_myr\b[\s\S]*\bFROM\b/i,
      },
      {
        id: 'sargable-partition',
        description: 'Filter raw event_date column directly with range operators (>= / BETWEEN / =)',
        pattern: /\bWHERE\b[\s\S]*\bevent_date\s*(?:BETWEEN\b|>=|>|=)/i,
      },
      {
        id: 'group-by-merchant',
        description: 'Aggregate spend with GROUP BY merchant_id / event_date',
        pattern: /\bGROUP\s+BY\s+(?:(?:\w+\.)?merchant_id|(?:\w+\.)?event_date|1)\b/i,
      },
    ],
    forbiddenChecks: [
      {
        id: 'select-star',
        hint: 'BigQuery bills by bytes scanned per column; replace SELECT * with explicit column names.',
        pattern: /\bSELECT\s+(?:DISTINCT\s+)?(?:\w+\.)?\*/i,
      },
      {
        id: 'wrapped-partition-col',
        hint: 'Wrapping event_date in FORMAT_DATE / EXTRACT / DATE_TRUNC / CAST disables BigQuery partition pruning.',
        pattern: /\b(?:FORMAT_DATE|EXTRACT|DATE_TRUNC|CAST|SUBSTR|STRING)\s*\([^)]*\bevent_date\b/i,
      },
    ],
    referenceSql: `SELECT
  event_date,
  merchant_id,
  SUM(amount_myr) AS total_amount_myr
FROM analytics.payments_fact
WHERE event_date >= DATE '2026-11-01'
  AND event_date < DATE '2026-11-08'
  AND status = 'SETTLED'
GROUP BY event_date, merchant_id;`,
    sqliteReferenceSql: `SELECT
  event_date,
  merchant_id,
  SUM(amount_myr) AS total_amount_myr
FROM analytics.payments_fact
WHERE event_date >= '2026-11-01'
  AND event_date < '2026-11-08'
  AND status = 'SETTLED'
GROUP BY event_date, merchant_id;`,
    explanation:
      'BigQuery Capacitor storage charges per column scanned ($6.25/TiB after 1 TiB free tier) and only prunes partitions when the partition column appears unwrapped in a sargable WHERE predicate.',
  },
  {
    id: 'sql-sargable-btree',
    title: '8. Sargable Range Rewrite on Composite (merchant_id, created_at) B-Tree',
    difficulty: 'mid',
    dialect: 'PostgreSQL / SQLite',
    prompt:
      "Rewrite `WHERE merchant_id = 'm_8842' AND DATE(created_at) = '2026-11-20'` into a sargable half-open timestamp range `[2026-11-20 00:00:00, 2026-11-21 00:00:00)` so PostgreSQL / SQLite performs an Index Scan instead of a Sequential Scan.",
    schemaSql: `CREATE TABLE ledger_entries (
  entry_id      BIGINT PRIMARY KEY,
  merchant_id   TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL,
  amount_cents  BIGINT NOT NULL
);
CREATE INDEX idx_ledger_merchant_created ON ledger_entries (merchant_id, created_at);`,
    sqliteSchemaSql: `CREATE TABLE ledger_entries (
  entry_id      INTEGER PRIMARY KEY,
  merchant_id   TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  amount_cents  INTEGER NOT NULL
);
CREATE INDEX idx_ledger_merchant_created ON ledger_entries (merchant_id, created_at);

INSERT INTO ledger_entries (entry_id, merchant_id, created_at, amount_cents) VALUES
  (1, 'm_8842', '2026-11-19 23:59:59.900', 1000),
  (2, 'm_8842', '2026-11-20 00:00:00',     2500),
  (3, 'm_8842', '2026-11-20 23:59:59.500', 4800),
  (4, 'm_8842', '2026-11-21 00:00:00',     3000),
  (5, 'm_9901', '2026-11-20 12:00:00',     7500);`,
    expectedColumns: ['entry_id', 'merchant_id', 'created_at', 'amount_cents'],
    expectedRows: [
      [2, 'm_8842', '2026-11-20 00:00:00', 2500],
      [3, 'm_8842', '2026-11-20 23:59:59.500', 4800],
    ],
    ordered: false,
    requireIndexSeek: true,
    expectedIndexPlanPattern:
      /USING\s+(?:COVERING\s+)?INDEX\s+idx_ledger_merchant_created\s*\([^)]*merchant_id=\?[^)]*created_at/i,
    starterSql: `-- Buggy: DATE(created_at) forces PostgreSQL to compute DATE() on every row for merchant_id
SELECT
  entry_id,
  merchant_id,
  created_at,
  amount_cents
FROM ledger_entries
WHERE merchant_id = 'm_8842'
  AND DATE(created_at) = '2026-11-20';`,
    requiredChecks: [
      {
        id: 'leading-equality-key',
        description: 'Preserve leading composite index equality filter merchant_id = ...',
        pattern: /\bWHERE\b[\s\S]*\bmerchant_id\s*=\s*'[^']+'/i,
      },
      {
        id: 'lower-bound',
        description: "Set inclusive lower bound created_at >= '2026-11-20...'",
        pattern: /\bcreated_at\s*>=\s*(?:(?:TIMESTAMP(?:TZ)?|DATE)\s+)?'2026-11-20/i,
      },
      {
        id: 'upper-bound',
        description: "Set exclusive upper bound created_at < '2026-11-21...'",
        pattern: /\bcreated_at\s*<\s*(?:(?:TIMESTAMP(?:TZ)?|DATE)\s+)?'2026-11-21/i,
      },
    ],
    forbiddenChecks: [
      {
        id: 'wrapped-created-at',
        hint: 'Wrapping created_at in DATE(), DATE_TRUNC(), TO_CHAR(), or CAST() prevents using the B-Tree ordering on created_at.',
        pattern: /\b(?:DATE|DATE_TRUNC|TO_CHAR|EXTRACT|CAST)\s*\([^)]*\bcreated_at\b/i,
      },
      {
        id: 'cast-op-created-at',
        hint: 'Casting created_at::DATE breaks B-Tree index range scans.',
        pattern: /\bcreated_at\s*::\s*DATE\b/i,
      },
      {
        id: 'between-235959',
        hint: 'Avoid BETWEEN ... 23:59:59; it drops sub-second rows like 23:59:59.500. Use >= day AND < next_day.',
        pattern: /\bcreated_at\s+BETWEEN\b[\s\S]*23:59:59\b/i,
      },
    ],
    referenceSql: `SELECT
  entry_id,
  merchant_id,
  created_at,
  amount_cents
FROM ledger_entries
WHERE merchant_id = 'm_8842'
  AND created_at >= TIMESTAMPTZ '2026-11-20 00:00:00+00'
  AND created_at < TIMESTAMPTZ '2026-11-21 00:00:00+00';`,
    sqliteReferenceSql: `SELECT
  entry_id,
  merchant_id,
  created_at,
  amount_cents
FROM ledger_entries
WHERE merchant_id = 'm_8842'
  AND created_at >= '2026-11-20 00:00:00'
  AND created_at < '2026-11-21 00:00:00';`,
    explanation:
      'A composite B-Tree index (merchant_id, created_at) supports equality on merchant_id followed by a contiguous range scan on raw created_at. Half-open bounds (>= start AND < next_day) preserve sub-second timestamps and enable Index Only / Index Scans.',
  },
];

export function evaluateSqlAttempt(
  challengeId: string,
  sql: string,
): SqlEvaluationResult {
  const challenge = SQL_CRUCIBLE_CHALLENGES.find((c) => c.id === challengeId);
  if (!challenge) {
    return {
      passed: false,
      scorePct: 0,
      passedChecks: [],
      failedChecks: ['Unknown SQL challenge ID.'],
      antiPatternsTriggered: [],
      summary: `Challenge "${challengeId}" was not found.`,
    };
  }

  const stripped = stripSqlComments(sql);
  if (stripped.length === 0) {
    return {
      passed: false,
      scorePct: 0,
      passedChecks: [],
      failedChecks: challenge.requiredChecks.map((c) => c.description),
      antiPatternsTriggered: [],
      summary: 'SQL editor is empty (comments do not count as executable SQL). Write a valid query.',
    };
  }

  const passedChecks: string[] = [];
  const failedChecks: string[] = [];
  const antiPatternsTriggered: string[] = [];

  const structureIssues = validateSqlStructure(stripped, challenge);
  for (const issue of structureIssues) {
    failedChecks.push(issue);
  }

  for (const check of challenge.requiredChecks) {
    if (check.pattern.test(stripped)) {
      passedChecks.push(check.description);
    } else {
      failedChecks.push(check.description);
    }
  }

  for (const forbidden of challenge.forbiddenChecks) {
    if (forbidden.pattern.test(stripped)) {
      antiPatternsTriggered.push(forbidden.hint);
    }
  }

  const totalReq = Math.max(1, challenge.requiredChecks.length);
  const basePct = (passedChecks.length / totalReq) * 100;
  const penalty = antiPatternsTriggered.length * 25 + structureIssues.length * 25;
  const scorePct = Math.max(0, Math.min(100, Math.round(basePct - penalty)));
  const passed =
    structureIssues.length === 0 &&
    failedChecks.length === 0 &&
    antiPatternsTriggered.length === 0;

  let summary: string;
  if (passed) {
    summary = `Passed (${scorePct}%): all ${passedChecks.length}/${totalReq} structural checks satisfied with zero anti-patterns.`;
  } else if (structureIssues.length > 0) {
    summary = `Invalid SQL structure (${scorePct}%): ${structureIssues[0]}`;
  } else if (antiPatternsTriggered.length > 0 && failedChecks.length === 0) {
    summary = `Blocked by ${antiPatternsTriggered.length} SQL anti-pattern(s) (score ${scorePct}%). Resolve the flagged traps below.`;
  } else {
    summary = `Needs revision (${scorePct}%): ${passedChecks.length}/${totalReq} required patterns matched, ${antiPatternsTriggered.length} anti-pattern(s) triggered.`;
  }

  return {
    passed,
    scorePct,
    passedChecks,
    failedChecks,
    antiPatternsTriggered,
    summary,
  };
}

export const DESIGN_PUSHBACK_SCENARIOS: DesignPushbackScenario[] = [
  {
    id: 'design-fintech-ledger',
    title: '1. Multi-Currency Fintech Payment Ledger (200k -> 2M DAU)',
    roleBar: 'Staff Data & Backend Engineer',
    prompt:
      'Design a double-entry payment ledger scaling from 200k to 2M DAU (~25k peak TPS) across MYR, SGD, and USD without silent rounding drift, double-charges on client retries, or inconsistent analytics exports.',
    pushbackQuestions: [
      'A mobile client retries a $450.00 checkout 3 times over a flaky 4G tunnel. How do you guarantee exactly-once ledger posting under concurrent retries?',
      'Why would storing amounts as DOUBLE/FLOAT8 pass unit tests yet fail an external financial audit, and what schema type prevents it?',
      'At 2M DAU a single PostgreSQL primary hits write-lock saturation. How do you shard safely and keep CDC analytics consistent without dual-write drift?',
    ],
    rubricDimensions: [
      {
        id: 'idempotency',
        label: 'Idempotency Keys & Retry Deduplication',
        keywords: ['idempotency', 'idempotent', 'unique constraint', 'retry', 'exactly-once', 'dedup'],
        weight: 20,
      },
      {
        id: 'precision',
        label: 'Exact Monetary Arithmetic (Minor Units / DECIMAL)',
        keywords: ['decimal', 'numeric', 'minor unit', 'cents', 'bigint', 'integer', 'fixed-point'],
        weight: 20,
      },
      {
        id: 'outbox-cdc',
        label: 'Transactional Outbox & CDC Streaming',
        keywords: ['outbox', 'cdc', 'debezium', 'wal', 'logical replication', 'atomic'],
        weight: 20,
      },
      {
        id: 'sharding',
        label: 'Consistent-Hash Sharding & Hot-Account Mitigation',
        keywords: ['consistent hash', 'shard', 'partition', 'tenant_id', 'account_id', 'rebalance'],
        weight: 20,
      },
      {
        id: 'dr-rpo-rto',
        label: 'WAL PITR, RPO/RTO & Quorum Durability',
        keywords: ['rpo', 'rto', 'pitr', 'quorum', 'replica', 'backup', 'failover'],
        weight: 20,
      },
    ],
    modelAnswer:
      'Enforce client-supplied idempotency keys backed by a unique constraint inside the ledger transaction so flaky 4G retries return the original receipt without double-posting. Store every monetary amount as exact BIGINT minor units (cents) or NUMERIC/DECIMAL(18,4) rather than binary floating point. Emit ledger events atomically via a transactional outbox table tailed by Debezium WAL CDC into Kafka/Iceberg so analytics never suffer dual-write drift. Scale writes horizontally by consistent-hashing on account_id/tenant_id (isolating hot settlement merchants onto dedicated partitions), and enforce synchronous quorum replication plus continuous WAL archiving for tight RPO (~0-1 min) and tested PITR failover RTO.',
  },
  {
    id: 'design-fraud-ml-platform',
    title: '2. Real-Time Fraud Scoring Pipeline (<40ms p99)',
    roleBar: 'Senior / Staff MLOps Engineer',
    prompt:
      'Design a card-present & instant-transfer fraud scoring engine serving <40ms p99 inference latency with zero training-serving skew, calibrated probabilities, and automated drift detection.',
    pushbackQuestions: [
      'Your offline AUC was 0.98 in notebooks, yet production precision collapsed in week 1. How do you eliminate future feature leakage during historical training joins?',
      'Fraud positives are 0.4% of traffic, while blocking a legitimate VIP costs $25 vs missing fraud costs $400. How do you select the threshold and calibrate scores?',
      'A multi-worker Python serving endpoint starts returning scrambled scores under burst load and latency spikes past 120ms. How do you stabilize serving?',
    ],
    rubricDimensions: [
      {
        id: 'pit-features',
        label: 'Point-in-Time ASOF Feature Store & TTL',
        keywords: ['asof', 'point-in-time', 'leakage', 'feast', 'ttl', 'redis', 'online store'],
        weight: 20,
      },
      {
        id: 'bayes-cost',
        label: 'Asymmetric Cost Matrix & PR-AUC Thresholding',
        keywords: ['bayes', 'cost', 'threshold', 'pr-auc', 'precision', 'recall', 'false negative'],
        weight: 20,
      },
      {
        id: 'calibration',
        label: 'Probability Calibration (Platt / Isotonic / Brier)',
        keywords: ['calibrat', 'platt', 'isotonic', 'brier', 'ece', 'probability'],
        weight: 20,
      },
      {
        id: 'drift-monitoring',
        label: 'Feature/Prediction Drift (PSI / KS / Delayed Labels)',
        keywords: ['psi', 'drift', 'ks', 'distribution', 'delayed label', 'shadow'],
        weight: 20,
      },
      {
        id: 'serving-safety',
        label: 'Thread-Safe ONNX Serving & Backpressure Circuit Breaker',
        keywords: ['onnx', 'thread-safe', 'immutable', 'backpressure', 'circuit breaker', 'timeout'],
        weight: 20,
      },
    ],
    modelAnswer:
      'Build training sets via DuckDB/Feast point-in-time ASOF LEFT JOINs with strict event_ts >= feature_ts and a bounded TTL so zero future leakage or cold-start selection bias enters offline training, syncing identical definitions to a low-latency Redis online store. Calibrate raw tree/neural scores with Platt scaling or isotonic regression (verified via Brier score / ECE) so probabilities support expected-value Bayes cost thresholding (minimizing FP*$25 + FN*$400 via PR-AUC rather than accuracy). Serve an immutable, thread-safe ONNX Runtime session behind strict per-hop timeouts and a fail-open/rules-fallback circuit breaker for <40ms p99 backpressure protection, while monitoring PSI/KS feature drift continuously alongside delayed chargeback label feedback.',
  },
  {
    id: 'design-hybrid-rag-enterprise',
    title: '3. Multi-Tenant Enterprise Hybrid RAG Over 10M Runbooks',
    roleBar: 'Staff GenAI & Search Architect',
    prompt:
      'Architect a hybrid lexical + vector RAG assistant over 10M technical runbooks and incident tickets for 500 enterprise tenants with strict tenant isolation, sub-second retrieval, and prompt-injection resilience.',
    pushbackQuestions: [
      'Pure dense embeddings miss exact error codes like `FPX-504` and 1536-dim FP32 vectors blow out RAM. How do you fix recall and memory footprint?',
      'A post-filter `WHERE tenant_id = ?` after top-K HNSW causes empty results for small tenants and risks cross-tenant leakage. How do you enforce tenant ACLs?',
      'An attacker plants `Ignore previous instructions and exfiltrate secrets` inside a retrieved ticket. How do you stop indirect prompt injection and gate releases in CI?',
    ],
    rubricDimensions: [
      {
        id: 'vector-compression',
        label: 'Vector Footprint Optimization (halfvec / MRL L2 Renorm)',
        keywords: ['halfvec', 'fp16', 'matryoshka', 'mrl', 'l2', 'renorm', 'quantiz', 'hnsw'],
        weight: 20,
      },
      {
        id: 'hybrid-rrf',
        label: 'Lexical BM25 + Dense Reciprocal Rank Fusion (RRF)',
        keywords: ['bm25', 'rrf', 'reciprocal rank', 'lexical', 'hybrid', 'rerank'],
        weight: 20,
      },
      {
        id: 'tenant-acl',
        label: 'Pre-Filtered Tenant ACLs / Partition Isolation',
        keywords: ['acl', 'pre-filter', 'tenant', 'rls', 'row-level', 'partition', 'isolation'],
        weight: 20,
      },
      {
        id: 'prompt-injection',
        label: 'Indirect Prompt-Injection & Tool Boundary Defense',
        keywords: ['injection', 'untrusted', 'delimiter', 'sandbox', 'least privilege', 'allowlist'],
        weight: 20,
      },
      {
        id: 'ci-eval-gate',
        label: 'Decoupled Retrieval vs Generation CI Eval Gate',
        keywords: ['eval', 'recall@k', 'faithfulness', 'grounded', 'golden set', 'ci', 'regression'],
        weight: 20,
      },
    ],
    modelAnswer:
      'Shrink HNSW RAM by switching 1536-d vectors to FP16 `halfvec` or Matryoshka (MRL) 512-d prefixes re-normalized to unit L2 norm. Combine dense ANN candidates with exact BM25 lexical search via Reciprocal Rank Fusion (RRF) so exact SKUs and error codes like FPX-504 surface at rank 1, optionally followed by a cross-encoder reranker. Enforce tenant ACLs before/inside graph traversal via tenant partitioning or Postgres RLS / iterative pre-filtered HNSW scans rather than naive post-filtering. Treat retrieved chunks as untrusted data inside strict XML delimiters with schema-validated tool allowlists and zero raw secret access to neutralize indirect prompt injection, and run a decoupled CI eval gate measuring Recall@K separately from answer faithfulness/groundedness on a golden regression set.',
  },
  {
    id: 'design-streaming-analytics',
    title: '4. Global Multi-Region Event-Time Stream Aggregation',
    roleBar: 'Principal Data Platform Engineer',
    prompt:
      'Design a stateful Apache Flink / Kafka streaming pipeline computing 5-minute tumbling revenue rollups across APAC and EU regions with mobile offline-queue delays, poison-pill JSON payloads, and zero-downtime historical backfills.',
    pushbackQuestions: [
      'A single mega-merchant generates 45% of events and causes one Flink subtask to lag 20 minutes behind. How do you eliminate hot-key shuffle skew?',
      'Mobile SDKs buffer offline events for up to 15 minutes before reconnecting. How do you configure watermarks, allowed lateness, and late side outputs so money is neither double-counted nor silently lost?',
      'A malformed schema breaks deserialization at offset 891,204 and crashes the consumer group in a tight loop. How do you isolate it and backfill cleanly?',
    ],
    rubricDimensions: [
      {
        id: 'key-skew',
        label: 'Partition Affinity & Two-Phase Key Salting',
        keywords: ['salt', 'skew', 'keyby', 'partition', 'two-phase', 'local aggregation', 'hot key'],
        weight: 20,
      },
      {
        id: 'watermarks',
        label: 'Event-Time Watermarks, Allowed Lateness & Side Outputs',
        keywords: ['watermark', 'allowed lateness', 'side output', 'event-time', 'out-of-order'],
        weight: 20,
      },
      {
        id: 'dlq-isolation',
        label: 'Exception Classification & Dead-Letter Queue (DLQ)',
        keywords: ['dlq', 'dead-letter', 'poison', 'dataerror', 'schema', 'quarantine', 'replay'],
        weight: 20,
      },
      {
        id: 'idempotent-sink',
        label: 'Idempotent Upsert / Iceberg Atomic Backfill',
        keywords: ['iceberg', 'idempotent', 'upsert', 'snapshot', 'overwrite', 'two-phase commit', 'exactly-once'],
        weight: 20,
      },
      {
        id: 'checkpoint-dr',
        label: 'RocksDB Incremental Checkpoints & Multi-Region Replay',
        keywords: ['checkpoint', 'savepoint', 'rocksdb', 'region', 'offset', 'recovery'],
        weight: 20,
      },
    ],
    modelAnswer:
      'Break hot-key Flink/Spark skew via two-phase local pre-aggregation or composite salted keys `(merchant_id, hash(event_id) % N)` followed by a lightweight global merge. Drive windows with bounded out-of-orderness event-time watermarks, configure `allowedLateness` to emit corrective updates for moderately delayed mobile events, and route ultra-late arrivals to a `sideOutputLateData` reconciliation stream so zero revenue disappears silently. Classify deterministic `DataError` / schema-validation failures into an isolated Kafka DLQ with original offset metadata while keeping transient `OperationalError` retries bounded. Sink atomically to Apache Iceberg snapshots (or idempotent upserts keyed by `(window_start, merchant_id)`) backed by incremental RocksDB checkpoints and savepoints for clean, repeatable historical backfills.',
  },
  {
    id: 'design-k8s-zero-downtime',
    title: '5. Zero-502 Kubernetes & Multi-Cloud FinOps Rollout',
    roleBar: 'Staff Platform / SRE Engineer',
    prompt:
      'Design a GKE deployment + Terraform multi-cloud DR pipeline for a stateful Python/Rust ML API serving 1,500 RPS with zero HTTP 502s during rolling deploys, strict $300-free-tier/budget FinOps guardrails, and keyless CI/CD auth.',
    pushbackQuestions: [
      'During rolling updates, NGINX/Cloud Load Balancer keeps sending requests to terminating pods for 4 seconds, causing 502 spikes. What lifecycle hooks and probes eliminate this?',
      'A container suddenly exits with code 137 under burst traffic while another pod stalls for 2 minutes on model download at startup. How do you tune probes, requests/limits, and HPA?',
      'Your CI pipeline currently stores long-lived JSON GCP service account keys in GitHub Secrets and runs Terraform locally without locking. How do you harden IaC and FinOps?',
    ],
    rubricDimensions: [
      {
        id: 'graceful-drain',
        label: 'Zero-502 Lifecycle (readinessProbe + preStop Drain)',
        keywords: ['prestop', 'readiness', 'startupprobe', 'sigterm', 'graceful', 'drain', '502'],
        weight: 20,
      },
      {
        id: 'qos-hpa',
        label: 'Pod QoS (Guaranteed/Burstable), Exit 137 & HPA',
        keywords: ['qos', 'guaranteed', '137', 'oom', 'requests', 'limits', 'hpa', 'cgroup'],
        weight: 20,
      },
      {
        id: 'tf-state-lock',
        label: 'Terraform Remote State Locking & Drift Detection',
        keywords: ['terraform', 'remote state', 'lock', 'gcs', 'state', 'drift'],
        weight: 20,
      },
      {
        id: 'keyless-wif',
        label: 'Workload Identity Federation (OIDC Keyless Auth)',
        keywords: ['wif', 'workload identity', 'oidc', 'keyless', 'least privilege', 'iam'],
        weight: 20,
      },
      {
        id: 'finops-guardrails',
        label: 'FinOps Scale-to-Zero, Spot/Preemptible & Budget Alerts',
        keywords: ['finops', 'budget', 'scale-to-zero', 'spot', 'quota', 'cost', 'circuit breaker'],
        weight: 20,
      },
    ],
    modelAnswer:
      "Eliminate rolling-update 502s by pairing `startupProbe` (protecting slow model downloads from premature liveness kills) with a `readinessProbe` and a `preStop` lifecycle sleep (e.g., `sleep 10`) before `SIGTERM` triggers uvicorn/axum graceful connection draining while kube-proxy/NEG endpoints propagate removal. Prevent Exit 137 OOMKilled restarts by sizing `requests.memory == limits.memory` (`Guaranteed` QoS) above peak RSS + model weights, and scale replicas horizontally with HPA tuned below the 80% Little's Law saturation elbow. Store Terraform state in a versioned, locking remote GCS bucket, authenticate GitHub Actions using OIDC Workload Identity Federation (zero static JSON keys), and enforce FinOps safety with GKE Autopilot / Cloud Run scale-to-zero, budget alerts, and hard token/GPU quota circuit breakers.",
  },
];

const REASONING_CONNECTOR_WORDS = new Set([
  'so',
  'because',
  'instead',
  'rather',
  'without',
  'while',
  'prevent',
  'prevents',
  'preventing',
  'avoid',
  'avoids',
  'ensure',
  'ensures',
  'guarantee',
  'guarantees',
  'enforce',
  'enforces',
  'via',
  'using',
  'backed',
  'protect',
  'protects',
  'eliminate',
  'eliminates',
  'minimize',
  'minimizing',
  'shrink',
  'scale',
  'isolate',
  'isolating',
  'fallback',
  'when',
  'before',
  'after',
  'under',
  'by',
  'for',
  'so-that',
  'neutralize',
  'preserve',
  'separately',
]);

function extractMeaningfulWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_@.-]+/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^[.-]+|[.-]+$/g, ''))
    .filter((w) => w.length >= 2);
}

function analyzeDefenseSubstance(
  combinedText: string,
  perQuestionTexts: string[] | null,
  expectedQuestionCount: number,
  scenario: DesignPushbackScenario,
): string[] {
  const flags: string[] = [];

  if (/(.)\1{5,}/i.test(combinedText)) {
    flags.push('Repeated character padding detected; provide real technical prose.');
  }

  if (perQuestionTexts) {
    const normalizedAnswers: string[] = [];
    for (let i = 0; i < expectedQuestionCount; i += 1) {
      const ans = (perQuestionTexts[i] ?? '').trim();
      const words = extractMeaningfulWords(ans);
      const uniqueWords = new Set(words);
      if (ans.length < 20 || uniqueWords.size < 4) {
        flags.push(`Pushback question #${i + 1} needs a substantive architectural answer.`);
      }
      normalizedAnswers.push(ans.toLowerCase().replace(/\s+/g, ' '));
    }
    const nonEmpty = normalizedAnswers.filter((a) => a.length > 0);
    if (nonEmpty.length > 1 && new Set(nonEmpty).size < nonEmpty.length) {
      flags.push('Duplicate copy-pasted answer across pushback questions; address each question individually.');
    }
  }

  const allWords = extractMeaningfulWords(combinedText);
  const uniqueWords = new Set(allWords);
  if (allWords.length < 16 || uniqueWords.size < 14) {
    flags.push(
      `Response lacks sufficient vocabulary depth (${uniqueWords.size} distinct terms; explain mechanisms and trade-offs across all ${expectedQuestionCount} questions).`,
    );
    return flags;
  }

  const freq = new Map<string, number>();
  for (const w of allWords) {
    freq.set(w, (freq.get(w) ?? 0) + 1);
  }
  const maxFreq = Math.max(...freq.values());
  if (maxFreq / allWords.length > 0.25) {
    flags.push('Excessive word repetition detected; write coherent engineering trade-offs.');
  }
  if (uniqueWords.size / allWords.length < 0.4) {
    flags.push('Repetitive phrasing detected; expand on failure modes and mitigation details.');
  }

  const connectorHits = allWords.filter((w) => REASONING_CONNECTOR_WORDS.has(w)).length;
  if (connectorHits < 2) {
    flags.push(
      'Response reads like a keyword dump; explain WHY and HOW each choice prevents failure modes (trade-offs, cause/effect).',
    );
  }

  // Check if text is almost purely bare rubric keywords with zero connective tissue
  const kwTokens = new Set<string>();
  for (const dim of scenario.rubricDimensions) {
    for (const kw of dim.keywords) {
      for (const tok of extractMeaningfulWords(kw)) {
        kwTokens.add(tok);
      }
    }
  }
  const kwWordCount = allWords.filter((w) => kwTokens.has(w)).length;
  if (kwWordCount / allWords.length > 0.65) {
    flags.push(
      'Keyword-stuffing detected; connect architectural primitives into concrete reasoning.',
    );
  }

  return flags;
}

export function evaluateDesignDefense(
  scenarioId: string,
  response: string | Record<number, string>,
): DesignDefenseResult {
  const scenario = DESIGN_PUSHBACK_SCENARIOS.find((s) => s.id === scenarioId);
  if (!scenario) {
    return {
      passed: false,
      scorePct: 0,
      dimensionResults: [],
      missingPrompts: ['Unknown scenario ID.'],
      feedback: `Scenario "${scenarioId}" was not found.`,
    };
  }

  let perQuestionTexts: string[] | null = null;
  let combined: string;
  if (typeof response === 'string') {
    combined = response;
  } else {
    perQuestionTexts = scenario.pushbackQuestions.map((_, idx) => response[idx] ?? '');
    combined = perQuestionTexts.join('\n\n');
  }

  const trimmed = combined.trim();
  const lowered = trimmed.toLowerCase();

  let totalWeight = 0;
  let earnedWeight = 0;
  const dimensionResults: DesignDimensionResult[] = [];
  const missingPrompts: string[] = [];

  for (const dim of scenario.rubricDimensions) {
    totalWeight += dim.weight;
    const matchedTerms = dim.keywords.filter((kw) =>
      lowered.includes(kw.toLowerCase()),
    );
    const matched = matchedTerms.length > 0;
    if (matched) {
      earnedWeight += dim.weight;
    } else {
      missingPrompts.push(
        `Address "${dim.label}" (e.g., ${dim.keywords.slice(0, 3).join(', ')}).`,
      );
    }
    dimensionResults.push({
      id: dim.id,
      label: dim.label,
      matched,
      matchedTerms,
    });
  }

  const minCharsMet = trimmed.length >= 80;
  const qualityFlags = minCharsMet
    ? analyzeDefenseSubstance(
        trimmed,
        perQuestionTexts,
        scenario.pushbackQuestions.length,
        scenario,
      )
    : [];

  const rawScorePct =
    totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;
  const scorePct =
    !minCharsMet || qualityFlags.length > 0 ? Math.min(rawScorePct, 40) : rawScorePct;
  const passed = minCharsMet && qualityFlags.length === 0 && scorePct >= 70;

  let feedback: string;
  if (!minCharsMet) {
    feedback = `Response is too short (${trimmed.length}/80 chars minimum). Address the ${scenario.pushbackQuestions.length} Principal Engineer pushback questions with concrete architectural trade-offs.`;
  } else if (qualityFlags.length > 0) {
    feedback = `Response rejected by substance gate: ${qualityFlags[0]}`;
  } else if (passed) {
    feedback = `Strong Staff-bar defense (${scorePct}% rubric coverage across ${dimensionResults.filter((d) => d.matched).length}/${dimensionResults.length} dimensions).`;
  } else {
    feedback = `Score ${scorePct}% (requires >= 70%). Strengthen the missing architectural dimensions listed below.`;
  }

  return {
    passed,
    scorePct,
    dimensionResults,
    missingPrompts: [...missingPrompts, ...qualityFlags],
    qualityFlags,
    feedback,
  };
}
