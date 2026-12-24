import { usesExtendedRatings } from './createAnything';
import type { GameSettings, PlayerSeason } from '../types';
import { heightOverallContribution } from './effective';
import { blendHistoricalOverall, carriedImpact, historicalImpactFor, historicalReboundingCredit, roleSkillOverall, usesCurrentBalance, usesRecordedRates, usesSpecialistBalance } from './playerImpact';

export interface RatingBreakdown {
  overall: number;
  offensiveRating: number;
  defensiveRating: number;
  shootingRating: number;
  creationRating: number;
  playmakingRating: number;
  reboundingRating: number;
  physicalRating: number;
  /** Unrounded, unclamped composite (before any manual override). */
  rawOverall?: number;
  exactOverall: number;
}

/** Compress the ordinary NBA range without changing the attributes used on the court. */
export function calibrateOverallExact(raw: number): number {
  return raw <= 35 ? 25 + (raw - 25) * 1.5
    : raw <= 50 ? raw + 5
    : raw < 85 ? 55 + (raw - 50) * (30 / 35)
    : raw;
}

export function calibrateOverall(raw: number): number {
  return Math.round(Math.max(25, Math.min(199, calibrateOverallExact(raw))));
}

const CALIBERS = [
  [80, 'Beyond historical NBA limits'], [75, 'Generational peak'], [70, 'All-time GOAT candidate'],
  [65, 'Legendary superstar'], [60, 'MVP caliber'], [55, 'All-NBA caliber'], [50, 'All-Star caliber'],
  [45, 'High-quality starter'], [40, 'Average starter / elite sixth man'], [35, 'Reliable rotation player'],
  [30, 'Bench player'], [20, 'Fringe NBA player'],
] as const;

export function playerCaliber(overall: number): string {
  return CALIBERS.find(([minimum]) => overall >= minimum)?.[1] ?? 'Below NBA caliber';
}

/** Computes the full Overall and sub-rating breakdown for a season. */
export function calculateRatings(season: PlayerSeason, balance?: GameSettings['ratingBalance']): RatingBreakdown {
  const off = season.attributes.offense;
  const def = season.attributes.defense;
  const men = season.attributes.mental;
  const phys = season.attributes.physical;

  const shootingRating = (off.threePoint + off.midrange + off.closeShot + off.freeThrow) / 4;
  const creationRating = (off.ballHandling + off.pullUp3 + off.finishing + men.confidence) / 4;
  const playmakingRating = (off.passing + off.passingIQ + off.decisionMaking) / 3;
  const offensiveRating = (shootingRating + creationRating + playmakingRating) / 3;

  const defensiveRating = (def.perimeterDefense + def.interiorDefense + def.steal + def.block + def.defensiveIQ) / 5;
  const reboundingRating = (off.offensiveRebounding + def.defensiveRebounding) / 2;
  const physicalRating = (phys.speed + phys.strength + phys.stamina + phys.vertical) / 4;

  const heightBonus = heightOverallContribution(phys.heightInches);
  const mentalBlend = (men.basketballIQ + men.consistency + men.clutch) / 3;

  const rawOverall =
    offensiveRating * 0.35 +
    defensiveRating * 0.25 +
    reboundingRating * 0.1 +
    physicalRating * 0.1 +
    mentalBlend * 0.2 +
    heightBonus;

  const manual = season.overall.mode === 'MANUAL' ? season.overall.manualOverall : undefined;
  let exactOverall = calibrateOverallExact(rawOverall);
  if (manual == null && usesCurrentBalance(balance) && !usesExtendedRatings(season) && !season.highRatings && Number.isFinite(rawOverall)) {
    const specialist = usesSpecialistBalance(balance);
    exactOverall = roleSkillOverall(season.attributes, exactOverall, specialist);
    const historical = historicalImpactFor(season);
    if (historical && rawOverall < 100) {
      const rebounding = specialist ? historicalReboundingCredit(historical.role) : 0;
      exactOverall = blendHistoricalOverall(exactOverall + rebounding, historical, historical.skillOverall);
    } else if (!historical && usesRecordedRates(balance) && rawOverall < 100) {
      exactOverall = Math.min(99, exactOverall + carriedImpact(season));
    }
  }
  exactOverall = manual ?? Math.max(25, Math.min(199, Number.isFinite(exactOverall) ? exactOverall : 25));
  const overall = manual ?? Math.round(exactOverall);

  return { overall, exactOverall, rawOverall, offensiveRating, defensiveRating, shootingRating, creationRating, playmakingRating, reboundingRating, physicalRating };
}

export function calculateOverall(season: PlayerSeason): number {
  return calculateRatings(season).overall;
}

/** Stored game values keep their common units across old saves and the new rating labels. */
export const OVERALL_OFFSET = 20;
export function displayRating(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.round(value - OVERALL_OFFSET)) : 0;
}

export function displayOverall(season: PlayerSeason): number {
  return season.overall.mode === 'MANUAL' && season.overall.manualOverall != null
    ? season.overall.manualOverall : displayRating(calculateOverall(season));
}

export function displayPotential(season: PlayerSeason): number {
  return Math.max(displayOverall(season), displayRating(season.development?.potential ?? 0));
}

export function displayRatingRange(low: number, high: number): string {
  const from = displayRating(low), to = displayRating(high);
  return from === to ? String(from) : `${from}–${to}`;
}

export function gameOverall(season: PlayerSeason, balance: GameSettings['ratingBalance']): number {
  return calculateRatings(season, balance).overall;
}

/** Historical source files store targets on the original scale. Fit their attributes to that scale. */
export function legacyOverall(season: PlayerSeason): number {
  if (season.overall.mode === 'MANUAL' && season.overall.manualOverall != null) return season.overall.manualOverall;
  return Math.round(Math.max(25, Math.min(199, calculateRatings(season, 'classic').rawOverall!)));
}

/**
 * A broader, unweighted "true overall" used by the league analytics page:
 * the plain average of literally every rated attribute the player has
 * (physical skill ratings, all offense, all defense, all mental), explicitly
 * excluding raw body measurements (height/weight/wingspan/standing reach —
 * different units, not skill ratings) and shot tendencies/badges (preferences,
 * not ability). This is intentionally a different number from the headline
 * `calculateOverall` used for roster/trade display, which is a hand-weighted
 * composite of a smaller set of marquee attributes.
 */
export function calculateFullAttributeOverall(season: PlayerSeason): number {
  const { physical, offense, defense, mental } = season.attributes;
  const physicalSkillFields = [physical.vertical, physical.speed, physical.acceleration, physical.strength, physical.agility, physical.balance, physical.stamina, physical.durability];
  const all = [
    ...physicalSkillFields,
    ...(Object.values(offense) as number[]),
    ...(Object.values(defense) as number[]),
    ...(Object.values(mental) as number[]),
  ];
  const avg = all.reduce((sum, v) => sum + v, 0) / all.length;
  return Math.round(Math.max(25, Math.min(199, avg)));
}
