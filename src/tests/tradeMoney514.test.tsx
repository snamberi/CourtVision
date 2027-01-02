// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { futureAssetLabel, teamPayroll, validateTradeAssets, waiveToFreeAgency, executeTrade, type GMLeagueExtras } from '../simulation/gm';
import { buyoutOf, cashId, cashLeft, deadPayroll, owed, stretchOf, yearOff } from '../simulation/tradeMoney';
import { validateThreeTeam, threeTeamAssetProblems, executeThreeTeam } from '../simulation/threeTeamTrade';
import { computeTeamFinances } from '../simulation/finances';
import { ThreeTeamTradePage } from '../components/ThreeTeamTradePage';
import { TradePage } from '../components/TradePage';
import { WaivePanel } from '../components/WaivePanel';
import { applyCap, capConfigOf, capPresetOf } from '../simulation/capConfig';

afterEach(cleanup);
const made = generateFullLeague(514, 8, 14, 30, '2026', { priorSeasons: false }), make = () => ({ league: made.league, extras: made.extras as GMLeagueExtras });

it('keeps waived salary on your books, and nobody else’s', () => {
  const { league, extras } = make(), me = league.teams[0];
  const p = me.seasons.find(s => owed(extras.capSettings, s, extras.contracts[s.playerId]))!, deal = extras.contracts[p.playerId], before = teamPayroll(extras.contracts, me);
  const full = waiveToFreeAgency(league, extras, p.playerId, me.teamId, me.teamId), mine = full.league.teams[0];
  expect(teamPayroll(full.extras.contracts, mine)).toBe(before);
  expect(mine.deadMoney).toEqual([{ id: p.playerId, salary: deal.annualSalary, years: deal.yearsRemaining }]);
  const long = waiveToFreeAgency(league, extras, p.playerId, me.teamId, me.teamId, 'stretch').league.teams[0].deadMoney![0];
  expect(long.years).toBe(deal.yearsRemaining * 2 + 1);
  expect(Math.abs(long.salary * long.years - deal.annualSalary * deal.yearsRemaining)).toBeLessThan(200_000);
  // A computer team's cut, an old save and an online league stay free.
  expect(waiveToFreeAgency(league, extras, p.playerId, me.teamId).league.teams[0].deadMoney).toBeUndefined();
  const { deadMoney: _d, ...old } = extras.capSettings;
  expect(waiveToFreeAgency(league, { ...extras, capSettings: old }, p.playerId, me.teamId, me.teamId).league.teams[0].deadMoney).toBeUndefined();
  let t = mine; for (let y = 0; y < deal.yearsRemaining; y++) t = yearOff(t);
  expect(t.deadMoney).toBeUndefined(); expect(deadPayroll(t)).toBe(0);
});

it('lets an older player take less to be free, and a young one on a long deal refuse', () => {
  const { league, extras } = make(), p = league.teams[0].seasons[0], cap = extras.capSettings;
  const deal = { ...extras.contracts[p.playerId], annualSalary: 20_000_000 };
  const old = buyoutOf(cap, { ...p, age: 34 }, { ...deal, yearsRemaining: 1 })!;
  expect(old.salary).toBeLessThan(18_000_000); expect(old.salary).toBeGreaterThanOrEqual(10_000_000);
  expect(buyoutOf(cap, { ...p, age: 23, overallOverride: 60 } as never, { ...deal, yearsRemaining: 4 })).toBeNull();
  expect(stretchOf({ id: 'x', salary: 9_000_000, years: 1 })).toEqual({ id: 'x', salary: 3_000_000, years: 3 });
});

it('moves cash in a trade, up to $8M a season each way', () => {
  const { league, extras } = make(), [a, b] = league.teams, id = cashId(a.teamId, 5);
  const deal = { teamAId: a.teamId, teamBId: b.teamId, playersFromA: [a.seasons.at(-1)!.playerId], playersFromB: [b.seasons.at(-1)!.playerId], picksFromA: [id], picksFromB: [] };
  expect(futureAssetLabel(extras, id)).toBe('$5M in cash');
  expect(validateTradeAssets(league, extras, deal).reasons.join()).not.toMatch(/cash|pick/);
  const done = executeTrade(league, extras, deal);
  expect(cashLeft(done.league, a.teamId)).toBe(3); expect(cashLeft(done.league, b.teamId, 'got')).toBe(3);
  expect(validateTradeAssets(done.league, extras, { ...deal, playersFromA: [], playersFromB: [], picksFromA: [cashId(a.teamId, 4)] }).reasons.join()).toMatch(/only \$3M more/);
  expect(validateTradeAssets(league, extras, { ...deal, picksFromA: [cashId(b.teamId, 2)] }).reasons.join()).toMatch(/isn’t valid/);
  const money = (t: typeof a) => computeTeamFinances({ ...t, seasons: [] }, {}, extras.capSettings, undefined, 0.5).operatingIncome;
  expect(money({ ...a, cash: { season: '2026', sent: 5, got: 0 } }) - money({ ...a, cash: undefined })).toBe(-5_000_000);
  expect(yearOff(done.league.teams[0]).cash).toBeUndefined();
});

it('makes a deal between four teams, and never five', () => {
  const { league, extras } = make(), t = league.teams.slice(0, 5), ids = t.slice(0, 4).map(x => x.teamId);
  const moves = ids.map((from, i) => ({ kind: 'player' as const, id: t[i].seasons.at(-1)!.playerId, from, to: ids[(i + 1) % 4] }));
  expect(threeTeamAssetProblems(league, extras, { teams: ids, moves })).toEqual([]);
  expect(validateThreeTeam(league, extras, { teams: t.map(x => x.teamId), moves }, ids[0])).toEqual(['Choose different teams.']);
  const cash = { kind: 'pick' as const, id: cashId(ids[0], 2), from: ids[0], to: ids[2] };
  const done = executeThreeTeam(league, extras, { teams: ids, moves: [...moves, cash] }).league;
  moves.forEach(m => expect(done.teams.find(x => x.teamId === m.to)!.seasons.some(s => s.playerId === m.id)).toBe(true));
  expect(done.teams[2].cash?.got).toBe(2); expect(JSON.stringify(done)).toContain('four-team deal');
});

it('shows all of it on the pages', () => {
  const { league, extras } = make(), me = league.teams[0]; let last = { league, extras };
  const props = { league, extras, controlledTeamId: me.teamId, onChange: (l: typeof league, e: typeof extras) => { last = { league: l, extras: e }; } };
  render(<ThreeTeamTradePage {...props} sandboxMode />);
  fireEvent.click(screen.getByText('Add a fourth team'));
  expect(screen.getAllByLabelText('Partner team')).toHaveLength(3); screen.getByText('Four-team trade');
  fireEvent.change(screen.getByLabelText(`Cash from ${me.name}`), { target: { value: '3' } });
  screen.getByLabelText(`Cash from ${me.name} goes to`);
  cleanup();
  render(<TradePage {...props} onSelectPlayer={() => {}} sandboxMode={false} />);
  fireEvent.click(screen.getAllByText('Picks and cash')[0]);
  fireEvent.change(screen.getByLabelText(`Cash from ${me.name}`), { target: { value: '2' } });
  screen.getByRole('button', { name: 'Take $2M cash out' });
  cleanup();
  const p = [...me.seasons].find(s => owed(extras.capSettings, s, extras.contracts[s.playerId]))!;
  render(<WaivePanel {...props} team={me} onSelectPlayer={() => {}} />);
  const row = screen.getAllByText('Waive').find(b => b.closest('tr')?.textContent?.includes(p.playerId))!;
  fireEvent.click(row); screen.getByText('Stretch');
  fireEvent.click(screen.getByText('Waive', { selector: 'b' }));
  expect(last.league.teams[0].deadMoney?.[0].id).toBe(p.playerId);
});

it('is a cap option, off in leagues from before', () => {
  const { extras } = make(), config = capConfigOf(extras.capSettings);
  expect(config.deadMoney).toBe(true);
  expect(applyCap(extras, { ...config, deadMoney: false }).capSettings.deadMoney).toBeUndefined();
  const { deadMoney: _d, ...old } = extras.capSettings;
  expect(capConfigOf(old).deadMoney).toBe(false); expect(capPresetOf({ ...config, deadMoney: false })?.id).toBe(capPresetOf(config)?.id);
});
