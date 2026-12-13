import { superFactor, bodyOf } from './superstar';
import { createAnythingPower } from './createAnything';
import type { Attributes, ShotTendencies } from '../types';
import type { AggregatedFlags } from './effective';
import type { RNG } from './rng';
import type { ShotRuleMods, ShotTypeWeightMods } from './ruleMods';
import type { HistoricalFreeThrows } from './playerImpact';

export type ShotType =
  | 'rim' | 'close' | 'layup' | 'dunk'
  | 'midrange' | 'longMidrange' | 'stepback' | 'fadeaway' | 'postShot' | 'hook'
  | 'corner3' | 'aboveBreak3' | 'pullUp3' | 'catchAndShoot3';

export const THREE_POINT_TYPES: ShotType[] = ['corner3', 'aboveBreak3', 'pullUp3', 'catchAndShoot3', 'stepback'];
export const RIM_TYPES: ShotType[] = ['rim', 'close', 'layup', 'dunk'];

export type ShotEmphasis = 'catch' | 'drive' | 'post';
const EMPHASIS_WEIGHTS: Record<ShotEmphasis, Partial<Record<ShotType, number>>> = {
  catch: { catchAndShoot3: 1.22, corner3: 1.14, pullUp3: .86, stepback: .78 },
  drive: { rim: 1.18, layup: 1.26, dunk: 1.22 },
  post: { postShot: 1.35, hook: 1.35, fadeaway: 1.18 },
};

/** An explicit shooting override can give a non-shooter a starting shot weight. */
export function applyThreePointOverride(weights: Record<ShotType, number>, target: number | undefined, volume = 1, allowNewShots = false): Record<ShotType, number> {
  if (target == null && volume === 1) return weights;
  const boosted = { ...weights };
  const newThreeWeight = allowNewShots && THREE_POINT_TYPES.every(type => weights[type] <= 0)
    ? Object.values(weights).reduce((sum, weight) => sum + Math.max(0, weight), 0) * .08 : 0;
  for (const type of THREE_POINT_TYPES) {
    const start = type === 'aboveBreak3' || type === 'catchAndShoot3' ? newThreeWeight : 0;
    boosted[type] = ((boosted[type] ?? 1) + start) * (1 + (target ?? 0) / 8) * volume;
  }
  return boosted;
}

export type ContestLevel = 'open' | 'light' | 'contested' | 'heavy';

export interface ShotContext {
  type: ShotType;
  contest: ContestLevel;
  fatigueLevel: number; // 0-1
  isClutch: boolean;
  isPlayoffs: boolean;
  shootingVariance: number; // 0-1 from GameSettings
  action?: 'isolation' | 'pnr' | 'postUp' | 'drive' | 'catchAndShoot' | 'transition'; // which possession action created this look, for League Rules defense-by-action mods
  wasAssisted?: boolean; // for shotCreationDifficulty (self-created) / catchAndShootBonus
  defenderDefensiveIQ?: number; // for defensiveIQImpact
  ruleMods?: ShotRuleMods; // League Rules multipliers - see ruleMods.ts; omitted entirely => identical to pre-League-Rules behavior
  superBoost?: number; // IQ past 99 (superstar.ts): added to the make chance; 0 or omitted for ordinary players
  hotHandBonus?: number;
  historicalAccuracy?: number;
  historicalNeutral?: number;
  historicalCalibration?: number;
  teamShotQuality?: number;
  passQuality?: number;
  /** An extreme passer can create a much easier look for a teammate. */
  createdLook?: number;
}

function abilityForType(offense: Attributes['offense'], type: ShotType): number {
  const map: Record<ShotType, keyof Attributes['offense']> = {
    rim: 'closeShot',
    close: 'closeShot',
    layup: 'drivingLayup',
    dunk: 'drivingDunk',
    midrange: 'midrange',
    longMidrange: 'longMidrange',
    stepback: 'pullUp3', // stepbacks are almost always three-point in modern usage tendencies; midrange stepbacks fall under midrange tendency instead
    fadeaway: 'postFade',
    postShot: 'postControl',
    hook: 'postHook',
    corner3: 'corner3',
    aboveBreak3: 'aboveBreak3',
    pullUp3: 'pullUp3',
    catchAndShoot3: 'catchAndShoot',
  };
  return offense[map[type]] as number;
}

export function createAnythingShotPower(flags: AggregatedFlags, type: ShotType): number {
  const ratings = flags.createAnythingRatings?.offense;
  if (!ratings) return 0;
  const ability = abilityForType(ratings, type);
  const rangeRating = THREE_POINT_TYPES.includes(type) ? ratings.threePoint : RIM_TYPES.includes(type) ? ratings.finishing : ratings.midrange;
  return createAnythingPower(Math.max(ability, rangeRating));
}

/**
 * Make% for an average (ability ~65) player shooting this shot type with a totally open look.
 * These are the anchor points the whole curve is built around — calibrated to real-life splits
 * (rim finishing is far easier than pull-up jumpers; threes trail twos; hooks/fadeaways are hard).
 */
const BASE_MAKE_BY_TYPE: Record<ShotType, number> = {
  dunk: 0.97,
  rim: 0.79,
  layup: 0.73,
  close: 0.68,
  hook: 0.60,
  postShot: 0.59,
  midrange: 0.59,
  longMidrange: 0.55,
  fadeaway: 0.52,
  corner3: 0.41,
  catchAndShoot3: 0.40,
  aboveBreak3: 0.38,
  pullUp3: 0.35,
  stepback: 0.34,
};

/** How hard defensive contest bites, by shot category — contests hurt jumpers far more than finishes at the rim. */
type ShotCategory = 'rim' | 'mid' | 'three';
function categoryOf(type: ShotType): ShotCategory {
  if (RIM_TYPES.includes(type)) return 'rim';
  if (THREE_POINT_TYPES.includes(type)) return 'three';
  return 'mid';
}

const CONTEST_DELTA: Record<ShotCategory, Record<ContestLevel, number>> = {
  rim: { open: 0.05, light: 0.0, contested: -0.07, heavy: -0.15 },
  mid: { open: 0.08, light: 0.02, contested: -0.08, heavy: -0.17 },
  three: { open: 0.09, light: 0.02, contested: -0.07, heavy: -0.15 },
};

// How much one point of ability above/below the population-average baseline shifts make%.
// The pivot sits near the average *effective* (post-fatigue) ability players actually shoot with,
// so a league of average shooters lands near the base rates above rather than systematically under them.
const ABILITY_SLOPE = 0.006;
const THREE_SLOPE_UP = 0.0026;
const THREE_SLOPE_DOWN = 0.005;
const THREE_SOFT_CAP = 0.42;
/** Lifts every three back to the NBA's ~36% league average after the flatter skill curve above. */
const THREE_CALIBRATION = 0.025;
export const RIM_FINISH_CALIBRATION = 0.06;
export const THREE_POINT_VOLUME = 1.12;
const ABILITY_PIVOT = 58;

function shotTypeWeightMultiplier(type: ShotType, mods: ShotTypeWeightMods): number {
  if (type === 'dunk') return mods.dunk;
  if (type === 'layup') return mods.layup;
  if (type === 'longMidrange') return mods.longTwo;
  if (THREE_POINT_TYPES.includes(type)) return mods.three;
  if (RIM_TYPES.includes(type)) return mods.rim; // whatever's left of RIM_TYPES after dunk/layup above: 'rim', 'close'
  return mods.mid; // midrange, fadeaway, postShot, hook
}

/** Choose which shot type is attempted this possession, weighted by tendencies + target-attempt overrides.
 * Tendency dials set the overall shape a player wants to play, but real shot selection also leans hard
 * toward shots the player is actually good at — a tendency to post up doesn't mean a bad post player
 * forces the issue there as often as the raw dial alone would imply.
 */
export function chooseShotType(tendencies: ShotTendencies, offense: Attributes['offense'], rng: RNG, weightMods?: ShotTypeWeightMods, paint = 0,
  historicalThreeShare?: number, threeVolume = 1, emphasis?: ShotEmphasis): ShotType {
  const emphasisWeights = emphasis ? EMPHASIS_WEIGHTS[emphasis] : undefined;
  const entries = Object.entries(tendencies) as [ShotType, number][];
  const weights = entries.map(([type, w]) => {
    const ability = abilityForType(offense, type);
    const qualityFactor = Math.max(0.15, Math.min(1.9, Math.pow(Math.max(1, ability) / 50, 1.5)));
    const frequencyMult = weightMods ? shotTypeWeightMultiplier(type, weightMods) : 1;
    // Modern shot diets: about 40% of attempts are threes (NBA ~35 of 89 a game).
    const era = THREE_POINT_TYPES.includes(type) ? THREE_POINT_VOLUME : 1;
    // Body past 99 (superstar.ts): he lives in the paint, up to twice as many rim shots at 110.
    const inside = paint > 0 && RIM_TYPES.includes(type) ? 1 + paint : 1;
    return Math.max(0, w) * qualityFactor * frequencyMult * era * inside * (emphasisWeights?.[type] ?? 1);
  });
  if (historicalThreeShare != null) {
    let twos = 0, threes = 0;
    for (const [i, [type]] of entries.entries()) {
      if (THREE_POINT_TYPES.includes(type)) threes += weights[i];
      else twos += weights[i];
    }
    if (threes > 0 && twos > 0) {
      const share = historicalThreeShare;
      const adjusted = share * threeVolume / (1 - share + share * threeVolume);
      const desired = .90 * adjusted + .10 * threes / (twos + threes);
      const scale = desired * twos / ((1 - desired) * threes);
      for (const [i, [type]] of entries.entries()) if (THREE_POINT_TYPES.includes(type)) weights[i] *= scale;
    }
  }
  const idx = rng.weightedPick(weights);
  return entries[idx][0];
}

export function computeMakeProbability(
  offense: Attributes,
  ctx: ShotContext,
  flags: AggregatedFlags,
  varianceRoll: number = Math.random(), // pass a seeded RNG's next() from the engine for determinism
): number {
  if (flags.perfectShooter) return 1;

  const ability = abilityForType(offense.offense, ctx.type); // 0-99 (or higher sandbox)
  const shotIQ = offense.offense.shotIQ;
  const consistency = offense.offense.offensiveConsistency;
  const category = categoryOf(ctx.type);
  const mods = ctx.ruleMods;

  // Base make rate, nudged per-shot-type by the Shooting section's difficulty/bonus sliders before
  // anything else - a "difficulty" >100 pushes the rate down, a "bonus" >100 pushes it up.
  let baseRate = BASE_MAKE_BY_TYPE[ctx.type];
  if (mods) {
    const shift = (m: number, harder: boolean) => (m - 1) * 0.5 * (harder ? -1 : 1);
    if (ctx.type === 'dunk') baseRate += shift(mods.dunkSuccess, false);
    else if (ctx.type === 'layup' || ctx.type === 'close' || ctx.type === 'rim') baseRate += shift(mods.layupDifficulty, true);
    else if (category === 'three') baseRate += shift(mods.threePointDifficulty, true);
    else if (category === 'mid') baseRate += shift(mods.midrangeDifficulty, true);

    if (ctx.type === 'pullUp3') baseRate += shift(mods.pullUpDifficulty, true);
    if (ctx.type === 'stepback') baseRate += shift(mods.stepBackDifficulty, true);
    if (ctx.type === 'fadeaway') baseRate += shift(mods.fadeawayDifficulty, true);
    if (ctx.type === 'catchAndShoot3') baseRate += shift(mods.catchAndShootBonus, false);
    if (ctx.type === 'corner3') baseRate += shift(mods.cornerThreeBonus, false);
    if (ctx.type === 'aboveBreak3') baseRate += shift(mods.aboveBreakThreeDifficulty, true);
  }
  baseRate = Math.max(0.05, Math.min(0.99, baseRate));

  // Threes: skill above average buys far less than on twos (the best shooters ever sit near 42-45%), while poor
  // shooters still fall off quickly.
  let p = baseRate + (ability - ABILITY_PIVOT) * (category === 'three' ? (ability > ABILITY_PIVOT ? THREE_SLOPE_UP : THREE_SLOPE_DOWN) : ABILITY_SLOPE);
  if (category === 'three') p += THREE_CALIBRATION;

  // Contest swing, softened for skilled shot-selectors (high shotIQ shooters take/avoid contests better).
  let contestDelta = CONTEST_DELTA[category][ctx.contest];
  if (mods) {
    // Perimeter vs. interior defense sliders scale how much contest matters by shot location.
    contestDelta *= category === 'rim' ? mods.interiorDefenseImpact : mods.perimeterDefenseImpact;
    // Then overall proximity sensitivity, split further by exactly how open the shot was.
    contestDelta *= mods.defenderProximityImpact;
    contestDelta *= contestDelta > 0
      ? (ctx.contest === 'open' ? mods.wideOpenShotBonus : mods.openShotBonus)
      : mods.contestedShotPenalty;
  }
  const defenderIQCounter = mods && ctx.defenderDefensiveIQ != null
    ? Math.min(0.3, Math.max(0, (ctx.defenderDefensiveIQ - 50) / 200) * mods.defensiveIQImpact)
    : 0;
  const contestMitigation = contestDelta < 0 ? Math.max(0.3, 1 - Math.min(0.35, shotIQ / 260) + defenderIQCounter) : 1;
  p += contestDelta * contestMitigation * (mods ? mods.shotQualityImportance : 1);

  // Off-the-dribble/self-created shots are genuinely harder than a clean feed - catchAndShootBonus
  // above already covers the assisted case specifically, this covers self-creation generally.
  if (mods && ctx.wasAssisted === false) {
    p -= (mods.shotCreationDifficulty - 1) * 0.04;
  }

  // Defense-by-action: pick-and-roll/post/transition defense quality suppresses those specific
  // situations on top of the generic contest math above.
  if (mods) {
    if (ctx.action === 'pnr') p -= (mods.pickAndRollDefense - 1) * 0.03;
    if (ctx.type === 'postShot' || ctx.type === 'hook') p -= (mods.postDefense - 1) * 0.03;
    if (ctx.action === 'transition') p -= (mods.transitionDefense - 1) * 0.03;
  }

  // Fatigue penalty, dampened by consistency.
  p -= ctx.fatigueLevel * 0.10 * (1 - consistency / 200);

  // Clutch / playoff modifiers only apply in those specific contexts.
  if (ctx.isClutch) p += (offense.mental.clutch - 50) * 0.0012;
  if (ctx.isPlayoffs) p += (offense.mental.playoffPerformance - 50) * 0.001;

  // Random variance noise (does not override skill, just widens/narrows the distribution).
  const varianceSpread = ctx.shootingVariance * 0.09;
  p += (varianceRoll * 2 - 1) * varianceSpread;

  // League-wide offensive/defensive efficiency dials, applied last as a broad scaling pass.
  if (mods) {
    p *= mods.offensiveEfficiency;
    p /= mods.defensiveEfficiency;
  }

  // Blocks are rolled separately and are now at NBA levels (about 5 a game); this keeps finishing at the rim near
  // the NBA's ~65% so overall field-goal percentage stays around 47%.
  if (category === 'rim') p -= RIM_FINISH_CALIBRATION;
  if (ctx.hotHandBonus) p += ctx.hotHandBonus;
  // Past 99 (superstar.ts): Body owns the rim (up to +16 points at 110), IQ picks better shots and lifts teammates.
  const superAdd = (category === 'rim' ? 0.16 * superFactor(bodyOf(offense)) : 0) + (ctx.superBoost ?? 0);
  if (superAdd > 0) {
    p += superAdd;
    // Even a superstar misses: past 70% each extra point counts less (a maxed-out career big lands near Wilt's 72%).
    if (p > 0.7) p = 0.7 + (p - 0.7) * 0.35;
  }

  // A soft ceiling on threes: past 42% each extra point counts a quarter, so even a wide-open all-time shooter tops
  // out around 50% on a single look and near Curry's 43% over a season.
  if (category === 'three' && p > THREE_SOFT_CAP) p = THREE_SOFT_CAP + (p - THREE_SOFT_CAP) * 0.25;
  if (ctx.historicalAccuracy != null && ctx.historicalNeutral != null) {
    // Recorded shooting percentages include blocked attempts. The shot roll happens after the block check.
    const target = (ctx.historicalAccuracy + (ctx.historicalCalibration ?? 0)) / (category === 'three' ? .985 : .94);
    p = .18 * p + .82 * (target + .65 * (p - ctx.historicalNeutral));
  }
  p += (ctx.teamShotQuality ?? 0) + (ctx.passQuality ?? 0);
  const floor = category === 'rim' ? 0.12 : 0.06;
  const normal = Math.max(floor, Math.min(0.98, p));
  const power = createAnythingShotPower(flags, ctx.type);
  // Apply the extreme rating after the ordinary shooting curves and their soft ceilings.
  return normal + (1 - normal) * (power + (1 - power) * (ctx.createdLook ?? 0));
}

export function resolveShot(
  offense: Attributes,
  ctx: ShotContext,
  flags: AggregatedFlags,
  rng: RNG,
): { made: boolean; probability: number } {
  const probability = computeMakeProbability(offense, ctx, flags, rng.next());
  return { made: rng.chance(probability), probability };
}

export function rollContestLevel(
  defenderContest: number,
  closeout: number,
  rng: RNG,
  contestEffectivenessMult = 1,
  closeoutEffectivenessMult = 1,
  heavilyContestedFrequencyMult = 1,
): ContestLevel {
  const pressure = (defenderContest * contestEffectivenessMult + closeout * closeoutEffectivenessMult) / 2;
  const roll = rng.next() * 100 + (pressure - 50) * 0.6 - (heavilyContestedFrequencyMult - 1) * 20;
  if (roll < 25) return 'open';
  if (roll < 50) return 'light';
  if (roll < 78) return 'contested';
  return 'heavy';
}

/**
 * Probability that a shot attempt draws a shooting foul (before we even roll make/miss).
 * Rim/drive attempts draw fouls far more often than jump shots, tuned so a team lands in the
 * realistic ~20-24 FTA/game range once combined with and-1s on made contested shots.
 */
export function foulDrawProbability(
  type: ShotType,
  contest: ContestLevel,
  defenderDiscipline: number,
  foulFrequencyMultiplier: number,
  freeThrowFrequencyMultiplier = 1,
): number {
  // Shooting fouls only; non-shooting and bonus fouls are rolled in the possession (see possession.ts).
  const base: Record<ShotCategory, number> = { rim: 0.165, mid: 0.048, three: 0.034 };
  const contestBoost: Record<ContestLevel, number> = { open: 0.4, light: 0.8, contested: 1.15, heavy: 1.4 };
  const disciplineFactor = 1 - Math.min(0.4, Math.max(-0.3, (defenderDiscipline - 50) / 150));
  return Math.max(0, base[categoryOf(type)] * contestBoost[contest] * disciplineFactor * foulFrequencyMultiplier * freeThrowFrequencyMultiplier);
}

/** Chance a made shot under contact also draws the foul for an and-1. Much rarer than a shooting foul on a miss. */
export function andOneProbability(type: ShotType, contest: ContestLevel): number {
  if (contest === 'open') return 0.01;
  const base: Record<ShotCategory, number> = { rim: 0.09, mid: 0.02, three: 0.015 };
  const contestBoost: Record<ContestLevel, number> = { open: 1, light: 1, contested: 1.4, heavy: 1.8 };
  return base[categoryOf(type)] * contestBoost[contest];
}

export function foulDrawingFromRecord(attemptsPerFieldGoal: number, neutralRate: number): number {
  return Math.max(.38, Math.min(2.45, .25 + .75 * attemptsPerFieldGoal / Math.max(.04, neutralRate)));
}

export function freeThrowMakeProbability(freeThrowRating: number, difficultyMultiplier = 1, flags?: AggregatedFlags, historical?: HistoricalFreeThrows): number {
  // An average rating lands near the NBA's ~78%; poor shooters sit in the 60s, specialists near 90%.
  const liveSkill = freeThrowRating * 0.0056 * (2 - difficultyMultiplier);
  const p = historical
    ? Math.max(.04, Math.min(.985, historical.accuracy + liveSkill - historical.rating * .0056))
    : Math.max(.45, Math.min(.95, .445 + liveSkill));
  return p + (1 - p) * createAnythingPower(flags?.createAnythingRatings?.offense.freeThrow);
}

export function resolveFreeThrow(freeThrowRating: number, rng: RNG, difficultyMultiplier = 1, flags?: AggregatedFlags, historical?: HistoricalFreeThrows): boolean {
  return rng.chance(freeThrowMakeProbability(freeThrowRating, difficultyMultiplier, flags, historical));
}
