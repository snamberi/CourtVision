// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { derive, sanitizeBlob } from '../../server/derive';
import { handleSync } from '../../server/sync';
import { careerResume, careerShelf, type CareerMeta, type CareerYear } from '../career/career';
import { careerSummary, finishedCareer, RIVALS_KEPT } from '../career/finished';
import { topRivals, type CareerMatchup } from '../career/headToHead';
import { deleteCareer, listCareers, restoreCareers, saveCareer } from '../career/storage';
import { splitSave } from '../cloud/saveParts';
import { HallOfFame } from '../components/career/CareerMode';
import { CareerCard } from '../components/career/CareerCard';
import { careerCacheOf } from '../profile/profile';
import { emptySeasonStatTotals } from '../simulation/types';

const line = (pts: number) => ({ pts, reb: 8, ast: 6, stl: 2, blk: 1, fgm: 9, fga: 20 });
/** The records Update 51 kept: every opponent of the season, 200 and more. */
const everyone = (season: number): CareerMatchup[] => Array.from({ length: 220 }, (_, i) => ({
  opponentId: `Opponent ${(season * 7 + i) % 700}`, regular: { games: 1 + (i % 4), wins: 1, player: line(30), opponent: line((i * 13) % 40) },
  best: { player: 41, opponent: 12, score: 'BOS 115–112 GSW' },
}));
const AWARDS = [['allStar', 'All-Star'], ['mvp', 'MVP'], ['champion', 'Champion'], ['allLeague1', 'All-NBA 1st'], ['scoringChamp', 'Scoring title']];
const year = (i: number, awards = 0): CareerYear => ({
  season: String(2026 + i), age: 19 + i, teamId: 'BOS', teamName: 'Boston', overall: 80 + (i % 15), training: ['iq' as never], note: 'A long summer.',
  stats: { ...emptySeasonStatTotals(), gamesPlayed: 70 + (i % 12), points: 1800 + i * 31, oreb: 90, dreb: 400 + i, ast: 500 + i * 3, stl: 100, blk: 50, fgm: 800, fga: 1600 },
  playoffs: { ...emptySeasonStatTotals(), gamesPlayed: 12, points: 400 },
  awards: AWARDS.slice(0, awards).map(([key, label]) => ({ key, label })), headToHead: everyone(i),
  competition: { races: { mvp: [{ playerId: 'Somebody', teamName: 'Boston', points: 900 }] }, rosters: [] },
});
const career = (id: string, extra: Partial<CareerMeta> = {}, seasons = 21): CareerMeta => ({
  version: 1, id, createdAt: 5, updatedAt: 1_766_600_000_000, seed: 3, mode: 'wheel', status: 'retired', playerId: 'Zion Monroe', startSeason: '2026',
  identity: { name: 'Zion Monroe', pos: 'SF', jersey: 23, nationality: 'USA' } as CareerMeta['identity'], prime: { finishing: { layup: 99 } } as unknown as CareerMeta['prime'],
  readiness: 'raw' as unknown as CareerMeta['readiness'], progress: {} as CareerMeta['progress'], training: [], autopilot: false, notes: ['x'],
  bigMoments: [{ season: '2027', title: 'A call', choice: 'Stay', legacy: 2 }] as unknown as CareerMeta['bigMoments'],
  years: Array.from({ length: seasons }, (_, i) => year(i, i % 6)), retired: { age: 40, season: '2047', legacy: 91.4, rank: 7, hallOfFame: 'first-ballot', jerseys: ['Boston'] }, ...extra,
});
const chars = (v: unknown) => JSON.stringify(v).length;
const all = () => [career('a'), career('b', { mode: 'myplayer', draftYear: 1984, weekly: '2026-W50', retired: { age: 33, season: '2040', legacy: 44, rank: null, hallOfFame: 'no' } }, 12),
  career('c', { mode: 'sandbox' }), career('d', { mode: 'yourplayer' }), career('e', { difficulty: 'rookie' }), career('f', { setup: { age: 29, seasonYear: 2025, teamId: 'BOS', progression: 'normal' } }), career('g', { mode: 'universe' })];
const blob = (careers: unknown[]) => ({ version: 1 as const, updatedAt: 9, storage: { 'cv-week-log': '{}' }, careers });

describe('what the account keeps of a finished career', () => {
  it('is a few KB instead of more than a megabyte', () => {
    const full = career('a');
    expect(chars(full)).toBeGreaterThan(1_000_000);
    expect(chars(careerSummary(full))).toBeLessThan(5_500);
    const active = career('a', { status: 'active' });
    expect(careerSummary(active)).toBe(active);
    const summary = careerSummary(full);
    expect(careerSummary(summary)).toBe(summary);
    expect(JSON.stringify(careerSummary(JSON.parse(JSON.stringify(full))))).toBe(JSON.stringify(summary));
  });
  it('gives the same leaderboards, XP, level, Hall of Fame and achievements as the full careers', () => {
    const now = new Date('2026-12-26T00:00:00Z'), careers = all();
    expect(careerCacheOf(careers.map(careerSummary))).toEqual(careerCacheOf(careers));
    const summaries = derive(sanitizeBlob(blob(careers))!, now), full = derive({ ...blob(careers) }, now);
    expect(chars(sanitizeBlob(blob(careers))!.careers)).toBeLessThan(40_000);
    expect(summaries).toEqual(full);
    expect(full.players).toHaveLength(2);
    expect(full.profile.xp).toBeGreaterThan(500);
    for (const c of careers) {
      const { story: _, ...kept } = careerResume(careerSummary(c)), { story: _s, ...before } = careerResume(c);
      expect(kept).toEqual(before);
      expect(careerShelf(careerSummary(c))).toEqual(careerShelf(c));
    }
  });
  it('survives careers with missing parts', () => {
    for (const odd of [{ id: 'x', status: 'retired', updatedAt: 1 }, { id: 'x', status: 'retired', updatedAt: 1, years: [null, {}, { awards: [], stats: null }] }, null, 5]) expect(() => careerSummary(odd)).not.toThrow();
  });
  it('is what is stored, and has the same fingerprints as the full career', () => {
    const careers = all(), split = splitSave(blob(careers));
    expect(split.parts.careers).toEqual(careers.map(careerSummary));
    expect(split.marks).toEqual(splitSave(blob(careers.map(careerSummary))).marks);
  });
});

describe('a save with careers finished in Update 51', () => {
  const env = { url: 'https://x.supabase.co', serviceKey: 'service', publicKey: 'anon' };
  /** A database without the part columns, which gives up on a write as large as the ones that failed live. */
  const database = (data: unknown) => {
    const writes: { size: number; data: { careers: CareerMeta[] } }[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      const u = String(url), method = init?.method ?? 'GET';
      if (u.endsWith('/auth/v1/user')) return Response.json({ id: 'u1' });
      if (u.includes('/progress')) {
        if (u.includes('marks')) return Response.json({ message: 'column progress.marks does not exist', code: '42703' }, { status: 400 });
        if (method === 'GET') return Response.json(data ? [{ updated_at: '2026-12-25T18:57:39+00:00', ...(u.includes('data') ? { data } : {}) }] : []);
        if (String(init!.body).length > 5_000_000) return Response.json({ message: 'canceling statement due to statement timeout', code: '57014' }, { status: 500 });
        writes.push(JSON.parse(String(init!.body)) as (typeof writes)[number]);
        return Response.json([{ updated_at: 'x' }]);
      }
      return method === 'GET' ? Response.json([]) : new Response('', { status: 200 });
    }) as unknown as typeof fetch;
    return { f, writes };
  };
  const post = (careers: unknown[], storage = {}) => new Request('https://site/api/sync', { method: 'POST', headers: { Authorization: 'Bearer good' }, body: JSON.stringify({ version: 1, updatedAt: 1, storage, careers }) });
  const large = Array.from({ length: 5 }, (_, i) => career(`big-${i}`));

  it('goes through again, also when an older version sends full careers', async () => {
    const db = database(blob(large));
    expect(chars(large)).toBeGreaterThan(5_000_000);
    const small = career('new', {}, 1);
    const out = await handleSync(post([{ ...small, years: small.years.map(y => ({ ...y, headToHead: y.headToHead!.slice(0, 40) })) }]), env, new Date('2026-12-26T00:00:00Z'), db.f, null);
    expect(out.status).toBe(200);
    expect(db.writes).toHaveLength(1);
    expect(db.writes[0].size).toBeLessThan(30_000);
    expect(db.writes[0].data.careers.map(c => c.id)).toEqual(['big-0', 'big-1', 'big-2', 'big-3', 'big-4', 'new']);
    expect(db.writes[0].data.careers.every(c => c.summary)).toBe(true);
  });
  it('is made small by the first sync, even one with nothing new, and then left alone', async () => {
    const db = database(blob(large));
    expect((await handleSync(post([]), env, new Date('2026-12-26T00:00:00Z'), db.f, null)).status).toBe(200);
    expect(db.writes).toHaveLength(1);
    // The second one still fills in fields a relic case from before them lacks.
    const second = database(db.writes[0].data), sync = (d: ReturnType<typeof database>, at: string) => handleSync(post([]), env, new Date(at), d.f, null);
    expect((await sync(second, '2026-12-26T00:01:00Z')).status).toBe(200);
    const third = database(second.writes[0]?.data ?? db.writes[0].data);
    expect((await sync(third, '2026-12-26T00:02:00Z')).status).toBe(200);
    expect(third.writes).toHaveLength(0);
  });
});

describe('the device where it was played', () => {
  const ids = ['a', 'b', 'u'];
  beforeEach(async () => { for (const id of ids) await deleteCareer(id); });
  it('keeps the full career when its summary arrives', async () => {
    await restoreCareers({ metas: [career('a')], worlds: [] });
    await restoreCareers({ metas: [{ ...careerSummary(career('a')), updatedAt: 1_800_000_000_000 }, careerSummary(career('b'))], worlds: [] });
    const [a, b] = ['a', 'b'].map(async id => (await listCareers()).find(c => c.id === id));
    expect((await a)!.summary).toBeUndefined();
    expect((await a)!.years[3].competition).toBeTruthy();
    expect((await b)!.summary).toEqual({ peak: 94 });
    // A full copy (a backup) does replace a summary.
    await restoreCareers({ metas: [career('b')], worlds: [] });
    expect((await listCareers()).find(c => c.id === 'b')!.summary).toBeUndefined();
  });
  it('keeps the records against his biggest rivals only, and the Rivals row stays the same', async () => {
    const full = career('a'), kept = finishedCareer(full);
    const names = new Set(kept.years.flatMap(y => y.headToHead!.map(r => r.opponentId)));
    expect(names.size).toBe(RIVALS_KEPT);
    expect(topRivals(kept.years.map(y => y.headToHead))).toEqual(topRivals(full.years.map(y => y.headToHead)));
    expect(chars(kept)).toBeLessThan(120_000);
    expect(finishedCareer(kept)).toBe(kept);
    const active = career('a', { status: 'active' }), universe = career('a', { mode: 'universe' });
    expect(finishedCareer(active)).toBe(active);
    expect(finishedCareer(universe)).toBe(universe);
    await saveCareer(active);
    expect(chars((await listCareers()).find(c => c.id === 'a'))).toBeGreaterThan(1_000_000);
    await saveCareer(full);
    expect(chars((await listCareers()).find(c => c.id === 'a'))).toBeLessThan(120_000);
  });
});

describe('screens with a summary', () => {
  afterEach(cleanup);
  it('shows the Hall of Fame plaque and the card', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    const summary = careerSummary(career('a'));
    render(<><HallOfFame careers={[summary]} /><CareerCard meta={summary} overall={summary.summary!.peak} teamName="" /></>);
    expect(screen.getAllByText('Zion Monroe').length).toBeGreaterThan(1);
    expect(document.body.textContent).not.toMatch(/undefined|NaN/);
    vi.unstubAllGlobals();
  });
});
