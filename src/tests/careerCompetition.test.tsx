// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { CareerCompetition } from '../components/career/CareerCompetition';
import { CareerRecords } from '../components/career/CareerRecords';
import type { CareerYear } from '../career/career';
import { buildHistoricalLeague } from '../history/historicalLeague';
import { emptySeasonMilestones, emptySeasonStatTotals } from '../simulation/types';
import { loadHistoryForTests } from './helpers/nbaHistoryFixture';

afterEach(cleanup);

it('shows real opponents and teammates from the selected historical league', { tags: 'long' }, async () => {
  const history = await loadHistoryForTests();
  const { league } = buildHistoricalLeague(history, 2015, { realDevelopment: true, difficulty: 'normal' });
  const matchup = league.schedule.find(game => game.homeTeamId === 'CLE' && game.awayTeamId === 'GSW')!;
  render(<CareerCompetition meta={{ playerId: 'LeBron James', years: [] }} league={{ ...league, schedule: [matchup] }} live />);
  expect(screen.getByText('Stephen Curry')).toBeTruthy();
  expect(screen.getByText('Kyrie Irving')).toBeTruthy();
  expect(screen.getByRole('option', { name: '2015-16 · Current season' })).toBeTruthy();
});

it('shows saved career highs and defensive ranks without a live league', async () => {
  const history = await loadHistoryForTests();
  const year: CareerYear = {
    season: '2015', age: 24, overall: 88, teamId: 'BOS', teamName: 'Boston', awards: [], training: [],
    stats: { ...emptySeasonStatTotals(), gamesPlayed: 82, stl: 120, blk: 140 },
    highs: { ...emptySeasonMilestones(), gameHighSteals: 11, gameHighBlocks: 13 },
  };
  render(<CareerRecords history={history} years={[year]} retired />);
  const highs = within(screen.getByRole('region', { name: 'Career highs' }));
  expect(highs.getByText('11')).toBeTruthy();
  expect(highs.getByText('13')).toBeTruthy();
  const ranks = within(screen.getByRole('region', { name: 'All-time NBA ranks' }));
  expect(ranks.getByText('120 total')).toBeTruthy();
  expect(ranks.getByText('140 total')).toBeTruthy();
  expect(ranks.getAllByText(/^#[\d,]+$/)).toHaveLength(2);
});

it('browses award results and rosters after the league is dropped at retirement', () => {
  const year = (season: string, teammate: string, mvp: string): CareerYear => ({
    season, age: 24, overall: 88, teamId: 'BOS', teamName: 'Boston', stats: emptySeasonStatTotals(), awards: [], training: [],
    competition: {
      races: { mvp: [{ playerId: mvp, teamName: 'Boston', points: 480 }], dpoy: [{ playerId: teammate, teamName: 'Boston' }] },
      rosters: [{ teamId: 'BOS', teamName: 'Boston', players: [{ playerId: teammate, position: 'C', overall: 85, gp: 82, min: 31, pts: 15, reb: 12, ast: 3 }] }],
    },
  });
  render(<CareerCompetition meta={{ playerId: 'Career Player', years: [year('1995', 'First Teammate', 'Career Player'), year('1996', 'Second Teammate', 'Second MVP')] }} />);
  expect(screen.getByText('Second MVP')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Season'), { target: { value: '1995' } });
  expect(screen.getByText('Career Player (you)')).toBeTruthy();
  expect(screen.getByText('First Teammate')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Award'), { target: { value: 'dpoy' } });
  expect(screen.getAllByText('First Teammate')).toHaveLength(2);
});
