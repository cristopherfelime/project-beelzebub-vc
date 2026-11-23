import { describe, it, expect } from 'vitest';
import { tokenizeInlineMarkdown } from '../engines/inlineMarkdown';

describe('tokenizeInlineMarkdown', () => {
  it('returns empty list for empty string and single text token for plain prose', () => {
    expect(tokenizeInlineMarkdown('')).toEqual([]);
    expect(tokenizeInlineMarkdown('Plain engineering prose.')).toEqual([
      { kind: 'text', value: 'Plain engineering prose.' },
    ]);
  });

  it('formats inline `code` and **bold** spans cleanly', () => {
    expect(
      tokenizeInlineMarkdown('Avoid `SELECT *` and use **Partition Pruning** first.'),
    ).toEqual([
      { kind: 'text', value: 'Avoid ' },
      { kind: 'code', value: 'SELECT *' },
      { kind: 'text', value: ' and use ' },
      { kind: 'strong', value: 'Partition Pruning' },
      { kind: 'text', value: ' first.' },
    ]);
  });

  it('gives backticks precedence over bold markers inside code spans', () => {
    expect(tokenizeInlineMarkdown('Pass `**kwargs` cleanly.')).toEqual([
      { kind: 'text', value: 'Pass ' },
      { kind: 'code', value: '**kwargs' },
      { kind: 'text', value: ' cleanly.' },
    ]);
  });

  it('preserves CLI flags, paths, regexes, math exponents, and SQL globs without mangling', () => {
    const technical =
      'Run git_audit.py --max-direct-main 0 on /tmp/foo/bar_baz with *.parquet, SELECT *, 2 ** 8, and regex ^step\\s+\\d+';
    expect(tokenizeInlineMarkdown(technical)).toEqual([{ kind: 'text', value: technical }]);
  });

  it('leaves unclosed or malformed delimiters as literal text', () => {
    expect(tokenizeInlineMarkdown('Unclosed `code and **bold or ***stars***')).toEqual([
      {
        kind: 'text',
        value: 'Unclosed `code and **bold or ***stars***',
      },
    ]);
    expect(tokenizeInlineMarkdown('Empty `` backticks stay literal')).toEqual([
      {
        kind: 'text',
        value: 'Empty `` backticks stay literal',
      },
    ]);
  });
});
