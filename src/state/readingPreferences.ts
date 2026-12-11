// Device-specific display choices stay separate from transferable learning progress.
const options = {
  theme: ['midnight', 'dusk', 'paper'],
  size: ['standard', 'large', 'compact'],
  width: ['comfortable', 'wide'],
  spacing: ['normal', 'relaxed'],
  focus: ['off', 'on'],
} as const;

type Preferences = { [K in keyof typeof options]: (typeof options)[K][number] };
const storageKey = 'beelzebub.display.v1';

export function loadReadingPreferences(): Preferences {
  let data: Record<string, unknown> = {};
  try {
    const saved = JSON.parse(globalThis.localStorage.getItem(storageKey) ?? '{}');
    if (saved && typeof saved === 'object') data = saved;
  } catch { /* Storage is optional. */ }
  function pick<K extends keyof Preferences>(key: K): Preferences[K] {
    return (options[key].find(v => v === data[key]) ?? options[key][0]) as Preferences[K];
  }
  return { theme: pick('theme'), size: pick('size'), width: pick('width'), spacing: pick('spacing'), focus: pick('focus') };
}

export function saveReadingPreferences(prefs: Preferences) {
  try {
    globalThis.localStorage.setItem(storageKey, JSON.stringify(prefs));
  } catch { /* Retain in-memory preferences when storage is unavailable. */ }
}

export const readingControls = [
  { key: 'theme', label: 'Theme', choices: options.theme },
  { key: 'size', label: 'Text size', choices: options.size },
  { key: 'width', label: 'Line width', choices: options.width },
  { key: 'spacing', label: 'Spacing', choices: options.spacing },
] as const;
