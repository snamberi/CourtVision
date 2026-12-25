import type { GMLeagueExtras } from './gm';
import type { League } from './league';

export function draftQueueFor(league: League, extras: GMLeagueExtras, teamId: string) {
  const existing = extras.draftQueue?.[teamId];
  return existing?.season === (league.season ?? '') ? existing : { season: league.season ?? '', ids: [], useOnSim: false };
}

export function queuedDraftProspect(league: League, extras: GMLeagueExtras, controlledTeamId: string | null, onClock: string | null) {
  if (!controlledTeamId || onClock !== controlledTeamId) return undefined;
  const queue = draftQueueFor(league, extras, controlledTeamId);
  if (!queue.useOnSim) return undefined;
  const available = new Map(extras.draftClass.map(prospect => [prospect.playerId, prospect]));
  for (const id of queue.ids) {
    const prospect = available.get(id);
    if (prospect) return prospect;
  }
  return undefined;
}
