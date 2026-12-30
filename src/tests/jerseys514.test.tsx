// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { executeTrade, movePlayerToTeam } from '../simulation/gm';
import { retireJerseyNumber, unretireJerseyNumber } from '../simulation/league';
import { jerseysWorn, numberNote, numberWith, woreTheJersey } from '../simulation/jerseys';
import { assignRosterNumbers } from '../history/jerseyNumbers';
import { emptySeasonMilestones, emptySeasonStatTotals, type CareerSeasonRecord, type PlayerSeason } from '../simulation/types';
import { JerseyShelf, RetireAJersey, seasonRuns } from '../components/jerseys/JerseyShelf';
import { jerseyGrid } from '../visuals/jerseyArt';

afterEach(cleanup);
const { league, extras } = generateFullLeague(4, 6, 10, 4, '2030');
const [A, B] = league.teams;
const stats = (games: number) => ({ ...emptySeasonStatTotals(), gamesPlayed: games, minutes: games * 30 });
const year = (season: string, teamId: string, more: Partial<CareerSeasonRecord> = {}): CareerSeasonRecord => ({ season, teamId, age: 25, overall: 70, stats: stats(70), milestones: emptySeasonMilestones(), ...more });
const base = A.seasons[0];
const player = (career: CareerSeasonRecord[], more: Partial<PlayerSeason> = {}): PlayerSeason => ({ ...base, real: undefined, jerseyNumber: 7, seasonStats: undefined, seasonStints: undefined, careerHistory: career, ...more });

describe('every jersey a player wore', () => {
  it('one team and two numbers make two jerseys, and a team left and rejoined stays one', () => {
    const p = player([year('2025', A.teamId, { no: 5 }), year('2026', A.teamId), year('2027', B.teamId, { no: 7 }), year('2028', A.teamId), year('2029', A.teamId)]);
    const list = jerseysWorn(p);
    expect(list.map(j => [j.teamId, j.number, j.seasons, j.games])).toEqual([
      [A.teamId, 5, ['2025', '2026'], 140], [B.teamId, 7, ['2027'], 70], [A.teamId, 7, ['2028', '2029', p.season], 140],
    ]);
    expect(list.at(-1)!.current).toBe(true);
    expect(numberWith(p, B.teamId)).toBe(7);
  });

  it('a mid-season trade keeps both teams\' numbers', () => {
    const p = player([year('2029', B.teamId, { no: 30, stints: [{ teamId: A.teamId, no: 11, stats: stats(40) }, { teamId: B.teamId, stats: stats(20) }] })], { teamId: null });
    expect(jerseysWorn(p).map(j => [j.teamId, j.number, j.games])).toEqual([[A.teamId, 11, 40], [B.teamId, 30, 20]]);
  });

  it('a season remembers his number only when it changed', () => {
    expect(numberNote(player([]))).toEqual({ no: 7 });
    expect(numberNote(player([year('2028', A.teamId, { no: 7 }), year('2029', A.teamId)]))).toEqual({});
    expect(numberNote(player([year('2028', A.teamId, { no: 5 })]))).toEqual({ no: 7 });
  });

  it('real history uses the real numbers, and says so when one is a guess', () => {
    const kobe = player([year('2001', 'LAL', { imported: true }), year('2010', 'LAL', { imported: true })], { real: { id: 'bryanko01' } as PlayerSeason['real'], jerseyNumber: 24 });
    expect(jerseysWorn(kobe, { teamId: null, retired: true }).map(j => [j.number, j.guess])).toEqual([[8, false], [24, false]]);
    const unknown = player([year('2001', 'LAL', { imported: true })], { real: { id: 'nobody01' } as PlayerSeason['real'], jerseyNumber: 12 });
    expect(jerseysWorn(unknown, { teamId: null, retired: true })).toMatchObject([{ number: 12, guess: true }]);
  });

  it('a newcomer never takes a retired or a worn number, and whoever wears it keeps it', () => {
    const mover = B.seasons[0], wearer = { ...A.seasons[1], jerseyNumber: 23 };
    const teams = league.teams.map(t => t.teamId === A.teamId ? retireJerseyNumber({ ...t, seasons: t.seasons.map(s => s.playerId === wearer.playerId ? wearer : s) }, 23, 'Old Legend', '2029')
      : t.teamId === B.teamId ? { ...t, seasons: t.seasons.map(s => s.playerId === mover.playerId ? { ...s, jerseyNumber: 23, seasonStats: stats(12) } : s) } : t);
    const traded = executeTrade({ ...league, teams }, extras, { teamAId: A.teamId, teamBId: B.teamId, playersFromA: [A.seasons[2].playerId], playersFromB: [mover.playerId] }).league;
    const at = traded.teams.find(t => t.teamId === A.teamId)!.seasons;
    const now = at.find(s => s.playerId === mover.playerId)!;
    expect(now.jerseyNumber).not.toBe(23);
    expect(at.filter(s => s.jerseyNumber === now.jerseyNumber)).toHaveLength(1);
    expect(at.find(s => s.playerId === wearer.playerId)!.jerseyNumber).toBe(23);
    // The number he left behind is remembered, and he gets it back when he returns.
    expect(jerseysWorn(now).find(j => j.teamId === B.teamId)).toMatchObject({ number: 23 });
    const back = movePlayerToTeam(traded, extras, mover.playerId, B.teamId).league.teams.find(t => t.teamId === B.teamId)!.seasons.find(s => s.playerId === mover.playerId)!;
    expect(back.jerseyNumber).toBe(23);
  });

  it('a new season never hands out a number from the rafters, except to who wore it', () => {
    const stays = player([year('2029', A.teamId, { no: 23 })], { playerId: 'Stays', jerseyNumber: 23 }), fresh = player([], { playerId: 'Fresh', jerseyNumber: 23 });
    const out = assignRosterNumbers([stays, fresh], A.teamId, 2031, { teamId: A.teamId, retiredJerseys: [{ number: 23, playerId: 'Old Legend' }] });
    expect(out[0].jerseyNumber).toBe(23);
    expect(out[1].jerseyNumber).not.toBe(23);
  });

  it('a new season takes nobody\'s number away: whoever is there keeps his, newcomers keep what they picked', () => {
    const real = (id: string) => ({ id } as PlayerSeason['real']);
    const bench = player([year('2029', A.teamId, { no: 34 })], { playerId: 'Bench', real: real('nobody01'), jerseyNumber: 34, minutes: { mode: 'AI', target: 6 } });
    const star = player([year('2029', B.teamId, { no: 34 })], { playerId: 'Star', real: real('antetgi01'), jerseyNumber: 35, minutes: { mode: 'AI', target: 36 } });
    const guard = player([], { playerId: 'Guard', real: real('nobody02'), jerseyNumber: 8, minutes: { mode: 'AI', target: 30 } });
    expect(assignRosterNumbers([star, guard, bench], A.teamId, 2031, { teamId: A.teamId }, true).map(p => p.jerseyNumber)).toEqual([35, 8, 34]);
    // Once the number is free, he gets his real one back.
    expect(assignRosterNumbers([star, guard], A.teamId, 2032, { teamId: A.teamId }, true).map(p => p.jerseyNumber)).toEqual([34, 8]);
  });

  it('two greats can share a retired number, and one coming down leaves the other', () => {
    const both = retireJerseyNumber(retireJerseyNumber(retireJerseyNumber(A, 3, 'One', '2029'), 3, 'Two', '2030'), 3, 'Two', '2031');
    expect(both.retiredJerseys).toHaveLength(2);
    expect(unretireJerseyNumber(both, 3, 'One').retiredJerseys).toEqual([{ number: 3, playerId: 'Two', season: '2030' }]);
  });
});

describe('the jersey shelf', () => {
  const p = player([year('2027', B.teamId, { no: 5 }), year('2028', A.teamId, { no: 7 })]);
  it('a tap retires your team\'s jersey, a tap again takes it down, and other teams\' have no button', () => {
    const toggle = vi.fn();
    const view = render(<JerseyShelf jerseys={jerseysWorn(p)} league={league} playerId={p.playerId} canRetire={id => id === A.teamId} onToggle={toggle} />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`Retire ${A.name} number 7`) }));
    expect(toggle).toHaveBeenLastCalledWith(A.teamId, 7, p.playerId, true);
    const raised = { ...league, teams: league.teams.map(t => t.teamId === A.teamId ? retireJerseyNumber(t, 7, p.playerId, '2030') : t) };
    view.rerender(<JerseyShelf jerseys={jerseysWorn(p)} league={raised} playerId={p.playerId} canRetire={id => id === A.teamId} onToggle={toggle} />);
    const down = screen.getByRole('button', { name: /Take down/ });
    expect(down.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(down);
    expect(toggle).toHaveBeenLastCalledWith(A.teamId, 7, p.playerId, false);
  });

  it('finds anyone who wore the jersey, retired players too', () => {
    const legend = player([year('2020', A.teamId, { no: 44 }), year('2021', A.teamId)], { playerId: 'Lou Legend', teamId: null });
    const world = { ...league, retiredPlayers: [{ playerId: 'Lou Legend', finalTeamId: B.teamId, finalTeamName: B.name, finalSeason: '2022', finalAge: 35, finalOverall: 60, finalSeasonData: legend }] };
    expect(woreTheJersey(world, [], A.teamId).find(w => w.player.playerId === 'Lou Legend')).toMatchObject({ status: 'retired', jerseys: [{ number: 44, games: 140 }] });
    const toggle = vi.fn();
    render(<RetireAJersey people={() => woreTheJersey(world, [], A.teamId)} league={world} teamId={A.teamId} onToggle={toggle} />);
    fireEvent.click(screen.getByRole('button', { name: 'Retire a jersey' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'lou' } });
    fireEvent.click(screen.getByRole('button', { name: /Lou Legend/ }));
    fireEvent.click(screen.getByRole('button', { name: /Retire .* number 44/ }));
    expect(toggle).toHaveBeenCalledWith(A.teamId, 44, 'Lou Legend', true);
  });

  it('joins seasons into runs, and only a retired jersey has gold', () => {
    expect(seasonRuns(['2003', '2004', '2005', '2014'])).toBe('2003-04 to 2005-06, 2014-15');
    const look = { primary: '#1d428a', secondary: '#ffc72c', number: 30, letters: 'GSW' };
    const gold = (retired: boolean) => jerseyGrid({ ...look, retired }).flat().filter(c => c === '#ffd166' || c === '#ffe9a3').length;
    expect(gold(false)).toBe(0);
    expect(gold(true)).toBeGreaterThan(60);
  });
});
