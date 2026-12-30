import type { League } from './league';
import type { GMLeagueExtras, TradeProposal } from './gm';

/*
 * Your own untouchables: players of yours no team asks for. Offers, counters, suggested deals and rumors leave them
 * out. You can still put one in a deal yourself.
 */
export const isUntouchable = (extras: GMLeagueExtras, playerId: string) => !!extras.untouchables?.includes(playerId);

/** Marks a player as untouchable, or not any more. An untouchable comes off the trading block. */
export function toggleUntouchable(extras: GMLeagueExtras, playerId: string): GMLeagueExtras {
  const on = !isUntouchable(extras, playerId), rest = (extras.untouchables ?? []).filter(id => id !== playerId);
  return { ...extras, untouchables: on ? [...rest, playerId] : rest.length ? rest : undefined, tradeBlock: on ? extras.tradeBlock.filter(id => id !== playerId) : extras.tradeBlock };
}

/** Does this deal ask for someone you called untouchable? */
export const asksForUntouchable = (extras: GMLeagueExtras, p: TradeProposal) => !!extras.untouchables?.length && [...p.playersFromA, ...p.playersFromB].some(id => isUntouchable(extras, id));

/** Players who left your team drop off the list. */
export function keepUntouchables(league: League, extras: GMLeagueExtras, teamId: string | null): GMLeagueExtras {
  if (!extras.untouchables?.length || !teamId) return extras;
  const roster = new Set(league.teams.find(t => t.teamId === teamId)?.seasons.map(p => p.playerId));
  const left = extras.untouchables.filter(id => roster.has(id));
  return left.length === extras.untouchables.length ? extras : { ...extras, untouchables: left.length ? left : undefined };
}
