import { describe, expect, it } from 'vitest';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { calculateOverall } from '../simulation/engine/overall';
import { SWAP, evaluateTradeSides, futureAssetLabel, resolveTradedPicksIntoOrder, swappablePicks, tradeCapProblem, tradeableFuturePicks, validateTrade, validateTradeAssets, type GMLeagueExtras, type TradeProposal } from '../simulation/gm';
import { rosterFit, teamDirection } from '../simulation/tradeValue';
import { marketPrice, playerPrice } from '../simulation/pricing';
import { validateThreeTeam, type ThreeTeamTrade } from '../simulation/threeTeamTrade';
import { tradeVeto } from '../simulation/personality';
import { FAIR_COST, findTradesFor } from '../simulation/findTrade';
import { displayOverall } from '../simulation/engine/overall';
import { changeTrust, gmProfile, theirRatio, toleranceFor, trustOf } from '../simulation/gmTalks';
import { askForMore, completeThreeTeam, completeTrade, declineTalks, rejectedProposal } from '../simulation/tradeDesk';
import { aiAccepts, counterOffer, patienceOf, talksClosed } from '../simulation/tradeTalks';
import { rumorWeek, seasonRumors } from '../simulation/tradeRumors';
import { BIDDING_DAYS, BIDDING_GRACE, advanceBidding, bidProposal, biddingStars, biddingWar, openBidding } from '../simulation/biddingWar';
import { primaryPosition } from '../simulation/teamStatus';
import type { League } from '../simulation/league';

const { league: made, extras: base } = generateFullLeague(514, 30, 14, 20, '2026', { priorSeasons: false });
// No deadline, so weeks can pass in these short seasons.
const league: League = { ...made, rulesSettings: { ...made.rulesSettings!, tradeDeadlineEnabled: false } };
const extras: GMLeagueExtras = base;
const free: GMLeagueExtras = { ...base, capSettings: { ...base.capSettings, enforceCapOnTrades: false } };
const me = league.teams[0], ranked = (t: (typeof league.teams)[number]) => [...t.seasons].sort((a, b) => calculateOverall(b) - calculateOverall(a));
const others = league.teams.slice(1);
const laterBy = (l: League, days: number): League => { const first = l.schedule.find(g => !g.played)!.round; return { ...l, schedule: l.schedule.map(g => g.round < first + days ? { ...g, played: true } : g) }; };

describe('the three trade fixes', () => {
  const [A, B, C] = league.teams, ids: ThreeTeamTrade['teams'] = [A.teamId, B.teamId, C.teamId];
  it('holds a three-team trade to the salary cap', () => {
    const pay = (id: string) => extras.contracts[id]?.annualSalary ?? 0, dear = [...B.seasons].sort((a, b) => pay(b.playerId) - pay(a.playerId))[0], cheap = [...A.seasons].sort((a, b) => pay(a.playerId) - pay(b.playerId))[0];
    const tight = { ...extras, capSettings: { ...extras.capSettings, salaryCap: 60_000_000, noCap: false } };
    const trade: ThreeTeamTrade = { teams: ids, moves: [{ kind: 'player', id: dear.playerId, from: B.teamId, to: A.teamId }, { kind: 'player', id: cheap.playerId, from: A.teamId, to: C.teamId }] };
    expect(tradeCapProblem(tight, A, [cheap.playerId], [dear.playerId])).toMatch(/salary matching/);
    expect(validateThreeTeam(league, tight, trade, A.teamId)).toContain(`${A.name} needs salary matching or cap space for the incoming contracts.`);
    expect(validateThreeTeam(league, free, trade, A.teamId).join(' ')).not.toMatch(/salary matching/);
  });
  it('lets a veteran star say no in a three-team trade too', () => {
    const games = Array.from({ length: 12 }, (_, i) => ({ id: `t${i}`, round: i, homeTeamId: B.teamId, awayTeamId: C.teamId, played: true, result: { homeScore: 110, awayScore: 90 } }));
    const old = { ...league, teams: league.teams.map(t => ({ ...t, seasons: t.seasons.map(p => ({ ...p, age: 32 })) })), schedule: [...games, ...league.schedule.filter(g => ![g.homeTeamId, g.awayTeamId].some(t => t === B.teamId || t === C.teamId))] } as League;
    const from = old.teams.find(t => t.teamId !== C.teamId && t.seasons.some(p => tradeVeto(p, C.teamId, old)))!, star = from.seasons.find(p => tradeVeto(p, C.teamId, old))!, third = old.teams.find(t => t !== from && t.teamId !== C.teamId)!;
    expect(validateThreeTeam(old, free, { teams: [from.teamId, C.teamId, third.teamId], moves: [{ kind: 'player', id: star.playerId, from: from.teamId, to: C.teamId }] }, from.teamId).join(' ')).toMatch(/refuses a trade/);
  });
  it('lets you overpay on purpose, but never lets the other team lose', () => {
    const best = ranked(me)[0].playerId, bench = ranked(B).at(-1)!.playerId;
    const overpay: TradeProposal = { teamAId: me.teamId, teamBId: B.teamId, playersFromA: [best], playersFromB: [bench] };
    expect(validateTrade(league, free, overpay).valid).toBe(false);
    expect(validateTrade(league, free, overpay, me.teamId).valid).toBe(true);
    expect(validateTrade(league, free, overpay, B.teamId).valid).toBe(false);
  });
});

describe('teams value players by need and health', () => {
  it('pays less for a third or fourth man at a position than for an upgrade', () => {
    const team = others[0], position = primaryPosition(ranked(team)[0]);
    const target = others[1].seasons.map(p => ({ ...p })).find(p => primaryPosition(p) === position)!;
    const stacked = { ...league, teams: league.teams.map(t => t === team ? { ...t, seasons: t.seasons.map((p, i) => i < 4 ? { ...ranked(team)[0], playerId: `Big ${i}` } : p) } : t) };
    expect(rosterFit(target, stacked, team.teamId)).toBeLessThan(0.9);
    const empty = { ...league, teams: league.teams.map(t => t === team ? { ...t, seasons: t.seasons.filter(p => primaryPosition(p) !== position) } : t) };
    expect(rosterFit(ranked(others[1])[0], empty, team.teamId)).toBeGreaterThanOrEqual(1);
  });
  it('marks an injured player down, most of all for a contender', () => {
    const star = ranked(others[2])[0], hurt = { ...league, injuries: { [star.playerId]: { playerId: star.playerId, teamId: star.teamId, gamesRemaining: 50, type: 'Knee', gamesTotal: 50 } as never } };
    const contender = league.teams.find(t => teamDirection(league, t.teamId) === 'contender' && t !== others[2])!, rebuild = league.teams.find(t => teamDirection(league, t.teamId) === 'rebuilding' && t !== others[2])!;
    const left = (viewer: string) => playerPrice(star, hurt, extras, viewer) / playerPrice(star, league, extras, viewer);
    expect(marketPrice(star, hurt, extras)).toBeLessThan(marketPrice(star, league, extras));
    expect(left(contender.teamId)).toBeLessThan(0.95);
    expect(left(rebuild.teamId)).toBeGreaterThanOrEqual(left(contender.teamId));
  });
});

describe('Find me a trade', () => {
  it('finds deals his team signs off on, the cheapest first', () => {
    let found = 0;
    for (const team of others.slice(0, 12)) {
      const target = ranked(team)[3], result = findTradesFor(league, extras, me.teamId, target.playerId);
      expect(result.line.length).toBeGreaterThan(5);
      for (const t of result.trades) { expect(aiAccepts(league, extras, t.proposal, me.teamId)).toBe(true); expect(t.proposal.playersFromB).toEqual([target.playerId]); }
      expect(result.trades.map(t => t.cost)).toEqual([...result.trades.map(t => t.cost)].sort((a, b) => a - b));
      if (result.trades.length) found++;
    }
    expect(found).toBeGreaterThan(5);
  });
  it('never sells a star for a pile of bench players, and never suggests a deal that is bad for you', { tags: 'long' }, () => {
    const stars = league.teams.flatMap(t => t.seasons.map(p => ({ p, t: t.teamId }))).sort((a, b) => displayOverall(b.p) - displayOverall(a.p)).slice(0, 25);
    let shown = 0;
    for (const mine of league.teams.filter((_, i) => i % 5 === 0)) {
      const age = new Map(mine.seasons.map(p => [p.playerId, p.age])), rating = new Map(mine.seasons.map(p => [p.playerId, displayOverall(p)]));
      for (const { p, t } of stars) {
        if (t === mine.teamId || p.age > 32) continue;
        const { trades } = findTradesFor(league, free, mine.teamId, p.playerId);
        expect(new Set(trades.map(x => x.label)).size).toBe(trades.length);
        for (const x of trades) {
          shown++;
          expect(x.cost).toBeLessThanOrEqual(FAIR_COST);
          const real = x.proposal.playersFromA.some(id => rating.get(id)! >= displayOverall(p) - 14 || age.get(id)! <= 23);
          if (!real) expect(x.proposal.picksFromA!.filter(id => id.includes('-R1-')).length, `${p.playerId} for ${x.proposal.playersFromA}`).toBeGreaterThan(0);
        }
      }
    }
    expect(shown).toBeGreaterThan(20);
  });
  it('says how far you are when nothing works', () => {
    const star = others.map(t => ranked(t)[0]).sort((a, b) => calculateOverall(b) - calculateOverall(a))[0];
    const poor = { ...league, teams: league.teams.map(t => t === me ? { ...t, seasons: ranked(t).slice(-5) } : t) }, none = { ...free, futurePicks: [] };
    const result = findTradesFor(poor, none, me.teamId, star.playerId);
    expect(result.trades).toEqual([]);
    expect(result.closest).toBeLessThan(1);
  });
});

describe('negotiations and trust', () => {
  const them = others[4];
  it('every GM has a name, wants something and protects someone', () => {
    const all = others.map(t => gmProfile(league, extras, t.teamId, me.teamId));
    expect(all.every(g => g.name && g.wants.length)).toBe(true);
    expect(all.filter(g => g.offLimits.length).length).toBeGreaterThan(15);
  });
  it('trust moves the price a little, cools with the seasons and stays small in the save', () => {
    const loved = changeTrust(league, extras, them.teamId, 80), hated = changeTrust(league, extras, them.teamId, -80);
    expect(toleranceFor(loved.league, loved.extras, them.teamId)).toBeCloseTo(0.16);
    expect(toleranceFor(hated.league, hated.extras, them.teamId)).toBeCloseTo(0.08);
    expect(patienceOf(loved.league, loved.extras, them.teamId)).toBe(patienceOf(hated.league, hated.extras, them.teamId) + 2);
    expect(trustOf({ ...loved.league, season: '2027' }, loved.extras, them.teamId)).toBe(56);
    const back = changeTrust(loved.league, loved.extras, them.teamId, -80);
    expect(back.extras.gmTrust!.by).toEqual({});
    let every = { league, extras };
    for (const t of others) every = changeTrust(every.league, every.extras, t.teamId, 7);
    expect(JSON.stringify(every.extras.gmTrust).length).toBeLessThan(900);
  });
  it('a lowball costs trust, a better offer earns some, and talks end when patience runs out', () => {
    const low: TradeProposal = { teamAId: me.teamId, teamBId: them.teamId, playersFromA: [ranked(me).at(-1)!.playerId], playersFromB: [ranked(them)[0].playerId] };
    const first = rejectedProposal(league, free, low, me.teamId);
    expect(trustOf(first.league, first.extras, them.teamId)).toBeLessThan(0);
    expect(first.line).toBeTruthy();
    const mid = { ...low, playersFromA: [ranked(me)[2].playerId, ranked(me)[4].playerId] };
    if (!aiAccepts(first.league, first.extras, mid, me.teamId) && theirRatio(league, free, mid, me.teamId) >= 0.6) expect(rejectedProposal(first.league, first.extras, mid, me.teamId).line).toMatch(/Closer/);
    let state = { league, extras: free as GMLeagueExtras };
    for (let i = 0; i < 5; i++) { const r = rejectedProposal(state.league, state.extras, low, me.teamId); state = { league: r.league, extras: r.extras }; }
    expect(talksClosed(state.league, state.extras, them.teamId)).toBe(true);
    expect(counterOffer(state.league, state.extras, low, me.teamId)).toBeNull();
  });
  it('asking for a little more gets a small piece or a no, never a deal the GM would not make', () => {
    const fat: TradeProposal = { teamAId: me.teamId, teamBId: them.teamId, playersFromA: [ranked(me)[0].playerId], playersFromB: [ranked(them)[5].playerId] };
    const yes = askForMore(league, free, fat, me.teamId);
    expect(yes.counter).not.toBeNull();
    expect(aiAccepts(yes.league, yes.extras, yes.counter!.proposal, me.teamId)).toBe(true);
    const tight = others.flatMap(t => findTradesFor(league, extras, me.teamId, ranked(t)[4].playerId, 1).trades)[0];
    const no = askForMore(league, extras, tight.proposal, me.teamId);
    if (no.counter) expect(theirRatio(league, extras, no.counter.proposal, me.teamId)).toBeGreaterThan(0.93);
    expect(declineTalks(league, extras, them.teamId).closed).toBe(false);
  });
});

describe('pick swaps', () => {
  const them = others[2];
  it('a swap can be offered, valued and promised, and ties both firsts up', () => {
    const mine = swappablePicks(extras, me.teamId, them.teamId)[1], id = SWAP + mine.id;
    const deal: TradeProposal = { teamAId: me.teamId, teamBId: them.teamId, playersFromA: [ranked(me)[0].playerId], playersFromB: [ranked(them).at(-1)!.playerId], picksFromA: [id] };
    expect(validateTradeAssets(league, extras, deal).valid).toBe(true);
    const plain = evaluateTradeSides(league, extras, { ...deal, picksFromA: [] }), swap = evaluateTradeSides(league, extras, deal), whole = evaluateTradeSides(league, extras, { ...deal, picksFromA: [mine.id] });
    expect(swap.b.receive).toBeGreaterThan(plain.b.receive);
    expect(swap.b.receive).toBeLessThan(whole.b.receive);
    expect(futureAssetLabel(extras, id)).toBe(`${mine.year} first-round swap`);
    const done = completeTrade(league, free, deal, me.teamId);
    expect(done.extras.futurePicks!.find(p => p.id === mine.id)).toMatchObject({ swapTo: them.teamId, currentOwnerTeamId: me.teamId });
    expect(tradeableFuturePicks(done.extras, me.teamId).some(p => p.id === mine.id)).toBe(false);
    expect(tradeableFuturePicks(done.extras, them.teamId).some(p => p.year === mine.year && p.round === 1 && p.originalTeamId === them.teamId)).toBe(false);
    expect(validateTradeAssets(league, extras, { ...deal, picksFromA: [mine.id, id] }).valid).toBe(false);
  });
  it('is used on draft night only when it lands higher', () => {
    const ids = ['A', 'B', 'C', 'D'], pick = (t: string, swapTo?: string) => ({ id: `2027-R1-${t}`, year: 2027, round: 1 as const, originalTeamId: t, currentOwnerTeamId: t, protection: null, ...(swapTo ? { swapTo } : {}) });
    const order = (swapFrom: string, swapTo: string) => resolveTradedPicksIntoOrder([...ids, ...ids], 2027, ids.map(t => pick(t, t === swapFrom ? swapTo : undefined))).order;
    expect(order('A', 'C')).toEqual(['C', 'B', 'A', 'D', ...ids]);
    expect(order('C', 'A')).toEqual([...ids, ...ids]);
  });
});

describe('reactions', () => {
  it('fans, the room and the owner each say something, and only a few big trades move anything', () => {
    let state = { league, extras: free as GMLeagueExtras };
    const owner = [...league.teams].sort((a, b) => calculateOverall(ranked(b)[0]) - calculateOverall(ranked(a)[0]))[0], [one, two] = league.teams.filter(t => t !== owner);
    const fansBefore = league.press?.fans ?? 55, star = ranked(owner)[0].playerId, sell = (from: string, to: typeof one) => ({ teamAId: owner.teamId, teamBId: to.teamId, playersFromA: [from], playersFromB: [ranked(to).at(-1)!.playerId] });
    state = completeTrade(state.league, state.extras, sell(star, one), owner.teamId);
    const r = state.extras.lastReaction!;
    expect(r.gave).toContain(star);
    expect([r.fans.text, r.room.text, r.owner.text].every(Boolean)).toBe(true);
    expect(state.league.press!.fans).toBeLessThan(fansBefore);
    expect(JSON.stringify(r).length).toBeLessThan(700);
    const spent = { ...state.extras, lastReaction: { ...r, n: 5 } }, fans = state.league.press!.fans;
    expect(completeTrade(state.league, spent, sell(ranked(owner)[1].playerId, two), owner.teamId).league.press!.fans).toBe(fans);
  });
  it('a three-team trade gets them too', () => {
    const trade: ThreeTeamTrade = { teams: [me.teamId, others[0].teamId, others[1].teamId], moves: [{ kind: 'player', id: ranked(me)[1].playerId, from: me.teamId, to: others[0].teamId }, { kind: 'player', id: ranked(others[1])[2].playerId, from: others[1].teamId, to: me.teamId }] };
    expect(completeThreeTeam(league, free, trade, me.teamId).extras.lastReaction?.with).toBe(`${others[0].name} and ${others[1].name}`);
  });
});

describe('rumors', () => {
  it('are there every week, true, and the same when you look twice', () => {
    const seen = new Set<string>();
    for (const days of [0, 14, 28, 42]) {
      const l = laterBy(league, days), rumors = seasonRumors(l, extras, me.teamId);
      expect(rumors.length).toBeGreaterThan(3);
      expect(seasonRumors(l, extras, me.teamId)).toEqual(rumors);
      for (const r of rumors) if (r.playerId && r.kind !== 'watching') expect(l.teams.find(t => t.teamId === r.teamId)!.seasons.some(p => p.playerId === r.playerId)).toBe(true);
      rumors.forEach(r => seen.add(r.text));
    }
    expect(seen.size).toBeGreaterThan(8);
    expect(rumorWeek(laterBy(league, 14))).toBeGreaterThan(rumorWeek(league));
  });
});

describe('bidding wars', () => {
  const owner = league.teams.find(t => biddingStars(league, t.teamId).length > 0)!, star = biddingStars(league, owner.teamId)[0];
  it('teams raise over four days, every bid can be taken, and the war is cleared after the sale', () => {
    let state = { league, extras: openBidding(league, extras, owner.teamId, star.playerId).extras };
    const first = state.extras.bidding!;
    expect(first.bids.length).toBeGreaterThan(1);
    const opening = first.bids[0].value;
    for (let d = 1; d <= BIDDING_DAYS; d++) {
      const l = laterBy(league, d), next = advanceBidding(l, state.extras, owner.teamId);
      state = { league: next.league, extras: next.extras };
      expect(next.news).toContain(star.playerId);
      for (const b of state.extras.bidding!.bids) expect(validateTrade(l, state.extras, bidProposal(owner.teamId, star.playerId, b), owner.teamId).valid).toBe(true);
    }
    const war = biddingWar(state.league, state.extras, owner.teamId)!;
    expect(war.open).toBe(false);
    expect(war.daysLeft).toBe(BIDDING_GRACE);
    expect(war.war.bids[0].value).toBeGreaterThan(opening);
    expect(JSON.stringify(war.war).length).toBeLessThan(1500);
    const sold = completeTrade(state.league, state.extras, bidProposal(owner.teamId, star.playerId, war.war.bids[0]), owner.teamId);
    expect(sold.extras.bidding).toBeUndefined();
    const ignored = advanceBidding(laterBy(league, 12), state.extras, owner.teamId);
    expect(ignored.extras.bidding).toBeUndefined();
    expect(ignored.news).toMatch(/off the table/);
  });
  it('every team bids in its own way', () => {
    let checked = 0;
    for (const t of league.teams) {
      const s = biddingStars(league, t.teamId)[0], war = s && openBidding(league, extras, t.teamId, s.playerId).extras.bidding;
      if (!war || war.bids.length < 3) continue;
      checked++;
      expect(new Set(war.bids.map(b => `${b.players.length}|${b.picks.map(id => id.slice(0, 7)).sort()}`)).size).toBeGreaterThan(1);
    }
    expect(checked).toBeGreaterThan(5);
  });
  it('a long sim stops at the closing offers instead of skipping them', () => {
    const open = openBidding(league, extras, owner.teamId, star.playerId).extras, later = advanceBidding(laterBy(league, 12), open, owner.teamId);
    expect(later.extras.bidding!.day).toBe(BIDDING_DAYS);
  });
});
