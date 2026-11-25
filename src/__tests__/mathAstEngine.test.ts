import { describe, it, expect } from 'vitest';
import {
  extractMathVarKeys,
  parseMathExpression,
  substituteMathAst,
  type MathNode,
  type MathVarSpec,
} from '../engines/mathAstEngine';
import { FORMULA_EQUATION_SPECS } from '../engines/formulaEngine';
import { ALL_CHAPTERS } from '../curriculum/registry';

function collectLeafCount(node: MathNode): number {
  switch (node.kind) {
    case 'rows':
      return node.rows.reduce((sum, row) => sum + collectLeafCount(row), 0);
    case 'clauses':
      return node.clauses.reduce((sum, clause) => sum + collectLeafCount(clause), 0);
    case 'seq':
      return node.items.reduce((sum, item) => sum + collectLeafCount(item), 0);
    case 'frac':
      return collectLeafCount(node.num) + collectLeafCount(node.den);
    case 'sup':
      return collectLeafCount(node.base) + collectLeafCount(node.exp);
    case 'sub':
      return collectLeafCount(node.base) + collectLeafCount(node.sub);
    case 'group':
      return collectLeafCount(node.inner);
    default:
      return 1;
  }
}

function findNodes(node: MathNode, predicate: (candidate: MathNode) => boolean): MathNode[] {
  const out: MathNode[] = [];
  if (predicate(node)) {
    out.push(node);
  }
  switch (node.kind) {
    case 'rows':
      node.rows.forEach((child) => out.push(...findNodes(child, predicate)));
      break;
    case 'clauses':
      node.clauses.forEach((child) => out.push(...findNodes(child, predicate)));
      break;
    case 'seq':
      node.items.forEach((child) => out.push(...findNodes(child, predicate)));
      break;
    case 'frac':
      out.push(...findNodes(node.num, predicate), ...findNodes(node.den, predicate));
      break;
    case 'sup':
      out.push(...findNodes(node.base, predicate), ...findNodes(node.exp, predicate));
      break;
    case 'sub':
      out.push(...findNodes(node.base, predicate), ...findNodes(node.sub, predicate));
      break;
    case 'group':
      out.push(...findNodes(node.inner, predicate));
      break;
    default:
      break;
  }
  return out;
}

describe('mathAstEngine', () => {
  it('returns empty text node for empty or whitespace input', () => {
    expect(parseMathExpression('')).toEqual({ kind: 'text', value: '' });
    expect(parseMathExpression('   \n  \t ')).toEqual({ kind: 'text', value: '' });
  });

  it('maps algebraic and comparison operators cleanly', () => {
    const ast = parseMathExpression('2 * x <= y >= z != w ~= a -> b => c');
    const ops = findNodes(ast, (n) => n.kind === 'op').map((n) =>
      n.kind === 'op' ? n.value : '',
    );
    expect(ops).toEqual(['·', '≤', '≥', '≠', '≈', '→', '⇒']);
  });

  it('parses parenthesized, compact, and multi-factor fractions', () => {
    const grouped = parseMathExpression('(SelectedCols / TotalCols)');
    expect(grouped.kind).toBe('group');
    if (grouped.kind === 'group') {
      expect(grouped.open).toBe('(');
      expect(grouped.close).toBe(')');
      expect(grouped.inner).toEqual({
        kind: 'frac',
        num: { kind: 'var', symbol: 'SelectedCols' },
        den: { kind: 'var', symbol: 'TotalCols' },
      });
    }

    const compact = parseMathExpression('1/(S+1)');
    expect(compact.kind).toBe('frac');
    if (compact.kind === 'frac') {
      expect(compact.num).toEqual({ kind: 'num', value: '1' });
      expect(compact.den).toEqual({
        kind: 'seq',
        items: [
          { kind: 'var', symbol: 'S' },
          { kind: 'op', value: '+' },
          { kind: 'num', value: '1' },
        ],
      });
    }

    const f1Inline = parseMathExpression('2 * P * R / (P + R)');
    const fracs = findNodes(f1Inline, (n) => n.kind === 'frac');
    expect(fracs).toHaveLength(1);
    const f1Wrapped = parseMathExpression('(2 * P * R) / (P + R)');
    expect(f1Wrapped.kind).toBe('frac');
    if (f1Wrapped.kind === 'frac') {
      expect(f1Wrapped.den).toEqual({
        kind: 'seq',
        items: [
          { kind: 'var', symbol: 'P' },
          { kind: 'op', value: '+' },
          { kind: 'var', symbol: 'R' },
        ],
      });
    }
  });

  it('parses superscripts and snake_case subscripts accurately', () => {
    const supAst = parseMathExpression('2^(max_depth)');
    expect(supAst.kind).toBe('sup');
    if (supAst.kind === 'sup') {
      expect(supAst.base).toEqual({ kind: 'num', value: '2' });
      expect(supAst.exp).toEqual({
        kind: 'sub',
        base: { kind: 'fn', name: 'max' },
        sub: { kind: 'text', value: 'depth' },
      });
    }

    const dHot = parseMathExpression('D_hot');
    expect(dHot).toEqual({
      kind: 'sub',
      base: { kind: 'var', symbol: 'D' },
      sub: { kind: 'text', value: 'hot' },
    });

    const fI = parseMathExpression('f_i');
    expect(fI).toEqual({
      kind: 'sub',
      base: { kind: 'var', symbol: 'f' },
      sub: { kind: 'text', value: 'i' },
    });
  });

  it('maps Greek symbols lambda, rho, and theta', () => {
    expect(parseMathExpression('lambda')).toEqual({ kind: 'var', symbol: 'λ' });
    expect(parseMathExpression('rho')).toEqual({ kind: 'var', symbol: 'ρ' });
    expect(parseMathExpression('theta')).toEqual({ kind: 'var', symbol: 'θ' });
  });

  it('builds rows for multi-line formulas and clauses for top-level pipes', () => {
    const multiLine = parseMathExpression('Quorum(N) = floor(N / 2) + 1\nFaultTolerance(N) = N - Quorum(N)');
    expect(multiLine.kind).toBe('rows');
    if (multiLine.kind === 'rows') {
      expect(multiLine.rows).toHaveLength(2);
    }

    const multiClause = parseMathExpression('W + R > N | N = 3 | W = 2');
    expect(multiClause.kind).toBe('clauses');
    if (multiClause.kind === 'clauses') {
      expect(multiClause.clauses).toHaveLength(3);
    }

    // Pipes inside parentheses (e.g. set cardinality |Q|) must stay inside the group rather than splitting clauses
    const cardinalityAst = parseMathExpression('MRR = (1/|Q|) * sum(1 / rank_q)');
    expect(cardinalityAst.kind).toBe('seq');
    expect(findNodes(cardinalityAst, (n) => n.kind === 'clauses')).toHaveLength(0);
  });

  it('keeps file paths, quoted strings, and chained slashes free of bogus fraction splits', () => {
    const gitHeadCallout = parseMathExpression(
      'Symbolic: cat .git/HEAD -> "ref: refs/heads/main"  |  Detached: cat .git/HEAD -> "9f8c2a..."',
    );
    expect(gitHeadCallout.kind).toBe('clauses');
    const textValues = findNodes(gitHeadCallout, (n) => n.kind === 'text').map((n) =>
      n.kind === 'text' ? n.value : '',
    );
    expect(textValues).toContain('"ref: refs/heads/main"');
    expect(textValues).toContain('"9f8c2a..."');

    // Quoted paths/URLs and trailing slashes must never split into fractions
    const quotedUrl = parseMathExpression('"https://example.com/a/b/c"');
    expect(quotedUrl).toEqual({ kind: 'text', value: '"https://example.com/a/b/c"' });
    expect(findNodes(parseMathExpression('a/b/'), (n) => n.kind === 'frac')).toHaveLength(0);

    // Chained slashes refuse leading nested fraction splits (first `/` stays `op('/')`)
    const chainedPath = parseMathExpression('a/b/c');
    expect(chainedPath).toEqual({
      kind: 'seq',
      items: [
        {
          kind: 'seq',
          items: [
            { kind: 'var', symbol: 'a' },
            { kind: 'op', value: '/' },
          ],
        },
        {
          kind: 'frac',
          num: { kind: 'var', symbol: 'b' },
          den: { kind: 'var', symbol: 'c' },
        },
      ],
    });

    // Dotted identifiers stay intact without subscript splitting, and `.git/HEAD` keeps `git` & `HEAD` whole
    expect(parseMathExpression('memory.max')).toEqual({ kind: 'var', symbol: 'memory.max' });
    const dotGitHead = parseMathExpression('.git/HEAD');
    expect(dotGitHead).toEqual({
      kind: 'seq',
      items: [
        { kind: 'op', value: '.' },
        {
          kind: 'frac',
          num: { kind: 'var', symbol: 'git' },
          den: { kind: 'var', symbol: 'HEAD' },
        },
      ],
    });
  });

  it('substitutes bound variables cleanly while preserving metadata and key extraction', () => {
    const varMap: Record<string, MathVarSpec> = {
      lambda: { symbol: 'λ', label: 'Arrival rate', unit: 'req/s' },
      Workers: { symbol: 'N_w', label: 'Consumer workers', unit: 'workers' },
      Worker_Rate: { symbol: 'μ', label: 'Service rate', unit: 'req/s' },
    };

    const ast = parseMathExpression('rho = lambda / (Workers * Worker_Rate)', varMap);
    expect(extractMathVarKeys(ast).sort()).toEqual(['Worker_Rate', 'Workers', 'lambda']);

    const substituted = substituteMathAst(ast, {
      lambda: { value: 1200, display: '1,200' },
      Workers: { value: 8 },
    });

    const numNodes = findNodes(substituted, (n) => n.kind === 'num');
    expect(numNodes).toEqual([
      {
        kind: 'num',
        value: '1,200',
        substitutedFrom: {
          key: 'lambda',
          symbol: 'λ',
          label: 'Arrival rate',
          unit: 'req/s',
        },
      },
      {
        kind: 'num',
        value: '8',
        substitutedFrom: {
          key: 'Workers',
          symbol: 'N_w',
          label: 'Consumer workers',
          unit: 'workers',
        },
      },
    ]);

    // Unbound variables stay as var nodes and extractMathVarKeys sees both bound + unbound keys
    const remainingVars = findNodes(substituted, (n) => n.kind === 'var' && n.key === 'Worker_Rate');
    expect(remainingVars).toHaveLength(1);
    expect(extractMathVarKeys(substituted).sort()).toEqual(['Worker_Rate', 'Workers', 'lambda']);
  });

  it('parses all 9 FORMULA_EQUATION_SPECS and matches declared variable keys 1:1', () => {
    const entries = Object.entries(FORMULA_EQUATION_SPECS);
    expect(entries).toHaveLength(9);

    for (const [formulaId, spec] of entries) {
      const ast = parseMathExpression(spec.expression, spec.variables);
      expect(
        ast.kind === 'text' && ast.value === '',
        `${formulaId} AST should not be empty`,
      ).toBe(false);
      expect(collectLeafCount(ast), `${formulaId} leaf count`).toBeGreaterThanOrEqual(3);

      const extractedKeys = extractMathVarKeys(ast).sort();
      const declaredKeys = Object.keys(spec.variables).sort();
      expect(extractedKeys, `${formulaId} variable parity`).toEqual(declaredKeys);
    }
  });

  it('parses every internals callout.formula across all 52 chapters into a non-empty AST', () => {
    const formulas: { chapterId: string; title: string; formula: string }[] = [];
    for (const chapter of ALL_CHAPTERS) {
      for (const callout of chapter.internalsCallouts) {
        if (callout.formula) {
          formulas.push({
            chapterId: chapter.id,
            title: callout.title,
            formula: callout.formula,
          });
        }
      }
    }

    expect(formulas.length).toBeGreaterThanOrEqual(54);

    for (const item of formulas) {
      const ast = parseMathExpression(item.formula);
      const isEmptyText = ast.kind === 'text' && ast.value === '';
      expect(isEmptyText, `${item.chapterId} (${item.title}) formula should parse non-empty`).toBe(false);
      expect(collectLeafCount(ast), `${item.chapterId} (${item.title}) leaf nodes`).toBeGreaterThanOrEqual(1);
    }
  });
});
