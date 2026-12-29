import type { League } from './league';
import type { GMLeagueExtras, TradeProposal } from './gm';
import { isTradeDeadlinePassed } from './gm';
import { talksClosed } from './tradeTalks';
import { gmProfile, toleranceFor } from './gmTalks';
import { firstValid, packagesFor, piecesOf } from './tradePackages';
import { tradeAssetValue } from './tradeValue';
import { tradeVeto } from './personality';
import { isStuck } from './sticky';

/*
 * Find me a trade: you name a player, his team says what it would take. The answers are real deals built from your
 * players and picks that his GM signs off on and the cap allows, the cheapest for you first.
 */
export interface FoundTrade { proposal: TradeProposal; /** Your side's cost as a share of what he is worth to you (1 = even). */ cost: number; label: string }
export interface FindResult { trades: FoundTrade[]; /** What his GM says. */ line: string; /** How far your best package gets when nothing works, 0 to 1. */ closest?: number }

export function findTradesFor(league: League, extras: GMLeagueExtras, userTeamId: string, playerId: string, max = 4): FindResult {
  const me = league.teams.find(t => t.teamId === userTeamId), them = league.teams.find(t => t.teamId !== userTeamId && t.seasons.some(p => p.playerId === playerId));
  const target = them?.seasons.find(p => p.playerId === playerId);
  if (!me || !them || !target) return { trades: [], line: `${playerId} isn't on another team right now.` };
  if (isTradeDeadlinePassed(league)) return { trades: [], line: 'The trade deadline has passed for this season.' };
  if (isStuck(target)) return { trades: [], line: `${playerId} is locked to ${them.name}.` };
  const gm = gmProfile(league, extras, them.teamId, userTeamId);
  if (talksClosed(league, extras, them.teamId)) return { trades: [], line: `${gm.name} isn't taking your calls right now. Try again in a few game days.` };
  const veto = tradeVeto(target, userTeamId, league);
  if (veto) return { trades: [], line: veto };
  const give = tradeAssetValue(target, league, extras, them.teamId), worth = tradeAssetValue(target, league, extras, userTeamId);
  const floor = give * (1 - toleranceFor(league, extras, them.teamId));
  const all = packagesFor(extras, piecesOf(league, extras, me, them.teamId), me, them, extras.contracts[playerId]?.annualSalary ?? 0);
  // Your own cost decides the order; fewer pieces break a tie.
  const enough = all.filter(p => p.taker >= floor).sort((a, b) => a.giver - b.giver || a.players.length + a.picks.length - b.players.length - b.picks.length);
  const found = firstValid(league, extras, userTeamId, enough, p => ({ teamAId: userTeamId, teamBId: them.teamId, playersFromA: p.players, playersFromB: [playerId], picksFromA: p.picks, picksFromB: [] }), max);
  const trades = found.map(({ pack, proposal }, i): FoundTrade => ({ proposal, cost: pack.giver / Math.max(1, worth),
    label: i === 0 ? 'Costs you the least' : !pack.players.length ? 'Picks only' : !pack.picks.length ? 'Players only' : 'Players and picks' }));
  const off = gm.offLimits.includes(playerId);
  if (trades.length) return { trades, line: off ? `${gm.name}: "${playerId} is off limits, unless it's a deal like one of these."` : `${gm.name}: "We'd listen. This is what it would take."` };
  const best = Math.max(0, ...all.map(p => p.taker));
  return { trades, closest: Math.min(0.99, best / Math.max(1, floor)), line: best >= floor || !all.length ? `${gm.name}: "The money doesn't work with anyone we'd want."` : `${gm.name}: "You don't have enough for ${playerId}${off ? '. We build around that player' : ''}."` };
}
