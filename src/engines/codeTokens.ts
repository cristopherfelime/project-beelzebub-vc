// Line-level accents only. Keep punctuation, whitespace and literal text intact.
const keywords: Record<string, string> = {
  sql: 'select with as and where from or is in order by desc asc over insert into on conflict update set create index include limit explain partition join group do nothing values if else then union all left right inner between not null case end when having distinct table delete returning',
  bash: 'if else then fi exit export exec trap kill sudo systemctl curl openssl git docker echo set for do done in python python3',
  python: 'from import as or in and if elif else def return class raise try except finally yield async await for while break not None True False with pass assert lambda',
  scala: 'object class case match extends with val var def for yield if else new import final sealed trait return true false implicit override',
  go: 'package import var const func type interface struct return if else for range go select case defer chan make nil true false switch default break',
  rust: 'use fn let mut self Self move async await pub impl struct enum match const static trait if else for in true false return loop mod ref where unsafe as',
  dockerfile: 'from run copy entrypoint add arg user cmd expose env workdir as healthcheck label',
  hcl: 'variable resource module output provider locals terraform dynamic default type true false data for_each',
  ini: 'true false yes no',
  yaml: 'true false yes no null',
};
const words = new Map(Object.entries(keywords).map(([lang, list]) => [lang, new Set(list.split(' '))]));

export function codeTokens(line: string, language: string) {
  const comment = language === 'sql' ? '--' : ['rust', 'go', 'scala'].includes(language) ? '//' : '#';
  const tokens: { text: string; kind?: 'comment' | 'string' | 'key' }[] = [];
  if (language === 'markdown') return [{ text: line, kind: /^#{1,6}\s/.test(line) ? 'key' as const : undefined }];
  const source = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`[^`]*`|--|\/\/|#|[\w]+|\s+|./gu;
  for (const match of line.matchAll(source)) {
    const text = match[0];
    if (text === comment && (comment !== '#' || !match.index || /\s/.test(line[match.index - 1]))) {
      tokens.push({ text: line.slice(match.index), kind: 'comment' });
      break;
    }
    const key = ['sql','dockerfile','ini','yaml'].includes(language) ? text.toLowerCase() : text;
    if (/^['"`]/.test(text)) tokens.push({ text, kind: 'string' });
    else if (words.get(language)?.has(key) || /^\d+$/.test(text) ||
      (['yaml','ini','hcl'].includes(language) && /^\s*[:=]/.test(line.slice(match.index! + text.length)) && /^\w/.test(text))) {
      tokens.push({ text, kind: 'key' });
    } else if (tokens.length && !tokens[tokens.length - 1].kind) tokens[tokens.length - 1].text += text;
    else tokens.push({ text });
  }
  return tokens;
}
