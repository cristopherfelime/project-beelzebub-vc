/**
 * Pure Node-safe assessment utilities: deterministic option shuffling and
 * root-cause hypothesis keyword evaluation (zero React/DOM dependencies).
 */

const STOPWORDS = new Set([
  'that',
  'this',
  'with',
  'from',
  'into',
  'onto',
  'upon',
  'when',
  'where',
  'which',
  'while',
  'what',
  'will',
  'would',
  'could',
  'should',
  'have',
  'has',
  'been',
  'being',
  'were',
  'them',
  'they',
  'then',
  'than',
  'their',
  'there',
  'these',
  'those',
  'only',
  'just',
  'also',
  'some',
  'more',
  'most',
  'many',
  'much',
  'each',
  'every',
  'both',
  'over',
  'under',
  'after',
  'before',
  'during',
  'because',
  'without',
  'within',
  'between',
  'through',
  'about',
  'other',
  'instead',
  'cause',
  'causes',
  'caused',
  'causing',
]);

function fnv1aHash32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * Deterministic Fisher-Yates shuffle keyed by `seedKey`, returning a fresh array.
 */
export function deterministicShuffleOptions<T extends { id: string }>(
  seedKey: string,
  options: readonly T[],
): T[] {
  const copy = [...options];
  if (copy.length <= 1) {
    return copy;
  }

  const canonicalIds = copy.map((opt) => opt.id).join('|');
  const rng = createMulberry32(fnv1aHash32(`${seedKey}::${canonicalIds}`));

  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }

  return copy;
}

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9_./:-]+/g, ' ').trim();
}

function normalizeStem(word: string): string {
  if (word.length > 5 && word.endsWith('ing')) {
    return word.slice(0, -3);
  }
  if (word.length > 4 && word.endsWith('ed')) {
    return word.slice(0, -2);
  }
  if (word.length > 4 && word.endsWith('es')) {
    return word.slice(0, -2);
  }
  if (word.length > 4 && word.endsWith('s')) {
    return word.slice(0, -1);
  }
  return word;
}

/**
 * Extracts normalized technical keywords (>= 4 chars, excluding stopwords) from a drill rootCause.
 */
export function extractFallbackKeywords(rootCause: string): string[] {
  const cleaned = rootCause.toLowerCase().replace(/[^a-z0-9_./:-]+/g, ' ');
  const seen = new Set<string>();
  const keywords: string[] = [];

  for (const rawToken of cleaned.split(/\s+/)) {
    const token = rawToken.replace(/^[:./-]+|[:./-]+$/g, '');
    if (token.length < 4 || STOPWORDS.has(token) || /^\d+$/.test(token)) {
      continue;
    }
    if (!seen.has(token)) {
      seen.add(token);
      keywords.push(token);
    }
    if (keywords.length >= 10) {
      break;
    }
  }

  return keywords;
}

export interface DiagnosticHypothesisResult {
  passed: boolean;
  matchedKeywords: string[];
  minCharsMet: boolean;
  feedback: string;
}

const MIN_HYPOTHESIS_CHARS = 12;

/**
 * Evaluates a learner's typed root-cause hypothesis before unlocking multiple-choice options.
 */
export function evaluateDiagnosticHypothesis(
  input: string,
  keywords: readonly string[],
): DiagnosticHypothesisResult {
  const trimmed = input.trim();
  const minCharsMet = trimmed.length >= MIN_HYPOTHESIS_CHARS;

  if (!minCharsMet) {
    return {
      passed: false,
      matchedKeywords: [],
      minCharsMet: false,
      feedback: `Write at least ${MIN_HYPOTHESIS_CHARS} characters explaining the failure mechanism before checking.`,
    };
  }

  const normalizedInput = normalizeToken(trimmed);
  const inputWords = normalizedInput.split(/\s+/).filter(Boolean);
  const inputStems = inputWords.map(normalizeStem);

  const matchedKeywords: string[] = [];
  for (const rawKeyword of keywords) {
    const kw = normalizeToken(rawKeyword);
    if (!kw) {
      continue;
    }
    if (normalizedInput.includes(kw)) {
      matchedKeywords.push(rawKeyword);
      continue;
    }

    const kwParts = kw.split(/\s+/).filter(Boolean);
    if (kwParts.length === 1) {
      const kwStem = normalizeStem(kwParts[0]);
      if (
        kwStem.length >= 3 &&
        inputStems.some(
          (stem) =>
            stem === kwStem ||
            (stem.length >= 4 &&
              kwStem.length >= 4 &&
              (stem.startsWith(kwStem) || kwStem.startsWith(stem))),
        )
      ) {
        matchedKeywords.push(rawKeyword);
      }
    }
  }

  if (keywords.length === 0) {
    return {
      passed: true,
      matchedKeywords: [],
      minCharsMet: true,
      feedback: 'Hypothesis recorded. Multiple-choice options unlocked to confirm your diagnosis.',
    };
  }

  if (matchedKeywords.length === 0) {
    return {
      passed: false,
      matchedKeywords: [],
      minCharsMet: true,
      feedback:
        'Hypothesis is too vague — mention the specific mechanism, component, or failure mode from the artifact above (or use the reveal button if stuck).',
    };
  }

  return {
    passed: true,
    matchedKeywords,
    minCharsMet: true,
    feedback: `Good diagnostic signal (matched: ${matchedKeywords.slice(0, 3).join(', ')}). Confirm the exact root cause below.`,
  };
}
