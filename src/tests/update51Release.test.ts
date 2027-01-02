import { describe, expect, it } from 'vitest';
import { classifyProbe, cutoverStatus } from '../cloud/releaseChecks';
import { PERFECT_HARD_FIRST_WEEK } from '../perfect/rules';

describe('Update 51 release fixes', () => {
  it('starts the tougher 82–0 boards on Monday 28 December 2026', () => {
    expect(PERFECT_HARD_FIRST_WEEK).toBe('2026-W53');
    expect(new Date(cutoverStatus(0).at).toISOString()).toBe('2026-12-28T00:00:00.000Z');
    expect(cutoverStatus(Date.parse('2026-12-23T00:00:00Z'))).toMatchObject({ days: 5, passed: false });
    expect(cutoverStatus(Date.parse('2026-12-28T00:00:00Z')).passed).toBe(true);
  });
  it('reads a missing database object as not applied and anything else as unknown', () => {
    expect(classifyProbe(null)).toBe('applied');
    expect(classifyProbe({ code: 'PGRST205', message: 'Could not find the table' })).toBe('missing');
    expect(classifyProbe({ code: 'PGRST202' })).toBe('missing');
    expect(classifyProbe({ code: '42501', message: 'permission denied' })).toBe('unknown');
  });
});
