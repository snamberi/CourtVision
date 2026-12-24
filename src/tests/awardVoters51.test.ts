import { describe, expect, it } from 'vitest';
import type { GameResult } from '../simulation/boxscore';
import type { PlayoffSeries } from '../simulation/playoffs';
import { FINALS_VOTERS, finalsMvpVote, losingSidePenalty } from '../simulation/finalsMvp';
import { DEFAULT_DPOY_WEIGHTS, DEFAULT_MVP_WEIGHTS, OLD_DPOY_WEIGHTS, OLD_MVP_WEIGHTS } from '../simulation/awardModel';
import { panelVote, VOTER_TYPES, type VoteCandidate } from '../simulation/awardVoting';
import { computeFinalsMVP, finalsMvpTeam, normalizeAwardSettings } from '../simulation/awards';
import { ensureTalentInRotation } from '../simulation/rotationReview';
import { recordedMinutes } from '../simulation/engine/playerImpact';
import { DEFAULT_GAME_SETTINGS } from '../simulation/types';
import type { League } from '../simulation/league';
import { buildHistoricalLeague } from '../history/historicalLeague';
import { loadHistoryForTests } from './helpers/nbaHistoryFixture';

type Line = [points: number, reb: number, ast: number, fga: number, fta: number];
interface Man { name: string; champion: boolean; usual: Line; last?: Line }
/** A Finals from real averages: margins are from the champions' side, and the last game can be its own line. */
function finals(margins: number[], men: Man[]): PlayoffSeries {
  const games = margins.map((margin, i) => {
    const box = (champion: boolean) => ({ teamId: champion ? 'WIN' : 'LOSE', players: Object.fromEntries(men.filter(m => m.champion === champion).map(m => {
      const [points, dreb, ast, fga, fta] = i === margins.length - 1 && m.last ? m.last : m.usual;
      return [m.name, { playerId: m.name, minutes: 42, points, oreb: 0, dreb, ast, stl: 1, blk: .5, tov: 3, fga, fta }];
    })) });
    return { homeTeamId: 'WIN', awayTeamId: 'LOSE', homeScore: 110 + margin, awayScore: 110, homeBox: box(true), awayBox: box(false) } as unknown as GameResult;
  });
  return { winnerTeamId: 'WIN', teamAId: 'WIN', teamBId: 'LOSE', games } as unknown as PlayoffSeries;
}
const names = new Map([['WIN', 'Boston'], ['LOSE', 'Los Angeles']]);
/** The same series in front of many different panels. */
const panels = (series: PlayoffSeries) => Array.from({ length: 60 }, (_, i) => finalsMvpVote(series, `panel${i}`, names)!);
const votesFor = (name: string, votes: ReturnType<typeof panels>) => votes.reduce((n, v) => n + (v.vote.lines.find(l => l.id === name)?.firstVotes ?? 0), 0) / votes.length;

const WEST: Man[] = [
  { name: 'John Havlicek', champion: true, usual: [28.3, 11, 4.4, 25, 8], last: [26, 9, 4, 19, 8] },
  { name: 'Bill Russell', champion: true, usual: [9.1, 21.1, 5.1, 9, 4] },
  { name: 'Jerry West', champion: false, usual: [37.9, 4.7, 7.4, 28, 13], last: [42, 13, 12, 29, 18] },
];

describe('the Finals MVP vote', () => {
  it('gives 1969 to Jerry West from the losing side, and says why', () => {
    const votes = panels(finals([-2, -6, 6, 1, -13, 9, 2], WEST));
    expect(votes.every(v => v.winner.playerId === 'Jerry West' && !v.winner.champion && v.winner.teamId === 'LOSE')).toBe(true);
    const { vote, exception } = votes[0];
    expect(vote.lines.reduce((n, l) => n + l.firstVotes, 0)).toBe(FINALS_VOTERS);
    expect(vote.lines[0].firstVotes).toBeLessThanOrEqual(FINALS_VOTERS - 3); // three voters only look at champions
    expect(exception).toContain('lost Game 7 by 2');
    expect(vote.notes!.join(' ')).toContain('Jerry West exception');
  });

  it('needs the close series too: the same numbers in a five-game loss are not enough', () => {
    const votes = panels(finals([12, 9, -4, 15, 11], WEST.map(m => ({ ...m, last: undefined }))));
    expect(votes.filter(v => v.winner.playerId === 'Jerry West').length).toBeLessThan(4);
    expect(losingSidePenalty(4, -14, 20, false)).toBeGreaterThan(losingSidePenalty(6, -5, 8, false));
    expect(losingSidePenalty(6, -5, 8, false)).toBeGreaterThan(losingSidePenalty(7, 0, 2, true));
  });

  it('splits 2015 the way the real panel did: LeBron gets some votes, a Warrior wins', () => {
    const votes = panels(finals([8, -2, -5, 21, 13, 8], [
      { name: 'Stephen Curry', champion: true, usual: [26, 5.2, 6.3, 19.8, 6], last: [25, 6, 8, 20, 7] },
      { name: 'Andre Iguodala', champion: true, usual: [16.3, 5.8, 4, 13, 4], last: [25, 5, 5, 20, 5] },
      { name: 'LeBron James', champion: false, usual: [35.8, 13.3, 8.8, 32.7, 10.5], last: [32, 18, 9, 33, 11] },
    ]));
    const lebron = votesFor('LeBron James', votes); // four of eleven in real life
    expect(lebron).toBeGreaterThan(1.5);
    expect(lebron).toBeLessThan(5);
    expect(votes.filter(v => v.winner.champion).length).toBeGreaterThan(54);
  });

  it('never goes to a star who was only a little better than the best champion', () => {
    const votes = panels(finals([3, -5, 6, -2, 4, -3, 2], [
      { name: 'Champion', champion: true, usual: [27, 8, 6, 20, 7] },
      { name: 'Runner-up', champion: false, usual: [31, 9, 7, 22, 8] },
    ]));
    expect(votes.every(v => v.winner.playerId === 'Champion')).toBe(true);
  });

  it('keeps the old rule for Milestone Hunts saved on an older engine', () => {
    const series = finals([-2, -6, 6, 1, -13, 9, 2], WEST);
    const league = (ratingBalance: 'role-v4' | 'role-v5') => ({ season: '1969', teams: [{ teamId: 'WIN', name: 'Boston' }, { teamId: 'LOSE', name: 'Los Angeles' }],
      settings: { ...DEFAULT_GAME_SETTINGS, ratingBalance } }) as unknown as League;
    expect(computeFinalsMVP(series, league('role-v5'))!.playerId).toBe('Jerry West');
    expect(computeFinalsMVP(series, league('role-v4'))!.teamId).toBe('WIN');
  });

  it('credits the real 1969 award to the Lakers without giving them the title, and reads older records as before', async () => {
    const { league } = buildHistoricalLeague(await loadHistoryForTests(), 1980, { realDevelopment: false, difficulty: 'normal', seed: 5 });
    const record = league.franchiseHistory!.find(r => r.fmvpPlayerId === 'Jerry West')!;
    expect(finalsMvpTeam(record)).toBe('LAL');
    expect(record.championTeamId).toBe('BOS');
    expect(league.franchiseHistory!.filter(r => r.fmvpTeamId)).toEqual([record]);
    expect(finalsMvpTeam({ championTeamId: 'CHI' })).toBe('CHI');
  }, 60_000);
});

describe('award voters', () => {
  it('seats four kinds of voter and remembers how each one split', () => {
    expect(VOTER_TYPES.reduce((n, t) => n + t.share, 0)).toBeCloseTo(1, 6);
    const candidate = (id: string, stats: number, impact: number, team: number, story: number): VoteCandidate => ({ id, teamId: id, teamName: id, score: stats + impact + team + story, parts: { stats, impact, team, story } });
    const field = [candidate('Volume scorer', 58, 14, 8, 0), candidate('Efficient star', 50, 22, 8, 0), candidate('Best team', 50, 14, 16, 0), candidate('Breakout', 50, 14, 8, 8)];
    const vote = panelVote('test', field, { voters: 100, points: [10, 7, 5, 3, 1], noise: 1 });
    expect(vote.blocs!.reduce((n, b) => n + b.voters, 0)).toBe(100);
    const favorite = (type: string) => vote.blocs!.find(b => b.type === type)!.first[0][0];
    expect([favorite('numbers'), favorite('winning'), favorite('traditional'), favorite('story')]).toEqual(['Efficient star', 'Best team', 'Volume scorer', 'Breakout']);
  });

  it('moves leagues that never touched the old formula to the new one, and keeps every custom weight', () => {
    expect(normalizeAwardSettings({ mvpWeights: { ...OLD_MVP_WEIGHTS }, dpoyWeights: { ...OLD_DPOY_WEIGHTS } })).toMatchObject({ mvpWeights: DEFAULT_MVP_WEIGHTS, dpoyWeights: DEFAULT_DPOY_WEIGHTS });
    const custom = normalizeAwardSettings({ mvpWeights: { ...OLD_MVP_WEIGHTS, ppg: 3 }, dpoyWeights: { ...OLD_DPOY_WEIGHTS, bpg: 9 } });
    expect(custom.mvpWeights).toMatchObject({ ...OLD_MVP_WEIGHTS, ppg: 3 });
    expect(custom.dpoyWeights).toMatchObject({ ...OLD_DPOY_WEIGHTS, bpg: 9, teamDefense: 0 });
  });
});

it('a part-time player keeps his real minutes however well he rates', async () => {
  const { league } = buildHistoricalLeague(await loadHistoryForTests(), 2018, { realDevelopment: false, difficulty: 'normal', seed: 5 });
  const team = league.teams.find(t => t.seasons.some(p => p.playerId === 'Boban Marjanović'))!;
  const boban = team.seasons.find(p => p.playerId === 'Boban Marjanović')!;
  expect(recordedMinutes(boban)).toBeLessThan(20);
  const after = ensureTalentInRotation(team).seasons.find(p => p.playerId === boban.playerId)!;
  expect(after.minutes.target).toBe(boban.minutes.target);
}, 60_000);
