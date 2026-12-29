// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import type { CareerYear } from '../career/career';
import { careerMatchups, matchupTotals } from '../career/headToHead';
import type { UniverseGame } from '../career/universe';
import { CareerHeadToHead } from '../components/career/CareerHeadToHead';
import { emptyStatLine, type TeamBoxScore } from '../simulation/boxscore';
import { emptySeasonStatTotals } from '../simulation/types';

afterEach(cleanup);

function game(id: string, { home = true, stage, dnp = false, teammate = false, sits = false }: {
  home?: boolean; stage?: string; dnp?: boolean; teammate?: boolean; sits?: boolean;
} = {}): UniverseGame {
  const hero = { ...emptyStatLine('Rookie'), minutes: sits ? 0 : 34, points: home ? 30 : 20, fgm: 10, fga: 20, oreb: 1, dreb: 5, ast: 8 };
  const star = { ...emptyStatLine('Stephen Curry'), minutes: dnp ? 0 : 31, points: home ? 25 : 35, fgm: 12, fga: 20 };
  const mine = { teamId: 'BOS', points: home ? 115 : 108, players: { Rookie: hero, ...(teammate ? { 'Stephen Curry': star } : {}) } };
  const theirs: TeamBoxScore = { teamId: 'GSW', points: 112, players: teammate ? {} : { 'Stephen Curry': star } };
  return { id, round: 1, stage, home: home ? mine : theirs, away: home ? theirs : mine };
}

it('compares shared games from either court side and excludes teammates and DNPs', () => {
  const rows = careerMatchups([
    game('r1'), game('r2', { home: false }), { ...game('pi', { stage: 'Playoffs' }), series: { id: 'series1', winner: 'BOS' } },
    game('r3', { dnp: true }), game('r4', { teammate: true }), game('r5', { sits: true }),
  ], 'Rookie');
  expect(rows.map(row => row.opponentId)).toEqual(['Stephen Curry']);
  expect(matchupTotals(rows[0], 'regular')).toMatchObject({ games: 2, wins: 1, player: { pts: 50, reb: 12, ast: 16 }, opponent: { pts: 60, fgm: 24 } });
  expect(matchupTotals(rows[0], 'postseason')).toMatchObject({ games: 1, wins: 1 });
  expect(matchupTotals(rows[0], 'all')).toMatchObject({ games: 3, wins: 2, player: { pts: 80 } });
  expect(rows[0]).toMatchObject({ best: { player: 30, opponent: 25 }, series: { won: 1, lost: 0 } });
});

it('shows saved season splits after retirement and uses game archives for older Universe seasons', () => {
  const year = (season: string, headToHead?: CareerYear['headToHead']): CareerYear => ({
    season, age: 22, overall: 86, teamId: 'BOS', teamName: 'Boston', stats: emptySeasonStatTotals(), awards: [], training: [], headToHead,
  });
  render(<CareerHeadToHead playerId="Rookie" years={[year('2013'), year('2014'), year('2015', careerMatchups([game('r1')], 'Rookie'))]}
    lastSeason={{ season: '2014', games: [game('p1', { home: false, stage: 'Playoffs · Round 1' })] }} />);
  fireEvent.change(screen.getByLabelText('Find an opponent'), { target: { value: 'curry' } });
  expect(screen.getByRole('columnheader', { name: 'Stephen Curry' })).toBeTruthy();
  expect(within(screen.getByRole('row', { name: /2015-16/ })).getByText('1–0')).toBeTruthy();
  expect(within(screen.getByRole('row', { name: /2014-15/ })).getByText('0–1')).toBeTruthy();
  fireEvent.click(screen.getByText('Seasons without results'));
  expect(screen.getByText('Box scores unavailable')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Games'), { target: { value: 'postseason' } });
  expect(screen.getByText('No meetings')).toBeTruthy();
  expect(within(screen.getByRole('row', { name: /2014-15/ })).getByText('35.0')).toBeTruthy();
});
