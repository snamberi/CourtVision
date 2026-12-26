import { cloudEnabled } from './account';
import { requestCache } from './requestCache';
import { readGains, type GmAwardGains, type GmAwardKind } from './gmAwards';
import { weekKey } from '../retention/week';

/*
 * Award Races (Update 51.2): the GM of the Week, Month and Year races, the All-GM Teams as they stand and the Legacy
 * Maker race. The database works them out when asked and stores nothing (public.cv_award_races in
 * supabase/migrations/20261226180000_award_races.sql); /api/awards hands out Cloudflare's copy, at most five minutes
 * old. This file reads that answer and does the page's arithmetic.
 */

export type RaceKind = 'week' | 'month' | 'year';
export const RACE_KINDS: readonly RaceKind[] = ['week', 'month', 'year'];
export interface RaceGm { id: string; username: string; icon?: string; color?: string; title?: string; avatar?: string; /** This week's boards they lead now. */ leading: number }
export interface RaceRow { place: number; gm: RaceGm; /** 0-100, two decimals. */ score: number; gains: GmAwardGains; /** Place at the last daily mark; null when they weren't in the race yet. */ was: number | null }
export interface Race {
  kind: RaceKind;
  /** UTC days: when the race started, when it is decided, and the first day anything counts from. */
  from: string; to: string; since: string;
  players: number;
  /** The best of each part in the race: what a full 45, 45, 8 and 2 points take. */
  best: GmAwardGains;
  rows: RaceRow[];
  /** The top five's score at each daily mark of the last week. */
  days: string[]; lines: number[][];
}
export interface LegacyRow { place: number; gm: RaceGm; legacy: number; player: string }
export interface LegacyRace { from: string; to: string; careers: number; gms: number; rows: LegacyRow[] }
export interface AwardRaces { /** When it was worked out. */ at: string; /** Day of the last daily mark (00:00 UTC). */ snap: string | null; races: Record<RaceKind, Race>; legacy: LegacyRace }

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
const NO_GAINS: GmAwardGains = { xp: 0, trophies: 0, ranked: 0, weeklyWins: 0 };

/** The server's answer, or null when it doesn't look right. */
export function readAwardRaces(value: unknown): AwardRaces | null {
  if (!isObject(value) || typeof value.at !== 'string' || !isObject(value.races) || !isObject(value.legacy)) return null;
  const gms = list(value.gms).map((g): RaceGm | null => (isObject(g) && typeof g.id === 'string' && typeof g.u === 'string' && g.u
    ? { id: g.id, username: g.u, icon: text(g.i), color: text(g.c), title: text(g.t), avatar: text(g.a), leading: count(g.l) } : null));
  const races = {} as Record<RaceKind, Race>;
  for (const kind of RACE_KINDS) {
    const r = value.races[kind];
    if (!isObject(r) || typeof r.from !== 'string' || !DAY.test(r.from) || typeof r.to !== 'string' || !DAY.test(r.to)) return null;
    const best = list(r.best).map(count);
    const rows = list(r.rows).flatMap((v): RaceRow[] => {
      const x = list(v), gm = gms[x[0] as number], score = Number(x[1]);
      return gm && score > 0 && score <= 10_000 ? [{ place: 0, gm, score: score / 100, gains: { xp: count(x[2]), trophies: count(x[3]), ranked: count(x[4]), weeklyWins: count(x[5]) }, was: count(x[6]) || null }] : [];
    }).map((row, i) => ({ ...row, place: i + 1 }));
    const days = list(r.days).filter((d): d is string => typeof d === 'string' && DAY.test(d)).sort();
    races[kind] = {
      kind, from: r.from, to: r.to, since: typeof r.since === 'string' && DAY.test(r.since) ? r.since : r.from,
      players: Math.max(count(r.players), rows.length), rows, days,
      best: { xp: best[0] ?? 0, trophies: best[1] ?? 0, ranked: best[2] ?? 0, weeklyWins: best[3] ?? 0 },
      lines: list(r.lines).map(l => list(l).map(n => count(n) / 100)).filter(l => l.length === days.length),
    };
  }
  const l = value.legacy;
  if (typeof l.from !== 'string' || typeof l.to !== 'string') return null;
  return {
    at: value.at, snap: typeof value.snap === 'string' && DAY.test(value.snap) ? value.snap : null, races,
    legacy: { from: l.from, to: l.to, careers: count(l.players), gms: count(l.gms),
      rows: list(l.rows).flatMap((v): LegacyRow[] => { const x = list(v), gm = gms[x[0] as number]; return gm && count(x[1]) ? [{ place: 0, gm, legacy: count(x[1]), player: text(x[2])?.slice(0, 60) ?? 'A career player' }] : []; }).map((row, i) => ({ ...row, place: i + 1 })) },
  };
}

export const dayTime = (day: string) => Date.parse(`${day}T00:00:00Z`);
/** The award's own name for the race's period: "2026-W52", "2026-12" or "2026" (the year a race is given in). */
export const racePeriod = (race: Pick<Race, 'kind' | 'from' | 'to'>) => (race.kind === 'week' ? weekKey(new Date(dayTime(race.from))) : race.kind === 'month' ? race.from.slice(0, 7) : race.to.slice(0, 4));

export const PART_POINTS: Record<keyof GmAwardGains, number> = { xp: 45, trophies: 45, ranked: 8, weeklyWins: 2 };
export const PARTS: readonly (keyof GmAwardGains)[] = ['xp', 'trophies', 'ranked', 'weeklyWins'];
export const PART_NAME: Record<keyof GmAwardGains, string> = { xp: 'XP', trophies: 'Trophies', ranked: 'Ranked points', weeklyWins: 'Weekly board wins' };
/** The points each part of a score is worth: the race's best gets all of them, half as much gets half. */
export function scoreParts(gains: GmAwardGains, best: GmAwardGains): Record<keyof GmAwardGains, number> {
  const part = (k: keyof GmAwardGains) => (best[k] ? PART_POINTS[k] * Math.min(1, gains[k] / best[k]) : 0);
  return { xp: part('xp'), trophies: part('trophies'), ranked: part('ranked'), weeklyWins: part('weeklyWins') };
}
export const scoreOf = (gains: GmAwardGains, best: GmAwardGains) => PARTS.reduce((sum, k) => sum + scoreParts(gains, best)[k], 0);

/** Places gained since the last daily mark, 'new' for someone who wasn't in the race then, null before the first mark. */
export function raceMove(race: Pick<Race, 'days'>, row: RaceRow): number | 'new' | null {
  if (!race.days.length) return null;
  return row.was == null ? 'new' : row.was - row.place;
}

const MOST = 50_000_000;
/** How much more of one thing it would take to pass a GM if nobody else moved; null when that alone can't do it. Going
 *  past the race's best lifts the bar for everyone, so the other GM's score is worked out again each time. */
export function toPass(race: Pick<Race, 'best'>, mine: GmAwardGains, target: Pick<RaceRow, 'gains'>, part: 'xp' | 'trophies' | 'ranked'): number | null {
  const passes = (more: number) => {
    const next = { ...mine, [part]: mine[part] + more }, best = { ...race.best, [part]: Math.max(race.best[part], next[part]) };
    return scoreOf(next, best) > scoreOf(target.gains, best) + 1e-9;
  };
  if (passes(0)) return 0;
  let high = 1;
  while (!passes(high)) { high *= 2; if (high > MOST) return null; }
  let low = Math.floor(high / 2);
  while (high - low > 1) { const mid = Math.floor((low + high) / 2); if (passes(mid)) high = mid; else low = mid; }
  return high;
}

export interface ProjectedTeam { kind: Extract<GmAwardKind, `all-gm-${number}`>; name: string; slots: (RaceRow | null)[]; /** The lowest score on a full team. */ cut: number | null }
/** The All-GM Teams if the year ended now: places 1-5, 6-10 and 11-15 of the year's race. */
export function projectedTeams(year: Race): { teams: ProjectedTeam[]; open: number; bubble: RaceRow[] } {
  const teams = (['First', 'Second', 'Third'] as const).map((name, t): ProjectedTeam => {
    const slots = Array.from({ length: 5 }, (_, i) => year.rows[t * 5 + i] ?? null);
    return { kind: `all-gm-${t + 1}` as ProjectedTeam['kind'], name: `${name} Team`, slots, cut: slots[4]?.score ?? null };
  });
  return { teams, open: Math.max(0, 15 - year.rows.length), bubble: year.rows.slice(15, 18) };
}
export const teamOfPlace = (place: number) => (place <= 5 ? 'First Team' : place <= 10 ? 'Second Team' : place <= 15 ? 'Third Team' : null);

export interface Clock { days: number; hours: number; minutes: number; seconds: number; over: boolean }
export function clockTo(at: number, now: number): Clock {
  const left = Math.max(0, Math.ceil((at - now) / 1000));
  return { days: Math.floor(left / 86_400), hours: Math.floor(left / 3600) % 24, minutes: Math.floor(left / 60) % 60, seconds: left % 60, over: left === 0 };
}
/** "1d 19h", "19h 4m", "4m" */
export function shortClock(at: number, now: number): string {
  const c = clockTo(at, now);
  return c.over ? 'now' : c.days ? `${c.days}d ${c.hours}h` : c.hours ? `${c.hours}h ${c.minutes}m` : c.minutes ? `${c.minutes}m` : 'under a minute';
}

/** What a race asks of a GM, and which of those you meet. `null`: can't be told from here. */
export interface Requirement { id: string; label: string; how: string; met: boolean | null }
export function requirements(race: Race, me: { signedIn: boolean; username: string | null; row: RaceRow | null; owner: boolean }): Requirement[] {
  return [
    { id: 'account', label: 'A free account', how: 'Sign in, so your progress reaches the server.', met: me.signedIn },
    { id: 'name', label: 'A GM name', how: 'Pick one on your profile. It is what everyone sees here.', met: me.signedIn ? !!me.username : false },
    { id: 'mark', label: 'One daily check behind you', how: 'Everything you gain counts from the first check at 00:00 UTC after you join.', met: me.row ? true : null },
    { id: 'gain', label: `Something gained this ${race.kind}`, how: 'XP, trophies, Ranked points or a weekly board win. Any amount puts you in the race.', met: me.signedIn ? !!me.row : false },
  ];
}

export class RacesUnavailable extends Error { constructor(readonly setup: boolean) { super(setup ? 'Award Races are not set up on this site yet.' : 'The races are not available right now.'); } }
const cache = requestCache<AwardRaces>(60_000, 1);
/** `refresh`: pass a new value to ask again before the minute is up. */
export function loadAwardRaces(refresh?: string): Promise<AwardRaces> {
  if (!cloudEnabled) return Promise.reject(new RacesUnavailable(true));
  return cache.get('all', async () => {
    const res = await fetch('/api/awards', refresh ? { cache: 'no-cache' } : undefined);
    const body = await res.json().catch(() => null) as unknown;
    const races = res.ok ? readAwardRaces(body) : null;
    if (!races) throw new RacesUnavailable(res.status === 404 || (isObject(body) && body.setup === true));
    return races;
  }, refresh);
}
export { readGains, NO_GAINS };
