// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { generateFullLeague, generatePlayer } from '../simulation/leagueGenerator';
import { simulateFullRound, simulateRemainingSeason, type League } from '../simulation/league';
import { calculateOverall } from '../simulation/engine/overall';
import { rescaleToOverall } from '../history/realPlayers';
import { DEFAULT_LEAGUE_RULES } from '../simulation/leagueRules';
import { RNG } from '../simulation/engine/rng';
import { beginNewSeasonRoster, finalizeNewSeasonSchedule } from '../simulation/seasonTransition';
import { catchUpGLeague, G_GAMES, gLeagueBonus, gLeagueOf, isSentDown, perGame, prospectsOf, sendDown } from '../simulation/gLeague';
import { setCalledUp } from '../simulation/twoWay';
import { GLeaguePage } from '../components/gleague/GLeaguePage';

afterEach(cleanup);
const made = generateFullLeague(31, 12, 14, 40, '2026'), me = made.league.teams[0].teamId;
/** Three prospects of different levels on your team. */
const prospect = (id: string, ovr: number, age: number, twoWay: boolean) => ({ ...rescaleToOverall(generatePlayer(id, '2026', me, age, ovr * 7, new RNG(ovr)), ovr), twoWay: twoWay || undefined, careerHistory: [] });
const men = [prospect('Good Prospect', 62, 20, true), prospect('Raw Prospect', 48, 20, true), prospect('Sent Rookie', 58, 21, false)];
const start: League = { ...made.league, rulesSettings: { ...DEFAULT_LEAGUE_RULES, allStarEnabled: false }, frontOffice: undefined, coachingUserTeamId: me, teams: made.league.teams.map(t => t.teamId === me ? { ...t, seasons: [...t.seasons, ...men] } : t) };
const team = (l: League) => l.teams.find(t => t.teamId === me)!;

/** The same season, over. */
const after = simulateRemainingSeason(catchUpGLeague(start, me), 9);

describe('your G League team', () => {
  it('plays its season alongside yours, for the players who are down, and saves little', { tags: 'long' }, () => {
    let l = sendDown(start, me, 'Sent Rookie', true);
    expect(prospectsOf(l, team(l)).map(p => p.playerId).sort()).toEqual(['Good Prospect', 'Raw Prospect', 'Sent Rookie']);
    expect(catchUpGLeague(l, me)).toBe(l);
    expect(catchUpGLeague(start, me).gLeague).toEqual({ season: '2026', teamId: me, n: 0, games: [], lines: {} });
    for (let i = 0; i < 12; i++) l = catchUpGLeague(simulateFullRound(l, 3), me);
    const box = l.schedule.filter(g => g.result && (g.homeTeamId === me || g.awayTeamId === me)).flatMap(g => Object.keys((g.homeTeamId === me ? g.result!.homeBox : g.result!.awayBox).players));
    expect(box).not.toContain('Sent Rookie');
    const some = gLeagueOf(l, me)!;
    expect(some.games.length).toBeGreaterThan(3);
    // Called up: he plays for you, and not there any more.
    l = sendDown(l, me, 'Sent Rookie', false);
    expect(isSentDown(l, me, 'Sent Rookie')).toBe(false);
    const gp = some.lines['Sent Rookie'][0];
    l = catchUpGLeague(simulateRemainingSeason(l, 4), me, true);
    const s = gLeagueOf(l, me)!;
    expect(s.lines['Sent Rookie'][0]).toBe(gp);
    expect(s.n).toBe(G_GAMES);
    expect(s.lines['Good Prospect'][0]).toBe(G_GAMES);
    const good = perGame(s.lines['Good Prospect']), raw = perGame(s.lines['Raw Prospect']);
    expect(good.min).toBeGreaterThan(24);
    expect(good.pts).toBeGreaterThan(raw.pts);
    expect(good.pts).toBeGreaterThan(12); expect(good.pts).toBeLessThan(36);
    expect(gLeagueBonus(s.lines['Good Prospect'], 20)).toBeGreaterThanOrEqual(2);
    expect(gLeagueBonus(s.lines['Raw Prospect'], 20)).toBeGreaterThanOrEqual(1);
    expect(gLeagueBonus(s.lines['Sent Rookie'], 21)).toBeLessThanOrEqual(1);
    expect(JSON.stringify(s).length).toBeLessThan(1100);
    // Next summer: they grow, the season down there is in their history, and everyone is back up.
    const next = beginNewSeasonRoster(l, made.extras, 3, { minGames: 1 }).league, ready = finalizeNewSeasonSchedule(next);
    const grown = [...ready.teams.flatMap(t => t.seasons)].find(p => p.playerId === 'Good Prospect');
    if (grown) { expect(calculateOverall(grown)).toBeGreaterThan(calculateOverall(men[0])); expect(grown.history?.some(h => h.type === 'gleague' && h.description.includes('G League games'))).toBe(true); }
    expect(isSentDown(ready, me, 'Sent Rookie')).toBe(false);
  });
  it('gives the same games again for the same squad, and none without a prospect', () => {
    const a = catchUpGLeague(after, me), b = catchUpGLeague(after, me);
    expect(a.gLeague).toEqual(b.gLeague);
    const none = { ...made.league, schedule: after.schedule };
    expect(catchUpGLeague(none, me)).toBe(none);
    expect(a.gLeague!.games).toHaveLength(G_GAMES);
    expect(gLeagueOf({ ...a, season: '2027' }, me)).toBeUndefined();
  });
  it('has a page to call up, send down and follow them', () => {
    const l = catchUpGLeague(after, me), change = vi.fn();
    render(<GLeaguePage league={l} teamId={me} onChange={change} onSelectPlayer={() => {}} />);
    expect(document.querySelectorAll('.gl-results li')).toHaveLength(10);
    fireEvent.click(screen.getAllByRole('button', { name: 'Call up' })[0]);
    expect(change).toHaveBeenCalledWith(setCalledUp(l, me, document.querySelector('.gl-man b')!.textContent!, true));
    fireEvent.click(screen.getByRole('button', { name: /^Sent Rookie/ }));
    expect((change.mock.calls[1][0] as League).gLeague!.down).toEqual(['Sent Rookie']);
  });
});
