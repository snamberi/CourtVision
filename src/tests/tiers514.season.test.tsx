// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { generateFullLeague } from '../simulation/leagueGenerator';
import type { GMLeagueExtras } from '../simulation/gm';
import { draftOrderFromStandings } from '../simulation/gm';
import { computeStandings, simulateRemainingSeason, type League } from '../simulation/league';
import { DEFAULT_LEAGUE_RULES } from '../simulation/leagueRules';
import { advanceToNextSeason } from '../simulation/seasonTransition';
import { autoGeneratePlayoffBracket } from '../simulation/playoffs';
import { divisionTables, headed, maxTiers, movers, startTiers, tableFor, tierOf } from '../simulation/tiers';
import { ensureFrontOffice, generateGoals, goalProgress } from '../simulation/frontOffice';
import { computeTeamFinances } from '../simulation/finances';
import { generateNewsFeed } from '../simulation/news';
import { clinched } from '../simulation/gameNights';
import { DivisionTables } from '../components/DivisionTables';
import { StandingsPage } from '../components/StandingsPage';
import { SeasonOptions } from '../components/LeagueOptions';

afterEach(cleanup);
const made = generateFullLeague(61, 20, 12, 20, '2026', { priorSeasons: false }), extras = made.extras as GMLeagueExtras;
const rules = (divisions?: number) => ({ ...DEFAULT_LEAGUE_RULES, allStarEnabled: false, divisions });
const start: League = { ...made.league, rulesSettings: rules(2) };
/** Two divisions, and the same season over. */
const tiered = startTiers(start), over = simulateRemainingSeason(tiered);
const names = (l: League, n: number) => l.teams.filter(t => tierOf(t) === n).map(t => t.teamId).sort();

it('is off unless you choose it', { tags: 'long' }, () => {
  const plain = { ...made.league, rulesSettings: rules() };
  expect(startTiers(plain)).toBe(plain); expect(advanceToNextSeason(simulateRemainingSeason(plain), extras, 5).league.tiers).toBeUndefined();
  expect(maxTiers({ ...plain, teams: plain.teams.slice(0, 10) })).toBe(1); expect(maxTiers({ ...plain, online: {} as never })).toBe(1);
});

it('gives every division its own table and schedule, and the title to the First', { tags: 'long' }, () => {
  const l = tiered;
  expect([names(l, 1).length, names(l, 2).length]).toEqual([10, 10]); expect(l.teams.every(t => !t.conferenceId)).toBe(true);
  const of = new Map(l.teams.map(t => [t.teamId, tierOf(t)]));
  expect(l.schedule.every(g => of.get(g.homeTeamId) === of.get(g.awayTeamId))).toBe(true);
  for (const t of l.teams) expect(l.schedule.filter(g => g.homeTeamId === t.teamId || g.awayTeamId === t.teamId)).toHaveLength(20);
  expect(new Set(l.schedule.map(g => g.id)).size).toBe(l.schedule.length);
  const done = over, top = divisionTables(done)[0];
  const seeds = autoGeneratePlayoffBracket(done).rounds[0].flatMap(s => [s.teamAId, s.teamBId]);
  expect(seeds.sort()).toEqual(top.slice(0, 8).map(r => r.teamId).sort());
  expect(names(done, 2)).toContain(draftOrderFromStandings(done)[0]);
});

it('moves teams up and down every summer, and gives the conferences back', { tags: 'long' }, () => {
  let l = tiered, e = extras; const conf = new Map(start.teams.map(t => [t.teamId, t.conferenceId]));
  for (let y = 0; y < 2; y++) {
    const done = y ? simulateRemainingSeason(l) : over, up = divisionTables(done)[1].slice(0, movers(10, 10)).map(r => r.teamId), down = divisionTables(done)[0].slice(-movers(10, 10)).map(r => r.teamId);
    up.forEach(id => expect(headed(done, id)).toBe('up'));
    const next = advanceToNextSeason(done, e, 5 + y); l = next.league; e = next.extras;
    up.forEach(id => expect(names(l, 1)).toContain(id)); down.forEach(id => expect(names(l, 2)).toContain(id));
    expect(names(l, 1)).toHaveLength(10); expect(l.tiers!.log).toHaveLength(y + 1); expect(l.cup).toBeUndefined();
  }
  expect(generateNewsFeed(l, e).some(n => n.headline.startsWith('Going up:'))).toBe(true);
  console.log('tiers saved', JSON.stringify(l.tiers).length);
  const off = advanceToNextSeason(simulateRemainingSeason({ ...l, rulesSettings: rules() }), e, 9).league;
  expect(off.tiers).toBeUndefined(); off.teams.forEach(t => { expect(t.conferenceId).toBe(conf.get(t.teamId)); expect(t.tier).toBeUndefined(); });
});

it('gives a lower division its own goals, money and clinching', { tags: 'long' }, () => {
  const l = tiered, low = names(l, 2), rank = low.map(id => ({ id, goals: generateGoals(l, id).map(g => g.kind) }));
  expect(rank.some(r => r.goals.includes('promotion'))).toBe(true); expect(rank.flatMap(r => r.goals)).not.toContain('playoffs');
  expect(names(l, 1).some(id => generateGoals(l, id).some(g => g.kind === 'stay_up'))).toBe(true);
  const t = l.teams.find(x => x.teamId === low[0])!, cap = extras.capSettings;
  expect(computeTeamFinances(t, {}, cap, l.rulesSettings).annualRevenue).toBeLessThan(computeTeamFinances({ ...t, tier: undefined }, {}, cap, l.rulesSettings).annualRevenue);
  const done = simulateRemainingSeason(ensureFrontOffice(l, low[0])), best = divisionTables(done)[1][0].teamId;
  expect(clinched(done, best)).toBe('promotion'); expect(goalProgress(done, extras, best, { id: 'x', kind: 'promotion', label: '', target: 0, weight: 3 }).status).toBe('met');
  expect(tableFor(done, best)).toHaveLength(10); expect(computeStandings(done)).toHaveLength(20);
});

it('shows it on the standings page and in the options', { tags: 'long' }, () => {
  const done = over;
  render(<DivisionTables league={done} />); expect(screen.getAllByText('Going up')).toHaveLength(3); expect(screen.getAllByText('Going down')).toHaveLength(3); screen.getByText('Second Division'); cleanup();
  render(<StandingsPage league={done} />); screen.getByText('First Division'); cleanup();
  let now: League = { ...made.league, rulesSettings: rules() };
  const page = render(<SeasonOptions league={now} extras={extras} onExtras={() => {}} onLeague={f => { now = typeof f === 'function' ? f(now) : f; }} />);
  fireEvent.click(screen.getByText('2 divisions')); expect(now.tiers?.n).toBe(2);
  page.unmount();
  let mid: League = { ...done, rulesSettings: rules(), tiers: undefined };
  render(<SeasonOptions league={mid} extras={extras} onExtras={() => {}} onLeague={f => { mid = typeof f === 'function' ? f(mid) : f; }} />);
  fireEvent.click(screen.getByText('2 divisions')); expect(mid.tiers).toBeUndefined(); expect(mid.rulesSettings?.divisions).toBe(2);
});
