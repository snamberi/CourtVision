import type { Attributes, PlayerSeason } from '../types';
import { isCareerGod } from './godMode';
import { computeMakeProbability, THREE_POINT_TYPES, type ShotType } from './shot';
import type { AggregatedFlags } from './effective';

export interface ImpactSkills {
  spacing: number;
  screening: number;
  rimHelp: number;
}

export interface HistoricalRole {
  shotRate: number;
  assistRate: number;
  threeShare?: number;
  twoAccuracy?: number;
  threeAccuracy?: number;
  offensiveReboundRate?: number;
  defensiveReboundRate?: number;
}

export interface HistoricalCourtRole extends HistoricalRole {
  neutralTwo: number;
  neutralThree: number;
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
export function historicalImpactOverall(netPer100: number, error: number, bpm: number | null, nbaMinutes: number, roleEvidence = 0): number {
  // NBA box plus/minus is relative to average. A -2 BPM rotation replacement anchors the 40 band.
  const historical = bpm == null ? undefined : bpm + 2 + Math.max(0, Math.min(3.5, roleEvidence));
  const sampleWeight = nbaMinutes / (nbaMinutes + 500);
  const simWeight = historical === undefined ? 1 : Math.min(.30, .08 + .65 * (1 - sampleWeight)) / (1 + error ** 2 / 16);
  const impact = historical === undefined ? netPer100 : historical * (1 - simWeight) + netPer100 * simWeight;
  const anchors = [[0, 40], [2, 55], [4, 65], [6, 74], [8, 82], [10, 89], [12, 94], [15, 99]] as const;
  const index = anchors.findIndex(([points]) => impact < points);
  const upper = Math.max(1, index < 0 ? anchors.length - 1 : index);
  const [from, low] = anchors[upper - 1];
  const [to, high] = anchors[upper];
  return Math.max(25, Math.min(99, Math.round(low + (impact - from) * (high - low) / (to - from))));
}

export function historicalCourtRole(role: HistoricalRole, attributes: Attributes, flags: AggregatedFlags,
  shots: Record<ShotType, number>): HistoricalCourtRole {
  let twoTotal = 0, twoWeight = 0, threeTotal = 0, threeWeight = 0;
  for (const [type, tendency] of Object.entries(shots) as [ShotType, number][]) {
    if (tendency <= 0) continue;
    const context = { type, fatigueLevel: .18, isClutch: false, isPlayoffs: false, shootingVariance: 0 };
    const neutral = .25 * computeMakeProbability(attributes, { ...context, contest: 'open' }, flags, .5)
      + .40 * computeMakeProbability(attributes, { ...context, contest: 'light' }, flags, .5)
      + .35 * computeMakeProbability(attributes, { ...context, contest: 'contested' }, flags, .5);
    if (THREE_POINT_TYPES.includes(type)) { threeTotal += neutral * tendency; threeWeight += tendency; }
    else { twoTotal += neutral * tendency; twoWeight += tendency; }
  }
  return { ...role, neutralTwo: twoWeight ? twoTotal / twoWeight : .50, neutralThree: threeWeight ? threeTotal / threeWeight : .35 };
}
