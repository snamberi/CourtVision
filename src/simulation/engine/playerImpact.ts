import type { Attributes, GameSettings, PlayerSeason } from '../types';
import { isCareerGod } from './godMode';
import { computeMakeProbability, THREE_POINT_TYPES, type ShotType } from './shot';
import type { AggregatedFlags } from './effective';

export interface ImpactSkills {
  spacing: number;
  screening: number;
  rimHelp: number;
  perimeterPressure?: number;
  playmaking?: number;
  glass?: number;
  ballPressure?: number;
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
export const usesMatchupBalance = (balance: GameSettings['ratingBalance']) => balance == null || balance === 'role-v4';
export const usesSpecialistBalance = (balance: GameSettings['ratingBalance']) => usesMatchupBalance(balance) || balance === 'role-v3';

export function historicalImpactFor(player: PlayerSeason): HistoricalImpactSnapshot | undefined {
  const impact = player.real?.impact;
  return impact?.season === player.season ? impact : undefined;
}

export function usesPlayerImpact(player: PlayerSeason, balance: GameSettings['ratingBalance'], sandbox: boolean): boolean {
  return usesCurrentBalance(balance) && !sandbox && !player.highRatings && !player.extendedCareerRatings && !isCareerGod(player);
}

const aboveBaseline = (value: number, baseline: number) => Number.isFinite(value) ? Math.max(0, Math.min(99, value) - baseline) : 0;

export function playerSpecialties(attributes: Attributes) {
  const { offense: o, defense: d, physical: p } = attributes;
  const spacing = (o.threePoint + o.catchAndShoot + o.aboveBreak3 + o.freeThrow) / 4;
  const creation = (o.finishing + o.ballHandling + o.ballSecurity + o.shotIQ + o.midrange) / 5;
  const playmaking = (o.passing + o.passingAccuracy + o.passingIQ + o.decisionMaking) / 4;
  const perimeter = (d.perimeterDefense + d.contest + d.closeout + d.defensiveAwareness + p.agility) / 5;
  const interior = (d.interiorDefense + d.rimProtection + d.helpDefense + d.blockIQ + d.defensiveRebounding) / 5;
  const screening = (p.strength + p.balance + o.offensiveIQ + o.offensiveRebounding + d.defensiveRebounding) / 5;
  const rebounding = .35 * (o.offensiveRebounding + d.defensiveRebounding) + .15 * (p.strength + p.balance);
  return { 'Floor spacing': spacing, 'Shot creation': creation, Playmaking: playmaking, 'Perimeter defense': perimeter,
    'Rim protection': interior, Screening: screening, Rebounding: rebounding };
}

/** A specialty comes from a group of related skills. The second strength earns a smaller share. */
export function roleSkillOverall(attributes: Attributes, base: number, specialist: boolean): number {
  let first = base, second = base;
  const { Rebounding, ...roles } = playerSpecialties(attributes);
  const skills = Object.values(roles);
  if (specialist) skills.push(Rebounding);
  for (const skill of skills) {
    if (skill > first) { second = first; first = skill; }
    else if (skill > second) second = skill;
  }
  if (!specialist) return base + Math.max(0, Math.min(6, (first - base - 3) * .23));
  return base + Math.min(11, Math.max(0, first - base - 3) * .38 + Math.max(0, second - base - 5) * .10);
}

export function historicalReboundingCredit(role: HistoricalCourtRole | undefined): number {
  if (role?.offensiveReboundRate == null || role.defensiveReboundRate == null) return 0;
  const glass = role.offensiveReboundRate + role.defensiveReboundRate / 2;
  return Math.max(0, Math.min(3, (glass - 20) * .22));
}

/** Uses the same effective ratings as the shot engine. Tendencies govern how often a skill can matter. */
export function impactSkills(attributes: Attributes, season: PlayerSeason, shots: Record<ShotType, number>, balance: GameSettings['ratingBalance']): ImpactSkills {
  const { physical, offense, defense } = attributes;
  const { role } = season.tendencies;
  const usableWeight = (weight: number) => Number.isFinite(weight) ? Math.max(0, weight) : 0;
  const shotVolume = Object.values(shots).reduce((sum, weight) => sum + usableWeight(weight), 0);
  const threeShare = THREE_POINT_TYPES.reduce((sum, type) => sum + usableWeight(shots[type]), 0) / Math.max(1, shotVolume);
  const shooting = (offense.threePoint * 2 + offense.catchAndShoot + (offense.corner3 + offense.aboveBreak3) / 2) / 4;
  const specialist = usesSpecialistBalance(balance);
  return {
    spacing: aboveBaseline(shooting, 55) * Math.min(1, threeShare * 2) * (specialist ? .36 : .30),
    screening: aboveBaseline((physical.strength * 2 + physical.balance + offense.offensiveIQ) / 4, 45)
      * Math.min(1, usableWeight(role.pnrScreener) / 80) * (specialist ? .39 : .32),
    rimHelp: aboveBaseline((defense.rimProtection * 2 + defense.helpDefense + defense.defensiveAwareness) / 4, 55) * (specialist ? .36 : .32),
    ...(specialist ? { perimeterPressure: aboveBaseline((defense.perimeterDefense * 2 + defense.closeout + defense.defensiveAwareness) / 4, 62) * .22 } : {}),
    ...(usesMatchupBalance(balance) ? {
      playmaking: aboveBaseline((offense.passing + offense.passingAccuracy + offense.passingIQ + offense.decisionMaking) / 4, 64) / 35,
      glass: aboveBaseline(.35 * (offense.offensiveRebounding + defense.defensiveRebounding)
        + .15 * (physical.strength + physical.balance), 66) / 33,
      ballPressure: aboveBaseline((defense.perimeterDefense + defense.onBallSteal + defense.stealIQ + defense.passingLaneSteal) / 4, 64) / 35,
    } : {}),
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
