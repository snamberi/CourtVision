import { describe, expect, it } from 'vitest';
import { currentGmAwards, gmAwardPeriod, gmAwardsOf, readGmAward, unseenGmAwards, type GmAward } from '../cloud/gmAwards';

const row = (kind: string, period: string, user = 'u1', xp = 500) => ({ kind, period, user_id: user, username: `gm_${user}`, xp_gained: xp, awarded_at: '2026-12-21T00:01:00Z' });
const read = (...rows: unknown[]) => rows.map(readGmAward).filter((a): a is GmAward => a !== null);

describe('GM awards', () => {
  it('reads only well-formed rows', () => {
    expect(readGmAward(row('week', '2026-W51'))?.xpGained).toBe(500);
    expect(readGmAward(row('week', '2026-12'))).toBeNull();
    expect(readGmAward(row('month', '2026-13'))).toBeNull();
    expect(readGmAward(row('season', '2026'))).toBeNull();
    expect(readGmAward(row('year', '2026', 'u1', 0))).toBeNull();
    expect(readGmAward({ ...row('year', '2026'), username: '' })).toBeNull();
  });

  it('names each period', () => {
    expect(gmAwardPeriod('year', '2026')).toBe('2026');
    expect(gmAwardPeriod('month', '2026-12')).toBe('December 2026');
    expect(gmAwardPeriod('week', '2026-W05')).toBe('Week 5, 2026');
  });

  it('keeps the latest winner of each award, year first', () => {
    const awards = read(row('week', '2026-W51', 'a'), row('week', '2026-W52', 'b'), row('month', '2026-11', 'c'), row('year', '2026', 'd'));
    expect(currentGmAwards(awards).map(a => [a.kind, a.userId])).toEqual([['year', 'd'], ['month', 'c'], ['week', 'b']]);
  });

  it('collects every award a GM has won', () => {
    const awards = read(row('week', '2026-W51', 'a'), row('week', '2026-W53', 'a'), row('week', '2026-W52', 'b'), row('year', '2026', 'a'));
    const shelf = gmAwardsOf(awards, 'a');
    expect(shelf.map(s => [s.kind, s.count, s.latest.period])).toEqual([['year', 1, '2026'], ['week', 2, '2026-W53']]);
    expect(gmAwardsOf(awards, null)).toEqual([]);
  });

  it('announces only winners this device has not seen', () => {
    const awards = read(row('week', '2026-W52', 'b'), row('month', '2026-11', 'c'));
    expect(unseenGmAwards(awards, new Set(['month:2026-11'])).map(a => a.period)).toEqual(['2026-W52']);
    expect(unseenGmAwards(awards, new Set(['month:2026-11', 'week:2026-W52']))).toEqual([]);
  });
});
