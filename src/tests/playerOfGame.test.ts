import { describe, expect, it } from 'vitest';
import { playerOfGame } from '../simulation/playerOfGame';
import type { PlayerStatLine, TeamBoxScore } from '../simulation/boxscore';

const line = (playerId: string, o: Partial<PlayerStatLine>) => ({ playerId, minutes: 30, points: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0, ...o }) as PlayerStatLine;
const team = (teamId: string, points: number, ...lines: PlayerStatLine[]): TeamBoxScore => ({ teamId, points, players: Object.fromEntries(lines.map(l => [l.playerId, l])) });

describe('Player of the game', () => {
  it('picks the best Game Score and says whether it came in a win', () => {
    const pick = playerOfGame(
      team('BOS', 110, line('Jayson Tatum', { points: 34, fgm: 12, fga: 22, dreb: 9, ast: 6 }), line('Bench Guy', { points: 4, fgm: 2, fga: 3 })),
      team('NYK', 104, line('Jalen Brunson', { points: 30, fgm: 11, fga: 25, ast: 5, tov: 4 })),
    )!;
    expect(pick.playerId).toBe('Jayson Tatum');
    expect(pick.won).toBe(true);
    expect(pick.summary).toBe('34 PTS · 9 REB · 6 AST · 12-22 FG');
  });
  it('skips players who did not play', () => {
    expect(playerOfGame(team('A', 0, line('X', { minutes: 0, points: 50 })), team('B', 0))).toBeNull();
  });
});
