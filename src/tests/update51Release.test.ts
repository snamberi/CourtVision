import { describe, expect, it } from 'vitest';
import { classifyProbe, cutoverStatus } from '../cloud/releaseChecks';
import { PERFECT_HARD_FIRST_WEEK } from '../perfect/rules';
import { newerRelease } from '../lib/updateCheck';
import { RELEASES } from '../content/whatsNew';
import { LATEST_RELEASE } from '../content/whatsNewLatest';

describe('Update 51 release fixes', () => {
  it('starts the tougher 82–0 boards on Monday 28 December 2026', () => {
    expect(PERFECT_HARD_FIRST_WEEK).toBe('2026-W53');
    expect(new Date(cutoverStatus(0).at).toISOString()).toBe('2026-12-28T00:00:00.000Z');
    expect(cutoverStatus(Date.parse('2026-12-23T00:00:00Z'))).toMatchObject({ days: 5, passed: false });
    expect(cutoverStatus(Date.parse('2026-12-28T00:00:00Z')).passed).toBe(true);
  });
  it('lists Update 51.4 first in What\'s New, then 51.3, 51.2, 51.1 and Update 51', () => {
    expect(RELEASES[0].title).toContain('Update 51.4');
    expect(RELEASES[1].title).toContain('Update 51.3');
    expect(RELEASES[2].title).toContain('Update 51.2');
    expect(RELEASES[3].title).toContain('Update 51.1');
    expect(RELEASES[4].title).toContain('Update 51 ');
    expect(LATEST_RELEASE).toBe(RELEASES[0].id);
  });
  it('reads a missing database object as not applied and anything else as unknown', () => {
    expect(classifyProbe(null)).toBe('applied');
    expect(classifyProbe({ code: 'PGRST205', message: 'Could not find the table' })).toBe('missing');
    expect(classifyProbe({ code: 'PGRST202' })).toBe('missing');
    expect(classifyProbe({ code: '42501', message: 'permission denied' })).toBe('unknown');
  });
  it('asks an open tab to reload when the site is newer', () => {
    expect(newerRelease({ release: '2099-01-01' }, LATEST_RELEASE)).toBe('2099-01-01');
    expect(newerRelease({ release: LATEST_RELEASE }, LATEST_RELEASE)).toBeNull();
  });
});
