import { developOffseasonPlayer } from './engine/development';
import { displayOverall } from './engine/overall';
import { RNG } from './engine/rng';
import type { LeagueRulesSettings } from './leagueRules';
import type { PlayerSeason } from './types';

/*
 * What is likely to become of a player: his summers, played many times over with the same rules the league uses. He gets
 * the minutes his level earns, and now and then an injury takes half a season.
 */

export interface Outlook {
  /** His overall by age, from today: a low, a middle and a high one. */ ages: { age: number; low: number; mid: number; high: number }[];
  /** His best, nine times in ten between these. */ peak: [low: number, high: number]; /** About when. */ at: number;
}
const RUNS = 40;
const share = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
/** `him` may differ from run to run, when something about him isn't settled yet. */
export function outlookOf(start: (run: number) => PlayerSeason, rules?: LeagueRulesSettings, last = 37): Outlook {
  const p = start(0), years = Math.max(5, last - p.age), now = displayOverall(p), runs = Array.from({ length: RUNS }, (_, run) => {
    const rng = new RNG(run * 7919 + 11), line = [now];
    let him: PlayerSeason = start(run);
    for (let y = 0; y < years; y++) {
      const games = rng.next() < 0.1 ? 38 : 74, minutes = Math.max(11, Math.min(35, 12 + (line[y] - 28) * 0.65));
      him = developOffseasonPlayer({ ...him, seasonStats: { ...him.seasonStats, gamesPlayed: games, minutes: games * minutes } as PlayerSeason['seasonStats'] }, rng, rules, 1, 'balanced', 100);
      line.push(displayOverall(him));
    }
    return line;
  });
  const sorted = (list: number[]) => list.sort((a, b) => a - b), peaks = sorted(runs.map(l => Math.max(...l))), when = sorted(runs.map(l => p.age + l.indexOf(Math.max(...l))));
  return {
    ages: Array.from({ length: years + 1 }, (_, i) => { const at = sorted(runs.map(l => l[i])); return { age: p.age + i, low: share(at, 0.1), mid: share(at, 0.5), high: share(at, 0.9) }; }),
    peak: [share(peaks, 0.05), share(peaks, 0.95)], at: share(when, 0.5),
  };
}
