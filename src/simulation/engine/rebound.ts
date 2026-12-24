import type { Attributes } from '../types';
import type { AggregatedFlags } from './effective';
import type { RNG } from './rng';
import { createAnythingPower } from './createAnything';

export interface RebounderCandidate {
  playerId: string;
  attributes: Attributes;
  flags: AggregatedFlags;
  isOffense: boolean;
  historicalRate?: number;
  glass?: number;
}

/** Role-v5: rebounds go by rate, the share of the misses a player grabs while he is on the floor. Generated players get theirs from the rating. */
export const offensiveGlass = (rating: number, rate?: number) => rate ?? Math.max(1, (rating - 30) / 4.8);
export const defensiveGlass = (rating: number, rate?: number) => rate ?? Math.max(5.5, (rating - 28) / 2.05);

/** Calibrated so league-wide offensive rebound rate lands near the NBA's ~25% (it sat at ~47% without it). */
export const DEFENSIVE_POSITION_EDGE = 2.7;
const HEIGHT_PIVOT = 79, HEIGHT_POWER = 7;

function reboundPower(c: RebounderCandidate): number {
  const ratings = c.flags.createAnythingRatings;
  return ratings ? createAnythingPower(c.isOffense ? ratings.offense.offensiveRebounding : ratings.defense.defensiveRebounding) : 0;
}

/** Returns the playerId who secures the rebound. Missed-shot location subtly shifts weights. */
export function resolveRebound(
  candidates: RebounderCandidate[],
  missWasThree: boolean,
  rng: RNG,
  offenseFrequencyMult = 1,
  defenseFrequencyMult = 1,
  byRate = false,
): string {
  const weights = candidates.map((c) => {
    const reb = c.isOffense ? c.attributes.offense.offensiveRebounding : c.attributes.defense.defensiveRebounding;
    // Size wins rebounds: weight scales with height to the 7th power around 6'7" (a 7-footer ~1.5x, a 6'2" guard ~0.64x).
    // Past 7'0" each inch counts a little less (a 7'8" giant gets about 7 more boards than a 6'8" big, not 9).
    const rawHeight = Math.max(66, Math.min(96, c.attributes.physical.heightInches || HEIGHT_PIVOT));
    const height = Math.pow((rawHeight > 84 ? 84 + (rawHeight - 84) * 0.7 : rawHeight) / HEIGHT_PIVOT, HEIGHT_POWER);
    const vertical = c.attributes.physical.vertical * 0.05;
    const threeBonus = missWasThree && !c.isOffense ? 2 : 0; // long rebounds skew slightly toward defense
    // Superlinear so strong rebounders (usually bigs) clearly out-rebound guards, but not so steep that one big takes
    // every board: calibrated so the league leader lands near 13-14 per game and nobody averages 15+ (NBA 2023-24: 13.7).
    let w = (1 + Math.pow(Math.max(0, reb), 1.7) / 30 + vertical + threeBonus) * height;
    if (byRate && reb <= 99) {
      const rate = c.isOffense ? 1.09 * offensiveGlass(reb, c.historicalRate) : defensiveGlass(reb, c.historicalRate) + threeBonus * .25;
      // Size still matters a little beyond the rating for players without a recorded rate.
      const size = c.historicalRate != null ? 1 : Math.pow(rawHeight / HEIGHT_PIVOT, 2.5);
      return Math.max(.01, rate * size * c.flags.reboundMultiplier * (c.isOffense ? offenseFrequencyMult : defenseFrequencyMult) * (1 + 5 * reboundPower(c)));
    }
    if (c.historicalRate != null) {
      const usualRate = c.isOffense ? 5 : 20;
      w = .18 * w + .82 * 40 * Math.pow(c.historicalRate / usualRate, 1.2);
    } else if (c.glass != null) w *= 1 + .24 * c.glass;
    w *= c.flags.reboundMultiplier * (1 + 5 * reboundPower(c));
    // Defenders start between their man and the rim (box-out position): real offenses win only ~1 in 4 misses.
    if (!c.isOffense) w *= DEFENSIVE_POSITION_EDGE;
    w *= c.isOffense ? offenseFrequencyMult : defenseFrequencyMult;
    return Math.max(0.01, w);
  });
  // Ordinary superstars have a soft ceiling on their share of rebounds. Exceptional sandbox ratings can break it.
  const total = weights.reduce((a, b) => a + b, 0);
  candidates.forEach((c, i) => {
    const reb = c.isOffense ? c.attributes.offense.offensiveRebounding : c.attributes.defense.defensiveRebounding;
    if (reb > 99 && c.flags.reboundMultiplier === 1 && reboundPower(c) === 0) weights[i] = Math.min(weights[i], 0.45 * (total - weights[i]));
  });
  const idx = rng.weightedPick(weights);
  return candidates[idx].playerId;
}
