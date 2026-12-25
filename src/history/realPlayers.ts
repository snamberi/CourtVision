import { realNationality } from '../worldGames/data';
import type { Attributes, PlayerSeason, PositionSuitability } from '../simulation/types';
import { makeDefaultSeason } from '../simulation/presets/samplePlayers';
import { calculateOverall, calculateRatings, calibrateOverall, legacyOverall } from '../simulation/engine/overall';
import { historicalCourtRole, type HistoricalImpactProfile, type HistoricalImpactSnapshot } from '../simulation/engine/playerImpact';
import { resolveEffectivePlayer } from '../simulation/engine/effective';
import { RNG } from '../simulation/engine/rng';
import { syncPotential, compressElitePotential } from '../simulation/engine/potential';
import { seasonSkills, threeRating, type RecordedSkillCeilings, type SeasonObservation } from './seasonSkills';
import { CURRENT_HISTORICAL_ATTRIBUTES, recordsTendencies, type CARD_HISTORICAL_ATTRIBUTES } from './datasetInfo';
import { seasonEvidence, type SeasonEvidence } from './seasonPhysicals';
import { applyHistoricalTendencies } from './historicalTendencies';

/* Real players as simulation players.
 * Their headline rating is Court Vision's own Overall computed from statistics by the dataset builder (each season's
 * players ranked by production and matched to the Overall spread of a generated league); their skill SHAPE comes
 * from their real statistical profile (shooting, playmaking, rebounding, defense rates). All attributes are
 * estimates and are labelled as such. */

/** Rates from real statistics that shape a player's skills. null = not recorded in that era (neutral). */
export interface RealProfile {
  mpg: number | null; ptsPer36: number | null;
  fgPct: number | null; twoPct: number | null; threePct: number | null; threeRate: number | null; ftPct: number | null; ftRate: number | null;
  astPct: number | null; trbPct: number | null; orbPct: number | null; stlPct: number | null; blkPct: number | null; tovPct: number | null; usgPct: number | null;
  dbpm: number | null; obpm: number | null;
  observed?: SeasonObservation;
}
export type HistoricalAttributeModel = 'legacy' | 'season-v1' | 'season-v2' | typeof CARD_HISTORICAL_ATTRIBUTES | typeof CURRENT_HISTORICAL_ATTRIBUTES;
/** A reference point on Court Vision's Overall scale: [season start year, Overall, source]. */
export type RatingFrame = [startYear: number, ovr: number, source: string];

export interface RealPlayerSeed {
  id: string; name: string; birthDate: string | null; heightIn: number | null; weightLb: number | null; pos: string | null; college: string | null;
  draft: { year: number; round: number | null; pick: number | null; team: string } | null;
  profile: RealProfile | null;
  attributeModel?: HistoricalAttributeModel;
  impact?: HistoricalImpactProfile;
  prospectAge?: number;
  prospectPotential?: number;
  rating: { ovr: number; source: string; startYear: number };
  frames: RatingFrame[]; // future start-of-season reference ratings (hidden from the UI)
}

export interface RealPlayerInfo {
  id: string; dataset: string;
  /** End year of the recorded season used for these attributes. */
  attributeSeason?: number;
  attributeModel?: Exclude<HistoricalAttributeModel, 'legacy'>;
  /** Difference between the starting skill fit and the reference curve when recorded skill ceilings limit the fit. */
  referenceOffset?: number;
  impact?: HistoricalImpactSnapshot;
  /** The reference rating currently applied. kind 'interpolated' = between two reference points (labelled in the UI). */
  rating: { ovr: number; source: string; startYear: number; kind?: 'reference' | 'interpolated' };
  frames?: RatingFrame[];
  /** Season label whose reference was last applied — a rollover never applies the same season twice. */
  appliedSeason?: string;
  /** Start year of the last reference point in the data. */
  coverageEndYear?: number;
  /** Season from which Court Vision development took over because the reference trajectory had ended. */
  fallbackSince?: string;
  /** Skill ceilings supported by the recorded rates, retained when applying the historical development curve. */
  caps?: { block: number; dreb: number; oreb: number; three?: number; freeThrow?: number; passing?: number; steal?: number; recordedSkills?: RecordedSkillCeilings };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const hash = (s: string) => [...s].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, 2166136261);
const nz = (v: number | null | undefined, neutral: number) => (v == null || !Number.isFinite(v) ? neutral : v);

export function positionsFrom(pos: string | null, heightIn: number | null): PositionSuitability {
  const p: PositionSuitability = { PG: 0, SG: 0, SF: 0, PF: 0, C: 0 };
  const tokens = (pos ?? '').toUpperCase().split(/[-/ ]+/).filter(Boolean);
  const add = (k: keyof PositionSuitability, v: number) => { p[k] = Math.max(p[k], v); };
  tokens.forEach((t, i) => {
    const w = i === 0 ? 95 : 75;
    if (t === 'PG' || t === 'SG' || t === 'SF' || t === 'PF' || t === 'C') add(t, w);
    else if (t === 'G') { add('PG', w - 5); add('SG', w); }
    else if (t === 'F') { add('SF', w); add('PF', w - 5); }
  });
  if (!tokens.length) {
    const h = heightIn ?? 78;
    if (h <= 75) add('PG', 90); else if (h <= 78) add('SG', 90); else if (h <= 80) add('SF', 90); else if (h <= 82) add('PF', 90); else add('C', 90);
  }
  // neighbours are playable at a lower level
  const order: (keyof PositionSuitability)[] = ['PG', 'SG', 'SF', 'PF', 'C'];
  order.forEach((k, i) => { const best = Math.max(order[i - 1] ? p[order[i - 1]] : 0, order[i + 1] ? p[order[i + 1]] : 0); if (p[k] < best - 30) p[k] = Math.max(p[k], best - 30); });
  return p;
}

/** Skill-group multipliers (1.0 = at the player's level) from his real rates. Neutral where the era didn't record a stat. */
function groupsFrom(prof: Partial<RealProfile> | null, weightLb: number, pos: PositionSuitability) {
  const pr = prof;
  const big = pos.C >= 90 || pos.PF >= 90;
  const guard = pos.PG >= 90 || pos.SG >= 90;
  const threeRate = nz(pr?.threeRate, big ? 0.05 : 0.25), threePct = nz(pr?.threePct, 0.33);
  const shooting3 = pr?.threeRate == null ? (big ? 0.72 : 0.9) : threeRate < 0.03 ? 0.62 : clamp(0.78 + (threePct - 0.32) * 2.6 + Math.min(0.2, threeRate * 0.35), 0.6, 1.3);
  const ft = clamp(0.72 + (nz(pr?.ftPct, 0.74) - 0.6) * 1.6, 0.55, 1.3);
  const two = nz(pr?.twoPct ?? pr?.fgPct, 0.47);
  // Calibrated so a real league makes about the NBA's share of its twos (it ran near 59% against a real 50-54%).
  const finishing = clamp(0.76 + (two - 0.46) * 2.4 + nz(pr?.ftRate, 0.28) * 0.25 + (big ? 0.06 : 0), 0.62, 1.24);
  const ast = nz(pr?.astPct, guard ? 22 : big ? 9 : 13);
  const passing = clamp(0.72 + ast * 0.018, 0.65, 1.38);
  const handling = clamp(0.74 + ast * 0.014 + (guard ? 0.06 : 0) - nz(pr?.tovPct, 12) * 0.006, 0.62, 1.32);
  // Rebounding and blocks spread wide: a guard's 8% rebound rate and 0.8% block rate sit far below a center's 20% and 6%
  // (a narrow range left star guards with near-center rebounding and blocking once their level rose).
  const reb = clamp(0.38 + nz(pr?.trbPct, big ? 15 : 8) * 0.036, 0.45, 1.18);
  const steals = clamp(0.78 + nz(pr?.stlPct, 1.5) * 0.13, 0.7, 1.3);
  const blocks = clamp(0.5 + nz(pr?.blkPct, big ? 2.5 : 0.8) * 0.16, 0.48, 1.35);
  const dIQ = clamp(1 + nz(pr?.dbpm, 0) * 0.045, 0.78, 1.25);
  const usg = nz(pr?.usgPct, 19);
  return {
    finishing, postGame: clamp(big ? 0.95 + (two - 0.48) * 1.5 - threeRate * 0.6 : 0.8, 0.6, 1.2), midrange: clamp((ft + finishing) / 2 - 0.05 + (usg - 20) * 0.006, 0.62, 1.2),
    threePoint: shooting3, freeThrow: ft, handling, passing, offBall: clamp(0.9 + (nz(pr?.obpm, 0)) * 0.03 + (usg - 20) * 0.004, 0.72, 1.25),
    perimeterD: clamp((guard ? 1.02 : big ? 0.86 : 0.98) * (0.85 + steals * 0.15) * dIQ, 0.65, 1.3),
    interiorD: clamp((big ? 1.05 : 0.85) * (0.8 + blocks * 0.2) * dIQ, 0.62, 1.32), steals, blocks, rebounding: reb, defensiveIQ: dIQ,
    athleticism: clamp(1.02 + (guard ? 0.05 : big ? -0.06 : 0) + nz(pr?.blkPct, 1) * 0.01, 0.8, 1.2),
    strength: clamp(0.7 + (weightLb - 180) * 0.005, 0.7, 1.3),
  };
}

/**
 * The highest three-point rating a real 3P% supports: gentle up to an average shooter (31% -> about 58, 34% -> 67:
 * LeBron James), steep past it, because 40%+ is rare (40% -> about 95, 41%+ -> 99: Stephen Curry, JJ Redick).
 */
export function threeCeiling(threePct: number): number {
  return threeRating(threePct);
}

/** The most a player's blocking and rebounding can be, from his real rates (unrecorded eras leave them open). */
export function rateCeilings(pr: RealProfile | null): { block: number; dreb: number; oreb: number; three?: number } {
  return {
    // Three-point shooting tops out where his real 3P% says (see threeCeiling): a star's Overall no longer drags a
    // so-so shooter's threes up to elite.
    ...(pr?.threePct != null && (pr.threeRate ?? 0) >= 0.05 ? { three: threeCeiling(pr.threePct) } : {}),
    block: pr?.blkPct == null ? 99 : clamp(Math.round(36 + pr.blkPct * 12), 40, 99),
    dreb: pr?.trbPct == null ? 99 : clamp(Math.round(42 + pr.trbPct * 2.25), 50, 92),
    oreb: pr?.orbPct == null ? 99 : clamp(Math.round(36 + pr.orbPct * 4), 40, 90),
  };
}

const THREE_KEYS = ['threePoint', 'corner3', 'aboveBreak3', 'pullUp3', 'catchAndShoot'] as const;
const PASS_KEYS = ['passing', 'passingAccuracy', 'passingIQ'] as const;
const STEAL_KEYS = ['steal', 'onBallSteal', 'passingLaneSteal'] as const;
/** Holds three-point skills at `cap` (never below what he already had, `floor`). */
function capThrees(o: PlayerSeason['attributes']['offense'], cap: number, floor?: PlayerSeason['attributes']['offense']) {
  for (const k of THREE_KEYS) o[k] = Math.min(o[k], Math.max(cap, floor?.[k] ?? 0));
}

function capRecordedSkills(attributes: Attributes, caps: RecordedSkillCeilings, floor?: Attributes) {
  const { offense, defense } = attributes;
  const limit = (value: number, maximum: number, existing = 0) => Math.min(value, Math.max(maximum, existing));
  for (const key of ['finishing', 'closeShot', 'drivingLayup'] as const) offense[key] = limit(offense[key], caps.finishing, floor?.offense[key]);
  for (const key of ['midrange', 'longMidrange'] as const) offense[key] = limit(offense[key], caps.midrange, floor?.offense[key]);
  for (const key of ['postControl', 'postHook'] as const) offense[key] = limit(offense[key], caps.post, floor?.offense[key]);
  offense.postFade = limit(offense.postFade, Math.round((caps.post + caps.midrange) / 2), floor?.offense.postFade);
  offense.drivingDunk = limit(offense.drivingDunk, caps.drivingDunk, floor?.offense.drivingDunk);
  offense.standingDunk = limit(offense.standingDunk, caps.standingDunk, floor?.offense.standingDunk);
  offense.touch = limit(offense.touch, Math.round((caps.finishing + caps.midrange) / 2), floor?.offense.touch);
  offense.ballSecurity = limit(offense.ballSecurity, caps.ballSecurity, floor?.offense.ballSecurity);
  for (const key of ['perimeterDefense', 'closeout'] as const) defense[key] = limit(defense[key], caps.perimeter, floor?.defense[key]);
  defense.interiorDefense = limit(defense.interiorDefense, caps.interior, floor?.defense.interiorDefense);
  defense.contest = limit(defense.contest, Math.round((caps.perimeter + caps.interior) / 2), floor?.defense.contest);
  defense.pickAndRollDefense = limit(defense.pickAndRollDefense, Math.round((caps.perimeter + caps.defensiveIQ) / 2), floor?.defense.pickAndRollDefense);
  for (const key of ['defensiveIQ', 'defensiveAwareness', 'helpDefense'] as const) defense[key] = limit(defense[key], caps.defensiveIQ, floor?.defense[key]);
}

/** Season-v4: athleticism, defense and handling come from the season's own evidence, whatever his overall level. */
function applyEvidence(s: PlayerSeason, e: SeasonEvidence, skills: ReturnType<typeof seasonSkills>, heightIn: number) {
  const { offense: o, defense: d, physical: ph, mental: m } = s.attributes;
  const r = (v: number) => clamp(Math.round(v), 15, 99);
  // Mostly the evidence, with a little of the player's general level (a star is trusted a bit more than a deep reserve).
  const mix = (evidence: number, level: number) => r(evidence * .88 + level * .12);
  ph.speed = mix(e.speed, ph.speed); ph.acceleration = mix(e.speed + 1, ph.acceleration); ph.agility = mix(e.agility, ph.agility);
  ph.vertical = mix(e.vertical, ph.vertical); ph.strength = mix(e.strength, ph.strength); ph.balance = mix((e.strength + e.agility) / 2 + 4, ph.balance);
  ph.stamina = r(e.stamina); ph.durability = r(e.durability);
  o.drivingDunk = r(.75 * e.vertical + .2 * o.finishing + (heightIn - 78) * 1.4 + 2);
  o.standingDunk = r(.5 * e.vertical + .18 * o.finishing + (heightIn - 78) * 4.2 + (skills.big ? 11 : 0));
  o.ballHandling = r(Math.min(o.ballHandling, e.ballHandling + 3) * .4 + e.ballHandling * .6);
  o.speedWithBall = r(Math.min(ph.speed, (o.ballHandling + ph.speed) / 2 + 3));
  d.perimeterDefense = mix(e.perimeter, d.perimeterDefense); d.closeout = mix(e.perimeter, d.closeout);
  d.interiorDefense = mix(e.interior, d.interiorDefense);
  const better = Math.max(d.perimeterDefense, d.interiorDefense), other = Math.min(d.perimeterDefense, d.interiorDefense);
  d.contest = r(better * .62 + other * .38);
  d.defensiveIQ = mix(e.defensiveIQ, d.defensiveIQ); d.helpDefense = mix(e.defensiveIQ, d.helpDefense); d.defensiveAwareness = mix(e.defensiveIQ, d.defensiveAwareness);
  d.pickAndRollDefense = r((d.perimeterDefense + d.defensiveIQ) / 2);
  // The rates themselves: steal, block and rebound percentages, already steadied for short seasons.
  const caps = skills.caps;
  d.steal = d.onBallSteal = caps.steal; d.stealIQ = d.passingLaneSteal = r(caps.steal * .75 + d.defensiveIQ * .25);
  d.block = d.blockTiming = caps.block; d.blockIQ = r(caps.block * .7 + d.defensiveIQ * .3); d.rimProtection = r(caps.block * .5 + d.interiorDefense * .5);
  d.defensiveRebounding = caps.dreb; o.offensiveRebounding = caps.oreb;
  m.leadership = r(e.leadership); m.basketballIQ = r(m.basketballIQ + e.experienceIQ - 3);
}

function build(seed: RealPlayerSeed, season: string, teamId: string | null, age: number, caliber: number,
  skills: ReturnType<typeof seasonSkills> | undefined, pos: PositionSuitability): PlayerSeason {
  const rng = new RNG(hash(seed.id));
  const s = makeDefaultSeason(seed.name, season, teamId, age);
  const heightIn = seed.heightIn ?? 78, weightLb = seed.weightLb ?? 210;
  const g = groupsFrom(skills?.rates ?? seed.profile, weightLb, pos);
  const a = (mult: number, spread = 5) => clamp(Math.round(caliber * mult + (skills ? 0 : (rng.next() * 2 - 1) * spread)), 15, 99);
  const o = s.attributes.offense;
  o.closeShot = a(g.finishing); o.drivingLayup = a(g.finishing); o.drivingDunk = a(g.finishing * (g.athleticism > 1.05 ? 1.06 : 0.94)); o.standingDunk = a(g.finishing * (heightIn >= 81 ? 1.08 : 0.85));
  o.finishing = a(g.finishing); o.touch = a((g.finishing + g.midrange) / 2); o.postHook = a(g.postGame); o.postFade = a(g.postGame); o.postControl = a(g.postGame);
  o.midrange = a(g.midrange); o.longMidrange = a(g.midrange); o.threePoint = a(g.threePoint); o.corner3 = a(g.threePoint); o.aboveBreak3 = a(g.threePoint);
  o.pullUp3 = a(g.threePoint * (g.handling > 1.05 ? 1.04 : 0.9)); o.catchAndShoot = a(g.offBall * g.threePoint); o.freeThrow = a(g.freeThrow);
  const ceil = skills?.caps ?? rateCeilings(seed.profile);
  if (skills) {
    for (const key of THREE_KEYS) o[key] = skills.three;
    o.freeThrow = skills.ft;
  } else if (ceil.three != null) capThrees(o, ceil.three);
  o.ballHandling = a(g.handling); o.ballSecurity = a(g.handling); o.speedWithBall = a((g.handling + g.athleticism) / 2);
  o.passing = a(g.passing); o.passingAccuracy = a(g.passing); o.passingIQ = a(g.passing); o.offensiveIQ = a(g.offBall); o.shotIQ = a(g.offBall);
  o.decisionMaking = a((g.passing + g.offBall) / 2); o.offensiveConsistency = a(1, 8); o.offensiveRebounding = a(g.rebounding * 0.92);
  const d = s.attributes.defense;
  d.perimeterDefense = a(g.perimeterD); d.interiorDefense = a(g.interiorD); d.defensiveIQ = a(g.defensiveIQ); d.helpDefense = a(g.defensiveIQ);
  d.pickAndRollDefense = a((g.defensiveIQ + g.perimeterD) / 2); d.closeout = a(g.perimeterD); d.contest = a((g.perimeterD + g.interiorD) / 2);
  d.steal = a(g.steals); d.stealIQ = a((g.steals + g.defensiveIQ) / 2); d.onBallSteal = a(g.steals); d.passingLaneSteal = a((g.steals + g.defensiveIQ) / 2);
  d.block = a(g.blocks); d.blockIQ = a((g.blocks + g.defensiveIQ) / 2); d.blockTiming = a(g.blocks); d.rimProtection = a((g.blocks + g.interiorD) / 2);
  d.defensiveRebounding = a(g.rebounding); d.defensiveConsistency = a(1, 8); d.defensiveAwareness = a(g.defensiveIQ); d.defensiveDiscipline = a(g.defensiveIQ);
  // Size skills can't outrun the real rates: a star guard's caliber doesn't make him rebound or block like a center.
  if (skills) {
    o.ballSecurity = a(g.handling * skills.ballSecurity);
    for (const key of PASS_KEYS) o[key] = Math.min(o[key], skills.caps.passing);
    for (const key of STEAL_KEYS) d[key] = Math.min(d[key], skills.caps.steal);
    o.offensiveRebounding = a(clamp(.48 + skills.rates.orbPct * .071, .49, 1.28));
    d.defensiveRebounding = a(clamp(.46 + (ceil.dreb - 36) * .018, .47, 1.27));
    d.defensiveDiscipline = a(g.defensiveIQ * skills.defensiveDiscipline);
    d.blockIQ = Math.min(d.blockIQ, ceil.block + 10);
    if (skills.caps.recordedSkills) capRecordedSkills(s.attributes, skills.caps.recordedSkills);
  }
  d.block = Math.min(d.block, ceil.block); d.blockTiming = Math.min(d.blockTiming, ceil.block); d.rimProtection = Math.min(d.rimProtection, ceil.block + 6);
  d.defensiveRebounding = Math.min(d.defensiveRebounding, ceil.dreb); o.offensiveRebounding = Math.min(o.offensiveRebounding, ceil.oreb);
  const ph = s.attributes.physical;
  ph.heightInches = heightIn; ph.weightLbs = weightLb;
  ph.wingspanInches = Math.round(heightIn + (skills ? 3.5 : 2 + rng.next() * 3));
  ph.standingReachInches = Math.round(heightIn * 1.32 + (skills ? 1 : rng.next() * 2));
  const ageAthletic = clamp(1.06 - Math.max(0, age - 27) * 0.025, 0.8, 1.08);
  const mobility = skills ? (skills.guard ? 1.07 : skills.big ? .94 : 1) : g.athleticism;
  const speedCap = skills ? clamp(Math.round((97 - Math.max(0, heightIn - 75) * .9 - Math.max(0, weightLb - 205) * .09) * ageAthletic), 58, 99) : 99;
  ph.speed = Math.min(a(mobility * ageAthletic), speedCap);
  ph.acceleration = Math.min(a(mobility * ageAthletic), speedCap);
  ph.agility = Math.min(a(mobility * ageAthletic), speedCap);
  ph.vertical = a((skills ? 1 : g.athleticism) * ageAthletic);
  ph.strength = a(g.strength); ph.balance = a(1, 8); ph.stamina = a(clamp(0.8 + nz(seed.profile?.mpg, 22) / 110, 0.8, 1.15), 5);
  if (skills) o.speedWithBall = Math.min(ph.speed, a((g.handling + mobility * ageAthletic) / 2));
  else ph.durability = a(1, 10);
  const m = s.attributes.mental;
  if (skills) {
    // Without tracking for these skills, give related ratings a common baseline.
    m.clutch = m.pressurePerformance = m.playoffPerformance = a(1);
    m.consistency = m.confidence = m.composure = a(1);
    m.discipline = a(skills.defensiveDiscipline);
  } else {
    for (const k of Object.keys(m) as (keyof typeof m)[]) m[k] = a(1, 8);
  }
  m.basketballIQ = a((g.defensiveIQ + g.offBall) / 2);
  if (skills?.evidence) applyEvidence(s, skills.evidence, skills, heightIn);
  s.positions = pos;
  // Tendencies follow the real shot and usage profile.
  const pr = skills?.rates ?? seed.profile;
  const threeRate = nz(pr?.threeRate, 0.2), usg = nz(pr?.usgPct, 19), ast = nz(pr?.astPct, 14), ftRate = nz(pr?.ftRate, 0.28);
  const t = s.tendencies;
  t.shot.corner3 = clamp(Math.round(threeRate * 90), 1, 99); t.shot.aboveBreak3 = clamp(Math.round(threeRate * 110), 1, 99);
  t.shot.catchAndShoot3 = clamp(Math.round(threeRate * 100 * (usg < 20 ? 1.1 : 0.8)), 1, 99); t.shot.pullUp3 = clamp(Math.round(threeRate * 70 * (usg > 24 ? 1.3 : 0.7)), 1, 99);
  // Rim attempts sized to the NBA's ~30% of shots (it was over 40%, which pushed real leagues to 59% on twos).
  t.shot.rim = clamp(Math.round(16 + ftRate * 66 + (pos.C >= 90 ? 18 : 0)), 5, 99); t.shot.dunk = clamp(Math.round((heightIn - 75) * 4 + ftRate * 22), 2, 90);
  t.shot.layup = clamp(Math.round(22 + ftRate * 44), 5, 95); t.shot.postShot = clamp(Math.round(pos.C >= 90 || pos.PF >= 90 ? 45 - threeRate * 80 : 8), 1, 80);
  t.shot.hook = clamp(Math.round(pos.C >= 90 ? 35 - threeRate * 60 : 3), 1, 70); t.shot.midrange = clamp(Math.round(45 - threeRate * 40), 5, 90);
  t.shot.longMidrange = clamp(Math.round(30 - threeRate * 40), 2, 80); t.shot.stepback = clamp(Math.round(usg > 26 ? 30 : 8), 1, 70);
  t.passing.passFrequency = clamp(Math.round(30 + ast * 1.15), 15, 90); t.passing.assistCreation = clamp(Math.round(20 + ast * 1.35), 10, 90);
  t.ballDominance = clamp(Math.round(15 + (usg - 12) * 3.3), 5, 98);
  const r = t.role;
  r.primaryBallHandler = clamp(Math.round(ast * 2.4), 2, 99); r.secondaryBallHandler = clamp(Math.round(ast * 1.8), 2, 90); r.pnrBallHandler = clamp(Math.round(ast * 2), 2, 95);
  r.shotCreator = clamp(Math.round((usg - 10) * 3.5), 5, 99); r.isolation = clamp(Math.round((usg - 14) * 3), 2, 95); r.spotUpShooter = clamp(Math.round(threeRate * 90 * (usg < 22 ? 1 : 0.6)), 2, 60);
  r.catchAndShoot = clamp(Math.round(threeRate * 85), 2, 60); r.postUp = clamp(Math.round(pos.C >= 90 || pos.PF >= 90 ? 55 - threeRate * 100 : 5), 1, 90);
  r.offensiveRebounder = clamp(Math.round(nz(pr?.orbPct, pos.C >= 90 ? 9 : 3) * 6), 2, 95); r.pnrScreener = clamp(Math.round(pos.C >= 90 || pos.PF >= 90 ? 60 : 10), 2, 90);
  s.ballHandlerPriority = clamp(Math.round(18 + ast * 1.6), 5, 92);
  // Identity and history
  s.source = 'historical';
  s.college = seed.college ?? undefined;
  s.archetypeLabel = skills && skills.three >= 86 && g.passing < 1.05 ? 'Sharpshooter' : archetypeLabel(g, pos);
  if (seed.draft) {
    s.draftYear = String(seed.draft.year); s.draftRound = seed.draft.round; s.draftPick = seed.draft.pick; s.draftTeamId = seed.draft.team;
  } else { s.draftYear = null; s.draftRound = null; s.draftPick = null; s.draftTeamId = null; }
  const mpg = nz(seed.profile?.mpg, 14);
  s.minutes = { mode: 'AI', target: clamp(Math.round(mpg), 4, 38) };
  s.jerseyNumber = rng.nextInt(100);
  return s;
}

function archetypeLabel(g: ReturnType<typeof groupsFrom>, pos: PositionSuitability): string {
  if (g.passing > 1.2 && (pos.PG >= 90 || pos.SG >= 90)) return 'Floor General';
  if (g.threePoint > 1.15 && g.passing < 1.05) return 'Sharpshooter';
  if (g.blocks > 1.15 && g.rebounding > 1.1) return 'Rim Protector';
  if (g.rebounding > 1.2) return 'Glass Cleaner';
  if (g.passing > 1.15 && (pos.SF >= 90 || pos.PF >= 90)) return 'Point Forward';
  if (g.finishing > 1.12 && g.threePoint < 0.9) return 'Slasher';
  if (g.steals > 1.12 && g.perimeterD > 1.05) return 'Defensive Specialist';
  if (g.threePoint > 1.02 && g.perimeterD > 1.02) return '3&D Wing';
  return 'Real player';
}

/** Fits skills to the reference Overall within the limits supported by the player's recorded rates. */
export function buildRealPlayer(seed: RealPlayerSeed, season: string, teamId: string | null, age: number, targetCv: number, dataset: string): PlayerSeason {
  const heightIn = seed.heightIn ?? 78;
  const pos = positionsFrom(seed.pos, heightIn);
  const { attributeModel } = seed;
  const updatedTendencies = recordsTendencies(attributeModel);
  const revised = updatedTendencies || attributeModel === 'season-v2';
  const baseline = attributeModel && attributeModel !== 'legacy' ? seasonSkills(seed.profile, pos, false, heightIn, 0) : undefined;
  const skills = revised ? seasonSkills(seed.profile, pos, true, heightIn, seed.impact?.defensiveHonors ?? 0) : baseline;
  if (skills && attributeModel === CURRENT_HISTORICAL_ATTRIBUTES) {
    const { rates } = skills;
    const evidence = seasonEvidence({ heightIn, weightLb: seed.weightLb ?? 210, age, guard: skills.guard, big: skills.big, center: pos.C >= 90, defensiveHonors: seed.impact?.defensiveHonors ?? 0,
      blkPct: rates.blkPct, orbPct: rates.orbPct, stlPct: rates.stlPct, drbPct: (skills.caps.dreb - 36) / 2.05, ftRate: rates.ftRate, twoPct: rates.twoPct, threeRate: rates.threeRate, astPct: rates.astPct,
      usgPct: rates.usgPct, dbpm: rates.dbpm, mpg: seed.profile?.mpg ?? null, observed: rates.observed });
    skills.evidence = evidence;
    // Young players can still grow into better defenders than their first seasons showed.
    const room = Math.max(0, 25 - age) * 1.5;
    if (skills.caps.recordedSkills) Object.assign(skills.caps.recordedSkills, { perimeter: Math.round(evidence.perimeter + room), interior: Math.round(evidence.interior + room), defensiveIQ: Math.round(evidence.defensiveIQ + room) });
  }
  let lo = 5, hi = 140;
  for (let i = 0; i < 20; i++) {
    // A more precise skill estimate should never push up an unrelated rating just to hit the reference Overall.
    const mid = (lo + hi) / 2, p = build(seed, season, teamId, age, mid, baseline, pos);
    if (legacyOverall(p) < targetCv) lo = mid; else hi = mid;
  }
  const best = build(seed, season, teamId, age, hi, skills, pos);
  const recordedThreeShare = updatedTendencies && skills ? applyHistoricalTendencies(best, skills) : undefined;
  const referenceOffset = skills ? Math.min(0, legacyOverall(best) - targetCv) : 0;
  best.real = { id: seed.id, dataset, rating: seed.rating, frames: seed.frames, appliedSeason: season, coverageEndYear: seed.frames.length ? seed.frames[seed.frames.length - 1][0] : seed.rating.startYear, caps: skills?.caps ?? rateCeilings(seed.profile),
    ...(attributeModel && attributeModel !== 'legacy' ? { attributeModel, attributeSeason: seed.profile?.observed?.end, referenceOffset: referenceOffset || undefined } : {}) };
  if (seed.impact) {
    const { role, ...profile } = seed.impact;
    const effective = role && resolveEffectivePlayer(best);
    best.real.impact = {
      ...profile, season, skillOverall: calculateRatings(best, 'impact-v2').exactOverall,
      ...(attributeModel === CURRENT_HISTORICAL_ATTRIBUTES ? { carries: true as const } : {}),
      ...(revised && profile.bpm == null && seed.rating.source !== 'default' ? { productionOverall: calibrateOverall(targetCv) } : {}),
      role: role && effective ? historicalCourtRole(
        {
          ...role,
          threeShare: recordedThreeShare ?? role.threeShare,
          threeAccuracy: skills?.freeThrows && role.threeAccuracy != null ? skills.rates.threePct : role.threeAccuracy,
        },
        effective.attributes, effective.flags, best.tendencies.shot, skills?.freeThrows,
      ) : undefined,
    };
  }
  // His real national team (for the World Games).
  best.nationality = realNationality(seed.name);
  // Potential follows Court Vision's usual projection from age and current level (no future real data leaks here).
  const overall = calculateOverall(best);
  const peakAge = 26;
  best.development.peakAge = peakAge; best.development.primeLengthYears = 5;
  const estimatedPotential = seed.prospectPotential ?? overall + Math.max(0, peakAge - age) * 1.6;
  best.development.potential = Math.max(overall, Math.min(99, Math.round(compressElitePotential(estimatedPotential))));
  return syncPotential(best);
}

const SKILL_GROUPS = ['offense', 'defense', 'mental'] as const;
const PHYS_SKILLS = ['speed', 'acceleration', 'agility', 'vertical', 'strength', 'balance', 'stamina'] as const;
/** Scales a player's skills (keeping their shape) until his Overall reaches `targetCv`. Body measurements are untouched. */
/**
 * How much of a raise a skill takes: a player's strengths take all of it, his weaknesses only a little, so raising a
 * guard to a star's Overall sharpens his shooting and passing without handing him a center's blocks and rebounds.
 * Lowering (age, decline) applies evenly.
 */
export function raiseShare(src: number): number { return clamp((src - 35) / 40, 0.15, 1); }
/** The weak defensive skills a perimeter player can't grow into a big man's: blocks, rebounding, interior defence. */
const SIZE_SKILLS = new Set(['block', 'defensiveRebounding', 'offensiveRebounding', 'interiorDefense', 'standingDunk', 'postControl', 'postHook']);

export function rescaleToOverall(p: PlayerSeason, targetCv: number, measureOverall = calculateOverall): PlayerSeason {
  const guard = (p.attributes.physical.heightInches ?? 78) <= 78;
  const scaled = (src: number, f: number, key: string) => {
    if (f <= 1) return src * f;
    const size = SIZE_SKILLS.has(key);
    const share = raiseShare(src) * (guard && size ? 0.35 : 1);
    // Size skills creep at most 3 a season, so a rising star doesn't grow into a center over the years.
    return size ? Math.min(src + 3, src * (1 + (f - 1) * share)) : src * (1 + (f - 1) * share);
  };
  const apply = (f: number): PlayerSeason => {
    const next: PlayerSeason = { ...p, attributes: { ...p.attributes, offense: { ...p.attributes.offense }, defense: { ...p.attributes.defense }, mental: { ...p.attributes.mental }, physical: { ...p.attributes.physical } } };
    for (const g of SKILL_GROUPS) {
      const grp = next.attributes[g] as unknown as Record<string, number>, src = p.attributes[g] as unknown as Record<string, number>;
      for (const k of Object.keys(grp)) grp[k] = clamp(Math.round(scaled(src[k], f, k)), 15, 99);
    }
    const ph = next.attributes.physical as unknown as Record<string, number>, sp = p.attributes.physical as unknown as Record<string, number>;
    for (const k of PHYS_SKILLS) ph[k] = clamp(Math.round(scaled(sp[k], f, k)), 15, 99);
    const caps = p.real?.caps;
    if (caps && f > 1) {
      const d = next.attributes.defense, o = next.attributes.offense, src = p.attributes;
      d.block = Math.min(d.block, Math.max(caps.block, src.defense.block)); d.blockTiming = Math.min(d.blockTiming, Math.max(caps.block, src.defense.blockTiming));
      d.defensiveRebounding = Math.min(d.defensiveRebounding, Math.max(caps.dreb, src.defense.defensiveRebounding));
      o.offensiveRebounding = Math.min(o.offensiveRebounding, Math.max(caps.oreb, src.offense.offensiveRebounding));
      if (caps.three != null) capThrees(o, caps.three, src.offense);
      if (caps.freeThrow != null) o.freeThrow = Math.min(o.freeThrow, Math.max(caps.freeThrow, src.offense.freeThrow));
      if (caps.passing != null) for (const key of PASS_KEYS) o[key] = Math.min(o[key], Math.max(caps.passing, src.offense[key]));
      if (caps.steal != null) for (const key of STEAL_KEYS) d[key] = Math.min(d[key], Math.max(caps.steal, src.defense[key]));
      if (caps.recordedSkills) capRecordedSkills(next.attributes, caps.recordedSkills, src);
    }
    return next;
  };
  let lo = 0.3, hi = 4;
  for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (measureOverall(apply(mid)) < targetCv) lo = mid; else hi = mid; }
  const out = apply(hi);
  const overall = calculateOverall(out);
  return syncPotential({ ...out, development: { ...out.development, potential: Math.max(overall, Math.min(out.development.potential, 99)) } });
}

/** The reference frame for a season start year, or null past the end of the player's real trajectory. */
export function frameFor(info: RealPlayerInfo | undefined, startYear: number): RatingFrame | null {
  return info?.frames?.find(f => f[0] === startYear) ?? null;
}
