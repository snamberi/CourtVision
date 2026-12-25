import { describe, expect, it } from 'vitest';
import { currentGmAwards, gmAwardFeat, gmAwardPeriod, gmAwardsOf, readGmAward, unseenGmAwards, type GmAward } from '../cloud/gmAwards';

const row = (kind: string, period: string, user = 'u1', value = 500, place = 1, detail?: string) => ({ kind, period, place, user_id: user, username: `gm_${user}`, value, detail, awarded_at: '2026-12-21T00:01:00Z' });
const read = (...rows: unknown[]) => rows.map(readGmAward).filter((a): a is GmAward => a !== null);

describe('GM awards', () => {
  it('reads only well-formed rows', () => {
    expect(readGmAward(row('week', '2026-W51'))?.value).toBe(500);
    expect(readGmAward(row('legacy', '2026-12', 'u1', 142, 1, 'Jay Cole'))?.detail).toBe('Jay Cole');
    expect(readGmAward(row('all-gm-2', '2026', 'u1', 900, 5))?.place).toBe(5);
    expect(readGmAward(row('week', '2026-12'))).toBeNull();
    expect(readGmAward(row('legacy', '2026'))).toBeNull();
    expect(readGmAward(row('month', '2026-13'))).toBeNull();
    expect(readGmAward(row('season', '2026'))).toBeNull();
    expect(readGmAward(row('year', '2026', 'u1', 0))).toBeNull();
    expect(readGmAward(row('year', '2026', 'u1', 10, 2))).toBeNull();
    expect(readGmAward(row('all-gm-1', '2026', 'u1', 10, 6))).toBeNull();
    expect(readGmAward({ ...row('year', '2026'), username: '' })).toBeNull();
  });

  it('names each period and feat', () => {
    expect(gmAwardPeriod('year', '2026')).toBe('2026');
    expect(gmAwardPeriod('month', '2026-12')).toBe('December 2026');
    expect(gmAwardPeriod('legacy', '2026-12')).toBe('December 2026');
    expect(gmAwardPeriod('week', '2026-W05')).toBe('Week 5, 2026');
    const [legacy, year, week] = read(row('legacy', '2026-12', 'a', 142, 1, 'Jay Cole'), row('year', '2026', 'b', 8740, 1, 'xp=5300;tr=12000;rp=40;ww=1'), row('week', '2026-W51', 'c', 4500, 1, 'xp=0;tr=900;rp=0;ww=2'));
    expect(gmAwardFeat(legacy)).toBe('Legacy 142 with Jay Cole');
    expect(gmAwardFeat(year)).toBe('Score 87.4 · +5,300 XP · +12,000 trophies · +40 Ranked · 1 weekly win');
    expect(gmAwardFeat(week)).toBe('Score 45.0 · +900 trophies · 2 weekly wins');
    expect(readGmAward(row('year', '2026', 'b', 10_001))).toBeNull();
    expect(readGmAward(row('year', '2026', 'b', 100, 1, 'xp=1;tr=x'))?.gains).toBeUndefined();
  });

  it('keeps the latest winners of each award, teams in place order', () => {
    const awards = read(row('week', '2026-W51', 'a'), row('week', '2026-W52', 'b'), row('month', '2026-11', 'c'), row('year', '2026', 'd'),
      row('all-gm-1', '2026', 'e', 800, 2), row('all-gm-1', '2026', 'd', 900, 1), row('legacy', '2026-11', 'f', 120));
    expect(currentGmAwards(awards).map(g => [g.kind, g.winners.map(a => a.userId)])).toEqual([
      ['year', ['d']], ['all-gm-1', ['d', 'e']], ['month', ['c']], ['legacy', ['f']], ['week', ['b']],
    ]);
  });

  it('collects every award a GM has won', () => {
    const awards = read(row('week', '2026-W51', 'a'), row('week', '2026-W53', 'a'), row('week', '2026-W52', 'b'), row('year', '2026', 'a'), row('all-gm-1', '2026', 'a'));
    const shelf = gmAwardsOf(awards, 'a');
    expect(shelf.map(s => [s.kind, s.count, s.latest.period])).toEqual([['year', 1, '2026'], ['all-gm-1', 1, '2026'], ['week', 2, '2026-W53']]);
    expect(gmAwardsOf(awards, null)).toEqual([]);
  });

  it('announces only winners this device has not seen', () => {
    const awards = read(row('week', '2026-W52', 'b'), row('month', '2026-11', 'c'));
    expect(unseenGmAwards(awards, new Set(['month:2026-11'])).map(g => g.period)).toEqual(['2026-W52']);
    expect(unseenGmAwards(awards, new Set(['month:2026-11', 'week:2026-W52']))).toEqual([]);
  });
});
