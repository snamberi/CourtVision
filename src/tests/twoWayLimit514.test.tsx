// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { generateFullLeague, generatePlayer } from '../simulation/leagueGenerator';
import type { League } from '../simulation/league';
import { executeTrade, movePlayerToTeam, signFreeAgent, waiveToFreeAgency, type GMLeagueExtras } from '../simulation/gm';
import { executeThreeTeam } from '../simulation/threeTeamTrade';
import { enforceSticky } from '../simulation/sticky';
import { completeExpansionDraft, prepareExpansionDraft } from '../simulation/expansionDraft';
import { normalizeRosterRules } from '../simulation/coachRosters';
import { beginNewSeasonRoster } from '../simulation/seasonTransition';
import { rescaleToOverall } from '../history/realPlayers';
import { RNG } from '../simulation/engine/rng';
import { isSentDown, MAX_DOWN, prospectsOf, sendDown } from '../simulation/gLeague';
import { setCalledUp, setTwoWay, twoWayRoom, TWO_WAY_SLOTS } from '../simulation/twoWay';
import { GLeaguePage } from '../components/gleague/GLeaguePage';

afterEach(cleanup);
const made = generateFullLeague(31, 6, 14, 20, '2026'), extras = { ...(made.extras as GMLeagueExtras), freeAgencyOpen: true }, [A, B, C] = made.league.teams.map(t => t.teamId);
const kid = (id: string, team: string, i: number) => ({ ...rescaleToOverall(generatePlayer(id, '2026', team, 21, 50 + i, new RNG(i + 1)), 52), careerHistory: [] });
/** Two teams with three youngsters each, two of them on two-way deals: both teams are full. */
const start: League = [A, B].reduce((l, id) => ['One', 'Two'].reduce((x, n) => setTwoWay(x, id, `${id} ${n}`, true), l), { ...made.league, teams: made.league.teams.map(t => t.teamId === A || t.teamId === B
  ? { ...t, seasons: [...t.seasons, ...['One', 'Two', 'Three'].map((n, i) => kid(`${t.teamId} ${n}`, t.teamId, i))] } : t) });
const contract = { annualSalary: 1_500_000, yearsRemaining: 1, playerOption: false, teamOption: false };
const team = (l: League, id: string) => l.teams.find(t => t.teamId === id)!, count = (l: League, id: string) => team(l, id).seasons.filter(p => p.twoWay).length;
const most = (l: League) => Math.max(...l.teams.map(t => count(l, t.teamId)));

describe('two-way slots', () => {
  it('two per team, however he comes: a deal, a three-team deal, a signing or a sandbox move', () => {
    expect([count(start, A), count(start, B)]).toEqual([2, 2]);
    expect(setTwoWay(start, A, `${A} Three`, true)).toBe(start);
    const swap = executeTrade(start, extras, { teamAId: A, teamBId: B, playersFromA: [team(start, A).seasons[0].playerId], playersFromB: [`${B} One`] });
    expect([count(swap.league, A), count(swap.league, B)]).toEqual([2, 1]);
    // He plays for you right away, instead of sitting in a G League nobody calls him up from.
    expect(team(swap.league, A).seasons.find(p => p.playerId === `${B} One`)?.twoWay).toBeFalsy();
    const three = executeThreeTeam(start, extras, { teams: [A, B, C], moves: [{ kind: 'player', id: `${B} One`, from: B, to: A }, { kind: 'player', id: `${A} One`, from: A, to: C }, { kind: 'player', id: team(start, C).seasons[0].playerId, from: C, to: B }] });
    expect([count(three.league, A), count(three.league, B), count(three.league, C)]).toEqual([1, 1, 0]);
    expect(count(movePlayerToTeam(start, extras, `${B} One`, A).league, A)).toBe(2);
    // Waived, his slot goes to someone else, and he comes back.
    const cut = waiveToFreeAgency(start, extras, `${A} One`, A), filled = setTwoWay(cut.league, A, `${A} Three`, true), back = signFreeAgent(filled, cut.extras, `${A} One`, A, contract);
    expect(back.league.teams.some(t => t.teamId === A && t.seasons.some(p => p.playerId === `${A} One`))).toBe(true);
    expect(count(back.league, A)).toBe(TWO_WAY_SLOTS);
  });
  it('and by a following friend, an expansion draft, an expired deal and an older save', () => {
    const follow: League = { ...start, teams: start.teams.map(t => t.teamId === B ? { ...t, seasons: t.seasons.map(p => p.playerId === `${B} One` ? { ...p, stick: { withPlayerId: `${A} Three` } } : p) } : t) };
    expect(most(enforceSticky(follow, extras).league)).toBeLessThanOrEqual(2);
    const setup = prepareExpansionDraft(start, extras, 'New Team', 14, 0), kids = [`${A} One`, `${A} Two`, `${B} One`];
    const grown = completeExpansionDraft(start, extras, 'New Team', { ...setup, pool: start.teams.flatMap(t => t.seasons.map(player => ({ player, teamId: t.teamId }))) as unknown as typeof setup.pool }, kids).league;
    expect(grown.teams.at(-1)!.seasons).toHaveLength(3);
    expect(count(grown, grown.teams.at(-1)!.teamId)).toBe(0);
    const over = beginNewSeasonRoster({ ...start, coachingUserTeamId: A }, { ...extras, contracts: { ...extras.contracts, [`${A} One`]: { playerId: `${A} One`, teamId: A, ...contract } } }, 3, { minGames: 1 });
    const gone = over.extras.freeAgents.find(p => p.playerId === `${A} One`);
    if (gone) expect(gone.twoWay).toBeFalsy();
    const old: League = { ...start, teams: start.teams.map(t => t.teamId === A ? { ...t, seasons: t.seasons.map(p => p.playerId === `${A} Three` ? { ...p, twoWay: true } : p) } : t) };
    expect(count(old, A)).toBe(3);
    const opened = normalizeRosterRules(old, extras).league;
    expect(count(opened, A)).toBe(2);
    expect(team(opened, A).seasons).toHaveLength(team(old, A).seasons.length);
    expect(normalizeRosterRules(start, extras).league.teams).toBe(start.teams);
    // Until it is opened again, the page says what is really there.
    render(<GLeaguePage league={old} teamId={A} onChange={() => {}} onSelectPlayer={() => {}} />);
    expect(document.body.textContent).toContain('3 players for 2 slots');
    expect(twoWayRoom(team(old, A))).toBe(0);
  });
  it('a two-way deal takes him off the list of players sent down, and only your own players count there', () => {
    const free = setTwoWay(start, A, `${A} One`, false), down = sendDown(free, A, `${A} Three`, true), deal = setTwoWay(down, A, `${A} Three`, true);
    expect(isSentDown(down, A, `${A} Three`)).toBe(true);
    expect(isSentDown(deal, A, `${A} Three`)).toBe(false);
    expect(prospectsOf(setCalledUp(deal, A, `${A} Three`, true), team(setCalledUp(deal, A, `${A} Three`, true), A)).map(p => p.playerId)).not.toContain(`${A} Three`);
    const crowded: League = { ...down, gLeague: { ...down.gLeague!, down: [`${A} Three`, ...Array.from({ length: MAX_DOWN - 1 }, (_, i) => `Traded Away ${i}`)] } };
    expect(sendDown(crowded, A, `${A} One`, true).gLeague!.down).toEqual([`${A} Three`, `${A} One`]);
  });
});
