import type { Attributes, PlayerSeason } from '../types';
import { isCareerGod } from './godMode';
import { THREE_POINT_TYPES, type ShotType } from './shot';

export interface ImpactSkills {
  spacing: number;
  screening: number;
  rimHelp: number;
}

export function usesImpactPreview(player: PlayerSeason, enabled: boolean | undefined, sandbox: boolean): boolean {
  return !!enabled && !sandbox && player.overall.mode !== 'MANUAL'
    && !player.highRatings && !player.extendedCareerRatings && !isCareerGod(player);
}

const aboveBaseline = (value: number, baseline: number) => Math.max(0, Math.min(99, value) - baseline);

/** Uses the same effective ratings as the shot engine. Tendencies govern how often a skill can matter. */
export function impactSkills(attributes: Attributes, season: PlayerSeason, shots: Record<ShotType, number>): ImpactSkills {
  const { physical, offense, defense } = attributes;
  const { role } = season.tendencies;
  const shotVolume = Object.values(shots).reduce((sum, weight) => sum + Math.max(0, weight), 0);
  const threeShare = THREE_POINT_TYPES.reduce((sum, type) => sum + Math.max(0, shots[type]), 0) / Math.max(1, shotVolume);
  const shooting = (offense.threePoint * 2 + offense.catchAndShoot + (offense.corner3 + offense.aboveBreak3) / 2) / 4;
  return {
    spacing: aboveBaseline(shooting, 55) * Math.min(1, threeShare * 2) * .30,
    screening: aboveBaseline((physical.strength * 2 + physical.balance + offense.offensiveIQ) / 4, 45)
      * Math.min(1, Math.max(0, role.pnrScreener) / 80) * .32,
    rimHelp: aboveBaseline((defense.rimProtection * 2 + defense.helpDefense + defense.defensiveAwareness) / 4, 55) * .32,
  };
}

/** Experimental OVR anchors on net points per 100 possessions above a same-position fringe player. */
export function impactOverall(netPer100: number): number {
  const anchors = [[0, 40], [2, 50], [4, 60], [6, 70], [8, 80], [10, 90], [13, 100]] as const;
  const index = anchors.findIndex(([points]) => netPer100 < points);
  const upper = Math.max(1, index === -1 ? anchors.length - 1 : index);
  const [from, low] = anchors[upper - 1];
  const [to, high] = anchors[upper];
  return Math.max(25, Math.min(199, Math.round(low + (netPer100 - from) * (high - low) / (to - from))));
}
