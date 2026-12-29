import type { League } from './league';
import type { GMLeagueExtras, TradeProposal } from './gm';
import { futureAssetLabel, isTradeDeadlinePassed } from './gm';
import { talksClosed } from './tradeTalks';
import { gmProfile, toleranceFor } from './gmTalks';
import { firstValid, packagesFor, piecesOf } from './tradePackages';
import { playerPrice } from './pricing';
import { tradeVeto } from './personality';
import { isStuck } from './sticky';

/*
 * Find me a trade: you name a player, his team says what it would take. The answers are real deals built from your
 * players and picks that his GM signs off on and the cap allows, the cheapest for you first.
 */
export interface FoundTrade { proposal: TradeProposal; /** Your side's cost as a share of what the player is worth to you (1 = even). */ cost: number; /** What it is built around. */ label: string; cheapest?: true }
/** A deal that costs you more than this share of what you get isn't worth suggesting. */
export const FAIR_COST = 1.25;
export interface FindResult { trades: FoundTrade[]; /** What his GM says. */ line: string; /** How far your best package gets when nothing works, 0 to 1. */ closest?: number }

const inWords = (list: string[]) => list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0] ?? '';

export function findTradesFor(league: League, extras: GMLeagueExtras, userTeamId: string, playerId: string, max = 4): FindResult {
  const me = league.teams.find(t => t.teamId === userTeamId), them = league.teams.find(t => t.teamId !== userTeamId && t.seasons.some(p => p.playerId === playerId));
  const target = them?.seasons.find(p => p.playerId === playerId);
  if (!me || !them || !target) return { trades: [], line: `${playerId} isn't on another team right now.` };
  if (league.online?.humans.includes(them.teamId)) return { trades: [], line: `${them.name} are run by a friend. Build an offer and send it to them.` };
  if (isTradeDeadlinePassed(league)) return { trades: [], line: 'The trade deadline has passed for this season.' };
  if (isStuck(target)) return { trades: [], line: `${playerId} is locked to ${them.name}.` };
  const gm = gmProfile(league, extras, them.teamId, userTeamId);
  if (talksClosed(league, extras, them.teamId)) return { trades: [], line: `${gm.name} isn't taking your calls right now. Try again in a few game days.` };
  const veto = tradeVeto(target, userTeamId, league);
  if (veto) return { trades: [], line: veto };
  const give = playerPrice(target, league, extras, them.teamId), worth = playerPrice(target, league, extras, userTeamId);
  // A point to spare, so a deal suggested here still stands after a little haggling.
  const floor = give * (1.01 - toleranceFor(league, extras, them.teamId));
  const all = packagesFor(extras, piecesOf(league, extras, me, them.teamId), me, them, extras.contracts[playerId]?.annualSalary ?? 0);
  // Your own cost decides the order; fewer pieces break a tie.
  const works = all.filter(p => p.taker >= floor), fair = works.filter(p => p.giver <= worth * FAIR_COST);
  // Deals that are clearly bad for you are left out: you can still build one by hand.
  const cheapest = [...works].sort((a, b) => a.giver - b.giver)[0];
  const enough = fair.sort((a, b) => a.giver - b.giver || a.players.length + a.picks.length - b.players.length - b.picks.length);
  const found = firstValid(league, extras, userTeamId, enough, p => ({ teamAId: userTeamId, teamBId: them.teamId, playersFromA: p.players, playersFromB: [playerId], picksFromA: p.picks, picksFromB: [] }), max);
  const trades = found.map(({ pack, proposal }, i): FoundTrade => ({ proposal, cost: pack.giver / Math.max(1, worth),
    label: pack.players.length ? `Built around ${pack.head}` : `Built on ${futureAssetLabel(extras, pack.head)}`, ...(i === 0 ? { cheapest: true as const } : {}) }));
  const off = gm.offLimits.includes(playerId);
  if (trades.length) return { trades, line: off ? `${gm.name}: "${playerId} is off limits, unless it's a deal like one of these."` : `${gm.name}: "We'd listen. This is what it would take."` };
  if (cheapest) return { trades, line: `${gm.name}: "It would take ${inWords([...cheapest.players, ...(cheapest.picks.length ? [`your ${inWords(cheapest.picks.map(id => futureAssetLabel(extras, id)))}`] : [])])}." That's more than ${playerId} is worth to you, so it isn't suggested here.` };
  const best = Math.max(0, ...all.map(p => p.taker));
  return { trades, closest: Math.min(0.99, best / Math.max(1, floor)), line: best >= floor || !all.length ? `${gm.name}: "The money doesn't work with anyone we'd want."` : `${gm.name}: "You don't have enough for ${playerId}${off ? '. We build around that player' : ''}."` };
}
