import { describe, expect, it } from 'vitest';
import { readRememberedTab, writeRememberedTab } from '../qol/rememberTab';

describe('remembered tabs', () => {
  it('reopens the last tab, and ignores tabs the screen no longer has', () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    expect(readRememberedTab('ranked', ['compete', 'pass'] as const, 'compete', store)).toBe('compete');
    writeRememberedTab('ranked', 'pass', store);
    expect(readRememberedTab('ranked', ['compete', 'pass'] as const, 'compete', store)).toBe('pass');
    writeRememberedTab('ranked', 'gone', store);
    expect(readRememberedTab('ranked', ['compete', 'pass'] as const, 'compete', store)).toBe('compete');
  });
});
