import { describe, it, expect } from 'vitest';
import { afterEach, vi } from 'vitest';
import { loadReadingPreferences, saveReadingPreferences } from '../state/readingPreferences';

afterEach(() => vi.unstubAllGlobals());

describe('device reading preferences', () => {
  it('round-trips display choices without writing to the progress snapshot', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key),
      setItem: (key: string, value: string) => data.set(key, value),
    });
    const choices = { theme: 'paper', size: 'large', width: 'wide', spacing: 'relaxed', focus: 'on' } as const;
    saveReadingPreferences(choices);
    expect([...data.keys()]).toEqual(['beelzebub.display.v1']);
    expect(loadReadingPreferences()).toEqual(choices);
  });

  it('keeps valid options when an unknown choice is present', () => {
    vi.stubGlobal('localStorage', { getItem: () => '{"theme":"dusk","size":"huge","focus":true}' });
    expect(loadReadingPreferences()).toEqual({
      theme: 'dusk', size: 'standard', width: 'comfortable', spacing: 'normal', focus: 'off',
    });
  });

  it('supports unavailable, corrupt and read-only storage', () => {
    vi.stubGlobal('localStorage', undefined);
    const defaults = loadReadingPreferences();
    expect(defaults.theme).toBe('midnight');
    expect(() => saveReadingPreferences(defaults)).not.toThrow();
    vi.stubGlobal('localStorage', {
      getItem: () => '{',
      setItem: () => { throw new Error('Storage full'); },
    });
    expect(loadReadingPreferences()).toEqual(defaults);
    expect(() => saveReadingPreferences(defaults)).not.toThrow();
  });
});
