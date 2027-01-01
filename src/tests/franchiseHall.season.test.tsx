// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { autoPlayOneSeason } from '../simulation/autoPlay';
import { DEFAULT_AWARD_SETTINGS } from '../simulation/awards';
import { franchiseHall } from '../simulation/franchiseHall';
import { woreTheJersey } from '../simulation/jerseys';
import { retireJerseyNumber } from '../simulation/league';
import { shortSeason } from './helpers/shortSeason';
import { TeamHistoryPage } from '../components/TeamHistoryPage';
import { FranchiseTimelinePage } from '../components/FranchiseTimelinePage';

afterEach(cleanup);
const start = generateFullLeague(31, 30, 13, 20, '2026');
const after = autoPlayOneSeason(shortSeason(start.league, 10), start.extras, start.league.teams[0].teamId, DEFAULT_AWARD_SETTINGS, 5);
const champion = after.league.franchiseHistory!.at(-1)!.championTeamId!;

describe('the franchise hall', () => {
  it('ranks the greatest players and best teams from every career, with their numbers', () => {
    const s = after.league.franchiseHistory!.at(-1)!, row = s.teamSeasons!.find(t => t.teamId === champion)!;
    const hall = franchiseHall(after.league, after.extras, champion, [{ season: s.season, wins: row.wins, losses: row.losses, finish: row.playoffFinish }, { season: '2020', wins: 2, losses: 18, finish: 'Missed Playoffs' }, { season: '2027', wins: 0, losses: 0, finish: null, inProgress: true }]);
    expect(hall.best.map(b => b.season)).toEqual([s.season, '2020']);
    expect(hall.best[0].stars).toHaveLength(5);
    expect(hall.greats.length).toBeGreaterThan(4);
    for (const g of hall.greats) { expect(g.games).toBeGreaterThan(0); expect(g.number).toBeTypeOf('number'); }
    expect(new Set(hall.greats.map(g => g.player.playerId)).size).toBe(hall.greats.length);
  });

  it('is one room: banners, jerseys, trophies, the best team, and a tap retires a great', () => {
    const toggle = vi.fn(), season = vi.fn(), select = vi.fn();
    const page = (league: typeof after.league) => <TeamHistoryPage league={league} extras={after.extras} initialTeamId={champion} onSelectPlayer={select} onOpenSeason={season} canRetire={id => id === champion}
      onToggleJersey={toggle} jerseyPeople={id => woreTheJersey(league, after.extras.freeAgents, id)} />;
    const { rerender } = render(page(after.league));
    const room = screen.getByRole('region', { name: 'The hall' });
    fireEvent.click(within(room).getByRole('button', { name: /^Champions/ }));
    expect(season).toHaveBeenCalledWith(champion, after.league.franchiseHistory!.at(-1)!.season);
    expect(within(room).getByText('No retired jerseys yet')).toBeTruthy();
    const great = within(screen.getByRole('region', { name: 'Greatest players' }));
    fireEvent.click(great.getAllByRole('button', { name: /^Retire number/ })[0]);
    const [team, number, who, raise] = toggle.mock.calls[0];
    expect([team, raise]).toEqual([champion, true]);
    rerender(page({ ...after.league, teams: after.league.teams.map(t => t.teamId === champion ? retireJerseyNumber(t, number, who, '2027') : t) }));
    fireEvent.click(within(room).getByRole('button', { name: `Retired number ${number}, ${who}` }));
    expect(select).toHaveBeenCalledWith(who);
    expect(great.getByRole('button', { name: `Take down number ${number}, ${who}` })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Earned trophy room' })).toBeTruthy();
    expect(screen.getAllByRole('img', { name: /^Champions/ })).toHaveLength(1);
  });

  it('another team\'s hall is there to see, with nothing to retire, and a season opens on the timeline', () => {
    const other = after.league.teams.find(t => t.teamId !== champion)!.teamId, s = after.league.franchiseHistory!.at(-1)!.season;
    render(<TeamHistoryPage league={after.league} extras={after.extras} initialTeamId={other} onSelectPlayer={() => {}} canRetire={id => id === champion} onToggleJersey={() => {}} jerseyPeople={() => []} />);
    expect(screen.queryByRole('button', { name: /Retire/ })).toBeNull();
    expect(screen.getByText('No titles yet')).toBeTruthy();
    cleanup();
    render(<FranchiseTimelinePage league={after.league} extras={after.extras} controlledTeamId={other} open={{ teamId: champion, season: s }} onSelectPlayer={() => {}} />);
    expect(document.querySelector('.timeline-detail')!.textContent).toMatch(/Champions/);
  });
});
