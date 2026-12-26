import { describe, expect, it } from 'vitest';
import { readGmAward, type GmAward } from '../cloud/gmAwards';
import { awardRecords, gmHistory, longestStreak, margin, mostDecorated, nextPeriod, yearBooks } from '../cloud/awardHistory';

let day = 0;
const award = (kind: string, period: string, user: string, value = 5000, extra: Record<string, unknown> = {}) => readGmAward({ kind, period, place: 1, user_id: user, username: `Gm_${user}`, value,
  detail: kind === 'legacy' ? 'Jay Cole' : 'xp=5300;tr=12000;rp=40;ww=0', awarded_at: new Date(Date.UTC(2026, 11, 28) + day++ * 86_400_000).toISOString(), ...extra })!;
const list: GmAward[] = [
  award('week', '2026-W52', 'a', 9120, { runner_up: 'Gm_b', runner_up_value: 9080, field: 13 }),
  award('year', '2026', 'a', 8740, { runner_up: 'Gm_c', runner_up_value: 5000, field: 14 }),
  ...['a', 'c', 'b'].map((u, i) => award('all-gm-1', '2026', u, 8740 - i * 1000, { place: i + 1, field: 14 })),
  award('month', '2026-12', 'b', 7000), award('legacy', '2026-12', 'c', 395, { runner_up: 'Gm_a', runner_up_value: 389, field: 9 }),
  award('week', '2026-W53', 'a', 6000), award('week', '2027-W01', 'a', 6100), award('week', '2027-W02', 'b', 9900, { detail: 'xp=25000;tr=10;rp=0;ww=0' }),
];

describe('award history', () => {
  it('steps over the end of a year, and of a year with 53 weeks', () => {
    expect(nextPeriod('2026-W52')).toBe('2026-W53');
    expect(nextPeriod('2026-W53')).toBe('2027-W01');
    expect(nextPeriod('2027-W52')).toBe('2028-W01');
    expect(nextPeriod('2026-12')).toBe('2027-01');
    expect(nextPeriod('2026-09')).toBe('2026-10');
    expect(nextPeriod('2026')).toBe('2027');
  });

  it('keeps each year apart, newest first', () => {
    const books = yearBooks(list);
    expect(books.map(b => b.year)).toEqual(['2027', '2026']);
    expect(books[1].gm?.username).toBe('Gm_a');
    expect(books[1].teams.map(t => [t.kind, t.winners.map(w => w.userId)])).toEqual([['all-gm-1', ['a', 'c', 'b']]]);
    expect(books[1].months).toHaveLength(1);
    expect(books[1].months[0].legacy?.detail).toBe('Jay Cole');
    expect(books[1].weeks.map(w => w.period)).toEqual(['2026-W53', '2026-W52']);
    expect(books[0].gm).toBeNull();
    expect(yearBooks([])).toEqual([]);
  });

  it('ranks the most decorated GMs, sharing a place on the same awards', () => {
    expect(mostDecorated(list).map(d => [d.gm.userId, d.total, d.rank])).toEqual([['a', 5, 1], ['b', 3, 2], ['c', 2, 3]]);
    const level = mostDecorated([award('week', '2027-W05', 'x'), award('week', '2027-W06', 'y'), award('month', '2027-01', 'z')]);
    expect(level.map(d => [d.gm.userId, d.rank])).toEqual([['z', 1], ['x', 2], ['y', 2]]); // the bigger award breaks a tie on count
  });

  it('finds runs of wins across New Year', () => {
    expect(longestStreak(list, 'week')).toMatchObject({ length: 3, from: '2026-W52', to: '2027-W01' });
    expect(longestStreak(list, 'month')).toMatchObject({ length: 1 });
    expect(longestStreak([], 'week')).toBeNull();
    // A week without a winner ends the run.
    expect(longestStreak([award('week', '2027-W05', 'x'), award('week', '2027-W07', 'x')], 'week')?.length).toBe(1);
  });

  it('writes the record book', () => {
    const book = Object.fromEntries(awardRecords(list).map(r => [r.id, [r.value, r.award.period, r.note]]));
    expect(book.score).toEqual(['99.0', '2027-W02', undefined]);
    expect(book.close).toEqual(['0.4 points', '2026-W52', 'over @Gm_b']);
    expect(book.blowout).toEqual(['37.4 points', '2026', 'over @Gm_c']);
    expect(book['streak-week']).toEqual(['3 in a row', '2027-W01', undefined]);
    expect(book['streak-month']).toBeUndefined();
    expect(book.legacy).toEqual(['Legacy 395', '2026-12', 'Jay Cole']);
    expect(book.xp?.[0]).toBe('+25,000');
    expect(book.field?.[0]).toBe('14 GMs');
    expect(awardRecords([])).toEqual([]);
    expect(margin(list.find(a => a.kind === 'legacy')!)).toBeNull(); // Legacy isn't an award score
  });

  it("tells one GM's story, whatever the case of the name", () => {
    const h = gmHistory(list, 'gm_A')!;
    expect(h.awards.map(a => a.kind)).toEqual(['week', 'week', 'all-gm-1', 'year', 'week']);
    expect(h.years.map(y => [y.year, y.awards.length])).toEqual([['2027', 1], ['2026', 4]]);
    expect(h.counts).toEqual({ week: 3, year: 1, 'all-gm-1': 1 });
    expect(h.bestScore?.value).toBe(9120);
    expect(h.streak?.length).toBe(3);
    expect(h.rank).toBe(1);
    expect(gmHistory(list, 'nobody')).toBeNull();
  });
});
