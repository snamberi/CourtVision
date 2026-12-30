// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { PlayoffsPage } from '../components/PlayoffsPage';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { simulateRemainingSeason } from '../simulation/league';
import { DEFAULT_LEAGUE_RULES } from '../simulation/leagueRules';
import { generateConferencePlayoffBracket } from '../simulation/playoffs';

// The live game keeps drawing until it is taken off the page.
afterEach(cleanup);

describe('your playoff series', () => {
  it('shows your series and plays to your next game live', () => {
    const { league: g } = generateFullLeague(55, 30, 13, 20, '2026');
    const league = simulateRemainingSeason({ ...g, rulesSettings: { ...DEFAULT_LEAGUE_RULES, allStarEnabled: false } }, 2);
    const bracket = generateConferencePlayoffBracket(league);
    const me = bracket.rounds[0][2].teamAId!;
    const onBracket = vi.fn();
    const { rerender } = render(<PlayoffsPage league={league} onChange={() => {}} bracket={bracket} onBracketChange={onBracket} controlledTeamId={me} />);
    expect(screen.getByLabelText('Your series')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Watch it live' }));
    expect(onBracket).toHaveBeenCalled();
    const next = onBracket.mock.calls.at(-1)![0];
    const mine = next.rounds[0].find((s: { teamAId: string }) => s.teamAId === me);
    expect(mine.games.length).toBe(1);
    rerender(<PlayoffsPage league={league} onChange={() => {}} bracket={next} onBracketChange={onBracket} controlledTeamId={me} />);
    expect(screen.getByText('Back to Playoffs')).toBeTruthy();
    expect(screen.getAllByText(/GAME 1/).length).toBeGreaterThan(0);
  });

  it('fills in game by game, and the last one of a tied series gets its own stage', () => {
    const { league: g } = generateFullLeague(55, 30, 13, 20, '2026');
    const league = simulateRemainingSeason({ ...g, rulesSettings: { ...DEFAULT_LEAGUE_RULES, allStarEnabled: false } }, 2);
    const bracket = generateConferencePlayoffBracket(league), me = bracket.rounds[0][2].teamAId!, them = bracket.rounds[0][2].teamBId!;
    const game = (won: boolean, seed: number) => { const r = league.schedule[0].result!; return { ...r, seed, homeTeamId: me, awayTeamId: them, homeScore: won ? 110 : 90, awayScore: 100, homeBox: { ...r.homeBox, teamId: me }, awayBox: { ...r.awayBox, teamId: them } }; };
    const series = (wins: boolean[]) => ({ ...bracket, rounds: bracket.rounds.map((round, i) => i ? round : round.map((s, j) => j !== 2 ? s : { ...s, teamAWins: wins.filter(Boolean).length, teamBWins: wins.filter(w => !w).length, games: wins.map(game) })) });
    const page = (wins: boolean[]) => <PlayoffsPage league={league} onChange={() => {}} bracket={series(wins)} onBracketChange={() => {}} controlledTeamId={me} />;
    const { rerender } = render(page([true, false, true]));
    const stage = screen.getByLabelText('Your series');
    expect(stage.textContent).toContain('You lead 2-1.');
    expect(screen.getAllByRole('button', { name: /Game \d: (won|lost)/ })).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Play Game 4' })).toBeTruthy();
    rerender(page([true, false, true, false, true, false]));
    expect(screen.getByRole('heading', { name: 'Game 7' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tip off Game 7' })).toBeTruthy();
    expect(screen.getByLabelText('Your series').textContent).toContain('Win or go home.');
  });
});
