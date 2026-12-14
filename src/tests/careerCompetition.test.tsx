// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { CareerCompetition } from '../components/career/CareerCompetition';
import type { CareerYear } from '../career/career';
import { buildHistoricalLeague } from '../history/historicalLeague';
import { emptySeasonStatTotals } from '../simulation/types';
import { loadHistoryForTests } from './helpers/nbaHistoryFixture';

afterEach(cleanup);

it('shows real opponents and teammates from the selected historical league', async () => {
  const history = await loadHistoryForTests();
  const { league } = buildHistoricalLeague(history, 2015, { realDevelopment: true, difficulty: 'normal' });
  const matchup = league.schedule.find(game => game.homeTeamId === 'CLE' && game.awayTeamId === 'GSW')!;
  render(<CareerCompetition meta={{ playerId: 'LeBron James', years: [] }} league={{ ...league, schedule: [matchup] }} live />);
  expect(screen.getByText(/Stephen Curry · PG/)).toBeTruthy();
  expect(screen.getByText('Kyrie Irving')).toBeTruthy();
  expect(screen.getByRole('option', { name: '2016 · Current season' })).toBeTruthy();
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
