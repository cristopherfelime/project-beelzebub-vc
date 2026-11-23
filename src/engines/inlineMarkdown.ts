export interface InlineToken {
  kind: 'text' | 'code' | 'strong';
  value: string;
}

function pushText(tokens: InlineToken[], chunk: string): void {
  if (!chunk) {
    return;
  }
  const prev = tokens[tokens.length - 1];
  if (prev && prev.kind === 'text') {
    prev.value += chunk;
  } else {
    tokens.push({ kind: 'text', value: chunk });
  }
}

/**
 * Tokenize inline `code` and **bold** spans in O(n) without touching
 * HTML injection surfaces, CLI flags (--flag), paths (/a/b_c), globs (*.parquet),
 * math (2 ** 8), or SQL (SELECT *).
 */
export function tokenizeInlineMarkdown(input: string): InlineToken[] {
  if (!input) {
    return [];
  }

  const tokens: InlineToken[] = [];
  let i = 0;
  let textStart = 0;

  while (i < input.length) {
    const ch = input[i];

    // 1. Inline code span: `...` (highest precedence so ** inside code stays literal)
    if (ch === '`') {
      const close = input.indexOf('`', i + 1);
      if (close > i + 1) {
        const inner = input.slice(i + 1, close);
        if (!inner.includes('\n')) {
          pushText(tokens, input.slice(textStart, i));
          tokens.push({ kind: 'code', value: inner });
          i = close + 1;
          textStart = i;
          continue;
        }
      }
    }

    // 2. Strong span: **...** (non-whitespace/non-* boundaries, no newline/backtick inside)
    if (ch === '*' && input[i + 1] === '*') {
      const innerStart = i + 2;
      if (innerStart < input.length) {
        const firstInner = input[innerStart];
        if (!/\s/.test(firstInner) && firstInner !== '*') {
          let searchFrom = innerStart;
          let matchedClose = -1;

          while (searchFrom < input.length) {
            const candidate = input.indexOf('**', searchFrom);
            if (candidate === -1) {
              break;
            }
            const seg = input.slice(innerStart, candidate);
            if (seg.includes('\n') || seg.includes('`')) {
              break;
            }
            const lastInner = input[candidate - 1];
            const afterClose = input[candidate + 2];
            if (!/\s/.test(lastInner) && lastInner !== '*' && afterClose !== '*') {
              matchedClose = candidate;
              break;
            }
            searchFrom = candidate + 2;
          }

          if (matchedClose > innerStart) {
            pushText(tokens, input.slice(textStart, i));
            tokens.push({ kind: 'strong', value: input.slice(innerStart, matchedClose) });
            i = matchedClose + 2;
            textStart = i;
            continue;
          }
        }
      }

      // Skip consecutive asterisks as plain text so *** doesn't re-trigger mid-run.
      while (i < input.length && input[i] === '*') {
        i += 1;
      }
      continue;
    }

    i += 1;
  }

  pushText(tokens, input.slice(textStart));
  return tokens;
}
