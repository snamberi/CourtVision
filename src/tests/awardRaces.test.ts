import { afterEach, describe, expect, it, vi } from 'vitest';
import { clockTo, projectedTeams, racePeriod, raceMove, readAwardRaces, requirements, scoreOf, scoreParts, shortClock, teamOfPlace, toPass, type Race } from '../cloud/awardRaces';
import { handleAwards } from '../../server/awards';
import type { EdgeCache } from '../../server/saves';

/** Shaped like the server's answer: `n` GMs, the first with the most of everything. */
export function sample(n: number, extra: Record<string, unknown> = {}) {
  const gms = Array.from({ length: n }, (_, i) => ({ id: `u${i}`, u: `Demo_${i + 1}`, i: 'ball', c: 'gold', t: 'Scout', ...(i === 2 ? { l: 2 } : {}) }));
  const best = [1000 * n, 500 * n, 0, 0];
  const rows = gms.map((_, i) => { const xp = 1000 * (n - i), tr = 500 * (n - i); return [i, Math.round(4500 * xp / best[0] + 4500 * tr / best[1]), xp, tr, 0, 0, i === 0 ? 2 : i === 1 ? 1 : i === n - 1 ? null : i + 1]; });
  const race = (from: string, to: string) => ({ from, to, since: from < '2026-12-18' ? '2026-12-18' : from, players: n, best, rows, days: ['2026-12-25', '2026-12-26'], lines: rows.slice(0, 5).map(r => [100, r[1]]) });
  return { at: '2026-12-26T08:00:00Z', snap: '2026-12-26', gms, races: { week: race('2026-12-21', '2026-12-28'), month: race('2026-12-01', '2027-01-01'), year: race('2025-12-30', '2026-12-30') },
    legacy: { from: '2026-12-01', to: '2027-01-01', players: 2, gms: 1, rows: [[0, 395, 'Jay Cole'], [0, 380, 'Al Reed']] }, ...extra };
}
const read = (n: number) => readAwardRaces(sample(n))!;

describe('award races', () => {
  it('reads the server answer and refuses anything else', () => {
    const r = read(13);
    expect(r.races.week.rows).toHaveLength(13);
    expect(r.races.week.rows[0]).toMatchObject({ place: 1, score: 90, was: 2, gains: { xp: 13_000, trophies: 6500, ranked: 0, weeklyWins: 0 } });
    expect(r.races.week.rows[2].gm.leading).toBe(2);
    expect(r.legacy.rows.map(l => [l.place, l.player])).toEqual([[1, 'Jay Cole'], [2, 'Al Reed']]);
    expect(racePeriod(r.races.week)).toBe('2026-W52');
    expect(racePeriod(r.races.month)).toBe('2026-12');
    expect(racePeriod(r.races.year)).toBe('2026');
    for (const bad of [null, [], 'x', {}, { ...sample(2), races: {} }, { ...sample(2), at: 5 }, { ...sample(2), legacy: null }]) expect(readAwardRaces(bad)).toBeNull();
    // A row that points at nobody is left out instead of breaking the page.
    const odd = sample(2); (odd.races.week.rows as unknown[]).push([99, 100, 1, 1, 0, 0, null], ['x'], null);
    expect(readAwardRaces(odd)!.races.week.rows).toHaveLength(2);
    expect(readAwardRaces(sample(0))!.races.year.rows).toEqual([]);
  });

  it('shows places gained since the last daily mark', () => {
    const { week } = read(13).races;
    expect(week.rows.slice(0, 3).map(r => raceMove(week, r))).toEqual([1, -1, 0]);
    expect(raceMove(week, week.rows[12])).toBe('new');
    expect(raceMove({ days: [] }, week.rows[0])).toBeNull(); // the first day: nothing to compare with yet
  });

  it('splits a score into its four parts', () => {
    const best = { xp: 21_364, trophies: 23_402, ranked: 100, weeklyWins: 0 }, mine = { xp: 12_401, trophies: 23_402, ranked: 100, weeklyWins: 0 };
    const p = scoreParts(mine, best);
    expect([p.xp.toFixed(1), p.trophies, p.ranked, p.weeklyWins]).toEqual(['26.1', 45, 8, 0]);
    expect(scoreOf(mine, best).toFixed(2)).toBe('79.12'); // the live year race on 26 December
  });

  it('works out what it takes to pass the GM ahead, and checks it by scoring both again', () => {
    const { week } = read(13).races;
    let checked = 0;
    for (let i = 1; i < week.rows.length; i++) for (const part of ['xp', 'trophies'] as const) {
      const me = week.rows[i], target = week.rows[i - 1], more = toPass(week, me.gains, target, part);
      expect(more).not.toBeNull();
      const margin = (add: number) => { const mine = { ...me.gains, [part]: me.gains[part] + add }, best = { ...week.best, [part]: Math.max(week.best[part], mine[part]) }; return scoreOf(mine, best) - scoreOf(target.gains, best); };
      expect(margin(more!)).toBeGreaterThan(0);
      expect(margin(more! - 1)).toBeLessThanOrEqual(1e-9);
      checked++;
    }
    expect(checked).toBe(24);
    // Ranked points are worth 8 at most: not enough on their own to make up a big gap.
    const best = { xp: 1000, trophies: 1000, ranked: 100, weeklyWins: 0 };
    expect(toPass({ best }, { xp: 0, trophies: 0, ranked: 0, weeklyWins: 0 }, { gains: { xp: 1000, trophies: 1000, ranked: 0, weeklyWins: 0 } }, 'ranked')).toBeNull();
    expect(toPass({ best }, { xp: 900, trophies: 1000, ranked: 0, weeklyWins: 0 }, { gains: { xp: 1000, trophies: 1000, ranked: 0, weeklyWins: 0 } }, 'ranked')).toBeGreaterThan(0);
  });

  it('projects the All-GM Teams with their open spots and who is just outside', () => {
    const short = projectedTeams(read(13).races.year);
    expect(short.teams.map(t => t.slots.filter(Boolean).length)).toEqual([5, 5, 3]);
    expect(short.open).toBe(2);
    expect(short.teams[2].cut).toBeNull();
    expect(short.teams[0].cut).toBe(read(13).races.year.rows[4].score);
    const full = projectedTeams(read(17).races.year);
    expect(full.open).toBe(0);
    expect(full.bubble.map(r => r.place)).toEqual([16, 17]);
    expect([1, 5, 6, 15, 16].map(teamOfPlace)).toEqual(['First Team', 'First Team', 'Second Team', 'Third Team', null]);
  });

  it('counts down to the second, and stops at zero', () => {
    const at = Date.UTC(2026, 11, 28);
    expect(clockTo(at, Date.UTC(2026, 11, 26, 8, 14, 30))).toEqual({ days: 1, hours: 15, minutes: 45, seconds: 30, over: false });
    expect(clockTo(at, at + 5000).over).toBe(true);
    expect([shortClock(at, at - 95 * 3_600_000), shortClock(at, at - 3_660_000), shortClock(at, at - 120_000), shortClock(at, at - 1000), shortClock(at, at)]).toEqual(['3d 23h', '1h 1m', '2m', 'under a minute', 'now']);
  });

  it('says what a race still needs from you', () => {
    const { week } = read(3).races;
    const met = (me: Parameters<typeof requirements>[1]) => requirements(week, me).map(r => r.met);
    expect(met({ signedIn: false, username: null, row: null, owner: false })).toEqual([false, false, null, false]);
    expect(met({ signedIn: true, username: 'Demo_9', row: null, owner: false })).toEqual([true, true, null, false]);
    expect(met({ signedIn: true, username: 'Demo_1', row: week.rows[0], owner: false })).toEqual([true, true, true, true]);
  });
  it('keeps a race with nobody in it readable', () => {
    const empty = readAwardRaces(sample(0))!.races.week as Race;
    expect(projectedTeams(empty).open).toBe(15);
    expect(scoreOf({ xp: 1, trophies: 0, ranked: 0, weeklyWins: 0 }, empty.best)).toBe(0);
  });
});

describe('/api/awards', () => {
  const env = { url: 'https://db.test', serviceKey: 'service', publicKey: 'anon' };
  const memory = (): EdgeCache & { kept: Map<string, [string, number]> } => { const kept = new Map<string, [string, number]>(); return { kept, get: async k => kept.get(k)?.[0] ?? null, put: async (k, t, s) => { kept.set(k, [t, s]); }, drop: async () => {} }; };
  const get = (path = '') => new Request(`https://courtvision.test/api/awards${path}`);
  afterEach(() => vi.restoreAllMocks());

  it('asks the database once, then hands out the kept copy', async () => {
    const calls: string[] = [], cache = memory();
    const f = (async (url: string, init?: RequestInit) => { calls.push(`${init?.method} ${url}`); return Response.json(String(url).includes('lb_gm_awards') ? [] : sample(3)); }) as typeof fetch;
    for (let i = 0; i < 5; i++) expect(readAwardRaces(await (await handleAwards(get(), env, f, cache)).json())?.races.week.players).toBe(3);
    for (let i = 0; i < 5; i++) expect(await (await handleAwards(get('?view=history'), env, f, cache)).json()).toEqual([]);
    expect(calls).toEqual(['POST https://db.test/rest/v1/rpc/cv_award_races', 'GET https://db.test/rest/v1/lb_gm_awards?select=*&order=awarded_at.desc,kind,place']);
    expect([...cache.kept].map(([k, v]) => [k, v[1]])).toEqual([['awards/races', 300], ['awards/history', 600]]);
  });

  it('says so while the database update is missing, and does not keep asking', async () => {
    let calls = 0; const cache = memory();
    const f = (async () => { calls++; return new Response('{"code":"PGRST202","message":"Could not find the function public.cv_award_races"}', { status: 404 }); }) as typeof fetch;
    for (let i = 0; i < 3; i++) { const r = await handleAwards(get(), env, f, cache); expect(r.status).toBe(503); expect(await r.json()).toMatchObject({ setup: true }); }
    expect(calls).toBe(1);
  });

  it('keeps nothing when the database is down', async () => {
    const cache = memory();
    const f = (async () => new Response('busy', { status: 500 })) as typeof fetch;
    expect((await handleAwards(get(), env, f, cache)).status).toBe(502);
    expect(cache.kept.size).toBe(0);
    expect((await handleAwards(get(), null, f, cache)).status).toBe(503);
  });
});
