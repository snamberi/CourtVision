import { describe, expect, it } from 'vitest';
import { generateFullLeague } from '../simulation/leagueGenerator';
import { evaluateTradeSides, futureAssetValue, SWAP, swappablePicks, tradeableFuturePicks, validateTrade, type GMLeagueExtras, type TradeProposal } from '../simulation/gm';
import { arrivals, LEADER_PREMIUM, marketPrice, pickPrice, playerPrice, priceScale, slotPrice, together, weigh } from '../simulation/pricing';
import { priceNotes } from '../simulation/priceTalk';
import { isProtectedCornerstone, isUntouchableProspect, teamDirection } from '../simulation/tradeValue';
import { noteBargain, toleranceFor, wariness } from '../simulation/gmTalks';
import { aiAccepts } from '../simulation/tradeTalks';
import { findTradesFor } from '../simulation/findTrade';
import { tradeMood } from '../simulation/tradeMood';
import { completeTrade } from '../simulation/tradeDesk';
import { strengthRanking } from '../simulation/freeAgentDecision';
import { displayOverall } from '../simulation/engine/overall';
import type { PlayerSeason } from '../simulation/types';

const { league, extras } = generateFullLeague(514, 30, 14, 20, '2026', { priorSeasons: false });
const everyone = league.teams.flatMap(t => t.seasons), price = (p: PlayerSeason, e: GMLeagueExtras = extras) => marketPrice(p, league, e);
const byRating = [...everyone].sort((a, b) => displayOverall(b) - displayOverall(a)), prime = byRating.find(p => p.age >= 25 && p.age <= 28)!;
/** The same league with one player changed. */
const withPlayer = (id: string, change: (p: PlayerSeason) => PlayerSeason) => ({ ...league, teams: league.teams.map(t => ({ ...t, seasons: t.seasons.map(p => p.playerId === id ? change(p) : p) })) });
const find = (l: typeof league, id: string) => l.teams.flatMap(t => t.seasons).find(p => p.playerId === id)!;
const deal = (p: PlayerSeason, change: Partial<GMLeagueExtras['contracts'][string]>): GMLeagueExtras => ({ ...extras, contracts: { ...extras.contracts, [p.playerId]: { ...extras.contracts[p.playerId], ...change } } });
const free: GMLeagueExtras = { ...extras, capSettings: { ...extras.capSettings, enforceCapOnTrades: false } };

describe('one price for every player', () => {
  it('runs from a hundred for a star down to nothing at the end of the bench', () => {
    const { star, bench } = priceScale(league), average = (list: PlayerSeason[]) => list.reduce((n, p) => n + price(p), 0) / list.length;
    expect(star - bench).toBeGreaterThanOrEqual(24);
    const stars = average(byRating.slice(0, 10)), starters = average(byRating.slice(60, 100)), bench10 = average(byRating.slice(270, 330));
    expect(stars).toBeGreaterThan(60);
    expect(starters).toBeLessThan(stars / 3);
    expect(bench10).toBeLessThan(5);
    for (const p of everyone) expect(Number.isFinite(price(p))).toBe(true);
  });
  it('counts age, growth, contract and injuries', () => {
    const at = (change: Partial<PlayerSeason>) => { const l = withPlayer(prime.playerId, p => ({ ...p, ...change })); return marketPrice(find(l, prime.playerId), l, deal(prime, { yearsRemaining: 3 })); };
    expect(at({ age: 27 })).toBeGreaterThan(at({ age: 33 }));
    expect(at({ age: 33 })).toBeGreaterThan(at({ age: 37 }));
    const kid = byRating.find(p => displayOverall(p) <= 46 && displayOverall(p) >= 42)!, dev = kid.development;
    const young = withPlayer(kid.playerId, p => ({ ...p, age: 20, development: { ...dev, potential: 90 } as never })), grown = withPlayer(kid.playerId, p => ({ ...p, age: 28, development: { ...dev, potential: 63 } as never }));
    expect(marketPrice(find(young, kid.playerId), young, extras)).toBeGreaterThan(marketPrice(find(grown, kid.playerId), grown, extras) * 2);
    expect(price(prime, deal(prime, { yearsRemaining: 4 }))).toBeGreaterThan(price(prime, deal(prime, { yearsRemaining: 1 })));
    const starter = byRating.filter(p => p.age >= 24 && p.age <= 29)[60], cap = extras.capSettings.salaryCap;
    expect(price(starter, deal(starter, { annualSalary: cap * 0.05, yearsRemaining: 3 }))).toBeGreaterThan(price(starter, deal(starter, { annualSalary: cap * 0.3, yearsRemaining: 3 })));
    const hurt = { ...league, injuries: { [prime.playerId]: { playerId: prime.playerId, teamId: prime.teamId, gamesRemaining: 60, type: 'Knee', gamesTotal: 60 } as never } };
    expect(marketPrice(prime, hurt, extras)).toBeLessThan(price(prime));
  });
  it('a bad contract makes a bench player a burden, and never a star', () => {
    const bench = byRating.filter(p => p.age >= 28 && displayOverall(p) <= 38)[0], cap = extras.capSettings.salaryCap, rich = { annualSalary: cap * 0.28, yearsRemaining: 4 };
    expect(price(bench, deal(bench, rich))).toBeLessThan(-3);
    expect(price(byRating[0], deal(byRating[0], rich))).toBeGreaterThan(price(byRating[0]) * 0.6);
    // With no salary cap nobody minds what a player is paid.
    const open = { ...deal(bench, rich), capSettings: { ...extras.capSettings, noCap: true } };
    expect(price(bench, open)).toBeGreaterThanOrEqual(0);
    const cheap = { ...deal(bench, { ...rich, annualSalary: extras.capSettings.minSalary }), capSettings: open.capSettings };
    expect(price(bench, open)).toBeCloseTo(price(bench, cheap));
  });
  it('teams see it their own way, but never far from the market', () => {
    for (const p of byRating.filter((_, i) => i % 9 === 0)) {
      const market = price(p);
      if (market <= 0) continue;
      for (const t of league.teams.filter((_, i) => i % 4 === 0)) {
        const seen = playerPrice(p, league, extras, t.teamId);
        if (p.teamId !== t.teamId) { expect(seen).toBeGreaterThanOrEqual(market * 0.74); expect(seen).toBeLessThanOrEqual(market * 1.09); }
        else expect(seen).toBeGreaterThanOrEqual(p.morale?.tradeRequest ? market * 0.84 : market * 0.95);
      }
    }
    const leader = byRating.find(p => isProtectedCornerstone(p, league, p.teamId!))!;
    expect(playerPrice(leader, league, extras, leader.teamId!)).toBeGreaterThan(price(leader) * 1.2);
  });
  it('two stars can still change places: the newcomer takes over as the leader', () => {
    const leaders = byRating.filter(p => isProtectedCornerstone(p, league, p.teamId!)).slice(0, 6), [a, b] = leaders;
    const plain = playerPrice(b, league, extras, a.teamId!), welcomed = arrivals(league, extras, a.teamId!, [b], [a])[0];
    expect(welcomed).toBeCloseTo(price(b) >= price(a) * 0.85 ? plain * LEADER_PREMIUM : plain);
    expect(arrivals(league, extras, a.teamId!, [byRating[200]], [a])[0]).toBeCloseTo(playerPrice(byRating[200], league, extras, a.teamId!));
  });
});

describe('packages', () => {
  it('add up the same in any order and any number of steps', () => {
    expect(together([40, 12, 9])).toBeCloseTo(together([9, 40, 12]));
    expect(together([together([40, 12]), 9])).toBeCloseTo(together([40, 12, 9]));
    expect(together([20, 20])).toBeGreaterThan(20);
    expect(together([20, 20])).toBeLessThan(40);
  });
  it('a pile of bench players never reaches a star, however many there are', () => {
    for (const n of [3, 5, 10, 40]) { const side = weigh([80], Array(n).fill(9), n - 1); expect(side.receive).toBeLessThan(80 * 0.6); }
    expect(weigh([80], Array(12).fill(9)).pile).toBe(true);
    expect(weigh([80], [50, 12, 12, 12]).pile).toBe(false);
    expect(weigh([20, 20, 20], [20, 20, 20]).receive).toBeCloseTo(weigh([20, 20, 20], [20, 20, 20]).give);
  });
  it('a burden coming in is a cost and one going out a relief', () => {
    expect(weigh([20], [20, -8]).give).toBe(28);
    expect(weigh([20, -8], [20]).receive).toBe(28);
  });
});

describe('draft picks on the same scale', () => {
  const ranking = strengthRanking(league), first = (team: string, year = 0) => tradeableFuturePicks(extras, team).filter(p => p.round === 1).sort((a, b) => a.year - b.year)[year];
  it('a bad team\'s first is worth more than a good one\'s, and the further out the less they differ', () => {
    const good = ranking[0], bad = ranking.at(-1)!, gap = (y: number) => pickPrice(league, first(bad, y), '') - pickPrice(league, first(good, y), '');
    expect(gap(0)).toBeGreaterThan(3);
    expect(gap(3)).toBeLessThan(gap(0) / 2);
    expect(pickPrice(league, first(bad), '')).toBeLessThan(45);
    const second = tradeableFuturePicks(extras, bad).find(p => p.round === 2)!;
    expect(pickPrice(league, second, '')).toBeLessThan(pickPrice(league, first(good), '') / 2);
  });
  it('protection and swaps cost what they take away', () => {
    const pick = first(ranking.at(-1)!), kept = { ...pick, protection: { topN: 8, label: 'Top-8 Protected' } };
    expect(pickPrice(league, kept, '')).toBeLessThan(pickPrice(league, pick, ''));
    expect(pickPrice(league, kept, '')).toBeGreaterThan(pickPrice(league, pick, '') * 0.4);
    const giver = ranking.at(-1)!, taker = ranking[0], swap = swappablePicks(extras, giver, taker)[0];
    const right = futureAssetValue(league, extras, SWAP + swap.id, '', taker), whole = futureAssetValue(league, extras, swap.id, '');
    expect(right).toBeGreaterThan(0);
    expect(right).toBeLessThan(whole);
    expect(futureAssetValue(league, extras, SWAP + swappablePicks(extras, taker, giver)[0].id, '', giver)).toBeLessThan(right);
  });
  it('falls from slot to slot on draft night', () => {
    const slots = Array.from({ length: 60 }, (_, i) => slotPrice(league, i, ''));
    for (let i = 1; i < 60; i++) expect(slots[i]).toBeLessThanOrEqual(slots[i - 1]);
    expect(slots[0]).toBeGreaterThan(slots[29] * 5);
  });
});

describe('deals', () => {
  const others = (id: string) => league.teams.filter(t => t.teamId !== id);
  it('no team gives a prime star for bench pieces, whichever team asks', () => {
    const stars = byRating.slice(0, 40).filter(p => p.age <= 31);
    for (const me of league.teams.filter((_, i) => i % 6 === 0)) for (const star of stars) {
      if (star.teamId === me.teamId) continue;
      const bench = me.seasons.filter(p => displayOverall(p) <= displayOverall(star) - 14 && p.age >= 24).sort((a, b) => displayOverall(b) - displayOverall(a)).map(p => p.playerId);
      const seconds = tradeableFuturePicks(extras, me.teamId).filter(p => p.round === 2).map(p => p.id);
      for (const n of [2, 4, bench.length]) expect(aiAccepts(league, free, { teamAId: me.teamId, teamBId: star.teamId!, playersFromA: bench.slice(0, n), playersFromB: [star.playerId], picksFromA: seconds, picksFromB: [] }, me.teamId), `${star.playerId} for ${n} of ${me.teamId}`).toBe(false);
    }
  });
  it('a deal the game suggests is accepted when you build it by hand, and a throw-in never spoils it', { tags: 'long' }, () => {
    let suggested = 0, thrown = 0;
    for (const me of league.teams.filter((_, i) => i % 7 === 0)) for (const target of byRating.filter((p, i) => i % 11 === 0 && p.teamId !== me.teamId).slice(0, 26)) {
      const them = target.teamId!;
      for (const { proposal } of findTradesFor(league, extras, me.teamId, target.playerId).trades) {
        suggested++;
        const hand: TradeProposal = { ...proposal, playersFromA: [...proposal.playersFromA].reverse(), picksFromA: [...proposal.picksFromA ?? []].reverse() };
        const mood = (p: TradeProposal) => tradeMood(evaluateTradeSides(league, extras, p).b, toleranceFor(league, extras, them)).mood;
        expect(aiAccepts(league, extras, hand, me.teamId)).toBe(true);
        expect(['thinking', 'happy', 'thrilled']).toContain(mood(hand));
        for (const p of me.seasons) {
          const worth = playerPrice(p, league, extras, them);
          if (hand.playersFromA.includes(p.playerId) || worth < 0 || worth > 3) continue;
          thrown++;
          expect(['thinking', 'happy', 'thrilled'], `${target.playerId} with ${p.playerId} thrown in`).toContain(mood({ ...hand, playersFromA: [...hand.playersFromA, p.playerId] }));
        }
      }
    }
    expect(suggested).toBeGreaterThan(60);
    expect(thrown).toBeGreaterThan(300);
  });
  it('a full roster makes a crowd cost a little, never more than a tenth', () => {
    const plain = weigh([20], [18, 3, 1]), full = weigh([20], [18, 3, 1], 2);
    expect(full.receive).toBeLessThan(plain.receive);
    expect(full.receive).toBeGreaterThanOrEqual(plain.receive * 0.9);
    expect(weigh([2], [2, 0, 0, 0, 0], 4).receive).toBeGreaterThanOrEqual(2 * 0.9);
  });
  it('says why: a pile of role players, or what they would get back', () => {
    const star = byRating.find(p => p.age <= 30 && !isUntouchableProspect(p, league, p.teamId!))!, me = others(star.teamId!)[0], small = [...me.seasons].sort((a, b) => displayOverall(b) - displayOverall(a)).slice(4, 14).map(p => p.playerId);
    const no = validateTrade(league, free, { teamAId: me.teamId, teamBId: star.teamId!, playersFromA: small, playersFromB: [star.playerId] }, me.teamId).reasons.join(' ');
    expect(no).toContain(`Role players don't add up to ${star.playerId}`);
    const notes = priceNotes(byRating[0], league, extras);
    expect(notes[0]).toEqual({ text: `${displayOverall(byRating[0])} rated, the best in the league`, up: true });
    const old = everyone.find(p => p.age >= 36);
    if (old) expect(priceNotes(old, league, extras).map(n => n.text).join(' ')).toMatch(/years old/);
  });
  it('the difficulty setting still decides how much they bend', () => {
    const level = (difficulty: 'easy' | 'normal' | 'hard') => ({ ...free, tradeSettings: { ...free.tradeSettings, difficulty } });
    let easyOnly = 0;
    for (const p of byRating.slice(30, 160)) {
      const me = others(p.teamId!)[0], offer: TradeProposal = { teamAId: me.teamId, teamBId: p.teamId!, playersFromA: [], playersFromB: [p.playerId], picksFromB: [] };
      for (const mine of me.seasons) {
        const o = { ...offer, playersFromA: [mine.playerId] }, sides = evaluateTradeSides(league, free, o).b, ratio = sides.receive / sides.give;
        if (ratio < 0.75 || ratio > 0.85) continue;
        if (!validateTrade(league, level('easy'), o, me.teamId).valid) continue; // a veto, not the price
        easyOnly++;
        expect(validateTrade(league, level('hard'), o, me.teamId).valid).toBe(false);
      }
    }
    expect(easyOnly).toBeGreaterThan(3);
  });
});

describe('word gets around', () => {
  const me = league.teams[0].teamId, them = league.teams[1].teamId;
  it('winning trade after trade makes every GM ask for more, until it wears off', () => {
    const before = toleranceFor(league, extras, them), after = noteBargain(league, extras, 60, 40);
    expect(wariness(league, after)).toBe(20);
    expect(toleranceFor(league, after, them)).toBeCloseTo(before - 0.2);
    const later = { ...league, schedule: league.schedule.map(g => g.round < 15 ? { ...g, played: true } : g) };
    expect(wariness(later, after)).toBeLessThan(17);
    expect(wariness({ ...league, season: '2027' }, after)).toBe(10);
    expect(wariness(league, noteBargain(league, after, 40, 60))).toBeLessThan(10);
    expect(noteBargain(league, extras, 40, 60)).toBe(extras);
    expect(JSON.stringify(after.gmTrust).length).toBeLessThan(80);
  });
  it('a forced trade teaches nobody anything, a real one is noted', () => {
    const star = [...league.teams[1].seasons].sort((a, b) => price(b) - price(a))[0], bench = [...league.teams[0].seasons].sort((a, b) => price(a) - price(b))[0];
    const steal: TradeProposal = { teamAId: me, teamBId: them, playersFromA: [bench.playerId], playersFromB: [star.playerId] };
    expect(wariness(league, completeTrade(league, extras, steal, me, { forced: true }).extras)).toBe(0);
    const real = completeTrade(league, extras, steal, me);
    expect(wariness(real.league, real.extras)).toBeGreaterThan(20);
    expect(JSON.stringify(real.extras)).not.toContain('"price"');
  });
  it('directions still exist', () => { expect(new Set(league.teams.map(t => teamDirection(league, t.teamId))).size).toBe(3); });
});
