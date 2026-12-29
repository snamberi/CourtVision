import { usesExtendedRatings } from './createAnything';
import { breaksLimits } from './limits';
import type { Attributes, GameSettings, PlayerSeason } from '../types';
import { isCareerGod } from './godMode';
import { recordsTendencies } from '../../history/datasetInfo';
import { andOneProbability, computeMakeProbability, foulDrawingFromRecord, foulDrawProbability, THREE_POINT_TYPES, type ShotType } from './shot';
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
  /** Turnovers and fouls per minute, steals per 100 opponent possessions, share of opponent twos blocked (role-v5). */
  turnoverRate?: number;
  foulRate?: number;
  stealPct?: number;
  blockPct?: number;
}

export interface HistoricalCourtRole extends HistoricalRole {
  neutralTwo: number;
  neutralThree: number;
  freeThrows?: HistoricalFreeThrows;
  shootingFoulMultiplier?: number;
}

export interface HistoricalFreeThrows {
  accuracy: number;
  rating: number;
  attemptsPerFieldGoal: number;
}

export interface HistoricalImpactProfile {
  /** Season-v4 (see HistoricalImpactSnapshot). */
  carries?: true;
  minutes: number;
  games: number;
  starts: number;
  bpm?: number;
  evidence: number;
  defensiveHonors?: number;
  productionOverall?: number;
  role?: HistoricalRole;
}

export interface HistoricalImpactSnapshot extends Omit<HistoricalImpactProfile, 'role'> {
  season: string;
  skillOverall: number;
  /** Season-v4: what the season showed beyond his skill ratings fades over the next years instead of ending with it. */
  carries?: true;
  role?: HistoricalCourtRole;
}

export const usesCurrentBalance = (balance: GameSettings['ratingBalance']) => balance !== 'classic' && balance !== 'calibrated-v1';
export const usesMatchupBalance = (balance: GameSettings['ratingBalance']) => balance == null || balance === 'role-v4' || balance === 'role-v5';
/** Role-v5: box scores follow each player's recorded rates, and those roles carry on after the recorded season. */
export const usesRecordedRates = (balance: GameSettings['ratingBalance']) => balance == null || balance === 'role-v5';
export const usesSpecialistBalance = (balance: GameSettings['ratingBalance']) => usesMatchupBalance(balance) || balance === 'role-v3';

/** Minutes a game a real player got in the season now being played; undefined for everyone else. */
export function recordedMinutes(player: PlayerSeason): number | undefined {
  const impact = historicalImpactFor(player);
  return impact && impact.games > 0 ? impact.minutes / impact.games : undefined;
}

export function historicalImpactFor(player: PlayerSeason): HistoricalImpactSnapshot | undefined {
  const impact = player.real?.impact;
  return impact?.season === player.season ? impact : undefined;
}

/** How much of what a recorded season showed beyond his skill ratings still counts `years` later. */
const carryShare = (years: number) => (years >= 1 && years <= 8 ? .84 ** years : 0);

/** Overall points a past recorded season still adds (or takes away) as it fades. 0 for everyone else. */
export function carriedImpact(player: PlayerSeason): number {
  const impact = player.real?.impact;
  if (!impact?.carries || impact.season === player.season) return 0;
  const share = carryShare(Number(player.season) - Number(impact.season));
  if (!share) return 0;
  return share * (blendHistoricalOverall(impact.skillOverall + historicalReboundingCredit(impact.role), impact, impact.skillOverall) - impact.skillOverall);
}

/**
 * A real player's role once his recorded season is over, read back from his tendencies and ratings: how often he shoots
 * and passes, his share of threes, and his rebound, steal and block rates. It moves as he develops or as you edit him.
 */
export function continuingRole(player: PlayerSeason): HistoricalCourtRole | undefined {
  if (!player.real || !recordsTendencies(player.real.attributeModel)) return;
  const { tendencies: t, attributes: { offense: o, defense: d } } = player;
  const all = Object.values(t.shot).reduce((n, w) => n + Math.max(0, w), 0);
  const threes = THREE_POINT_TYPES.reduce((n, type) => n + Math.max(0, t.shot[type]), 0);
  // Read back from his dials, and pulled a little toward the usual load: nobody repeats a career-high share every year.
  const shotRate = bound(.17 + .0083 * t.ballDominance - .0031 * t.passing.assistCreation, .12, .68);
  const assistRate = bound(-.08 + .00439 * t.passing.assistCreation, .01, .34);
  const { impact } = player.real, recorded = impact?.role;
  const years = impact ? Math.max(0, Number(player.season) - Number(impact.season)) : 0;
  // His recorded percentages drift to the league's usual ones; better or worse shooting ratings than that season's move them.
  const drift = (accuracy: number, usual: number) => accuracy + (usual - accuracy) * (1 - .93 ** years);
  // Players take more threes as the league does (and fewer before the line caught on).
  const odds = threes / Math.max(1, all - threes) * bound(threeEra(Number(player.season)) / threeEra(Number(impact?.season ?? player.season)), .5, 2.5);
  return {
    shotRate, assistRate, threeShare: odds / (1 + odds),
    offensiveReboundRate: bound((o.offensiveRebounding - 34) / 4.25, .6, 18), defensiveReboundRate: bound((d.defensiveRebounding - 36) / 2.05, 4, 35),
    turnoverRate: turnoverEstimate(shotRate, assistRate, o.ballSecurity), foulRate: foulEstimate(player),
    stealPct: bound((d.steal - 40) / 16.5, .3, 3.8), blockPct: bound((d.block - 36) / 12, .1, 8),
    neutralTwo: recorded?.neutralTwo ?? .5, neutralThree: recorded?.neutralThree ?? .35,
    ...(recorded?.twoAccuracy != null ? { twoAccuracy: drift(recorded.twoAccuracy, usualTwo(Number(player.season))) } : {}),
    ...(recorded?.threeAccuracy != null ? { threeAccuracy: drift(recorded.threeAccuracy, .355) } : {}),
    ...(recorded?.freeThrows ? { freeThrows: recorded.freeThrows, shootingFoulMultiplier: recorded.shootingFoulMultiplier } : {}),
  };
}

/** Share of all shots that were threes in the season that opened in each year, from the recorded box scores. */
const THREE_ERA: readonly (readonly [number, number])[] = [[1979, .031], [1985, .038], [1990, .082], [1993, .117], [1994, .188], [1996, .213], [1997, .159], [2002, .182], [2007, .222], [2012, .243],
  [2015, .285], [2017, .337], [2019, .384], [2021, .399], [2024, .42]];
function threeEra(season: number): number {
  const next = THREE_ERA.findIndex(([year]) => year >= season);
  if (next < 0) return THREE_ERA[THREE_ERA.length - 1][1];
  const [to, high] = THREE_ERA[next], [from, low] = THREE_ERA[Math.max(0, next - 1)];
  return to === from ? high : low + (high - low) * (season - from) / (to - from);
}

/** The league's two-point percentage: under 49% for decades, then up as long twos went away. */
const usualTwo = (season: number) => season < 1975 ? .455 : season < 2013 ? .485 : Math.min(.545, .485 + (season - 2012) * .0055);

const bound = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const turnoverEstimate = (shotRate: number, assistRate: number, ballSecurity: number) =>
  (.004 + .10 * shotRate + .17 * assistRate) * bound(1 + (62 - ballSecurity) * .006, .75, 1.4);
export const foulEstimate = (player: PlayerSeason) =>
  bound(.080 + (player.positions.C >= 90 ? .030 : player.positions.PF >= 90 ? .014 : 0) - (player.attributes.mental.discipline - 55) * .0005, .045, .15);

export function usesPlayerImpact(player: PlayerSeason, balance: GameSettings['ratingBalance'], sandbox: boolean): boolean {
  return usesCurrentBalance(balance) && !(sandbox && breaksLimits(player)) && !player.highRatings && !usesExtendedRatings(player) && !isCareerGod(player);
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

/** Season-v4: a man his coach played 11 minutes a night was not a starter in hiding, however good his per-minute numbers. */
const reserveCut = (profile: HistoricalImpactProfile) => profile.carries && profile.games > 0
  ? Math.min(8, Math.max(0, 22 - profile.minutes / profile.games) * .5) : 0;

export function blendHistoricalOverall(skill: number, profile: HistoricalImpactProfile, baseline = skill): number {
  const historical = profile.bpm == null ? profile.productionOverall
    : impactOverall(profile.bpm + 2 + Math.max(0, Math.min(4, profile.evidence)));
  if (historical == null || profile.minutes <= 0) return skill - reserveCut(profile);
  const weight = Math.min(.84, profile.minutes / (profile.minutes + 500));
  return Math.min(99, skill + Math.max(-13, Math.min(24, (historical - baseline) * weight)) - reserveCut(profile));
}

export function historicalCourtRole(role: HistoricalRole, attributes: Attributes, flags: AggregatedFlags,
  shots: Record<ShotType, number>, freeThrows?: HistoricalFreeThrows): HistoricalCourtRole {
  let twoTotal = 0, twoWeight = 0, threeTotal = 0, threeWeight = 0;
  let twoFreeThrows = 0, threeFreeThrows = 0, twoFieldGoals = 0, threeFieldGoals = 0;
  for (const [type, tendency] of Object.entries(shots) as [ShotType, number][]) {
    if (tendency <= 0) continue;
    const context = { type, fatigueLevel: .18, isClutch: false, isPlayoffs: false, shootingVariance: 0 };
    const neutral = .25 * computeMakeProbability(attributes, { ...context, contest: 'open' }, flags, .5)
      + .40 * computeMakeProbability(attributes, { ...context, contest: 'light' }, flags, .5)
      + .35 * computeMakeProbability(attributes, { ...context, contest: 'contested' }, flags, .5);
    const three = THREE_POINT_TYPES.includes(type);
    if (three) { threeTotal += neutral * tendency; threeWeight += tendency; }
    else { twoTotal += neutral * tendency; twoWeight += tendency; }
    if (freeThrows) {
      const foul = .25 * foulDrawProbability(type, 'open', 60, 1)
        + .4 * foulDrawProbability(type, 'light', 60, 1) + .35 * foulDrawProbability(type, 'contested', 60, 1);
      const bonus = .25 * andOneProbability(type, 'open') + .4 * andOneProbability(type, 'light') + .35 * andOneProbability(type, 'contested');
      const fga = (1 - foul) * tendency;
      const fta = (foul * (three ? 3 : 2) + (1 - foul) * neutral * bonus) * tendency;
      if (three) { threeFieldGoals += fga; threeFreeThrows += fta; }
      else { twoFieldGoals += fga; twoFreeThrows += fta; }
    }
  }
  const snapshot: HistoricalCourtRole = { ...role, neutralTwo: twoWeight ? twoTotal / twoWeight : .50, neutralThree: threeWeight ? threeTotal / threeWeight : .35 };
  if (freeThrows) {
    const share = role.threeShare ?? threeWeight / Math.max(1, twoWeight + threeWeight);
    const neutralRate = (1 - share) * twoFreeThrows / Math.max(1, twoFieldGoals) + share * threeFreeThrows / Math.max(1, threeFieldGoals);
    // Non-shooting bonus and intentional fouls retain their usual rules.
    snapshot.shootingFoulMultiplier = foulDrawingFromRecord(Math.max(0, freeThrows.attemptsPerFieldGoal - .04), neutralRate);
    snapshot.freeThrows = freeThrows;
  }
  return snapshot;
}
