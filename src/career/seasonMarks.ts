import type { SeasonStatTotals } from '../simulation/types';

type Year = { season: string; stats: SeasonStatTotals };

/** Points, rebounds, assists, steals and blocks per game: the line the best season is judged on. */
export const seasonImpact = (s: SeasonStatTotals) =>
  s.gamesPlayed ? (s.points + s.oreb + s.dreb + s.ast + s.stl + s.blk) / s.gamesPlayed : 0;

/** The season with the highest per-game impact, among seasons of at least 20 games (or all played seasons when none reach 20).
 *  Null until two seasons have been played, so a single season isn't called the best. */
export function bestSeason(years: readonly Year[]): string | null {
  const played = years.filter(y => y.stats.gamesPlayed > 0);
  if (played.length < 2) return null;
  const pool = played.some(y => y.stats.gamesPlayed >= 20) ? played.filter(y => y.stats.gamesPlayed >= 20) : played;
  return pool.reduce((best, y) => seasonImpact(y.stats) > seasonImpact(best.stats) ? y : best).season;
}

export type ChangeStat = 'pts' | 'reb' | 'ast';
const perGame = (s: SeasonStatTotals, stat: ChangeStat) =>
  (stat === 'pts' ? s.points : stat === 'reb' ? s.oreb + s.dreb : s.ast) / s.gamesPlayed;

/** Change in a per-game stat from the last season played before this one, rounded to a tenth. Null for the first season played. */
export function seasonChange(years: readonly Year[], index: number, stat: ChangeStat): number | null {
  const year = years[index];
  if (!year?.stats.gamesPlayed) return null;
  const before = years.slice(0, index).findLast(y => y.stats.gamesPlayed > 0);
  if (!before) return null;
  return Math.round((perGame(year.stats, stat) - perGame(before.stats, stat)) * 10) / 10;
}
