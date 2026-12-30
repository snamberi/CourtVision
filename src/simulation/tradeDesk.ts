import type { League } from './league';
import type { GMLeagueExtras, TradeProposal } from './gm';
import { SWAP, executeTrade, futureAssetLabel, tradePackageValue, validateTrade } from './gm';
import { isCash } from './tradeMoney';
import { marketPrice, together } from './pricing';
import { changeTrust, gmProfile, noteBargain, theirRatio, toleranceFor } from './gmTalks';
import { rivalOf } from './gmRivals';
import { reactToTrade } from './tradeReactions';
import { recordTalkRound, talkState, talksClosed, withTalks, type Counter } from './tradeTalks';
import { executeThreeTeam, threeTeamSides, type ThreeTeamTrade } from './threeTeamTrade';
import { futureAssetValue, tradeableFuturePicks } from './gm';

/*
 * The desk every trade of yours goes through, whichever page it was made on: the deal itself, what the other GM
 * thinks of you afterwards, what your fans, players and owner say, and the bidding war it may settle.
 */
type State = { league: League; extras: GMLeagueExtras };
const name = (league: League, id: string) => league.teams.find(t => t.teamId === id)?.name ?? id;
const settleBidding = (extras: GMLeagueExtras, league: League, userTeamId: string): GMLeagueExtras => {
  const war = extras.bidding;
  if (!war || league.teams.find(t => t.teamId === userTeamId)?.seasons.some(p => p.playerId === war.playerId)) return extras;
  const { bidding: _done, ...rest } = extras;
  return rest;
};

/** Makes a two-team trade. `forced` (god mode) skips what the other GM thinks, because nobody asked. `quiet`: a draft night deal, before anyone has a player to talk about. */
export function completeTrade(league: League, extras: GMLeagueExtras, proposal: TradeProposal, userTeamId: string | null, opts: { counter?: boolean; forced?: boolean; quiet?: boolean } = {}): State {
  const mine = userTeamId && (proposal.teamAId === userTeamId || proposal.teamBId === userTeamId);
  const ratio = mine ? theirRatio(league, extras, proposal, userTeamId) : 1;
  const done = executeTrade(league, extras, proposal);
  if (done.league === league || !mine) return done;
  const partner = proposal.teamAId === userTeamId ? proposal.teamBId : proposal.teamAId, isA = proposal.teamAId === userTeamId;
  let state: State = done;
  if (!opts.forced) {
    // The three GM rivals already remember the deal itself (gmRivals.ts).
    const deal = rivalOf(league, partner) ? 0 : ratio >= 1.15 ? 9 : ratio >= 1 ? 6 : ratio >= 0.93 ? 3 : 0;
    state = changeTrust(state.league, state.extras, partner, deal + (opts.counter ? 2 : 0));
    const { closedUntilRound: _open, ...calm } = talkState(state.league, state.extras, partner);
    if (calm.rounds || calm.last) state = { ...state, extras: withTalks(state.league, state.extras, partner, { rounds: 0 }) };
    const a = tradePackageValue(league, extras, proposal.teamAId, proposal.playersFromA, proposal.picksFromA, proposal.currentPicksFromA, proposal.teamBId), b = tradePackageValue(league, extras, proposal.teamBId, proposal.playersFromB, proposal.picksFromB, proposal.currentPicksFromB, proposal.teamAId);
    state = { ...state, extras: noteBargain(state.league, state.extras, isA ? b : a, isA ? a : b) };
  }
  if (opts.quiet) return state;
  const real = (ids: string[] = []) => ids.filter(id => !id.startsWith(SWAP) && !isCash(id)).length;
  state = reactToTrade(league, state.league, state.extras, userTeamId, name(league, partner), real(isA ? proposal.picksFromB : proposal.picksFromA), real(isA ? proposal.picksFromA : proposal.picksFromB));
  return { league: state.league, extras: settleBidding(state.extras, state.league, userTeamId) };
}

export function completeThreeTeam(league: League, extras: GMLeagueExtras, trade: ThreeTeamTrade, userTeamId: string | null, opts: { forced?: boolean } = {}): State {
  const sides = threeTeamSides(league, extras, trade, userTeamId);
  let state: State = executeThreeTeam(league, extras, trade);
  if (!userTeamId || !trade.teams.includes(userTeamId)) return state;
  if (!opts.forced) for (const side of sides) if (side.teamId !== userTeamId) state = changeTrust(state.league, state.extras, side.teamId, side.give > 0 && side.receive < side.give ? 2 : 5);
  if (!opts.forced) {
    const worth = (side: 'from' | 'to') => together(trade.moves.filter(m => m[side] === userTeamId).map(m => { const p = m.kind === 'player' && league.teams.find(t => t.teamId === m.from)?.seasons.find(s => s.playerId === m.id); return p ? marketPrice(p, league, extras) : futureAssetValue(league, extras, m.id, ''); }));
    state = { ...state, extras: noteBargain(state.league, state.extras, worth('to'), worth('from')) };
  }
  const picks = (side: 'from' | 'to') => trade.moves.filter(m => m.kind === 'pick' && !isCash(m.id) && m[side] === userTeamId).length;
  state = reactToTrade(league, state.league, state.extras, userTeamId, trade.teams.filter(id => id !== userTeamId).map(id => name(league, id)).join(' and '), picks('to'), picks('from'));
  return { league: state.league, extras: settleBidding(state.extras, state.league, userTeamId) };
}

/** A proposal the other GM turned down: a lowball costs trust and patience, a better offer than your last one earns a little. */
export function rejectedProposal(league: League, extras: GMLeagueExtras, proposal: TradeProposal, userTeamId: string): State & { line: string | null; closed: boolean } {
  const partner = proposal.teamAId === userTeamId ? proposal.teamBId : proposal.teamAId, gm = gmProfile(league, extras, partner), before = talkState(league, extras, partner);
  if (talksClosed(league, extras, partner)) return { league, extras, line: null, closed: true };
  const ratio = theirRatio(league, extras, proposal, userTeamId), last = Math.round(Math.min(2, ratio) * 100);
  const asked = proposal.teamAId === userTeamId ? proposal.playersFromB : proposal.playersFromA, off = asked.find(id => gm.offLimits.includes(id));
  if (ratio >= 1 - toleranceFor(league, extras, partner)) return { league, extras, line: null, closed: false }; // the money or a veto stopped it, not the price
  const lowball = ratio < 0.6, better = before.last != null && last > before.last + 3;
  let state = changeTrust(league, extras, partner, lowball ? -3 : better ? 1 : 0), closed = false;
  state = { ...state, extras: withTalks(state.league, state.extras, partner, { ...before, last }) };
  if (lowball) { const round = recordTalkRound(state.league, state.extras, partner); state = { ...state, extras: round.extras }; closed = round.closed; }
  if (closed) state = changeTrust(state.league, state.extras, partner, -4);
  return { ...state, closed, line: closed ? `${gm.name} has heard enough and hangs up. Try again in a few game days.`
    : off ? `${gm.name}: "${off} is off limits. You'd have to blow us away."` : lowball ? `${gm.name}: "That isn't a serious offer."` : better ? `${gm.name}: "Closer. Keep going."` : null };
}

/** You turn their counter down, politely or not: a round of patience and a little trust. */
export function declineTalks(league: League, extras: GMLeagueExtras, partner: string): State & { closed: boolean } {
  const round = recordTalkRound(league, extras, partner), state = changeTrust(league, round.extras, partner, round.closed ? -4 : -1);
  return { ...state, closed: round.closed };
}

/**
 * "Add a little something": the other GM puts in the most he can still live with, a small piece of his own. It uses up
 * a round of his patience whether he says yes or no, and only a GM who isn't already at his limit says yes.
 */
export function askForMore(league: League, extras: GMLeagueExtras, proposal: TradeProposal, userTeamId: string): State & { counter: Counter | null; line: string; closed: boolean } {
  const isA = proposal.teamAId === userTeamId, partner = isA ? proposal.teamBId : proposal.teamAId, gm = gmProfile(league, extras, partner);
  const field = isA ? 'picksFromB' : 'picksFromA', given = proposal[field] ?? [], room = toleranceFor(league, extras, partner) * 0.5;
  const options = tradeableFuturePicks(extras, partner).filter(p => !given.includes(p.id)).map(p => ({ id: p.id, value: futureAssetValue(league, extras, p.id, partner) })).sort((a, b) => b.value - a.value);
  const add = options.find(o => { const p = { ...proposal, [field]: [...given, o.id] }; return theirRatio(league, extras, p, userTeamId) >= 1 - room && validateTrade(league, extras, p, userTeamId).valid; });
  const round = recordTalkRound(league, extras, partner);
  const state = changeTrust(league, round.extras, partner, round.closed ? -4 : add ? 0 : -1);
  if (round.closed) return { ...state, closed: true, counter: null, line: `${gm.name}: "You keep asking for more. Call me some other week."` };
  return add ? { ...state, closed: false, line: '', counter: { kind: 'add', proposal: { ...proposal, [field]: [...given, add.id] }, text: `${gm.name}: "Fine. We'll put in our ${futureAssetLabel(extras, add.id)}. That's it."` } }
    : { ...state, closed: false, counter: null, line: `${gm.name}: "That's the best we can do."` };
}
