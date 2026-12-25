import type { PlayerStatLine, TeamBoxScore } from './boxscore';

/** Game Score (Hollinger), the usual one-number summary of a box-score line. */
export const gameScore = (l: PlayerStatLine) => l.points + 0.4 * l.fgm - 0.7 * l.fga - 0.4 * (l.fta - l.ftm)
  + 0.7 * l.oreb + 0.3 * l.dreb + l.stl + 0.7 * l.ast + 0.7 * l.blk - 0.4 * l.pf - l.tov;

export interface PlayerOfGame { playerId: string; teamId: string; won: boolean; line: PlayerStatLine; score: number; summary: string }

/** The best line of a finished game. A tie goes to the winning side, then to more points. */
export function playerOfGame(home: TeamBoxScore, away: TeamBoxScore): PlayerOfGame | null {
  const homeWon = home.points >= away.points;
  const all = [
    ...Object.values(home.players).map(line => ({ line, teamId: home.teamId, won: homeWon })),
    ...Object.values(away.players).map(line => ({ line, teamId: away.teamId, won: !homeWon })),
  ].filter(p => p.line.minutes > 0);
  if (!all.length) return null;
  all.sort((a, b) => gameScore(b.line) - gameScore(a.line) || Number(b.won) - Number(a.won) || b.line.points - a.line.points);
  const best = all[0], l = best.line, reb = l.oreb + l.dreb;
  const parts = [`${l.points} PTS`, `${reb} REB`, `${l.ast} AST`];
  if (l.stl >= 3) parts.push(`${l.stl} STL`);
  if (l.blk >= 3) parts.push(`${l.blk} BLK`);
  parts.push(`${l.fgm}-${l.fga} FG`);
  return { playerId: l.playerId, teamId: best.teamId, won: best.won, line: l, score: Math.round(gameScore(l) * 10) / 10, summary: parts.join(' · ') };
}
