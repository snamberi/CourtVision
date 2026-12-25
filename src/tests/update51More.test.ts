import { describe, expect, it } from 'vitest';
import { cleanBuildNote, duplicateBuild, type SavedBuild } from '../career/buildLibrary';
import { sandboxBuild } from '../career/create';
import { bestSeason, seasonChange } from '../career/seasonMarks';
import { nextGmAwardTimes, recentGmAwards, type GmAward } from '../cloud/gmAwards';
import { earnedNow, seasonPace } from '../cloud/rankedPace';
import { clutchAccuracy, recordClutchResult } from '../retention/clutchRecord';
import { sortFilm } from '../simulation/filmRoom';
import type { SeasonStatTotals } from '../simulation/types';

const stats = (gamesPlayed: number, points: number, reb = 0, ast = 0) =>
  ({ gamesPlayed, points, oreb: 0, dreb: reb, ast, stl: 0, blk: 0 }) as SeasonStatTotals;

describe('Update 51 Ranked pace and points earned', () => {
  it('projects the month from the rate so far and waits a day before projecting', () => {
    expect(seasonPace(100, new Date(Date.UTC(2026, 11, 1, 12)))).toBeNull();
    expect(seasonPace(0, new Date(Date.UTC(2026, 11, 10)))).toBeNull();
    // 31 days in December; 100 points after 10 days is on pace for 310.
    expect(seasonPace(100, new Date(Date.UTC(2026, 11, 11)))?.projected).toBe(310);
  });

  it('counts only today and this week against each limit', () => {
    const now = new Date(Date.UTC(2026, 11, 18, 9));
    const rows = [
      { event: 'dl:2026-12-18', season: '2026-12', points: 27 }, { event: 'dl:2026-12-17', season: '2026-12', points: 40 },
      { event: 'wr:2026-W51', season: '2026-12', points: 75 }, { event: 'wc:2026-W50', season: '2026-12', points: 100 },
    ];
    const earned = Object.fromEntries(earnedNow(rows, now).map(row => [row.prefix, row.earned]));
    expect(earned).toEqual({ dl: 27, wr: 75, wc: 0 });
  });
});

describe('Update 51 Clutch Calls record', () => {
  it('adds each finished round once and works out call accuracy', () => {
    let record = { rounds: 0, wins: 0, calls: 0, correct: 0 };
    expect(clutchAccuracy(record)).toBeNull();
    record = recordClutchResult(record, 'a', 5, 4, true);
    expect(recordClutchResult(record, 'a', 5, 4, true)).toBe(record);
    record = recordClutchResult(record, 'b', 5, 2, false);
    expect(record).toMatchObject({ rounds: 2, wins: 1, calls: 10, correct: 6 });
    expect(clutchAccuracy(record)).toBe(60);
  });
});

describe('Update 51 Career season marks', () => {
  const years = [{ season: '2025', stats: stats(70, 1400, 300, 200) }, { season: '2026', stats: stats(10, 400, 50, 50) }, { season: '2027', stats: stats(72, 1800, 360, 216) }];
  it('picks the best season among full seasons and needs two seasons', () => {
    expect(bestSeason(years.slice(0, 1))).toBeNull();
    expect(bestSeason(years)).toBe('2027');
  });
  it('compares each season with the last one played', () => {
    expect(seasonChange(years, 0, 'pts')).toBeNull();
    expect(seasonChange(years, 1, 'pts')).toBe(20);
    expect(seasonChange(years, 2, 'ast')).toBe(-2);
  });
});

describe('Update 51 Build Library notes and Film Room sort', () => {
  it('trims notes, drops empty ones and keeps them on a duplicate', () => {
    expect(cleanBuildNote('   ')).toBeUndefined();
    expect(cleanBuildNote('x'.repeat(400))).toHaveLength(280);
    const entry: SavedBuild = { name: 'Shooter', build: sandboxBuild(), locks: [], note: 'Try more threes' };
    expect(duplicateBuild([entry], entry).note).toBe('Try more threes');
  });
  it('sorts film by saved order, season and player', () => {
    const films = [{ season: '2026', playerId: 'Zed' }, { season: '2028', playerId: 'Amy' }, { season: '2026', playerId: 'Bo' }];
    expect(sortFilm(films, 'oldest').map(f => f.playerId)).toEqual(['Bo', 'Amy', 'Zed']);
    expect(sortFilm(films, 'season').map(f => f.playerId)).toEqual(['Amy', 'Zed', 'Bo']);
    expect(sortFilm(films, 'player').map(f => f.playerId)).toEqual(['Amy', 'Bo', 'Zed']);
  });
});

describe('Update 51 GM award times and recent winners', () => {
  it('gives the next week, month and year award times', () => {
    const times = nextGmAwardTimes(new Date(Date.UTC(2026, 11, 18, 16)));
    expect(times.map(t => new Date(t.at).toISOString().slice(0, 10))).toEqual(['2026-12-21', '2026-12-30', '2027-01-01']);
    expect(nextGmAwardTimes(new Date(Date.UTC(2026, 11, 30, 1))).find(t => t.kinds.includes('year'))?.at).toBe(Date.UTC(2027, 11, 30));
  });
  it('lists the newest periods of each award', () => {
    const award = (kind: GmAward['kind'], period: string): GmAward => ({ kind, period, place: 1, userId: period, username: period, value: 5000, awardedAt: '' });
    const groups = recentGmAwards(['2026-W48', '2026-W49', '2026-W50', '2026-W51', '2026-W47'].map(p => award('week', p)), 4);
    expect(groups.map(g => g.period)).toEqual(['2026-W51', '2026-W50', '2026-W49', '2026-W48']);
  });
});

describe('Update 51 pinned and named hunts', () => {
  it('keeps every pinned hunt plus the twelve newest others', async () => {
    const { keepHistory, markHunt, pinnedFirst, carryMarks } = await import('../milestone/historyEdit');
    const hunts = Array.from({ length: 20 }, (_, i) => ({ id: `h${i}`, ...(i === 15 || i === 18 ? { pinned: true } : {}) }));
    const kept = keepHistory(hunts);
    expect(kept).toHaveLength(14);
    expect(kept.map(h => h.id)).toContain('h18');
    expect(pinnedFirst(kept)[0].id).toBe('h15');
    const named = markHunt(kept, 'h0', { label: '  Wilt   chase ' })!;
    expect(named[0]).toMatchObject({ label: 'Wilt chase' });
    expect(markHunt(named, 'h0', { label: '' })![0]).not.toHaveProperty('label');
    expect(carryMarks({ id: 'h0' }, { id: 'h0', pinned: true, label: 'x' })).toEqual({ id: 'h0', pinned: true, label: 'x' });
    const full = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, pinned: true as const }));
    expect(markHunt([...full, { id: 'new' }], 'new', { pinned: true })).toBeNull();
  });
});
