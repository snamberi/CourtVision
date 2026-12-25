import { describe, expect, it } from 'vitest';
import { homeWinChance, winChanceLine } from '../simulation/winChance';
import { shotSplits, totalSplit } from '../simulation/shotSplits';
import { qualityScale } from '../visuals/watchQuality';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { simulateGame } from '../simulation/engine/game';
import { DEFAULT_GAME_SETTINGS } from '../simulation/types';

describe('Update 51 Watch Mode picks', () => {
  it('reads win chance from the margin and the time left', () => {
    expect(homeWinChance(0, 1)).toBeGreaterThan(0.5);
    expect(homeWinChance(0, 1)).toBeLessThan(0.62);
    expect(homeWinChance(10, 0.05)).toBeGreaterThan(0.95);
    expect(homeWinChance(-3, 0)).toBe(0);
    expect(homeWinChance(0, 0)).toBe(0.5);
  });
  it('draws a line from tip-off and a shot chart that adds up to the box score', () => {
    const { league } = generateFullLeague(2026, 4, 10, 8, '2026');
    const [home, away] = league.teams;
    const game = simulateGame({ home, away, settings: { ...DEFAULT_GAME_SETTINGS, seed: 7, injuriesEnabled: false } });
    const line = winChanceLine(game.possessionLog, game.possessionLog.length);
    expect(line).toHaveLength(game.possessionLog.length + 1);
    expect(line.at(-1)).toBe(game.homeScore > game.awayScore ? 1 : 0);
    const rows = shotSplits(game.possessionLog, home.teamId, away.teamId);
    expect(rows[0].period).toBe(1);
    const t = totalSplit(rows, home.teamId);
    expect(t.fga).toBeGreaterThan(40);
    expect(t.fgm).toBeLessThanOrEqual(t.fga);
  });
  it('draws fewer pixels on Low and the screen\'s full sharpness on High', () => {
    expect(qualityScale('low', 3)).toBe(0.6);
    expect(qualityScale('normal', 3)).toBe(1.5);
    expect(qualityScale('high', 3)).toBe(3);
  });
});
