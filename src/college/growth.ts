import { RNG } from '../simulation/engine/rng';
import { dice, newSeed, roll } from './people';
import type { ClassYear, CollegePlayer, CollegeRun } from './types';

/*
 * How good players are and how they grow. A recruit's stars say about how good he is and can be; the truth is a little
 * off, and now and then far off. Everyone closes part of the gap to his potential each year, faster with minutes and
 * in a program that develops players, so the league stays at the same level however long you coach.
 */

/** By stars (index 1 to 5): overall on arrival and potential, in the game's stored units. */
const ARRIVES = [0, 37.5, 42, 46.5, 52, 58], CEILING = [0, 53, 60, 67.5, 76.5, 85.5];
/** Recruits per star, best first: four to six five-stars in 60. */
export function starsOf(year: string | number): number[] {
  const rng = dice(year, 'stars'), five = 4 + rng.nextInt(3), four = 11 + rng.nextInt(3), three = 21 + rng.nextInt(4), two = 13 + rng.nextInt(2);
  return Array.from({ length: 60 }, (_, i) => (i < five ? 5 : i < five + four ? 4 : i < five + four + three ? 3 : i < five + four + three + two ? 2 : 1));
}
const bell = (rng: RNG) => rng.next() + rng.next() + rng.next() - 1.5;
/** What a recruit really is. */
export function truth(seed: number, stars: number): { o: number; p: number } {
  const rng = dice(seed, 'truth'), odd = rng.next(), swing = odd > 0.95 ? 9 : odd < 0.05 ? -9 : 0;
  const p = Math.round(Math.max(44, Math.min(94, CEILING[stars] + bell(rng) * 9 + swing * (stars === 5 && swing > 0 ? 0.4 : 1))));
  return { o: Math.round(Math.min(p - 3, Math.max(31, ARRIVES[stars] + bell(rng) * 6 + swing * 0.3)) * 10), p };
}

/** One summer. `share`: of the minutes he could have played; `teach`: how well his program develops players, 0 to 100. */
export function summer(p: CollegePlayer, share: number, teach: number, luck: number): number {
  const gap = Math.max(0, p.p - p.o / 10);
  return p.o + Math.round(gap * (0.135 + 0.0015 * teach) * (0.62 + 0.76 * Math.min(1, share)) * (0.45 + 1.1 * luck) * 10);
}
/** One week of a season: a little of the same. */
export const week = (p: CollegePlayer, extra = 1): number => p.o + Math.round(Math.max(0, p.p * 10 - p.o) * 0.005 * extra + 0.2);
export const shareOf = (p: CollegePlayer) => (p.l?.[0] ? Math.min(1, p.l[2] / 34 / 30) : 0);

/** A roster as an ordinary summer finds it: what each program would have after years of its usual recruiting. */
export function firstRoster(run: Pick<CollegeRun, 'seed'>, at: number, prestige: number, taken: Set<string>): CollegePlayer[] {
  const rng = dice(run.seed, 'first', at), out: CollegePlayer[] = [];
  const odds = [0, Math.max(0, 1.5 - prestige / 40), Math.max(0.1, 2.9 - prestige / 38), 2.5 - Math.abs(prestige - 58) / 60, Math.max(0.05, (prestige - 42) / 42), Math.max(0, (prestige - 68) / 60)];
  const years: ClassYear[] = [1, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4];
  for (const y of years) {
    let stars = rng.weightedPick(odds);
    // The best rarely stay past two years.
    if (stars === 5 && y > 2) stars = 4;
    const seed = newSeed(rng, taken), t = truth(seed, stars), p: CollegePlayer = { s: seed, o: t.o, p: t.p, y };
    for (let n = 1; n < y; n++) { p.o = summer(p, 0.05 * stars, 15 + prestige * 0.3, roll(seed, 'before', n)); p.o = Math.round(p.o + Math.max(0, p.p * 10 - p.o) * 0.04); }
    out.push(p);
  }
  return out;
}
/** A walk-on: nobody recruited him, and he fills the bench. */
export function walkOn(rng: RNG, taken: Set<string>): CollegePlayer {
  const seed = newSeed(rng, taken);
  return { s: seed, o: 330 + rng.nextInt(50), p: 42 + rng.nextInt(12), y: 1 };
}
