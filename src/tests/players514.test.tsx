// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { calculateOverall } from '../simulation/engine/overall';
import { homeOf, homePull, isHome } from '../simulation/hometown';
import { closeness, friendsOf, goalsOf, interestsOf } from '../simulation/offCourt';
import { brandBoard, brandDeals } from '../simulation/brands';
import { freeAgentVerdict } from '../simulation/freeAgentDecision';
import { DEFAULT_LEAGUE_RULES } from '../simulation/leagueRules';
import { bodyFor, isInjuryProne } from '../simulation/engine/injuries';
import { asksForUntouchable, isUntouchable, keepUntouchables, toggleUntouchable } from '../simulation/untouchables';
import { findTradesFor } from '../simulation/findTrade';
import { generateTradeOfferForControlledTeam, runLeagueAIPass } from '../simulation/aiGM';
import { gmProfile } from '../simulation/gmTalks';
import { playerTags } from '../simulation/playerLabels';
import { TradeBlockPage } from '../components/TradeBlockPage';
import { OffCourtPanel } from '../components/MoralePanels';

afterEach(cleanup);
const { league, extras } = generateFullLeague(77, 30, 13, 20, '2026'), all = league.teams.flatMap(t => t.seasons), me = league.teams[0];
const by = [...me.seasons].sort((a, b) => calculateOverall(b) - calculateOverall(a));

describe('your untouchables', () => {
  it('no offer, suggested deal or GM asks for one, and they drop off the list when they leave', () => {
    let x = extras;
    for (const p of by.slice(0, 9)) x = toggleUntouchable(x, p.playerId);
    expect(isUntouchable(x, by[0].playerId)).toBe(true);
    for (let seed = 1; seed < 40; seed++) { const o = generateTradeOfferForControlledTeam(league, x, me.teamId, seed); if (o) expect(asksForUntouchable(x, o)).toBe(false); }
    for (const t of league.teams.slice(1, 9)) {
      for (const d of findTradesFor(league, x, me.teamId, t.seasons[3].playerId).trades) expect(asksForUntouchable(x, d.proposal)).toBe(false);
      expect(isUntouchable(x, gmProfile(league, x, t.teamId, me.teamId).eyes ?? '')).toBe(false);
    }
    expect(keepUntouchables(league, { ...x, untouchables: [...x.untouchables!, league.teams[1].seasons[0].playerId] }, me.teamId).untouchables).toEqual(x.untouchables);
    expect(toggleUntouchable({ ...extras, untouchables: ['A'] }, 'A').untouchables).toBeUndefined();
    expect(runLeagueAIPass(league, x, me.teamId, 4).extras.untouchables).toEqual(x.untouchables);
  });
  it('is one tap on the trading block page', () => {
    const change = vi.fn();
    render(<TradeBlockPage league={league} extras={extras} controlledTeamId={me.teamId} onChange={change} onSelectPlayer={() => {}} />);
    const card = [...document.querySelectorAll('button[aria-pressed]')].find(b => b.textContent!.includes(by[0].playerId))!;
    fireEvent.click(card);
    expect(change.mock.calls[0][1].untouchables).toEqual([by[0].playerId]);
  });
});

describe('who players are', () => {
  it('made-up players have a hometown, and signing there costs less when the setting says so', () => {
    const from = all.filter(p => homeOf(p, league.teams)?.teamId);
    expect(from.length).toBeGreaterThan(all.length * 0.4);
    const p = from.find(x => calculateOverall(x) < 72 && !league.teams.find(t => t.teamId === homeOf(x, league.teams)!.teamId)!.seasons.includes(x))!, home = homeOf(p, league.teams)!.teamId!;
    const ask = (pref: number) => freeAgentVerdict({ ...league, rulesSettings: { ...DEFAULT_LEAGUE_RULES, homeTeamPreference: pref } }, extras, p, home);
    expect(ask(100).interest).toBeGreaterThan(ask(50).interest);
    expect(ask(50).interest).toBeGreaterThan(ask(0).interest);
    expect(ask(50).reason).toContain('close to home');
    expect(homePull(p, home, 50, 50, league.teams)).toBeGreaterThan(0.05);
    expect(isHome({ ...p, real: { id: 'x' } as never, nationality: undefined, playerId: 'Nobody Known' }, home)).toBe(false);
    expect(homeOf({ ...p, real: { id: 'x' } as never, playerId: 'LeBron James' })?.teamId).toBe('CLE');
  });
  it('friends go both ways and have a reason, interests stay the same, and goals follow the career', () => {
    let pairs = 0;
    for (const p of all.slice(0, 60)) for (const f of friendsOf(p, league)) { pairs++; expect(f.why).not.toBe(''); const o = all.find(x => x.playerId === f.playerId)!; expect(closeness(o, p).score).toBe(closeness(p, o).score); }
    expect(pairs).toBeGreaterThan(15);
    expect(interestsOf(all[0])).toEqual(interestsOf({ ...all[0], age: 40 }));
    for (const p of all.slice(0, 80)) { const g = goalsOf(p, league); expect(g.length).toBeGreaterThan(0); expect(new Set(g.map(x => x.id)).size).toBe(g.length); }
  });
  it('the best and best-known players get the most brand money, and role players none', () => {
    const board = brandBoard(league);
    expect(board.length).toBeGreaterThan(10); expect(board.length).toBeLessThan(150);
    expect(board[0].total).toBeGreaterThan(board.at(-1)!.total * 4);
    expect(calculateOverall(board[0].player)).toBeGreaterThan(78);
    expect(brandDeals(all[0], 10)).toEqual([]); expect(brandDeals(all[0], 90)).toHaveLength(5);
  });
  it('the injury settings count: a fragile body matters more, or not at all', () => {
    const glass = all.filter(isInjuryProne), solid = all.find(p => !isInjuryProne(p))!;
    expect(glass.length / all.length).toBeGreaterThan(0.06); expect(glass.length / all.length).toBeLessThan(0.2);
    const risk = (p: typeof solid, impact: number) => bodyFor({ injuryProneImpact: impact }, p)[1];
    expect(risk(glass[0], 0)).toBe(risk(solid, 100));
    expect(risk(glass[0], 100) - risk(glass[0], 50)).toBe(45);
    const weak = { ...solid, attributes: { ...solid.attributes, physical: { ...solid.attributes.physical, durability: 40 } } };
    expect([0, 50, 100].map(n => bodyFor({ durabilityAttributeImpact: n }, weak)[0])).toEqual([60, 40, 20]);
    expect(playerTags(glass[0])).toContain('Injury prone');
  });
  it('shows it all in the player\'s profile', () => {
    render(<OffCourtPanel p={brandBoard(league)[0].player} league={league} extras={extras} />);
    for (const t of ['From', 'Into', 'Wants to', 'Friends', 'Brand deals']) expect(screen.getByText(t)).toBeTruthy();
    expect(document.body.textContent).toMatch(/M a year in all/);
  });
});
