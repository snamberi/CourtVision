// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { TradeCenter } from '../components/trade/TradeCenter';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { calculateOverall } from '../simulation/engine/overall';
import type { League } from '../simulation/league';
import type { GMLeagueExtras } from '../simulation/gm';
import { biddingStars } from '../simulation/biddingWar';
import { FRANCHISE_HUBS, hubForTab, isTradePart, listedNavItems, managementMenuFor, visibleNavItems, type TradePart } from '../navigation/menu';
import { TABS } from '../navigation/routes';

const made = generateFullLeague(514, 12, 14, 20, '2026', { priorSeasons: false });
const open: League = { ...made.league, rulesSettings: { ...made.league.rulesSettings!, tradeDeadlineEnabled: false } };
const ranked = (t: (typeof open.teams)[number]) => [...t.seasons].sort((a, b) => calculateOverall(b) - calculateOverall(a));
const owner = [...open.teams].sort((a, b) => biddingStars(open, b.teamId).length - biddingStars(open, a.teamId).length)[0], rest = open.teams.filter(t => t !== owner);

function Harness({ start = 'trade', me = owner.teamId, sandbox = false, league: l = open, onState }: { start?: TradePart; me?: string | null; sandbox?: boolean; league?: League; onState?: (s: { league: League; extras: GMLeagueExtras }) => void }) {
  const [part, setPart] = useState<TradePart>(start), [s, setS] = useState({ league: l, extras: { ...made.extras, capSettings: { ...made.extras.capSettings, enforceCapOnTrades: false } } as GMLeagueExtras });
  return <><nav>{(['trade', 'tradeFind', 'tradeOffers', 'tradeBlock', 'tradeRumors'] as const).map(p => <button key={p} onClick={() => setPart(p)}>go {p}</button>)}</nav>
    <TradeCenter part={part} onPart={setPart} league={s.league} extras={s.extras} controlledTeamId={me} sandboxMode={sandbox} onSelectPlayer={vi.fn()} onChange={(league, extras) => { setS({ league, extras }); onState?.({ league, extras }); }} /></>;
}
const box = (id: string) => screen.getByRole('button', { name: new RegExp(`^(Put|Take) ${id} (in|out of) the trade$`) });

afterEach(cleanup);
describe('the Trade Center', () => {
  it('is one page in the menu, and every old trade link lands in its part', () => {
    const hub = FRANCHISE_HUBS.find(h => h.id === 'frontOffice')!, context = { hasControlledTeam: true };
    const listed = listedNavItems(hub, context).map(i => i.tab);
    expect(listed.filter(isTradePart)).toEqual(['trade']);
    for (const tab of ['trade', 'tradeFind', 'tradeOffers', 'tradeBlock', 'tradeRumors', 'threeTeam']) {
      expect(TABS as readonly string[]).toContain(tab);
      expect(hubForTab(tab)).toBe('frontOffice');
      expect(visibleNavItems(hub, context).some(i => i.tab === tab)).toBe(true);
      expect(managementMenuFor(tab, context, new Set())?.options.map(o => o.label)).toEqual(['Build a deal', 'Find a player', 'Offers', 'Trading block', 'Rumors', 'Deadline Day']);
    }
    expect(managementMenuFor('threeTeam', context, new Set())?.current).toBe('trade');
  });
  it('keeps the deal on your desk while you look at another part', () => {
    render(<Harness />);
    const id = ranked(owner)[3].playerId;
    fireEvent.click(box(id));
    fireEvent.click(screen.getByText('go tradeRumors'));
    expect(screen.getByRole('list', { name: "This week's rumors" })).toBeTruthy();
    fireEvent.click(screen.getByText('go trade'));
    expect(box(id).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Trade with three or four teams' }));
    expect(screen.getByRole('button', { name: 'Propose deal' })).toBeTruthy();
  });
  it('shows who is on the phone, and a lowball costs trust', () => {
    render(<Harness />);
    const partner = rest.find(t => t.teamId === (screen.getByRole('combobox', { name: 'Trade partner' }) as HTMLSelectElement).value)!;
    expect(screen.getByRole('region', { name: /general manager/ }).textContent).toMatch(/Wants.*Off limits/);
    fireEvent.click(box(ranked(owner).at(-1)!.playerId)); fireEvent.click(box(ranked(partner)[0].playerId));
    fireEvent.click(screen.getByRole('button', { name: 'Propose trade' }));
    expect(screen.getAllByText(/off limits|serious offer/i).length).toBeGreaterThan(0);
  });
  it('lets you overpay, warns you first, and shows the reactions', () => {
    let last: { league: League; extras: GMLeagueExtras } | undefined;
    render(<Harness onState={s => { last = s; }} />);
    const partner = rest.find(t => t.teamId === (screen.getByRole('combobox', { name: 'Trade partner' }) as HTMLSelectElement).value)!;
    fireEvent.click(box(ranked(owner)[0].playerId)); fireEvent.click(box(ranked(partner).at(-1)!.playerId));
    expect(screen.getByText(/You'd give up clearly more/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Propose trade' }));
    expect(last!.league.teams.find(t => t === last!.league.teams.find(x => x.teamId === partner.teamId))!.seasons.some(p => p.playerId === ranked(owner)[0].playerId)).toBe(true);
    const reactions = within(screen.getByRole('region', { name: 'Reactions to your latest trade' }));
    for (const who of ['Fans', 'Locker room', 'Owner']) expect(reactions.getByText(who)).toBeTruthy();
  });
  it('finds a trade for a player you name, makes it or takes it to the builder', () => {
    render(<Harness start="tradeFind" />);
    const wanted = ranked(rest[2])[3].playerId;
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search players or teams' }), { target: { value: wanted } });
    fireEvent.click(screen.getByRole('button', { name: `What would ${wanted} cost?` }));
    const result = screen.getByRole('region', { name: `Trades for ${wanted}` });
    expect(within(result).getAllByText('You send').length).toBeGreaterThan(0);
    fireEvent.click(within(result).getAllByRole('button', { name: 'Haggle over it' })[0]);
    expect(box(wanted).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Ask for a little more' }));
    fireEvent.click(screen.getByText('go tradeFind'));
    fireEvent.click(within(screen.getByRole('region', { name: `Trades for ${wanted}` })).getAllByRole('button', { name: 'Make this trade' })[0]);
    expect(screen.getByText(`${wanted} is yours.`)).toBeTruthy();
  });
  it('opens a bidding war from the block and sells to a bidder', () => {
    render(<Harness start="tradeBlock" />);
    const star = biddingStars(open, owner.teamId)[0].playerId;
    fireEvent.click(screen.getByRole('button', { name: `Open the bidding for ${star}` }));
    const war = within(screen.getByRole('region', { name: `Bidding for ${star}` }));
    expect(war.getByText('Best offer')).toBeTruthy();
    fireEvent.click(war.getAllByRole('button', { name: 'Take this offer' })[0]);
    expect(screen.getByText(new RegExp(`Sold: ${star}`))).toBeTruthy();
  });
  it('a rumor leads straight to a price or a call', () => {
    render(<Harness start="tradeRumors" />);
    fireEvent.click(screen.getAllByRole('button', { name: /Ask the price|Call them/ })[0]);
    expect(screen.queryByRole('list', { name: "This week's rumors" })).toBeNull();
  });
  it('only god mode can force a trade: two teams, any two teams, three teams, after the deadline', () => {
    const late: League = { ...made.league, schedule: made.league.schedule.map(g => ({ ...g, played: true })), seasonPhase: 'regular_season' };
    const plain = render(<Harness league={late} />);
    expect(screen.queryByRole('button', { name: 'Force this trade' })).toBeNull();
    plain.unmount();
    let last: { league: League; extras: GMLeagueExtras } | undefined;
    render(<Harness league={late} sandbox onState={s => { last = s; }} />);
    const partner = rest.find(t => t.teamId === (screen.getByRole('combobox', { name: 'Trade partner' }) as HTMLSelectElement).value)!, star = ranked(partner)[0].playerId;
    fireEvent.click(box(ranked(owner).at(-1)!.playerId)); fireEvent.click(box(star));
    expect((screen.getByRole('button', { name: 'Propose trade' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Force this trade' }));
    expect(last!.league.teams.find(t => t.teamId === owner.teamId)!.seasons.some(p => p.playerId === star)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Trade with three or four teams' }));
    const [b, c] = last!.league.teams.filter(t => t.teamId !== owner.teamId), theirs = ranked(b)[1].playerId, mine = ranked(last!.league.teams.find(t => t.teamId === owner.teamId)!).at(-1)!.playerId;
    fireEvent.change(screen.getByRole('combobox', { name: `Send ${theirs}` }), { target: { value: owner.teamId } });
    fireEvent.change(screen.getByRole('combobox', { name: `Send ${mine}` }), { target: { value: c.teamId } });
    fireEvent.click(screen.getByRole('button', { name: 'Force trade' }));
    expect(last!.league.teams.find(t => t.teamId === owner.teamId)!.seasons.some(p => p.playerId === theirs)).toBe(true);
  });
});
