// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ChampionshipCelebration } from '../components/ChampionshipCelebration';
import { FranchiseHistoryPage } from '../components/FranchiseHistoryPage';
import { VoterSplit } from '../components/VoterSplit';
import { generateFullLeague } from '../simulation/leagueGenerator';
import type { AwardVote } from '../simulation/awardVoting';

vi.mock('../fx/effects', async original => ({ ...await original<object>(), celebrate: () => {} }));
afterEach(cleanup);
const { league, extras } = generateFullLeague(77, 4, 8, 4, '2026', { priorSeasons: false });
const [champs, losers] = league.teams, star = losers.seasons[0].playerId;

it('names a Finals MVP from the losing team without putting him in the champions\' photo', () => {
  render(<ChampionshipCelebration league={league} onClose={() => {}} info={{ teamId: champs.teamId, season: '2026', fmvpId: star, fmvpOtherTeam: { id: losers.teamId, name: losers.name } }} />);
  expect(screen.getByText(/Finals MVP:/).textContent).toContain(`${star} of the ${losers.name}, in defeat`);
  expect(screen.getAllByText(star)).toHaveLength(1);
});

it('marks him in the league history, and leaves seasons saved before the vote as they were', () => {
  const season = (year: string, extra: object) => ({ season: year, championTeamId: champs.teamId, championTeamName: champs.name, mvpPlayerId: null, dpoyPlayerId: null, fmvpPlayerId: star, ...extra });
  const saved = { ...league, franchiseHistory: [season('2024', {}), season('2025', { fmvpTeamId: losers.teamId, fmvpTeamName: losers.name })] } as unknown as typeof league;
  render(<FranchiseHistoryPage league={saved} extras={extras} controlledTeamId={champs.teamId} onChange={() => {}} onSelectPlayer={() => {}} {...({} as object)} />);
  expect(screen.getAllByText(/in defeat/)).toHaveLength(1);
});

it('shows how each kind of voter split, and nothing for a ballot from an older save', () => {
  const vote = { voters: 100, pointsByPlace: [1], winners: ['A'], lines: [], blocs: [{ type: 'numbers', voters: 28, first: [['A', 20], ['B', 8]] }] } as unknown as AwardVote;
  const { container } = render(<VoterSplit vote={vote} />);
  expect(container.textContent).toContain('Numbers voters');
  expect(container.textContent).toContain('A 20 · B 8');
  cleanup();
  expect(render(<VoterSplit vote={{ ...vote, blocs: undefined }} />).container.textContent).toBe('');
});
