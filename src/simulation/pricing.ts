import type { League } from './league';
import type { FutureDraftPick, GMLeagueExtras } from './gm';
import { computeAskingSalary } from './gm';
import type { PlayerSeason } from './types';
import { OVERALL_OFFSET, displayOverall, displayPotential } from './engine/overall';
import { currentSeasonAdvanced, type PlayerAdvanced } from './advancedStats';
import { strengthRanking } from './freeAgentDecision';
import { computeStandings } from './league';
import { isProtectedCornerstone, isUntouchableProspect, rosterFit, teamDirection, type TeamDirection } from './tradeValue';

/*
 * What every player and every pick is worth in a trade. One scale for all of it, used by every kind of deal:
 *
 *   100 = a true star of this league (its top players, one for every three teams) in his prime on a normal contract.
 *
 * A price is what he should bring over the next five seasons: how far his page rating stands above a man off the end of
 * the bench, steeply, because stars are scarce; how he should grow or fade (measured over many simulated seasons); how
 * long he is under contract, and what he is paid against what players like him ask. Then every team bends that market
 * price a little to its own situation, and a package is worth less than its pieces, so depth never adds up to a star.
 * Nothing here is saved: prices are worked out from the league as it stands.
 */

const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

// ---- The scale ----
export interface PriceScale { /** The rating of a tenth man: from here up a player is worth something. */ bench: number; /** The average rating of the league's stars. */ star: number }
const scaleCache = new WeakMap<League['teams'], PriceScale>();
export function priceScale(league: League): PriceScale {
  let scale = scaleCache.get(league.teams);
  if (!scale) {
    const all = league.teams.flatMap(t => t.seasons.map(displayOverall)).sort((a, b) => b - a), n = league.teams.length;
    const top = all.slice(0, Math.max(3, Math.round(n / 3))), star = top.reduce((sum, v) => sum + v, 0) / Math.max(1, top.length) || 70;
    // Never closer than 24 points: in a tiny or very even league a starter is still no star.
    scaleCache.set(league.teams, scale = { star, bench: Math.min(all[Math.min(all.length - 1, n * 10)] ?? star - 38, star - 24) });
  }
  return scale;
}
const STEEP = 2.4;
/** What one season at a rating is worth. `unsure`: how many points either way it could land; upside counts for more than downside. */
function seasonWorth(rating: number, scale: PriceScale, unsure = 0): number {
  const span = scale.star - scale.bench, z = Math.max(0, (rating - scale.bench) / span), spread = unsure / span;
  return 100 * (Math.pow(z, STEEP) + 1.68 * spread * spread * Math.pow(Math.max(z, spread), STEEP - 2));
}

// ---- Years to come ----
/** How a rating moves in the year after a given age, for someone who plays. */
const yearlyChange = (age: number) => age <= 20 ? 3.2 : age === 21 ? 3 : age === 22 ? 2.7 : age === 23 ? 2 : age === 24 ? 1.2 : age <= 29 ? -0.4 : age === 30 ? -1.7 : age <= 33 ? -2.7 : -3.3;
/** The ratings to expect over this season and the four after it, with the chance he is still playing. */
export function outlook(p: PlayerSeason, now = displayOverall(p)): { rating: number; here: number; unsure: number }[] {
  const out: { rating: number; here: number; unsure: number }[] = [], ceiling = displayPotential(p);
  let rating = now, here = 1;
  for (let k = 0; k < 5; k++) {
    out.push({ rating, here, unsure: (p.age <= 23 ? 1.5 : 0.8) * (k + 1) });
    const age = p.age + k, change = yearlyChange(age), room = ceiling - rating;
    // The closer he is to his ceiling the slower he grows; a big gap helps him along a little.
    rating += p.lockRatings ? 0 : change > 0 ? change * (clamp(room / 7, 0.35, 1) + clamp((room - 12) * 0.02, 0, 0.35)) : change;
    // The same odds the game retires players by.
    const late = age + 1 - 34;
    if (late > 0 && !(p.lockRatings && rating >= 50)) here *= age + 1 >= 41 ? 0 : 1 - clamp(0.06 * late * late - Math.max(0, rating + OVERALL_OFFSET - 55) * 0.01, 0, 0.97);
  }
  return out;
}

// ---- One player ----
/** How much each of the next five seasons counts: a contender buys this spring, a rebuilding team the years after. */
const SEASONS: Record<TeamDirection, number[]> = { contender: [1.6, 0.6, 0.36, 0.22, 0.13], middle: [1, 0.8, 0.62, 0.47, 0.35], rebuilding: [0.65, 0.8, 0.8, 0.7, 0.55] };
/** After his contract a team only has the first word with him, not the player. */
const AFTER_CONTRACT = 0.55, USUAL_YEARS = 3;
/** What a whole maximum salary saved (or wasted) for a season is worth. */
const MONEY = 20, WORST_CONTRACT = -15;

const leftCache = new WeakMap<League['schedule'], number>();
/** How much of this season is still to be won, playoffs included. */
function seasonLeft(league: League): number {
  const phase = league.seasonPhase ?? 'regular_season';
  if (phase !== 'regular_season') return phase === 'playoffs' ? 0.2 : 0.05;
  let left = leftCache.get(league.schedule);
  if (left == null) { left = league.schedule.length ? 1 - league.schedule.filter(g => g.played).length / league.schedule.length : 1; leftCache.set(league.schedule, left); }
  return 0.3 + 0.7 * left;
}

const advancedCache = new WeakMap<League['teams'], Map<string, PlayerAdvanced>>();
/** Playing above or below his rating moves it a little, two points at most. */
function form(p: PlayerSeason, league: League, rating: number): number {
  let current = advancedCache.get(league.teams);
  if (!current) advancedCache.set(league.teams, current = currentSeasonAdvanced(league));
  const now = current.get(p.playerId);
  // Early seasons can lack these numbers (NaN): only a season that recorded them counts.
  const adv = now && (p.seasonStats?.minutes ?? 0) >= 400 ? now
    : [...(p.careerHistory ?? [])].reverse().find(h => h.advanced && h.stats.minutes >= 800 && Number.isFinite(h.advanced.per) && Number.isFinite(h.advanced.ws48))?.advanced;
  if (!adv || !Number.isFinite(adv.per) || !Number.isFinite(adv.ws48)) return 0;
  const played = 46 + (adv.per - 15) * 1.1 + (adv.ws48 - 0.1) * 115;
  return clamp((played - rating) * 0.12, -2, 2);
}

/** His price for a team in a given situation, before anything about that team itself. Below zero his contract costs more than he brings. */
function priceFor(p: PlayerSeason, league: League, extras: GMLeagueExtras, dir: TeamDirection): number {
  const scale = priceScale(league), cap = extras.capSettings, contract = extras.contracts[p.playerId], years = contract ? Math.max(1, contract.yearsRemaining) : 1;
  const out = extras.contracts[p.playerId] || p.teamId ? league.injuries?.[p.playerId]?.gamesRemaining ?? 0 : 0, left = seasonLeft(league), ahead = Math.max(12, left * 82);
  const max = cap.salaryCap * cap.maxSalaryPctOfCap, money = cap.noCap ? 0 : cap.enforceCapOnTrades || cap.hardCapEnabled ? MONEY : MONEY / 2;
  let play = 0, pay = 0, usual = 0;
  for (const [k, year] of outlook(p, displayOverall(p) + form(p, league, displayOverall(p))).entries()) {
    const counts = SEASONS[dir][k] * (k ? 1 : left), missed = k === 0 ? Math.min(1, out / ahead) : k === 1 ? clamp((out - ahead) / 82, 0, 1) : 0;
    usual += counts * (k < USUAL_YEARS ? 1 : AFTER_CONTRACT);
    play += counts * year.here * (1 - missed) * (k < years ? 1 : AFTER_CONTRACT) * seasonWorth(year.rating, scale, year.unsure);
    if (contract && k < years && money && max > 0) pay += counts * clamp((computeAskingSalary(Math.round(year.rating) + OVERALL_OFFSET, cap) - contract.annualSalary) / max, -1, 0.6);
  }
  const worth = play / usual, saved = pay / usual * money;
  // A good contract lifts a player who can play; a bad one weighs on anyone, but never sinks a star.
  const price = Math.max(WORST_CONTRACT, worth + (saved > 0 ? Math.min(saved, worth * 0.6 + 0.5) : Math.max(saved, -(worth > 30 ? worth * 0.35 : 30))));
  // Nobody minds a small contract: less than a point of trouble is none.
  return price < 0 && price > -1 ? 0 : price;
}

/** Prices are asked for thousands of times while a page builds offers, so each league and set of contracts keeps its own. */
const priceCache = new WeakMap<League, WeakMap<GMLeagueExtras['contracts'], WeakMap<PlayerSeason, Map<string, number>>>>();
function remembered(league: League, extras: GMLeagueExtras, p: PlayerSeason, viewer: string, work: () => number): number {
  let byContracts = priceCache.get(league);
  if (!byContracts) priceCache.set(league, byContracts = new WeakMap());
  let byPlayer = byContracts.get(extras.contracts);
  if (!byPlayer) byContracts.set(extras.contracts, byPlayer = new WeakMap());
  let prices = byPlayer.get(p);
  if (!prices) byPlayer.set(p, prices = new Map());
  const cap = extras.capSettings, id = `${viewer}|${cap.noCap ? 1 : 0}${cap.enforceCapOnTrades ? 1 : 0}${cap.hardCapEnabled ? 1 : 0}${cap.salaryCap}`;
  let price = prices.get(id);
  if (price == null) prices.set(id, price = work());
  return price;
}

/**
 * What the league as a whole would pay for him: the number shown as his trade value. The keenest buyers set a price, as
 * in any auction: contenders keep an old star dear, rebuilding teams a teenager.
 */
export const marketPrice = (p: PlayerSeason, league: League, extras: GMLeagueExtras): number => remembered(league, extras, p, '', () =>
  Math.max(...(['middle', 'contender', 'rebuilding'] as const).map(dir => priceFor(p, league, extras, dir))));

/** The player a team is built around costs this much more. */
export const LEADER_PREMIUM = 1.3, PROSPECT_PREMIUM = 1.15;
/**
 * His price as one team sees it. Teams disagree, but only so far: nobody pays much over the market for someone else's
 * player, and nobody lets his own go much under it, however little use for him there is.
 */
export function playerPrice(p: PlayerSeason, league: League, extras: GMLeagueExtras, teamId: string): number {
  return remembered(league, extras, p, teamId, () => {
    const market = marketPrice(p, league, extras), mine = p.teamId === teamId;
    if (market <= 0) return market;
    const dir = teamDirection(league, teamId), asked = !!p.morale?.tradeRequest;
    const view = priceFor(p, league, extras, dir) * (1 + (rosterFit(p, league, teamId) - 1) * 0.6);
    if (!mine) return clamp(view, market * 0.75, market * (league.deadlineDay?.status === 'open' && dir === 'contender' ? 1.14 : 1.08));
    // Everyone knows a player who asked out has to be moved.
    if (asked) return market * 0.85;
    const price = clamp(view, market * (league.deadlineDay?.status === 'open' && dir === 'rebuilding' && p.age >= 29 ? 0.9 : 0.96), market * 1.2);
    return isProtectedCornerstone(p, league, teamId) ? price * LEADER_PREMIUM : isUntouchableProspect(p, league, teamId) ? price * PROSPECT_PREMIUM : price;
  });
}

/**
 * What a team sees in the players coming in. A team that parts with the one it is built around and gets a new one of
 * his class back prizes the newcomer the same way, so two stars can change places.
 */
export function arrivals(league: League, extras: GMLeagueExtras, teamId: string, incoming: PlayerSeason[], outgoing: PlayerSeason[]): number[] {
  const prices = incoming.map(p => playerPrice(p, league, extras, teamId)), leader = outgoing.find(p => isProtectedCornerstone(p, league, teamId));
  if (leader) {
    const near = marketPrice(leader, league, extras) * 0.85, best = incoming.reduce((top, p, i) => marketPrice(p, league, extras) >= near && (top < 0 || prices[i] > prices[top]) ? i : top, -1);
    if (best >= 0) prices[best] *= LEADER_PREMIUM;
  }
  return prices;
}

// ---- Draft picks ----
/** What the player taken at a slot is worth on his rookie deal, averaged over simulated drafts in three leagues (`at`: 0 the first pick, 1 the last of the round). The best of a small league's small class is no such prize. */
const slotWorth = (round: 1 | 2, at: number, teams: number) => round === 1 ? 5.5 + 40 * clamp(teams / 24, 0.3, 1) * Math.pow(1 - clamp(at, 0, 1), 4) : 1.2 + 2.2 * Math.pow(1 - clamp(at, 0, 1), 1.5);
const PICK_VIEW: Record<TeamDirection, number> = { contender: 0.88, middle: 1, rebuilding: 1.1 };
/** A pick on draft night, when its place is known. */
export function slotPrice(league: League, slot: number, viewer: string): number {
  const n = league.teams.length;
  if (!n || slot < 0 || slot >= n * 2) return 0;
  return slotWorth(slot < n ? 1 : 2, (slot % n) / Math.max(1, n - 1), n) * (viewer ? PICK_VIEW[teamDirection(league, viewer)] : 1);
}

/** Where a team's own pick should land, slot by slot: this season's record and roster say a lot about next summer and very little about the ones after. */
const landingCache = new WeakMap<League, Map<string, number[]>>();
function landing(league: League, teamId: string, yearsOut: number): number[] {
  let cache = landingCache.get(league);
  if (!cache) landingCache.set(league, cache = new Map());
  const key = `${teamId}|${yearsOut}`, known = cache.get(key);
  if (known) return known;
  const n = league.teams.length, far = Math.min(yearsOut, 4), middle = (n - 1) / 2;
  const row = computeStandings(league).find(r => r.teamId === teamId), games = row ? row.wins + row.losses : 0;
  const strength = strengthRanking(league), place = strength.indexOf(teamId), byRoster = place < 0 ? middle : n - 1 - place;
  const byRecord = clamp(middle + ((row?.winPct ?? 0.5) - 0.5) * 1.6 * n, 0, n - 1), trust = Math.min(0.75, games / 60);
  const now = byRecord * trust + byRoster * (1 - trust), mean = middle + (now - middle) * [0.85, 0.6, 0.4, 0.25, 0.15][far], spread = 1 + n * [0.09, 0.16, 0.21, 0.24, 0.25][far];
  const odds = Array.from({ length: n }, (_, i) => Math.exp(-0.5 * ((i - mean) / spread) ** 2)), all = odds.reduce((a, b) => a + b, 0);
  const out = odds.map(v => v / all);
  cache.set(key, out);
  return out;
}
const YEAR_WAIT: Record<TeamDirection, number> = { contender: 0.88, middle: 0.93, rebuilding: 0.96 };
const draftYear = (league: League) => parseInt((league.season ?? '2026').slice(0, 4), 10);

/** A future pick: the average over every slot it could land on, less for the wait and for the slots a protection keeps home. */
export function pickPrice(league: League, pick: FutureDraftPick, viewer: string, /** Its slot in the round, when god mode has set the order. */ slot = -1): number {
  const yearsOut = Math.max(0, pick.year - draftYear(league)), dir = viewer ? teamDirection(league, viewer) : 'middle', n = league.teams.length, odds = slot >= 0 ? league.teams.map((_, i) => i === slot ? 1 : 0) : landing(league, pick.originalTeamId, yearsOut);
  let worth = 0, kept = 0, all = 0;
  for (let i = 0; i < n; i++) {
    const at = slotWorth(pick.round, i / Math.max(1, n - 1), n);
    all += odds[i] * at;
    if (pick.protection && i < pick.protection.topN) kept += odds[i]; else worth += odds[i] * at;
  }
  // A protected pick that stays home comes a year later, with a looser protection.
  return (worth + kept * all * 0.75) * Math.pow(YEAR_WAIT[dir], yearsOut) * PICK_VIEW[dir];
}
/** The right to trade your first for theirs if theirs lands higher: only the good half of the gamble. */
export function swapPrice(league: League, theirs: FutureDraftPick, mine: FutureDraftPick | undefined, viewer: string): number {
  if (!mine) return 0;
  const yearsOut = Math.max(0, theirs.year - draftYear(league)), dir = viewer ? teamDirection(league, viewer) : 'middle', n = league.teams.length;
  const a = landing(league, theirs.originalTeamId, yearsOut), b = landing(league, mine.originalTeamId, yearsOut), worth = Array.from({ length: n }, (_, i) => slotWorth(1, i / Math.max(1, n - 1), n));
  let gain = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) gain += a[i] * b[j] * (worth[i] - worth[j]);
  return gain * Math.pow(YEAR_WAIT[dir], yearsOut) * PICK_VIEW[dir];
}

// ---- Packages ----
/*
 * Pieces count together less than one by one, by a rule that gives the same answer in any order and any number of
 * steps, so a chain of small deals can't turn depth into a star either.
 */
const TOGETHER = 1.35;
/** Over this price only a deal with a real centrepiece will do: the rest counts up to so many times the best piece. */
export const STAR_DEAL = 35;
const CENTREPIECE = 2.75;
/** A player too many has to be cut, which costs a little: never more than a tenth of what comes in, so a throw-in can't spoil a deal. */
const ROSTER_SPOT = 0.8, ROSTER_COST = 0.1;
/** How many players past its roster limit a trade leaves a team with. */
export const playersTooMany = (extras: GMLeagueExtras, roster: number, sent: number, got: number) => got > sent ? Math.min(got - sent, Math.max(0, roster - sent + got - extras.capSettings.maxRosterSize)) : 0;
export interface Weight { give: number; receive: number; /** The pieces coming in have no centrepiece near what goes out. */ pile: boolean; /** What making room on the roster takes off. */ cut: number }
export const together = (prices: number[]) => Math.pow(prices.reduce((n, v) => n + (v > 0 ? Math.pow(v, TOGETHER) : 0), 0), 1 / TOGETHER);
/** One team's side of a deal from the prices of what it sends and gets. A bad contract coming in is a cost, one going out a relief. */
export function weigh(out: number[], inc: number[], tooMany = 0): Weight {
  const good = (list: number[]) => list.filter(v => v > 0), burden = (list: number[]) => list.reduce((n, v) => n - Math.min(0, v), 0);
  const sent = good(out), got = good(inc), whole = together(sent), each = sent.reduce((a, b) => a + b, 0);
  // Giving up several good pieces for fewer thins a team out, so they don't come at the full package discount.
  const give = whole + (each - whole) * 0.5 * (sent.length > got.length && sent.length ? (sent.length - got.length) / sent.length : 0) + burden(inc);
  const sum = together(got), most = Math.max(STAR_DEAL, CENTREPIECE * Math.max(0, ...got)), counts = Math.min(sum, most), cut = Math.min(tooMany * ROSTER_SPOT, counts * ROSTER_COST);
  return { give, receive: counts - cut + burden(out), pile: sum > most && give > most, cut };
}
