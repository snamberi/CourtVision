import { describe, it, expect, beforeAll } from 'vitest';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { simulateRemainingSeason, type League } from '../simulation/league';
import { perGameAverages } from '../simulation/careerStats';
import { playAutoRegularSeason } from '../simulation/autoPlay';
import { DEFAULT_AWARD_SETTINGS } from '../simulation/awards';
import { loadHistoryForTests } from './helpers/nbaHistoryFixture';
import { buildHistoricalLeague } from '../history/historicalLeague';
import type { PlayerSeason } from '../simulation/types';

/* A whole season of thirty teams lands where the NBA does (2023-24, per team game: 5.1 BLK, 7.5 STL, 13.6 TOV, 43.5 REB,
 * 47.5 FG%, 18.8 PF, 22.2 FTA at 78%, 35.1 3PA, 26.7 AST, ~101 possessions, 114 PTS): every box-score number is checked
 * on the same 1,230 games. */
const players = (l: League) => l.teams.flatMap(t => t.seasons).filter(s => (s.seasonStats?.gamesPlayed ?? 0) >= 15);
const sum = (ps: PlayerSeason[], k: 'tpm' | 'tpa' | 'ast' | 'fgm') => ps.reduce((n, s) => n + (s.seasonStats?.[k] ?? 0), 0);

type Stat = 'blk' | 'stl' | 'tov' | 'oreb' | 'dreb' | 'fgm' | 'fga' | 'pf' | 'fta' | 'ftm' | 'tpa' | 'ast' | 'points';
describe('a season of thirty teams', () => {
  let ps: PlayerSeason[], season: League, teamGames = 0;
  const per = (k: Stat) => season.teams.flatMap(t => t.seasons).reduce((n, p) => n + (p.seasonStats?.[k] ?? 0), 0) / teamGames;
  beforeAll(() => {
    season = playAutoRegularSeason(generateFullLeague(7, 30, 15, 82).league, DEFAULT_AWARD_SETTINGS, 7, true).league;
    expect(season.schedule.every(game => game.played)).toBe(true);
    ps = players(season);
    teamGames = season.schedule.length * 2;
  }, 300_000);

  it('the league makes about 36% of its threes and nobody shoots 50% on real volume', () => {
    const pct = sum(ps, 'tpm') / sum(ps, 'tpa');
    expect(pct).toBeGreaterThan(0.33); expect(pct).toBeLessThan(0.39);
    const qualified = ps.filter(s => s.seasonStats!.tpa >= 160);
    expect(qualified.length).toBeGreaterThan(30);
    const best = Math.max(...qualified.map(s => s.seasonStats!.tpm / s.seasonStats!.tpa));
    expect(best).toBeLessThan(0.5);
  });

  it('assist leaders stay near the NBA\'s 10-12 a game, with about 60% of made shots assisted', () => {
    const top = Math.max(...ps.map(s => s.seasonStats!.ast / s.seasonStats!.gamesPlayed));
    expect(top).toBeLessThan(13);
    const share = sum(ps, 'ast') / sum(ps, 'fgm');
    expect(share).toBeGreaterThan(0.55); expect(share).toBeLessThan(0.7);
  });

  it('blocks, steals and turnovers are NBA-like', () => {
    expect(per('blk')).toBeGreaterThan(3.5); expect(per('blk')).toBeLessThan(7);
    expect(per('stl')).toBeGreaterThan(5.5); expect(per('stl')).toBeLessThan(9.5);
    expect(per('tov')).toBeGreaterThan(10.5); expect(per('tov')).toBeLessThan(16.5);
    expect(per('stl') / per('tov')).toBeGreaterThan(0.42); // most turnovers are steals, as in the NBA (~55%)
  });

  it('rebounding is NBA-like, and no one hauls in 16 or more a night', () => {
    const reb = per('oreb') + per('dreb');
    expect(reb).toBeGreaterThan(39.5); expect(reb).toBeLessThan(46);
    expect(per('oreb')).toBeGreaterThan(8.5); expect(per('oreb')).toBeLessThan(12.5);
    const leader = Math.max(...ps.map(p => perGameAverages(p.seasonStats)).filter(a => a.gamesPlayed >= 50).map(a => a.rpg));
    expect(leader).toBeGreaterThan(10); expect(leader).toBeLessThan(16);
  });

  it('shooting, fouls, free throws, threes, pace and scoring are NBA-like', () => {
    const fg = per('fgm') / per('fga');
    expect(fg).toBeGreaterThan(0.44); expect(fg).toBeLessThan(0.52);
    expect(per('pf')).toBeGreaterThan(15.5); expect(per('pf')).toBeLessThan(22);
    expect(per('fta')).toBeGreaterThan(18); expect(per('fta')).toBeLessThan(27);
    expect(per('ftm') / per('fta')).toBeGreaterThan(0.72); expect(per('ftm') / per('fta')).toBeLessThan(0.84);
    expect(per('tpa')).toBeGreaterThan(30); expect(per('tpa')).toBeLessThan(40);
    const poss = per('fga') + 0.44 * per('fta') - per('oreb') + per('tov');
    expect(poss).toBeGreaterThan(96); expect(poss).toBeLessThan(107);
    expect(per('points')).toBeGreaterThan(106); expect(per('points')).toBeLessThan(122);
  });

  it('shot-blocking belongs to the players built for it', () => {
    const q = ps.filter(p => p.seasonStats!.minutes / p.seasonStats!.gamesPlayed >= 15), blk = q.map(p => p.seasonStats!.blk / p.seasonStats!.gamesPlayed);
    expect(Math.max(...blk)).toBeGreaterThan(blk.reduce((n, v) => n + v, 0) / blk.length * 4);
  });

  it('home teams win a little more than half their games', () => {
    const home = season.schedule.filter(g => g.result!.homeScore > g.result!.awayScore).length / season.schedule.length;
    expect(home).toBeGreaterThan(0.48); expect(home).toBeLessThan(0.66);
  });
});

it('about one miss in eleven goes out of bounds', () => {
  const l = simulateRemainingSeason(generateFullLeague(22, 30, 13, 8, '2026').league, 22);
  let misses = 0, outs = 0;
  for (const { result: r } of l.schedule) if (r) {
    for (const box of [r.homeBox, r.awayBox]) for (const p of Object.values(box.players)) misses += p.fga - p.fgm;
    outs += r.possessionLog.filter(e => e.events.some(ev => ev.startsWith('Out of bounds'))).length;
  }
  expect(misses).toBeGreaterThan(5_000);
  expect(outs / misses).toBeGreaterThan(0.05); expect(outs / misses).toBeLessThan(0.14);
});

describe('real players shoot threes like they really did', () => {
  it('a star who is not a shooter keeps a modest three-point rating; a great shooter stays elite', async () => {
    const h = await loadHistoryForTests();
    const all = buildHistoricalLeague(h, 2016, { realDevelopment: true, forceRosters: true, difficulty: 'normal', seed: 3 }).league.teams.flatMap(t => t.seasons);
    const three = (name: string) => all.find(p => p.playerId === name)!.attributes.offense.corner3;
    // 2016-17: LeBron (36%) and Westbrook (34%) were about average from three; DeRozan and Giannis (27%) weren't shooters.
    expect(three('LeBron James')).toBeLessThan(80);
    expect(three('Russell Westbrook')).toBeLessThan(76);
    expect(three('DeMar DeRozan')).toBeLessThan(60);
    expect(three('Giannis Antetokounmpo')).toBeLessThan(60);
    expect(three('Stephen Curry')).toBeGreaterThan(90);
  }, 120_000);
});
