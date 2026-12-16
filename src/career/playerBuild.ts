import type { PlayerSeason } from '../simulation/types';

/** The parts of a Career player that can start a new simulation. */
export type CareerPlayerBuild = Pick<PlayerSeason,
  'playerId' | 'age' | 'attributes' | 'positions' | 'tendencies' | 'minutes' | 'badges' | 'development' |
  'overall' | 'ballHandlerPriority' | 'jerseyNumber' | 'appearance' | 'firstName' | 'lastName' |
  'lockedRatings' | 'extendedCareerRatings' | 'careerGodMode' | 'careerGrowthSeasons'
>;

export function captureCareerPlayerBuild(player: PlayerSeason): CareerPlayerBuild {
  const {
    playerId, age, attributes, positions, tendencies, minutes, badges, development, overall,
    ballHandlerPriority, jerseyNumber, appearance, firstName, lastName, lockedRatings,
    extendedCareerRatings, careerGodMode, careerGrowthSeasons,
  } = player;
  return {
    playerId, age, attributes, positions, tendencies, minutes, badges, development, overall,
    ballHandlerPriority, jerseyNumber, appearance, firstName, lastName, lockedRatings,
    extendedCareerRatings, careerGodMode, careerGrowthSeasons,
  };
}
