import type { League } from './league';
import { cashProblem, cashText, isCash, moveCash } from './tradeMoney';
import { isUntouchable } from './untouchables';
import type { GMLeagueExtras } from './gm';
import { futureAssetValue, isTradeDeadlinePassed, tradeCapProblem, tradeTolerance, tradeableFuturePicks, type TradeSideView } from './gm';
import { teamDirection } from './tradeValue';
import { arrivals, playerPrice, playersTooMany, weigh } from './pricing';
import { whyNot } from './priceTalk';
import { toleranceFor, wariness } from './gmTalks';
import { tradeVeto, withGrudge } from './personality';
import { closeStint } from './stints';
import { offTwoWay } from './twoWay';
import { numberNewcomers } from './jerseys';
import { appendHistoryEvent } from './playerHistory';
import { enforceSticky, stickyTradeProblems } from './sticky';
import type { PlayerSeason } from './types';

/*
 * Three- and four-team trades. Every asset (a player, a future pick or cash) moves from one team to another; each front office
 * judges only its own side: what it gives up against what it gets back, from its own situation, with the same
 * tolerance as two-team deals. A deal that one AI team won't sign off on gets a counter: the smallest addition
 * from your side that satisfies it.
 */

export interface AssetMove { kind: 'player' | 'pick'; id: string; from: string; to: string }
/** Three teams, or four. */
export interface ThreeTeamTrade { teams: string[]; moves: AssetMove[] }
export interface SideView extends TradeSideView { ok: boolean }

const playerOf = (league: League, m: AssetMove) => m.kind === 'player' ? league.teams.find(t => t.teamId === m.from)?.seasons.find(s => s.playerId === m.id) : undefined;
const playersOf = (league: League, moves: AssetMove[]) => moves.map(m => playerOf(league, m)).filter((p): p is PlayerSeason => !!p);
function assetValue(league: League, extras: GMLeagueExtras, m: AssetMove, viewer: string): number {
  if (m.kind === 'pick') return futureAssetValue(league, extras, m.id, viewer);
  const p = playerOf(league, m);
  return p ? playerPrice(p, league, extras, viewer) : 0;
}

/** Each team's own view of the deal. */
export function threeTeamSides(league: League, extras: GMLeagueExtras, trade: ThreeTeamTrade, userTeamId?: string | null): SideView[] {
  return trade.teams.map(teamId => {
    const out = trade.moves.filter(m => m.from === teamId), inc = trade.moves.filter(m => m.to === teamId);
    const sent = playersOf(league, out), got = playersOf(league, inc), picks = (list: AssetMove[]) => list.filter(m => m.kind === 'pick').map(m => assetValue(league, extras, m, teamId));
    const side = weigh([...sent.map(p => playerPrice(p, league, extras, teamId)), ...picks(out)], [...arrivals(league, extras, teamId, got, sent), ...picks(inc)], playersTooMany(extras, league.teams.find(t => t.teamId === teamId)?.seasons.length ?? 0, sent.length, got.length));
    const tolerance = userTeamId ? toleranceFor(league, extras, teamId) : tradeTolerance(extras);
    return { teamId, direction: teamDirection(league, teamId), ...side, ok: side.give <= 0 || side.receive >= side.give * (1 - tolerance) };
  });
}

const DIFFERENT = 'Choose different teams.';
/** What makes a deal impossible whoever agrees: a missing player, an asset sent twice, a team left out. Even a forced trade can't get past these. */
export function threeTeamAssetProblems(league: League, extras: GMLeagueExtras, trade: ThreeTeamTrade): string[] {
  const reasons: string[] = [];
  const name = (id: string) => league.teams.find(t => t.teamId === id)?.name ?? id;
  if (trade.teams.length < 3 || trade.teams.length > 4 || new Set(trade.teams).size !== trade.teams.length || trade.teams.some(id => !league.teams.some(t => t.teamId === id))) return [DIFFERENT];
  for (const id of trade.teams) {
    const out = trade.moves.filter(m => m.from === id), inc = trade.moves.filter(m => m.to === id);
    if (!out.length && !inc.length) reasons.push(`${name(id)} isn't part of the deal yet.`);
  }
  const seen = new Set<string>();
  for (const m of trade.moves) {
    if (seen.has(`${m.kind}:${m.id}`)) reasons.push('An asset cannot move twice.');
    seen.add(`${m.kind}:${m.id}`);
    if (m.from === m.to || !trade.teams.includes(m.from) || !trade.teams.includes(m.to)) reasons.push('Every asset has to go to one of the other teams.');
    if (m.kind === 'player' && !league.teams.find(t => t.teamId === m.from)?.seasons.some(p => p.playerId === m.id)) reasons.push(`${name(m.from)} no longer has ${m.id}.`);
    if (m.kind === 'pick' && isCash(m.id)) { const no = cashProblem(league, m.id, m.from, m.to); if (no) reasons.push(no); }
    else if (m.kind === 'pick' && !tradeableFuturePicks(extras, m.from).some(p => p.id === m.id)) reasons.push(`${name(m.from)} doesn't own that pick.`);
  }
  return [...new Set(reasons)];
}

/** Everything that stops the deal, from any team's side. `userTeamId`'s own value is that person's call, not a blocker. */
export function validateThreeTeam(league: League, extras: GMLeagueExtras, trade: ThreeTeamTrade, userTeamId?: string | null): string[] {
  const reasons = threeTeamAssetProblems(league, extras, trade);
  if (reasons[0] === DIFFERENT) return reasons;
  const name = (id: string) => league.teams.find(t => t.teamId === id)?.name ?? id;
  if (isTradeDeadlinePassed(league)) reasons.push('The trade deadline has passed for this season.');
  reasons.push(...stickyTradeProblems(league, trade.moves.filter(m => m.kind === 'player').map(m => m.id), []));
  // The same cap rules and the same star's say as any other trade.
  for (const team of league.teams.filter(t => trade.teams.includes(t.teamId))) {
    const ids = (side: 'from' | 'to') => trade.moves.filter(m => m.kind === 'player' && m[side] === team.teamId).map(m => m.id);
    const problem = tradeCapProblem(extras, team, ids('from'), ids('to'));
    if (problem) reasons.push(problem);
    for (const m of trade.moves) {
      const p = m.kind === 'player' && m.from === team.teamId ? team.seasons.find(s => s.playerId === m.id) : undefined, no = p && tradeVeto(p, m.to, league);
      if (no) reasons.push(no);
    }
  }
  for (const s of threeTeamSides(league, extras, trade, userTeamId)) if (!s.ok && s.teamId !== userTeamId) {
    const inc = trade.moves.filter(m => m.to === s.teamId);
    reasons.push(`${name(s.teamId)} would lose too much value. ${whyNot(league, extras, s, playersOf(league, trade.moves.filter(m => m.from === s.teamId)), playersOf(league, inc), inc.filter(m => m.kind === 'pick').length, userTeamId ? wariness(league, extras) : 0)}.`);
  }
  return [...new Set(reasons)];
}

/**
 * What it would take from your side: for each AI team still short, the cheapest of your assets that satisfies it
 * (or your most valuable one, if nothing single does), until everyone is on board. Up to four additions.
 */
export function threeTeamCounter(league: League, extras: GMLeagueExtras, trade: ThreeTeamTrade, userTeamId: string): { trade: ThreeTeamTrade; text: string } | null {
  if (!validateThreeTeam(league, extras, trade, userTeamId).every(r => r.includes('would lose too much value'))) return null;
  const me = league.teams.find(t => t.teamId === userTeamId)!;
  let current = trade;
  const added: AssetMove[] = [];
  for (let step = 0; step < 4; step++) {
    const unhappy = threeTeamSides(league, extras, current, userTeamId).filter(s => !s.ok && s.teamId !== userTeamId).sort((a, b) => (b.give - b.receive) - (a.give - a.receive))[0];
    if (!unhappy) break;
    const used = new Set(current.moves.map(m => `${m.kind}:${m.id}`));
    const options: AssetMove[] = [
      ...tradeableFuturePicks(extras, userTeamId).filter(p => !used.has(`pick:${p.id}`)).map(p => ({ kind: 'pick' as const, id: p.id, from: userTeamId, to: unhappy.teamId })),
      ...me.seasons.filter((p: PlayerSeason) => !used.has(`player:${p.playerId}`) && !p.stick && !isUntouchable(extras, p.playerId)).map(p => ({ kind: 'player' as const, id: p.playerId, from: userTeamId, to: unhappy.teamId })),
    ].sort((a, b) => assetValue(league, extras, a, unhappy.teamId) - assetValue(league, extras, b, unhappy.teamId));
    if (!options.length) return null;
    const satisfies = options.find(o => threeTeamSides(league, extras, { ...current, moves: [...current.moves, o] }, userTeamId).find(s => s.teamId === unhappy.teamId)!.ok);
    const pick = satisfies ?? options[options.length - 1];
    current = { ...current, moves: [...current.moves, pick] };
    added.push(pick);
  }
  if (!added.length || validateThreeTeam(league, extras, current, userTeamId).length) return null;
  const label = (m: AssetMove) => isCash(m.id) ? cashText(m.id) : m.kind === 'pick' ? (() => { const pk = (extras.futurePicks ?? []).find(p => p.id === m.id); return pk ? `your ${pk.year} ${pk.round === 1 ? 'first' : 'second'}-round pick` : 'a pick'; })() : m.id;
  const name = (id: string) => league.teams.find(t => t.teamId === id)?.name ?? id;
  return { trade: current, text: `To get everyone on board: ${added.map(m => `${label(m)} to ${name(m.to)}`).join(', ')}.` };
}

/** Moves every asset. Call validateThreeTeam first. */
export function executeThreeTeam(league: League, extras: GMLeagueExtras, trade: ThreeTeamTrade): { league: League; extras: GMLeagueExtras } {
  const name = (id: string) => league.teams.find(t => t.teamId === id)?.name ?? id;
  const players = trade.moves.filter(m => m.kind === 'player');
  const moving = new Map(players.map(m => [m.id, m]));
  const teams = league.teams.map(t => {
    if (!trade.teams.includes(t.teamId)) return t;
    const incoming = players.filter(m => m.to === t.teamId).map(m => {
      const p = league.teams.find(x => x.teamId === m.from)!.seasons.find(s => s.playerId === m.id)!;
      return appendHistoryEvent(withGrudge({ ...offTwoWay(closeStint(p, m.from)), teamId: t.teamId }, m.from, league.season), 'traded', `Traded from ${name(m.from)} to ${name(t.teamId)} (${trade.teams.length === 4 ? 'four' : 'three'}-team deal)`, t.teamId);
    });
    return { ...t, seasons: [...t.seasons.filter(p => !moving.has(p.playerId)), ...incoming] };
  });
  const contracts = { ...extras.contracts };
  for (const m of players) if (contracts[m.id]) contracts[m.id] = { ...contracts[m.id], teamId: m.to };
  const pickTo = new Map(trade.moves.filter(m => m.kind === 'pick').map(m => [m.id, m.to]));
  const futurePicks = (extras.futurePicks ?? []).map(p => pickTo.has(p.id) ? { ...p, currentOwnerTeamId: pickTo.get(p.id)! } : p);
  const settled = enforceSticky(numberNewcomers(league, { ...league, teams: moveCash(league, teams, trade.moves) }), { ...extras, contracts, futurePicks, tradeBlock: extras.tradeBlock.filter(id => !moving.has(id)), picksOnBlock: (extras.picksOnBlock ?? []).filter(id => !pickTo.has(id)) });
  return { league: settled.league, extras: settled.extras };
}
