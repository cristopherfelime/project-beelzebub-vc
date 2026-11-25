export interface MathVarSpec {
  symbol: string;
  label: string;
  unit?: string;
}

export interface MathEquationSpec {
  expression: string;
  variables: Record<string, MathVarSpec>;
}

export interface MathVarBinding {
  value: number | string;
  display?: string;
}

export type MathNode =
  | { kind: 'rows'; rows: MathNode[] }
  | { kind: 'clauses'; clauses: MathNode[] }
  | { kind: 'seq'; items: MathNode[] }
  | { kind: 'frac'; num: MathNode; den: MathNode }
  | { kind: 'sup'; base: MathNode; exp: MathNode }
  | { kind: 'sub'; base: MathNode; sub: MathNode }
  | { kind: 'group'; open: string; close: string; inner: MathNode }
  | { kind: 'op'; value: string }
  | { kind: 'fn'; name: string }
  | {
      kind: 'var';
      key?: string;
      symbol: string;
      label?: string;
      unit?: string;
    }
  | {
      kind: 'num';
      value: string;
      substitutedFrom?: {
        key: string;
        symbol: string;
        label?: string;
        unit?: string;
      };
    }
  | { kind: 'text'; value: string };

interface LexToken {
  type:
    | 'ident'
    | 'number'
    | 'quoted'
    | 'op'
    | 'lparen'
    | 'rparen'
    | 'lbrack'
    | 'rbrack'
    | 'lbrace'
    | 'rbrace'
    | 'caret'
    | 'underscore'
    | 'slash'
    | 'pipe'
    | 'comma'
    | 'colon';
  value: string;
}

const GREEK_MAP: Record<string, string> = {
  lambda: 'λ',
  rho: 'ρ',
  theta: 'θ',
  sigma: 'σ',
  Sigma: 'Σ',
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  Delta: 'Δ',
  eps: 'ε',
  epsilon: 'ε',
  mu: 'μ',
  pi: 'π',
  tau: 'τ',
  omega: 'ω',
};

const MATH_FUNCTIONS = new Set([
  'max',
  'min',
  'ceil',
  'floor',
  'sum',
  'ln',
  'log',
  'log2',
  'log10',
  'argmax',
  'argmin',
  'Cov',
  'Var',
  'RRF',
  'Product',
  'Visible',
  'Quorum',
  'FaultTolerance',
  'Encrypt',
  'AES_GCM',
  'KMS_Wrap',
  'AND',
  'OR',
  'iff',
  'if',
  'vs',
  'for',
  'at',
]);

const MULTI_CHAR_OPS = [
  '==>',
  '<=>',
  '=>',
  '->',
  '<=',
  '>=',
  '!=',
  '~=',
  '<<',
  '>>',
  '==',
];

function tokenizeClause(input: string): LexToken[] {
  const tokens: LexToken[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const close = input.indexOf(ch, i + 1);
      if (close > i) {
        tokens.push({ type: 'quoted', value: input.slice(i, close + 1) });
        i = close + 1;
        continue;
      }
    }

    const multi = MULTI_CHAR_OPS.find((op) => input.startsWith(op, i));
    if (multi) {
      tokens.push({ type: 'op', value: mapOperatorSymbol(multi) });
      i += multi.length;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen', value: '(' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ')' });
      i += 1;
      continue;
    }
    if (ch === '[') {
      tokens.push({ type: 'lbrack', value: '[' });
      i += 1;
      continue;
    }
    if (ch === ']') {
      tokens.push({ type: 'rbrack', value: ']' });
      i += 1;
      continue;
    }
    if (ch === '{') {
      tokens.push({ type: 'lbrace', value: '{' });
      i += 1;
      continue;
    }
    if (ch === '}') {
      tokens.push({ type: 'rbrace', value: '}' });
      i += 1;
      continue;
    }
    if (ch === '^') {
      tokens.push({ type: 'caret', value: '^' });
      i += 1;
      continue;
    }
    if (ch === '_') {
      tokens.push({ type: 'underscore', value: '_' });
      i += 1;
      continue;
    }
    if (ch === '/') {
      tokens.push({ type: 'slash', value: '/' });
      i += 1;
      continue;
    }
    if (ch === '|') {
      tokens.push({ type: 'pipe', value: '|' });
      i += 1;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma', value: ',' });
      i += 1;
      continue;
    }
    if (ch === ':') {
      tokens.push({ type: 'colon', value: ':' });
      i += 1;
      continue;
    }

    if ('+-*=<>?~'.includes(ch)) {
      tokens.push({ type: 'op', value: mapOperatorSymbol(ch) });
      i += 1;
      continue;
    }

    // Numeric literals (supports decimals, scientific 6.1e-5, $6.25, %, B/KB/MB/TB/GiB/KiB)
    const numMatch = input.slice(i).match(/^\$?\d[\d,]*(?:\.\d+)?(?:e[+-]?\d+)?%?/i);
    if (numMatch) {
      tokens.push({ type: 'number', value: numMatch[0] });
      i += numMatch[0].length;
      continue;
    }

    // Identifiers, dot-paths, Greek/variables (keep single-token identifiers with _ or . if needed)
    const identMatch = input.slice(i).match(/^[A-Za-z$][A-Za-z0-9_.*-]*/);
    if (identMatch) {
      tokens.push({ type: 'ident', value: identMatch[0] });
      i += identMatch[0].length;
      continue;
    }

    tokens.push({ type: 'op', value: ch });
    i += 1;
  }

  return tokens;
}

function mapOperatorSymbol(op: string): string {
  switch (op) {
    case '*':
      return '·';
    case '<=':
      return '≤';
    case '>=':
      return '≥';
    case '!=':
      return '≠';
    case '~=':
      return '≈';
    case '<<':
      return '≪';
    case '>>':
      return '≫';
    case '==>':
    case '=>':
      return '⇒';
    case '->':
      return '→';
    case '<=>':
      return '⇔';
    default:
      return op;
  }
}

function splitTopLevelClauses(line: string): string[] {
  const clauses: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') {
      depth += 1;
      continue;
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (ch === '|' && depth === 0) {
      clauses.push(line.slice(start, i).trim());
      start = i + 1;
    }
  }
  clauses.push(line.slice(start).trim());
  return clauses.filter((c) => c.length > 0);
}

function parseIdentNode(rawIdent: string, varMap?: Record<string, MathVarSpec>): MathNode {
  if (varMap && rawIdent in varMap) {
    const spec = varMap[rawIdent];
    return {
      kind: 'var',
      key: rawIdent,
      symbol: spec.symbol,
      label: spec.label,
      unit: spec.unit,
    };
  }

  if (rawIdent in GREEK_MAP) {
    return {
      kind: 'var',
      symbol: GREEK_MAP[rawIdent],
    };
  }

  if (MATH_FUNCTIONS.has(rawIdent)) {
    return { kind: 'fn', name: rawIdent };
  }

  // Handle snake_case identifiers gracefully: X_sub -> sub node unless dot-path/all-caps keyword
  const firstUnderscore = rawIdent.indexOf('_');
  if (firstUnderscore > 0 && firstUnderscore < rawIdent.length - 1 && !rawIdent.includes('.')) {
    const baseRaw = rawIdent.slice(0, firstUnderscore);
    const subRaw = rawIdent.slice(firstUnderscore + 1);
    const baseNode = parseIdentNode(baseRaw, varMap);
    const subNode: MathNode =
      varMap && subRaw in varMap
        ? parseIdentNode(subRaw, varMap)
        : subRaw in GREEK_MAP
          ? { kind: 'var', symbol: GREEK_MAP[subRaw] }
          : { kind: 'text', value: subRaw.replace(/_/g, ' ') };
    return { kind: 'sub', base: baseNode, sub: subNode };
  }

  if (rawIdent.length === 1 && /[A-Za-z]/.test(rawIdent)) {
    return { kind: 'var', symbol: rawIdent };
  }

  // Short camelCase or multi-word unit/identifier
  if (/^[A-Za-z][A-Za-z0-9.*-]*$/.test(rawIdent)) {
    return { kind: 'var', symbol: rawIdent };
  }

  return { kind: 'text', value: rawIdent };
}

class ClauseParser {
  private pos = 0;

  constructor(
    private readonly tokens: LexToken[],
    private readonly varMap?: Record<string, MathVarSpec>,
  ) {}

  parseAll(): MathNode {
    const items: MathNode[] = [];
    while (this.pos < this.tokens.length) {
      items.push(this.parseFractionOrTerm());
    }
    return collapseSeq(items);
  }

  private peek(offset = 0): LexToken | undefined {
    return this.tokens[this.pos + offset];
  }

  private consume(): LexToken {
    const tok = this.tokens[this.pos];
    this.pos += 1;
    return tok;
  }

  private isBoundaryToken(tok: LexToken | undefined): boolean {
    if (!tok) return true;
    return (
      tok.type === 'op' ||
      tok.type === 'comma' ||
      tok.type === 'colon' ||
      tok.type === 'rparen' ||
      tok.type === 'rbrack' ||
      tok.type === 'rbrace' ||
      tok.type === 'pipe'
    );
  }

  private parseFractionOrTerm(): MathNode {
    const tok = this.peek();
    if (!tok) return { kind: 'text', value: '' };

    if (tok.type === 'op') {
      this.consume();
      return { kind: 'op', value: tok.value };
    }
    if (tok.type === 'comma') {
      this.consume();
      return { kind: 'op', value: ',' };
    }
    if (tok.type === 'colon') {
      this.consume();
      return { kind: 'op', value: ':' };
    }

    const left = this.parseScript();
    if (this.peek()?.type === 'slash') {
      // Avoid converting multi-slash prose paths like a/b/c or trailing slash into fractions
      const afterDenCheck = this.canFormBinaryFraction();
      if (afterDenCheck) {
        this.consume(); // slash
        const right = this.parseScript();
        return { kind: 'frac', num: unwrapParens(left), den: unwrapParens(right) };
      }
      this.consume();
      return collapseSeq([left, { kind: 'op', value: '/' }]);
    }

    return left;
  }

  private canFormBinaryFraction(): boolean {
    const next = this.peek(1);
    if (!next || this.isBoundaryToken(next)) {
      return false;
    }
    // Check if immediately chained slash exists inside the next non-grouped operand (e.g. a/b/c)
    if (next.type !== 'lparen' && next.type !== 'lbrack' && next.type !== 'lbrace') {
      let look = this.pos + 2;
      while (look < this.tokens.length) {
        const t = this.tokens[look];
        if (t.type === 'slash') {
          return false;
        }
        if (t.type !== 'caret' && t.type !== 'underscore') {
          break;
        }
        look += 2;
      }
    }
    return true;
  }

  private parseScript(): MathNode {
    let base = this.parseAtom();
    while (this.peek()?.type === 'caret' || this.peek()?.type === 'underscore') {
      const scriptTok = this.consume();
      if (!this.peek()) {
        break;
      }
      const scriptNode = unwrapBraces(this.parseAtom());
      if (scriptTok.type === 'caret') {
        base = { kind: 'sup', base, exp: scriptNode };
      } else {
        base = { kind: 'sub', base, sub: scriptNode };
      }
    }
    return base;
  }

  private parseAtom(): MathNode {
    const tok = this.peek();
    if (!tok) return { kind: 'text', value: '' };

    if (tok.type === 'lparen' || tok.type === 'lbrack' || tok.type === 'lbrace') {
      const open = this.consume().value;
      const closeType =
        tok.type === 'lparen' ? 'rparen' : tok.type === 'lbrack' ? 'rbrack' : 'rbrace';
      const closeChar = tok.type === 'lparen' ? ')' : tok.type === 'lbrack' ? ']' : '}';

      const innerItems: MathNode[] = [];
      while (this.pos < this.tokens.length && this.peek()?.type !== closeType) {
        const nextTok = this.peek();
        if (nextTok && (nextTok.type === 'rparen' || nextTok.type === 'rbrack' || nextTok.type === 'rbrace')) {
          // Unmatched inner closer — safely consume and break
          break;
        }
        innerItems.push(this.parseFractionOrTerm());
      }
      if (this.peek()?.type === closeType) {
        this.consume();
      }
      return {
        kind: 'group',
        open,
        close: closeChar,
        inner: collapseSeq(innerItems),
      };
    }

    this.consume();
    if (tok.type === 'number') {
      // Combine number followed immediately by short unit like 10M, 4B, 1.0_TiB handled outside
      return { kind: 'num', value: tok.value };
    }
    if (tok.type === 'quoted') {
      return { kind: 'text', value: tok.value };
    }
    if (tok.type === 'ident') {
      return parseIdentNode(tok.value, this.varMap);
    }
    return { kind: 'text', value: tok.value };
  }
}

function collapseSeq(items: MathNode[]): MathNode {
  const filtered = items.filter(
    (item) => !(item.kind === 'text' && item.value === ''),
  );
  if (filtered.length === 0) return { kind: 'text', value: '' };
  if (filtered.length === 1) return filtered[0];
  return { kind: 'seq', items: filtered };
}

function unwrapParens(node: MathNode): MathNode {
  if (node.kind === 'group' && node.open === '(' && node.close === ')') {
    return node.inner;
  }
  return node;
}

function unwrapBraces(node: MathNode): MathNode {
  if (node.kind === 'group' && (node.open === '{' || node.open === '(')) {
    return node.inner;
  }
  return node;
}

export function parseMathExpression(
  input: string,
  varMap?: Record<string, MathVarSpec>,
): MathNode {
  const normalized = (input ?? '').trim();
  if (!normalized) {
    return { kind: 'text', value: '' };
  }

  const lines = normalized
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const rowNodes: MathNode[] = lines.map((line) => {
    const rawClauses = splitTopLevelClauses(line);
    const clauseNodes = rawClauses.map((clause) => {
      const tokens = tokenizeClause(clause);
      return new ClauseParser(tokens, varMap).parseAll();
    });
    if (clauseNodes.length === 1) {
      return clauseNodes[0];
    }
    return { kind: 'clauses', clauses: clauseNodes };
  });

  if (rowNodes.length === 1) {
    return rowNodes[0];
  }
  return { kind: 'rows', rows: rowNodes };
}

export function substituteMathAst(
  node: MathNode,
  bindings: Record<string, MathVarBinding>,
): MathNode {
  switch (node.kind) {
    case 'rows':
      return {
        kind: 'rows',
        rows: node.rows.map((r) => substituteMathAst(r, bindings)),
      };
    case 'clauses':
      return {
        kind: 'clauses',
        clauses: node.clauses.map((c) => substituteMathAst(c, bindings)),
      };
    case 'seq':
      return {
        kind: 'seq',
        items: node.items.map((i) => substituteMathAst(i, bindings)),
      };
    case 'frac':
      return {
        kind: 'frac',
        num: substituteMathAst(node.num, bindings),
        den: substituteMathAst(node.den, bindings),
      };
    case 'sup':
      return {
        kind: 'sup',
        base: substituteMathAst(node.base, bindings),
        exp: substituteMathAst(node.exp, bindings),
      };
    case 'sub':
      return {
        kind: 'sub',
        base: substituteMathAst(node.base, bindings),
        sub: substituteMathAst(node.sub, bindings),
      };
    case 'group':
      return {
        kind: 'group',
        open: node.open,
        close: node.close,
        inner: substituteMathAst(node.inner, bindings),
      };
    case 'var': {
      if (node.key && node.key in bindings) {
        const bound = bindings[node.key];
        const valueStr = bound.display ?? String(bound.value);
        return {
          kind: 'num',
          value: valueStr,
          substitutedFrom: {
            key: node.key,
            symbol: node.symbol,
            label: node.label,
            unit: node.unit,
          },
        };
      }
      return node;
    }
    default:
      return node;
  }
}

export function extractMathVarKeys(node: MathNode): string[] {
  const keys = new Set<string>();
  function visit(n: MathNode) {
    switch (n.kind) {
      case 'rows':
        n.rows.forEach(visit);
        break;
      case 'clauses':
        n.clauses.forEach(visit);
        break;
      case 'seq':
        n.items.forEach(visit);
        break;
      case 'frac':
        visit(n.num);
        visit(n.den);
        break;
      case 'sup':
        visit(n.base);
        visit(n.exp);
        break;
      case 'sub':
        visit(n.base);
        visit(n.sub);
        break;
      case 'group':
        visit(n.inner);
        break;
      case 'var':
        if (n.key) keys.add(n.key);
        break;
      case 'num':
        if (n.substitutedFrom?.key) keys.add(n.substitutedFrom.key);
        break;
      default:
        break;
    }
  }
  visit(node);
  return Array.from(keys);
}
