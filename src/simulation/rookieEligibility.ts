import type { PlayerSeason } from './types';

/** A redshirt/DNP year is not a played season. Age and draft year are not evidence of experience. */
export function previousSeasonsPlayed(player: PlayerSeason): number {
  return new Set((player.careerHistory ?? [])
    .filter(h => h.season !== player.season && h.stats.gamesPlayed > 0)
    .map(h => h.season)).size;
}

/** Made in god mode, or brought in with a share code: no real career and no Career mode behind him. */
export const madeByYou = (player: PlayerSeason) => player.source === 'user' && !player.real && !player.careerPlayer;

export function isRookieEligible(player: PlayerSeason): boolean {
  // A grown player you made never came through a draft: he starts as the veteran he looks like.
  return previousSeasonsPlayed(player) === 0 && !(player.age >= 24 && !player.draftYear && madeByYou(player));
}
