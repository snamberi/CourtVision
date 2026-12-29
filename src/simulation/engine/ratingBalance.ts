import { usesExtendedRatings } from './createAnything';
import { breaksLimits } from './limits';
import type { Attributes, GameSettings, PlayerSeason } from '../types';
import { isCareerGod } from './godMode';
import { calibrateOverallExact, calculateRatings } from './overall';

type RatingBalance = GameSettings['ratingBalance'];

/** Treat the increase in displayed OVR as a small on-court adjustment for ordinary players. */
export function competitiveRatingGain(player: PlayerSeason, sandbox: boolean, balance: RatingBalance): number {
  if (balance !== 'calibrated-v1' || (sandbox && breaksLimits(player)) || player.overall.mode === 'MANUAL' || usesExtendedRatings(player) || isCareerGod(player)) return 0;
  const { rawOverall } = calculateRatings(player, 'classic');
  if (rawOverall === undefined || !Number.isFinite(rawOverall)) return 0;
  return Math.max(0, Math.min(5, calibrateOverallExact(rawOverall) - rawOverall));
}

/** An existing usable skill benefits most. A player's weak spots and elite specialty still matter. */
export function addCompetitiveSkill(value: number, gain: number): number {
  if (!Number.isFinite(value) || value <= 25 || value >= 99 || gain <= 0) return value;
  return Math.min(99, value + gain * Math.min(1, (value - 25) / 30, (99 - value) / 12));
}

const SCORING = ['closeShot', 'drivingLayup', 'drivingDunk', 'midrange', 'longMidrange', 'threePoint', 'corner3', 'aboveBreak3',
  'catchAndShoot', 'pullUp3', 'postFade', 'postHook', 'postControl', 'finishing', 'shotIQ'] as const;
const CONTROL = ['ballHandling', 'ballSecurity', 'passing', 'passingAccuracy', 'passingIQ', 'decisionMaking'] as const;
const DEFENSE = ['defensiveIQ', 'defensiveAwareness', 'perimeterDefense', 'interiorDefense', 'helpDefense', 'contest', 'closeout',
  'steal', 'stealIQ', 'onBallSteal', 'passingLaneSteal', 'block', 'blockIQ', 'rimProtection', 'defensiveRebounding'] as const;

/** Mutates only the temporary copy used by the possession engine. */
export function balanceCourtSkills(attributes: Attributes, gain: number) {
  const { offense, defense } = attributes;
  for (const key of SCORING) offense[key] = addCompetitiveSkill(offense[key], gain * .65);
  for (const key of CONTROL) offense[key] = addCompetitiveSkill(offense[key], gain * .85);
  for (const key of DEFENSE) defense[key] = addCompetitiveSkill(defense[key], gain * .6);
  offense.offensiveRebounding = addCompetitiveSkill(offense.offensiveRebounding, gain * .6);
}
