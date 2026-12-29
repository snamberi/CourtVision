import type { League, LeagueTeam } from './league';
import type { GMLeagueExtras, TradeProposal } from './gm';
import { isTradeDeadlinePassed, validateTrade } from './gm';
import { toleranceFor } from './gmTalks';
import { firstValid, packagesFor, piecesOf, type Package } from './tradePackages';
import { playerTradeScore, teamDirection, tradeAssetValue } from './tradeValue';
import { displayOverall } from './engine/overall';
import { isStuck } from './sticky';
import type { PlayerSeason } from './types';

/*
 * A bidding war: you open the bidding on a star and the teams that want him bid against each other for four game days.
 * Everyone opens low. Each day the teams behind raise until they reach the most their GM would really give, then they
 * drop out. Every bid shown can be taken on the spot; when the bidding closes the last offers stand for three more
 * days. One war at a time, and a star who was shopped for nothing doesn't like it.
 */
export interface Bid { teamId: string; players: string[]; picks: string[]; /** Its worth to your team. */ value: number; out?: true; raised?: true }
export interface BiddingWar { playerId: string; season: string; /** Bidding days gone. */ day: number; /** The game day it last moved on. */ round: number; bids: Bid[] }
export const BIDDING_DAYS = 4, BIDDING_GRACE = 3, MAX_BIDDERS = 4;
/** How much of its limit a team shows on each day. */
const LEVEL = [0.72, 0.82, 0.91, 0.97, 1];
const nextRound = (league: League) => league.schedule.find(g => !g.played)?.round ?? -1;

export function biddingWar(league: League, extras: GMLeagueExtras, userTeamId: string | null): { war: BiddingWar; player: PlayerSeason; open: boolean; daysLeft: number } | null {
  const war = extras.bidding, player = war && war.season === (league.season ?? '') ? league.teams.find(t => t.teamId === userTeamId)?.seasons.find(p => p.playerId === war.playerId) : undefined;
  return war && player ? { war, player, open: war.day < BIDDING_DAYS, daysLeft: war.day < BIDDING_DAYS ? BIDDING_DAYS - war.day : BIDDING_DAYS + BIDDING_GRACE - war.day } : null;
}
/** The players of yours a bidding war makes sense for: the league's best fifth, and never one who is locked. */
export function biddingStars(league: League, userTeamId: string | null): PlayerSeason[] {
  const mine = league.teams.find(t => t.teamId === userTeamId);
  if (!mine) return [];
  const scores = league.teams.flatMap(t => t.seasons.map(p => playerTradeScore(p, league))).sort((a, b) => b - a), line = scores[Math.floor(scores.length * 0.2)] ?? 0;
  return mine.seasons.filter(p => !isStuck(p) && playerTradeScore(p, league) >= line).sort((a, b) => displayOverall(b) - displayOverall(a));
}
export const bidProposal = (userTeamId: string, playerId: string, bid: Pick<Bid, 'teamId' | 'players' | 'picks'>): TradeProposal => ({ teamAId: userTeamId, teamBId: bid.teamId, playersFromA: [playerId], playersFromB: bid.players, picksFromA: [], picksFromB: bid.picks });

/** Front offices bid in their own way: some pile up picks, some send players, and each keeps some of its firsts out of it. */
const BID_STYLE = { aggressive: { players: 3, picks: 1 }, balanced: { players: 2, picks: 2 }, conservative: { players: 1, picks: 3 } } as const;
const styleOf = (extras: GMLeagueExtras, teamId: string) => extras.teamPersonalities?.[teamId] ?? (['aggressive', 'balanced', 'conservative'] as const)[[...teamId].reduce((n, c) => n * 7 + c.charCodeAt(0), 3) % 3];
function bidPieces(league: League, extras: GMLeagueExtras, them: LeagueTeam, userTeamId: string) {
  const pieces = piecesOf(league, extras, them, userTeamId, 11), firsts = pieces.filter(p => p.kind === 'pick' && p.id.includes('-R1-'));
  // Which years it holds on to is its own habit, so two teams rarely put up the same firsts.
  const habit = (id: string) => [...them.teamId, ...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) * 4937 % 9973;
  const kept = [...firsts].sort((x, y) => habit(x.id) - habit(y.id)).slice(0, Math.floor(firsts.length / 2)).map(p => p.id);
  return pieces.filter(p => !kept.includes(p.id));
}
/** What a team would put up for him at a share of its limit: the package you'd like best. */
function offerAt(league: League, extras: GMLeagueExtras, userTeamId: string, teamId: string, player: PlayerSeason, level: number, atLeast = 0): Bid | null {
  const me = league.teams.find(t => t.teamId === userTeamId)!, them = league.teams.find(t => t.teamId === teamId);
  if (!them) return null;
  const limit = tradeAssetValue(player, league, extras, teamId) / (1 - toleranceFor(league, extras, teamId)) * level;
  const options = packagesFor(extras, bidPieces(league, extras, them, userTeamId), them, me, extras.contracts[player.playerId]?.annualSalary ?? 0, BID_STYLE[styleOf(extras, teamId)])
    .filter((p: Package) => p.giver <= limit && p.taker > atLeast).sort((a, b) => b.taker - a.taker || a.giver - b.giver);
  const best = firstValid(league, extras, userTeamId, options, p => bidProposal(userTeamId, player.playerId, { teamId, players: p.players, picks: p.picks }), 1, 25)[0];
  return best ? { teamId, players: best.pack.players, picks: best.pack.picks, value: Math.round(best.pack.taker) } : null;
}

/** Opens the bidding: the four teams with the most to gain show a first offer. */
export function openBidding(league: League, extras: GMLeagueExtras, userTeamId: string, playerId: string): { extras: GMLeagueExtras; reason?: string } {
  const player = biddingStars(league, userTeamId).find(p => p.playerId === playerId);
  if (!player) return { extras, reason: 'Teams only fight over a star of yours.' };
  if (isTradeDeadlinePassed(league)) return { extras, reason: 'The trade deadline has passed for this season.' };
  if (biddingWar(league, extras, userTeamId)) return { extras, reason: 'One bidding war at a time.' };
  // The keenest first: who values him most against what he costs, contenders ahead of the rest.
  const keen = league.teams.filter(t => t.teamId !== userTeamId && !league.online?.humans.includes(t.teamId)).map(t => ({ id: t.teamId, want: tradeAssetValue(player, league, extras, t.teamId) * (teamDirection(league, t.teamId) === 'contender' ? 1.1 : 1) })).sort((a, b) => b.want - a.want);
  const bids: Bid[] = [];
  // An older star on a big contract is hard to match, so when nobody can open low they open near their limit.
  for (const level of [LEVEL[0], LEVEL[3]]) for (const { id } of keen.slice(0, 14)) {
    if (bids.length >= (level === LEVEL[0] ? MAX_BIDDERS : 2)) break;
    const bid = bids.some(b => b.teamId === id) ? null : offerAt(league, extras, userTeamId, id, player, level);
    if (bid) bids.push(bid);
  }
  if (!bids.length) return { extras, reason: `Nobody can put a fair offer together for ${playerId} right now.` };
  bids.sort((a, b) => b.value - a.value);
  return { extras: { ...extras, tradeBlock: extras.tradeBlock.includes(playerId) ? extras.tradeBlock : [...extras.tradeBlock, playerId], bidding: { playerId, season: league.season ?? '', day: 0, round: nextRound(league), bids } } };
}

function nextDay(league: League, extras: GMLeagueExtras, userTeamId: string, war: BiddingWar, player: PlayerSeason): BiddingWar {
  const day = war.day + 1;
  // An offer that no longer works (a player moved, a bad week changed his price) is replaced, or comes off the table.
  const live = war.bids.flatMap((b): Bid[] => {
    if (validateTrade(league, extras, bidProposal(userTeamId, war.playerId, b), userTeamId).valid) return [b];
    const instead = offerAt(league, extras, userTeamId, b.teamId, player, LEVEL[Math.min(day, BIDDING_DAYS)]) ?? offerAt(league, extras, userTeamId, b.teamId, player, 1);
    return instead ? [instead] : [];
  });
  if (day > BIDDING_DAYS) return { ...war, day, bids: live };
  const top = Math.max(0, ...live.map(b => b.value));
  const bids = live.map((b): Bid => {
    const { raised: _raised, ...rest } = b;
    if (b.out || (b.value === top && live.length > 1 && day > 1)) return rest; // the leader waits to be beaten
    const better = offerAt(league, extras, userTeamId, b.teamId, player, LEVEL[day], b.value);
    if (better) return { ...better, raised: true };
    return day >= 3 && b.value < top ? { ...rest, out: true } : rest;
  });
  return { ...war, day, bids: bids.sort((a, b) => b.value - a.value) };
}

/** Moves the war on with the calendar. Returns the line worth telling, if anything happened. */
export function advanceBidding(league: League, extras: GMLeagueExtras, userTeamId: string | null): { league: League; extras: GMLeagueExtras; news?: string } {
  if (!extras.bidding) return { league, extras };
  const current = biddingWar(league, extras, userTeamId), { bidding: _war, ...without } = extras;
  if (!current || !userTeamId) return { league, extras: without };
  const now = nextRound(league), days = now < 0 || current.war.round < 0 ? 1 : now - current.war.round;
  if (days <= 0) return { league, extras };
  let war = current.war;
  const last = BIDDING_DAYS + BIDDING_GRACE;
  // The closing offers are never skipped past: a long sim stops the clock on the day the bidding closes.
  const until = Math.min(war.day < BIDDING_DAYS ? BIDDING_DAYS : last, war.day + days);
  while (war.day < until) war = nextDay(league, extras, userTeamId, war, current.player);
  war = { ...war, round: now };
  const closed = isTradeDeadlinePassed(league);
  if (war.day >= last || !war.bids.length || closed) {
    const sad = { ...league, teams: league.teams.map(t => t.teamId === userTeamId ? { ...t, seasons: t.seasons.map(p => p.playerId === war.playerId && p.morale ? { ...p, morale: { ...p.morale, score: Math.max(0, p.morale.score - 6) } } : p) } : t) };
    return { league: sad, extras: without, news: closed ? `The deadline ended the bidding for ${war.playerId}.` : `The offers for ${war.playerId} are off the table, and the player isn't happy about being shopped.` };
  }
  const name = (id: string) => league.teams.find(t => t.teamId === id)?.name ?? id, lead = war.bids[0];
  return { league, extras: { ...extras, bidding: war }, news: war.day === BIDDING_DAYS ? `The bidding for ${war.playerId} is over. ${name(lead.teamId)} made the best offer.` : `${name(lead.teamId)} lead the bidding for ${war.playerId}.` };
}
/** You call it off yourself: the teams move on, and so does the player. */
export function callOffBidding(extras: GMLeagueExtras): GMLeagueExtras {
  const { bidding: _war, ...rest } = extras;
  return rest;
}
