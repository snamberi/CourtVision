import type { Attributes, GameSettings, PlayerSeason } from '../types';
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

export interface HistoricalImpactProfile {
  minutes: number;
  games: number;
  starts: number;
  bpm?: number;
  evidence: number;
  role?: HistoricalRole;
}

export interface HistoricalImpactSnapshot extends Omit<HistoricalImpactProfile, 'role'> {
  season: string;
  skillOverall: number;
  role?: HistoricalCourtRole;
}

export const usesCurrentBalance = (balance: GameSettings['ratingBalance']) => balance !== 'classic' && balance !== 'calibrated-v1';

export function historicalImpactFor(player: PlayerSeason): HistoricalImpactSnapshot | undefined {
  const impact = player.real?.impact;
  return impact?.season === player.season ? impact : undefined;
}

export function usesPlayerImpact(player: PlayerSeason, balance: GameSettings['ratingBalance'], sandbox: boolean): boolean {
  return usesCurrentBalance(balance) && !sandbox && !player.highRatings && !player.extendedCareerRatings && !isCareerGod(player);
}

const aboveBaseline = (value: number, baseline: number) => Number.isFinite(value) ? Math.max(0, Math.min(99, value) - baseline) : 0;

/** Give related skills credit for filling a role without letting one maxed attribute define a player. */
export function roleSkillOverall(attributes: Attributes, base: number): number {
  const { offense: o, defense: d, physical: p } = attributes;
  const spacing = (o.threePoint + o.catchAndShoot + o.aboveBreak3 + o.freeThrow) / 4;
  const creation = (o.finishing + o.ballHandling + o.ballSecurity + o.shotIQ + o.midrange) / 5;
  const playmaking = (o.passing + o.passingAccuracy + o.passingIQ + o.decisionMaking) / 4;
  const perimeter = (d.perimeterDefense + d.contest + d.closeout + d.defensiveAwareness + p.agility) / 5;
  const interior = (d.interiorDefense + d.rimProtection + d.helpDefense + d.blockIQ + d.defensiveRebounding) / 5;
  const screening = (p.strength + p.balance + o.offensiveIQ + o.offensiveRebounding + d.defensiveRebounding) / 5;
  const gain = Math.max(base, ...[spacing, creation, playmaking, perimeter, interior, screening].filter(Number.isFinite)) - base;
  return base + Math.max(0, Math.min(6, (gain - 3) * .23));
}

/** Uses the same effective ratings as the shot engine. Tendencies govern how often a skill can matter. */
export function impactSkills(attributes: Attributes, season: PlayerSeason, shots: Record<ShotType, number>): ImpactSkills {
  const { physical, offense, defense } = attributes;
  const { role } = season.tendencies;
  const usableWeight = (weight: number) => Number.isFinite(weight) ? Math.max(0, weight) : 0;
  const shotVolume = Object.values(shots).reduce((sum, weight) => sum + usableWeight(weight), 0);
  const threeShare = THREE_POINT_TYPES.reduce((sum, type) => sum + usableWeight(shots[type]), 0) / Math.max(1, shotVolume);
  const shooting = (offense.threePoint * 2 + offense.catchAndShoot + (offense.corner3 + offense.aboveBreak3) / 2) / 4;
  return {
    spacing: aboveBaseline(shooting, 55) * Math.min(1, threeShare * 2) * .30,
    screening: aboveBaseline((physical.strength * 2 + physical.balance + offense.offensiveIQ) / 4, 45)
      * Math.min(1, usableWeight(role.pnrScreener) / 80) * .32,
    rimHelp: aboveBaseline((defense.rimProtection * 2 + defense.helpDefense + defense.defensiveAwareness) / 4, 55) * .32,
  };
}

/** NBA box plus/minus is relative to average. A -2 BPM replacement anchors the 40 band. */
export function impactOverall(impact: number): number {
  const anchors = [[0, 40], [2, 55], [4, 65], [6, 74], [8, 82], [10, 89], [12, 94], [15, 99]] as const;
  const index = anchors.findIndex(([points]) => impact < points);
  const upper = Math.max(1, index < 0 ? anchors.length - 1 : index);
  const [from, low] = anchors[upper - 1];
  const [to, high] = anchors[upper];
  return Math.max(25, Math.min(99, low + (impact - from) * (high - low) / (to - from)));
}

export function blendHistoricalOverall(skill: number, profile: HistoricalImpactProfile, baseline = skill): number {
  if (profile.bpm == null || profile.minutes <= 0) return skill;
  const historical = impactOverall(profile.bpm + 2 + Math.max(0, Math.min(4, profile.evidence)));
  const weight = Math.min(.84, profile.minutes / (profile.minutes + 500));
  return Math.min(99, skill + Math.max(-13, Math.min(24, (historical - baseline) * weight)));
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
