import { dice, mix } from './people';
import { school, SCHOOLS } from './schools';
import type { CollegeRun, Goal, Level } from './types';

/*
 * The athletic director. Each season has a main goal that fits the program (a famous one must win, a small one must
 * compete) and a second one. His patience moves with the results; at zero you are out, and after four seasons the
 * contract is up. Difficulty changes how much he forgives, never how your team plays.
 */
export const CONTRACT = 4;
const SLACK: Record<Level, number> = { rookie: 3, pro: 1, legend: 0 };
const ANGER: Record<Level, number> = { rookie: 15, pro: 20, legend: 26 };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Where a program should finish, by its standing: 1 to 16. */
export const expectedPlace = (run: Pick<CollegeRun, 'prestige'>, at: number) => [...run.prestige].sort((a, b) => b - a).indexOf(run.prestige[at]) + 1;
export function newGoals(run: Pick<CollegeRun, 'prestige' | 'me' | 'level' | 'seed' | 'year'>): Goal[] {
  const e = expectedPlace(run, run.me), slack = SLACK[run.level], rng = dice(run.seed, run.year, 'goals', run.me);
  const main: Goal = e <= 10 ? { kind: 'finish', n: clamp(e + slack, 2, 12), main: 1 } : { kind: 'wins', n: clamp(Math.round(21 - e * 0.72) - slack, 5, 14), main: 1 };
  const others: Goal[] = [
    { kind: 'round', n: e <= 3 ? 3 : e <= 6 ? 2 : 1 },
    { kind: 'class', n: clamp(e + slack, 3, 12) },
    { kind: 'draft', n: e <= 4 ? 3 : e <= 9 ? 2 : 1 },
  ];
  return [main, others[rng.nextInt(3)]];
}
const ORDINAL = ['', 'a tournament game', 'two tournament games', 'three tournament games', 'the tournament'];
export function goalText(g: Goal): string {
  switch (g.kind) {
    case 'finish': return `Finish in the top ${g.n}`;
    case 'wins': return `Win ${g.n} conference games`;
    case 'round': return `Win ${ORDINAL[g.n] ?? 'the tournament'}`;
    case 'class': return `Sign a top ${g.n} class`;
    case 'draft': return g.n === 1 ? 'Have a player drafted' : `Have ${g.n} players drafted`;
  }
}
export interface Result { place: number; wins: number; round: number; cls: number; picks: number }
export const metGoal = (g: Goal, r: Result): boolean => (g.kind === 'finish' ? r.place <= g.n : g.kind === 'wins' ? r.wins >= g.n : g.kind === 'round' ? r.round >= g.n : g.kind === 'class' ? r.cls <= g.n : r.picks >= g.n);

/** The director's patience after a season. */
export function patience(run: CollegeRun, r: Result): number {
  const e = expectedPlace(run, run.me);
  // Last year's good will fades a little: a new season, a new test.
  let v = 60 + (run.job.sec - 60) * 0.8;
  for (const g of run.job.goals) v += metGoal(g, r) ? (g.main ? 12 : 7) : g.main ? -ANGER[run.level] : -6;
  v += r.round === 4 ? 30 : r.round === 3 ? 12 : 0;
  v += clamp((e - r.place) * 2, -10, 12);
  return Math.round(clamp(v, 0, 100));
}
export const mood = (sec: number) => (sec >= 80 ? 'Delighted' : sec >= 60 ? 'Happy' : sec >= 40 ? 'Patient' : sec >= 20 ? 'Worried' : 'Out of patience');

/** Schools that call: bigger ones after a great season, smaller ones when you are fired. */
export function offersFrom(run: CollegeRun, r: Result, fired: boolean, sec: number): number[] {
  const mine = run.prestige[run.me], order = (list: number[]) => list.sort((a, b) => mix(run.seed, run.year, 'call', a) - mix(run.seed, run.year, 'call', b));
  if (fired) {
    const lower = SCHOOLS.map(s => s.id).filter(at => at !== run.me && run.prestige[at] < mine - 20), rest = SCHOOLS.map(s => s.id).filter(at => at !== run.me).sort((a, b) => run.prestige[a] - run.prestige[b]);
    return [...new Set([...order(lower), ...rest])].slice(0, 3).sort((a, b) => run.prestige[b] - run.prestige[a]);
  }
  const great = r.round >= 3 || expectedPlace(run, run.me) - r.place >= 4 || sec >= 90;
  if (!great || sec < 62) return [];
  return order(SCHOOLS.map(s => s.id).filter(at => run.prestige[at] >= mine + 40 && run.prestige[at] <= mine + 280)).slice(0, 2).sort((a, b) => run.prestige[b] - run.prestige[a]);
}
export const schoolName = (at: number) => school(at).short;
