import { CURRENT_HISTORICAL_ATTRIBUTES, NBA_HISTORY_DATASET } from './datasetInfo';
import { seedFor } from './historicalLeague';
import type { NbaHistory } from './nbaHistoryData';
import { buildRealPlayer, type RealPlayerSeed } from './realPlayers';
import type { GMLeagueExtras } from '../simulation/gm';
import type { League } from '../simulation/league';
import type { PlayerSeason } from '../simulation/types';

function matchesTemplate(saved: object, template: object): boolean {
  const entries = Object.entries(template);
  if (Object.keys(saved).length !== entries.length) return false;
  return entries.every(([key, expected]) => {
    const value = (saved as Record<string, unknown>)[key];
    return expected && typeof expected === 'object' && value && typeof value === 'object'
      ? matchesTemplate(value, expected)
      : value === expected;
  });
}

/** Upgrade old saved ratings only when the current player still matches a historical starting build. */
export function historicalAttributeUpgrade(h: NbaHistory) {
  const updatePlayer = (player: PlayerSeason, draft = false): PlayerSeason => {
    const real = player.real;
    if (!real || real.attributeModel === CURRENT_HISTORICAL_ATTRIBUTES || real.dataset !== NBA_HISTORY_DATASET || real.fallbackSince || real.rating.kind === 'interpolated'
        || player.source !== 'historical' || player.lockRatings || player.lockedRatings?.length || player.ownDevelopment
        || player.overall.mode !== 'AUTO' || player.highRatings || player.extendedCareerRatings || player.pendingSeasonAttributes || player.deferredTraining) return player;
    const identity = h.byId.get(real.id);
    if (!identity) return player;
    const end = player.importedFrom?.season ?? real.rating.startYear + 1;
    const profileEnds = draft ? [end, end + 1] : player.importedFrom ? [end - 1, end, end - 2] : [end - 1, end - 2, end];
    const base = seedFor(h, identity, end, profileEnds, real.attributeModel ?? 'legacy');
    // Draft-only profiles (no NBA minutes) may carry a draft-slot rating rather than a season reference.
    const build = (seed: RealPlayerSeed) => buildRealPlayer({ ...seed, rating: real.rating }, player.season, player.teamId, player.age, real.rating.ovr, real.dataset);
    const old = build(base);
    if (!matchesTemplate(player.attributes, old.attributes) || !matchesTemplate(player.tendencies, old.tendencies)) return player;
    const updated = build(seedFor(h, identity, end, profileEnds));
    return {
      ...player, attributes: updated.attributes, tendencies: updated.tendencies,
      ballHandlerPriority: player.ballHandlerPriority === old.ballHandlerPriority ? updated.ballHandlerPriority : player.ballHandlerPriority,
      archetypeLabel: player.archetypeLabel === old.archetypeLabel ? updated.archetypeLabel : player.archetypeLabel,
      real: { ...real, caps: updated.real!.caps, impact: updated.real!.impact,
        attributeModel: updated.real!.attributeModel, attributeSeason: updated.real!.attributeSeason, referenceOffset: updated.real!.referenceOffset },
    };
  };
  const updateSeed = <T extends RealPlayerSeed>(saved: T): T => {
    if (saved.attributeModel === CURRENT_HISTORICAL_ATTRIBUTES) return saved;
    const player = h.byId.get(saved.id);
    const end = saved.rating.startYear + 1;
    const profile = player && saved.profile ? seedFor(h, player, end, [end]).profile : null;
    return { ...saved, profile, attributeModel: CURRENT_HISTORICAL_ATTRIBUTES };
  };
  const updateSeeds = <T extends RealPlayerSeed>(groups: Record<string, T[]>): Record<string, T[]> =>
    Object.fromEntries(Object.entries(groups).map(([year, seeds]) => [year, seeds.map(updateSeed)]));

  return {
    league(league: League): League {
      if (!league.historical || league.historical.attributeModel === CURRENT_HISTORICAL_ATTRIBUTES) return league;
      return { ...league, teams: league.teams.map(team => ({ ...team, seasons: team.seasons.map(p => updatePlayer(p)) })),
        historical: { ...league.historical, attributeModel: CURRENT_HISTORICAL_ATTRIBUTES,
          futureClasses: updateSeeds(league.historical.futureClasses), futureDebuts: updateSeeds(league.historical.futureDebuts) } };
    },
    extras(extras: GMLeagueExtras): GMLeagueExtras {
      return { ...extras, freeAgents: extras.freeAgents.map(p => updatePlayer(p)),
        draftClass: extras.draftClass.map(prospect => ({ ...prospect, trueSeason: updatePlayer(prospect.trueSeason, true) })) };
    },
  };
}
