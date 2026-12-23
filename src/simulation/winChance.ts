import type { PossessionLogEntry } from './boxscore';

/*
 * Live win chance for Watch Mode (Update 51): the home team's chance to win from the score margin and the time left,
 * using the usual normal model of an NBA game (margin swings about 13 points over a full game, home court worth
 * about 2.5). It only reads possessions already shown, so it never spoils what comes next.
 */
const GAME_SD = 13, HOME_EDGE = 2.5;

function normalCdf(x: number) {
  // Abramowitz and Stegun 7.1.26
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/** Home win chance (0-1) with `margin` = home minus away and `left` = share of regulation still to play (0-1). */
export function homeWinChance(margin: number, left: number): number {
  const t = Math.max(0, Math.min(1, left));
  if (t === 0) return margin > 0 ? 1 : margin < 0 ? 0 : 0.5;
  return normalCdf((margin + HOME_EDGE * t) / (GAME_SD * Math.sqrt(t)));
}

/** The home win chance after each possession shown so far, starting before tip-off. */
export function winChanceLine(log: PossessionLogEntry[], completed: number, regulation = 4): number[] {
  const periodLength = Math.max(300, ...log.filter(e => e.quarter === 1).map(e => e.clockSeconds));
  const total = periodLength * regulation;
  const out = [homeWinChance(0, 1)];
  for (const e of log.slice(0, completed)) {
    const left = e.quarter > regulation ? Math.min(0.02, e.clockSeconds / total) : ((regulation - e.quarter) * periodLength + e.clockSeconds) / total;
    out.push(homeWinChance(e.homeScoreAfter - e.awayScoreAfter, Math.max(e.quarter > regulation ? 0.0005 : 0, left)));
  }
  return out;
}
