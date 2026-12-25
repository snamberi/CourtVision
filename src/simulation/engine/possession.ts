import { superFactor, bodyOf, iqOf } from './superstar';
import { createAnythingPower } from './createAnything';
import type { Attributes, DrivingTendencies, PlayerId, PositionSuitability, RoleTendencies, PassingTendencies } from '../types';
import type { AggregatedFlags } from './effective';
import type { RNG } from './rng';
import type { MilestonePerformance } from './milestonePerformance';
import { turnoverEstimate, type HistoricalCourtRole, type ImpactSkills } from './playerImpact';
import { chooseBallHandler, computeBlockProbability, blockLength, createAnythingBlockPower, type BallHandlerCandidate } from './ballHandler';
import { applyThreePointOverride, chooseShotType, rollContestLevel, resolveShot, resolveFreeThrow, foulDrawProbability, andOneProbability, createAnythingShotPower, THREE_POINT_TYPES, RIM_TYPES, type ShotEmphasis, type ShotType } from './shot';
import { resolveTurnover, type TurnoverContext } from './turnover';
import { resolveRebound, type RebounderCandidate } from './rebound';
import type { PlayerStatLine } from '../boxscore';
import type { FatigueState } from './fatigue';
import { fatiguePenaltyMultiplier } from './fatigue';
import { NEUTRAL_RULE_MODS, type RuleMods } from './ruleMods';

/** Share of assisted shots whose last pass comes from someone other than the ball handler (ball movement). */
const ASSIST_SWING = 0.34;
/** How hard a Pure Scorer's share cuts his passing: measured over 3 x 46 games, about +10-20% points and 10-12% fewer assists. */
export const PURE_SCORER_PASS_CUT = 0.85;

export interface OnCourtPlayer {
  playerId: PlayerId;
  attributes: Attributes;
  positions: PositionSuitability;
  flags: AggregatedFlags;
  ballHandlerPriority: number;
  role: RoleTendencies;
  shotTendencies: Record<ShotType, number>;
  ballDominance: number;
  passing: PassingTendencies;
  driving?: DrivingTendencies;
  threePointTarget?: number; // explicit user override, engine must respect it
  usageMultiplier?: number;
  roleUsageWeight?: number;
  impact?: ImpactSkills;
  historical?: HistoricalCourtRole;
  shotOpportunity?: number;
  threePointMultiplier?: number;
  /** Pure Scorer (superstar.ts): the share more he scores and less he assists; absent for everyone else. */
  pureScorer?: number;
  fatigue: FatigueState;
}

export interface PossessionInput {
  performance?: ReadonlyMap<PlayerId, MilestonePerformance>;
  captureEvents?: boolean;
  /** Role-v5: steals, blocks, rebounds and turnovers follow each player's recorded rates. */
  recordedRates?: boolean;
  offense: OnCourtPlayer[]; // 5 players
  defense: OnCourtPlayer[]; // 5 players
  matchups: number[]; // for each offense index, the defense index assigned as primary defender (position-weighted, see matchups.ts)
  quarter: number;
  clockSeconds: number;
  isClutch: boolean;
  isPlayoffs: boolean;
  shootingVariance: number;
  turnoverFrequencyMultiplier: number;
  foulFrequencyMultiplier: number;
  doubleTeamProbability: number; // derived from coach aggression + ball dominance
  offenseTeamId: string;
  rng: RNG;
  ruleMods?: RuleMods; // League Rules multipliers - omitted entirely => identical to pre-League-Rules behavior
  /** A coach's play call for this trip (omitted => the offense plays its normal game, draw for draw). */
  playCall?: PlayCall;
  /** The defense sends a second defender whenever this player has the ball. */
  doubleTargetId?: PlayerId;
  historicEndgame?: { clutch: boolean; threeWeight: number };
  teamShotQuality?: number;
  intentionalFoul?: { foulerId: PlayerId; bonus: boolean };
}

export type PlayKind = 'pnr' | 'iso' | 'post' | 'threes' | 'lastShot';
export type LastShotType = 'three' | 'drive' | 'mid' | 'post';
export interface PlayCall { kind: PlayKind; focusId?: PlayerId; shot?: LastShotType; passToId?: PlayerId }

/** Which shot types each call looks for, and how much harder. A last-shot call only allows its shot. */
const CALL_SHOTS: Record<Exclude<PlayKind, 'lastShot'>, [ShotType[], number]> = {
  pnr: [['rim', 'layup', 'dunk', 'pullUp3', 'midrange'], 1.6],
  iso: [['stepback', 'midrange', 'fadeaway', 'pullUp3', 'layup'], 1.8],
  post: [['postShot', 'hook', 'fadeaway', 'close'], 4],
  threes: [['corner3', 'aboveBreak3', 'catchAndShoot3', 'pullUp3', 'stepback'], 2.5],
};
const LAST_SHOTS: Record<LastShotType, ShotType[]> = {
  three: ['aboveBreak3', 'pullUp3', 'stepback', 'corner3', 'catchAndShoot3'],
  drive: ['layup', 'dunk', 'rim', 'close'],
  mid: ['midrange', 'longMidrange', 'fadeaway'],
  post: ['postShot', 'hook'],
};
function calledShotWeights(weights: Record<ShotType, number>, call: PlayCall): Record<ShotType, number> {
  const out = { ...weights };
  if (call.kind === 'lastShot') {
    const allowed = LAST_SHOTS[call.shot ?? 'three'];
    for (const k of Object.keys(out) as ShotType[]) out[k] = allowed.includes(k) ? Math.max(1, out[k] ?? 0) : 0;
    for (const k of allowed) out[k] = Math.max(1, out[k] ?? 0);
    return out;
  }
  const [types, boost] = CALL_SHOTS[call.kind];
  for (const k of types) out[k] = Math.max(1, out[k] ?? 0) * boost;
  return out;
}

export interface PossessionResult {
  ballHandlerId: PlayerId;
  events: string[];
  result: 'MAKE' | 'MISS' | 'TURNOVER' | 'FOUL';
  statDeltas: Record<PlayerId, Partial<PlayerStatLine>>;
  debug: Record<string, unknown>;
  pointsScored: number;
}

type Action = 'isolation' | 'pnr' | 'postUp' | 'drive' | 'catchAndShoot' | 'transition';

function chooseAction(bh: OnCourtPlayer, rng: RNG, mods: RuleMods): Action {
  const driveWeight = bh.role.primaryBallHandler * 0.5 + 10;
  const weights: [Action, number][] = [
    ['isolation', bh.role.isolation * mods.action.isolation],
    ['pnr', bh.role.pnrBallHandler * mods.action.pnr],
    ['postUp', bh.role.postUp * mods.action.postUp],
    ['drive', bh.driving ? .45 * driveWeight + .55 * bh.driving.driveFrequency : driveWeight],
    ['catchAndShoot', bh.role.spotUpShooter + bh.role.catchAndShoot],
    ['transition', bh.role.transitionFinisher * 0.5 * mods.action.transition],
  ];
  const idx = rng.weightedPick(weights.map(([, w]) => Math.max(1, w)));
  return weights[idx][0];
}

function addDelta(deltas: Record<PlayerId, Partial<PlayerStatLine>>, id: PlayerId, patch: Partial<PlayerStatLine>) {
  const existing = deltas[id];
  if (!existing) {
    // Each caller supplies a fresh patch of numeric counters. Keep it as the initial line.
    deltas[id] = patch;
    return;
  }
  for (const k in patch) {
    const v = (patch as any)[k];
    if (typeof v === 'number') {
      (existing as any)[k] = ((existing as any)[k] ?? 0) + v;
    }
  }
}

function scoringPower(p: OnCourtPlayer): number {
  const raw = p.flags.createAnythingRatings?.offense;
  return raw ? createAnythingPower(Math.max(raw.threePoint, raw.midrange, raw.finishing)) : 0;
}

function passingPower(p: OnCourtPlayer): number {
  const raw = p.flags.createAnythingRatings?.offense;
  return raw ? createAnythingPower(Math.max(raw.passing, raw.passingIQ, raw.passingAccuracy)) : 0;
}

/** Extra steals still happen on a live ball. An exceptional defender can jump a lane away from their own matchup. */
function rollCreateAnythingSteal(defense: OnCourtPlayer[], primaryDefender: OnCourtPlayer, handler: OnCourtPlayer, isPass: boolean, rng: RNG) {
  let player: OnCourtPlayer | undefined;
  let probability = 0;
  for (const candidate of defense) {
    const raw = candidate.flags.createAnythingRatings?.defense;
    if (!raw) continue;
    const onBall = !isPass && candidate === primaryDefender;
    const power = createAnythingPower(Math.max(raw.steal, onBall ? raw.onBallSteal : raw.passingLaneSteal));
    const chance = power * (onBall ? 0.44 : isPass ? 0.34 : 0.17);
    if (chance > probability) {
      player = candidate;
      probability = chance;
    }
  }
  if (!player) return undefined;
  const raw = handler.flags.createAnythingRatings?.offense;
  const protection = raw ? createAnythingPower(isPass ? Math.max(raw.passing, raw.passingAccuracy) : Math.max(raw.ballHandling, raw.ballSecurity)) : 0;
  probability *= 1 - 0.85 * protection;
  return rng.chance(probability) ? { player, probability } : undefined;
}

function historicClutchPriority(form?: MilestonePerformance) {
  return form?.historic ? (form.historic.star ? .55 : 0) + form.historic.extraMinutes * .065 : 0;
}

function shotOpportunity(player: OnCourtPlayer, form?: MilestonePerformance): number {
  const weight = player.shotOpportunity ?? 1;
  const hot = (form?.usage ?? 0) >= .35 || (form?.historic?.pursuit ?? 0) >= .4;
  return hot ? Math.max(1, weight) : weight;
}

/** A real player's turnovers against the usual number for his workload (James Harden gives it away more than Chris Paul). */
function turnoverHabit(p: OnCourtPlayer): number {
  const role = p.historical;
  if (role?.turnoverRate == null) return 1;
  const usual = turnoverEstimate(role.shotRate, role.assistRate, p.attributes.offense.ballSecurity);
  return TURNOVER_LEVEL * Math.max(.6, Math.min(1.9, role.turnoverRate / Math.max(.02, usual))) * (1 + Math.max(0, role.turnoverRate - .055) * 3);
}
const TURNOVER_LEVEL = 1.04;

export function simulatePossession(input: PossessionInput): PossessionResult {
  const { rng, offense, defense } = input;
  const mods = input.ruleMods ?? NEUTRAL_RULE_MODS;
  const events: string[] = [];
  const narrate = input.captureEvents !== false;
  const statDeltas: Record<PlayerId, Partial<PlayerStatLine>> = {};
  const historicClutch = input.historicEndgame?.clutch;

  // IQ & Clutch past 99 (superstar.ts): 0 for ordinary players, so their possessions play exactly as before.
  const iqs = offense.map(p => Math.min(1, superFactor(iqOf(p.attributes))));
  const floorGeneral = Math.max(0, ...iqs);
  const bhCandidates: BallHandlerCandidate[] = offense.map((p, i) => {
    const form = input.performance?.get(p.playerId);
    return {
      playerId: p.playerId,
      priority: p.ballHandlerPriority,
      fatigueLevel: p.fatigue.level,
      onCourt: true,
      iq: iqs[i],
      usageBoost: 6 * Math.max(scoringPower(p), passingPower(p), createAnythingPower(p.flags.createAnythingRatings?.offense.ballHandling))
        + (form?.usage ?? 0) + (historicClutch ? historicClutchPriority(form) : 0),
      usageMultiplier: (p.usageMultiplier ?? 1) * (p.roleUsageWeight ?? 1),
    };
  });
  // Before the 3-point line (era rules) a last-shot call for a three becomes a jumper.
  const call = input.playCall?.kind === 'lastShot' && (input.playCall.shot ?? 'three') === 'three' && mods.shotTypeWeight.three === 0
    ? { ...input.playCall, shot: 'mid' as const } : input.playCall;
  const focus = call?.focusId ? offense.find(p => p.playerId === call.focusId) : undefined;
  // Isolations, post-ups and last shots go to the player the coach named.
  const ballHandlerId = focus && (call!.kind === 'iso' || call!.kind === 'post' || call!.kind === 'lastShot') ? focus.playerId : chooseBallHandler(bhCandidates, rng);
  const bh = offense.find((p) => p.playerId === ballHandlerId)!;
  const bhIndex = offense.indexOf(bh);
  const primaryDefender = defense[input.matchups[bhIndex]] ?? defense[0];

  addDelta(statDeltas, bh.playerId, { touches: 1 });
  if (narrate) events.push(`${bh.playerId} has the ball`);
  const plannedFoul = input.intentionalFoul;
  if (plannedFoul) {
    addDelta(statDeltas, plannedFoul.foulerId, { pf: 1 });
    const freeThrowOutcomes: boolean[] = [];
    if (plannedFoul.bonus) for (let i = 0; i < 2; i++) {
      freeThrowOutcomes.push(resolveFreeThrow(bh.attributes.offense.freeThrow, rng, mods.shot.freeThrowDifficulty, bh.flags, bh.historical?.freeThrows));
    }
    const points = freeThrowOutcomes.reduce((total, made) => total + Number(made), 0);
    if (plannedFoul.bonus) addDelta(statDeltas, bh.playerId, { fta: 2, ftm: points, points, possessionsUsed: 1,
      clutchPoints: input.isClutch ? points : 0 });
    if (narrate) events.push(`${plannedFoul.foulerId} intentionally fouls ${bh.playerId}${plannedFoul.bonus ? ` (${points}/2 FT)` : ' before the bonus'}`);
    return { ballHandlerId: bh.playerId, result: 'FOUL', events, statDeltas, pointsScored: points,
      debug: { action: 'intentional foul', intentionalFoul: true, retainsBall: !plannedFoul.bonus, freeThrowOutcomes } };
  }

  // Preserve the existing action choice for detailed replay. Keep it
  // separate from debug.action, which also drives legacy log labels.
  const action: Action = !call || call.kind === 'threes' ? chooseAction(bh, rng, mods)
    : call.kind === 'pnr' ? 'pnr' : call.kind === 'iso' ? 'isolation' : call.kind === 'post' ? 'postUp'
    : call.shot === 'post' ? 'postUp' : call.shot === 'drive' ? 'drive' : 'isolation';
  const doubleTeamed = input.doubleTargetId === bh.playerId || rng.chance(input.doubleTeamProbability * mods.doubleTeamFrequency * (bh.ballDominance / 100));
  if (narrate && doubleTeamed) events.push('Double team');

  // --- Decision: pass (leading to a teammate's shot) vs shoot-it-yourself vs turn it over on the handle ---
  // Driven by the ball handler's own passing dial + playmaking IQ, tempered by how shot-hungry their
  // role/usage is. Real offenses route the large majority of possessions through at least one purposeful
  // pass before the shot goes up, so the baseline here sits well above a coin flip.
  const passTend = bh.passing?.passFrequency ?? 50;
  const playmakingIQ = (bh.attributes.offense.passingIQ + bh.attributes.offense.offensiveIQ + bh.attributes.offense.decisionMaking) / 3;
  let passFrequency = 48 + passTend * 0.42 + (playmakingIQ - 50) * 0.2;
  if (action === 'isolation' || action === 'postUp') passFrequency -= 14;
  if (action === 'pnr' || action === 'drive') passFrequency += 8;
  if (bh.driving) {
    if (action === 'drive') passFrequency += (bh.driving.driveAndKick - 36) * .12;
    if (action === 'pnr') passFrequency += (bh.passing.pickAndRollPass - 40) * .10;
  }
  if (action === 'catchAndShoot') passFrequency -= 6; // they already got theirs off a prior pass; less likely to move it again
  passFrequency -= Math.max(0, bh.ballDominance - 60) * 0.35; // go-to scorers still shoot it themselves more often
  if (doubleTeamed) passFrequency += 20; // giving it up under pressure is the smart read
  if (call?.kind === 'threes') passFrequency += 10; // swing it for the open three
  passFrequency += iqs[offense.indexOf(bh)] * 25; // a floor general sets teammates up
  if (bh.pureScorer) passFrequency *= 1 - bh.pureScorer * PURE_SCORER_PASS_CUT; // a pure scorer looks for his own shot
  const handlerForm = input.performance?.get(bh.playerId);
  if (input.performance) passFrequency -= Math.min(18, 10 * (handlerForm?.usage ?? 0));
  if (handlerForm?.historic) {
    const priority = historicClutch ? historicClutchPriority(handlerForm) : 0;
    passFrequency -= Math.min(24, 4.5 * handlerForm.historic.volume + 8 * handlerForm.historic.pursuit + 8 * priority);
    if (handlerForm.historic.pursuit < .1 && offense.some(p => p !== bh && (input.performance?.get(p.playerId)?.historic?.pursuit ?? 0) > .5)) passFrequency += 13;
  }
  if (bh.historical) passFrequency -= (bh.historical.shotRate - .42) * 20;
  passFrequency += 30 * (1 - shotOpportunity(bh, handlerForm));
  passFrequency = Math.max(12, Math.min(90, passFrequency) - 51 * scoringPower(bh));
  // A called isolation, post-up or last shot stays with the man it was drawn up for (unless he's doubled).
  const keepIt = !!focus && focus === bh && !doubleTeamed && (call!.kind === 'iso' || call!.kind === 'post' || call!.kind === 'lastShot');
  const calledReceiver = call?.passToId ? offense.find(p => p !== bh && p.playerId === call.passToId) : undefined;
  const willPass = !!calledReceiver || (!keepIt && rng.chance(passFrequency / 100) && offense.length > 1);

  const turnoverCtx: TurnoverContext = {
    action: action === 'pnr' ? 'pnrHandle' : action === 'postUp' ? 'postUp' : action === 'catchAndShoot' ? 'catchAndShoot' : action === 'transition' ? 'transition' : willPass ? 'pass' : 'drive',
    isPass: willPass,
    defenderPerimeterDefense: primaryDefender.attributes.defense.perimeterDefense,
    defenderStealIQ: primaryDefender.attributes.defense.stealIQ,
    defenderOnBallSteal: primaryDefender.attributes.defense.onBallSteal,
    defenderPassingLaneSteal: primaryDefender.attributes.defense.passingLaneSteal,
    defensivePressure: doubleTeamed ? 0.6 : 0.15,
    doubleTeamed,
    fatigueLevel: bh.fatigue.level,
    turnoverFrequencyMultiplier: input.turnoverFrequencyMultiplier * (input.recordedRates ? turnoverHabit(bh) : 1)
      * (1 - (willPass ? .10 * (bh.impact?.playmaking ?? 0) : 0))
      * (1 + .13 * (primaryDefender.impact?.ballPressure ?? 0)),
    stealFrequencyMultiplier: mods.turnover.stealFrequency * mods.turnover.stealSuccess * (input.recordedRates ? .86 : 1),
    chargeFrequencyMultiplier: mods.turnover.chargeFrequency,
    perimeterDefenseImpactMultiplier: mods.turnover.perimeterDefenseImpact,
  };

  const extraSteal = rollCreateAnythingSteal(defense, primaryDefender, bh, willPass, rng);
  const tov = extraSteal
    ? { occurred: true, type: willPass ? 'PASSING_LANE_STEAL' : 'ON_BALL_STEAL', probability: extraSteal.probability, causedBySteal: true, stealerCredit: 'ON_BALL' } as const
    : resolveTurnover(bh.attributes, turnoverCtx, bh.flags, rng);
  if (tov.occurred) {
    if (narrate) events.push(`Turnover: ${tov.type}`);
    // Charges, offensive fouls and illegal screens are personal fouls as well as turnovers.
    const offensiveFoul = tov.type === 'OFFENSIVE_FOUL' || tov.type === 'CHARGE' || tov.type === 'ILLEGAL_SCREEN';
    addDelta(statDeltas, bh.playerId, { tov: 1, [`turnoverBreakdown.${tov.type}` as any]: 1, ...(offensiveFoul ? { pf: 1 } : {}) });
    if (tov.causedBySteal) {
      // Passing-lane steals go mostly to the defenders who read the lanes best.
      const thieves = input.recordedRates && defense.every(d => d.historical?.stealPct != null);
      const stealer = extraSteal?.player ?? (thieves ? defense[rng.weightedPick(defense.map(d => d.historical!.stealPct!))] : tov.stealerCredit === 'ON_BALL' ? primaryDefender
        : defense[rng.weightedPick(defense.map(d => 4 + Math.pow(Math.max(1, d.attributes.defense.passingLaneSteal + d.attributes.defense.stealIQ) / 20, 2)))]);
      addDelta(statDeltas, stealer.playerId, { stl: 1 });
      if (narrate) events.push(`${stealer.playerId} STEAL`);
    }
    return { ballHandlerId: bh.playerId, events, result: 'TURNOVER', statDeltas, pointsScored: 0, debug: { turnoverProbability: tov.probability, action } };
  }

  // Non-shooting fouls: reach-ins, holds and loose-ball fouls (about 6-7 a team game in the NBA). In the bonus the
  // ball handler shoots two; otherwise the offense simply keeps the ball and the possession goes on.
  const nsFoulProb = Math.max(0, (NON_SHOOTING_FOUL_BASE + (50 - primaryDefender.attributes.mental.discipline) * 0.0006) * input.foulFrequencyMultiplier);
  if (rng.chance(nsFoulProb)) {
    const fouler = rng.chance(0.65) ? primaryDefender : defense[rng.nextInt(defense.length)];
    addDelta(statDeltas, fouler.playerId, { pf: 1 });
    if (rng.chance(BONUS_SHARE)) {
      const freeThrowOutcomes: boolean[] = [];
      let ftMakes = 0;
      for (let i = 0; i < 2; i++) {
        const made = resolveFreeThrow(bh.attributes.offense.freeThrow, rng, mods.shot.freeThrowDifficulty, bh.flags, bh.historical?.freeThrows);
        freeThrowOutcomes.push(made);
        if (made) ftMakes++;
      }
      addDelta(statDeltas, bh.playerId, { fta: 2, ftm: ftMakes, points: ftMakes, possessionsUsed: 1, clutchPoints: input.isClutch ? ftMakes : 0 });
      if (narrate) events.push(`${fouler.playerId} foul on ${bh.playerId}, in the bonus (${ftMakes}/2 FT)`);
      return { ballHandlerId: bh.playerId, events, result: 'FOUL', statDeltas, pointsScored: ftMakes, debug: { playCall: action, foulProbability: nsFoulProb, freeThrowOutcomes } };
    }
    if (narrate) events.push(`${fouler.playerId} non-shooting foul on ${bh.playerId}`);
  }

  // Determine who actually shoots (could be a teammate if a pass went out).
  let shooter = bh;
  let assistCandidate: OnCourtPlayer | null = null;
  if (willPass) {
    const teammates = offense.filter((p) => p.playerId !== bh.playerId);
    const weights = teammates.map((p) => {
      const defenderIdx = input.matchups[offense.indexOf(p)];
      const defender = defense[defenderIdx];
      // Lower defender contest/closeout = more "open" = more likely to be the pass target.
      const openness = defender ? Math.max(5, 100 - (defender.attributes.defense.contest + defender.attributes.defense.closeout) / 2) : 40;
      // Go-to scorers want it back: the swing pass finds the team's star more often (NBA top scorers use ~30% of trips).
      const weight = 1 + p.role.spotUpShooter * 0.35 + p.role.catchAndShoot * 0.35 + p.role.cutter * 0.15 + openness * 0.5 + Math.max(0, p.ballDominance - 50) * 0.7;
      const form = input.performance?.get(p.playerId);
      const opportunity = p.historical ? (.7 * weight + .3 * 65) * (p.historical.shotRate / .38) ** 1.25 : weight;
      const roleVolume = shotOpportunity(p, form);
      const weighted = opportunity * roleVolume * (1 + 4 * scoringPower(p)) * (1 + (form?.usage ?? 0)) * (p.usageMultiplier ?? 1) * (p.roleUsageWeight ?? 1);
      return form?.historic ? weighted * (1 + 1.6 * form.historic.pursuit + (historicClutch ? historicClutchPriority(form) : 0)) : weighted;
    });
    shooter = calledReceiver ?? teammates[rng.weightedPick(weights)];
    assistCandidate = bh;
    // The ball swings before the shot: about a third of the time the last pass comes from a teammate, not the man who
    // brought it up, so assists spread around and the lead guard lands near the NBA's 10-12 a game rather than 15-20.
    const swingers = teammates.filter(p => p !== shooter);
    if (!calledReceiver && bh.historical) {
      const feeders = [bh, ...swingers];
      assistCandidate = feeders[rng.weightedPick(feeders.map(p => (.035 + (p.historical?.assistRate ?? .08)) ** 1.35
        * (p === bh ? 1.15 : 1) * (1 + .14 * (p.impact?.playmaking ?? 0))))];
    } else if (!calledReceiver && swingers.length && rng.chance(ASSIST_SWING * (1 - passingPower(bh)))) {
      assistCandidate = swingers[rng.weightedPick(swingers.map(p =>
        (1 + p.attributes.offense.passingIQ / 20 + p.role.secondaryBallHandler / 40) * (1 + .22 * (p.impact?.playmaking ?? 0))))];
    }
    if (narrate) events.push(`Pass to ${shooter.playerId}`);
  }
  const shooterDefender = defense[input.matchups[offense.indexOf(shooter)]] ?? primaryDefender;

  const rawShotWeights = shooter.shotTendencies;
  const shooterForm = input.performance?.get(shooter.playerId);
  const threeVolume = (shooterForm?.threeWeight ?? 1) * (shooter.threePointMultiplier ?? 1) * (input.historicEndgame?.threeWeight ?? 1);
  const requestedThrees = !!shooter.driving && ((shooter.threePointTarget ?? 0) > 0 || (shooter.threePointMultiplier ?? 1) > 1);
  const overridden = applyThreePointOverride(rawShotWeights, shooter.threePointTarget, threeVolume, requestedThrees);
  const adjustedShotWeights = call ? calledShotWeights(overridden, call) : overridden;
  const historical = shooter.historical;
  let emphasis: ShotEmphasis | undefined;
  if (!call && shooter.driving) {
    if (willPass || action === 'catchAndShoot') emphasis = 'catch';
    else if (action === 'drive' || action === 'transition') emphasis = 'drive';
    else if (action === 'postUp') emphasis = 'post';
  }
  const explicitTarget = shooter.driving ? (shooter.threePointTarget ?? 0) > 0 : shooter.threePointTarget != null;
  const recordedShare = historical?.threeShare != null && input.recordedRates ? historical.threeShare * .95 : historical?.threeShare;
  const share = call || explicitTarget || (requestedThrees && historical?.threeShare === 0) ? undefined : recordedShare;
  const shotType = chooseShotType(adjustedShotWeights, shooter.attributes.offense, rng, mods.shotTypeWeight, Math.min(1, superFactor(bodyOf(shooter.attributes))),
    share, threeVolume, emphasis);
  const isThree = THREE_POINT_TYPES.includes(shotType);
  const isRimShot = RIM_TYPES.includes(shotType) || shotType === 'postShot' || shotType === 'hook';
  let contestAdjustment = 0;
  if (shooter.impact) {
    let spacing = 0, screen = 0, rimHelp = 0;
    for (const teammate of offense) {
      if (teammate !== shooter && mods.shotTypeWeight.three > 0) spacing += teammate.impact?.spacing ?? 0;
      if (action === 'pnr' && teammate !== bh) screen = Math.max(screen, teammate.impact?.screening ?? 0);
    }
    if (isRimShot) for (const defender of defense) rimHelp = Math.max(rimHelp, defender.impact?.rimHelp ?? 0);
    const pressure = isRimShot ? 0 : (shooterDefender.impact?.perimeterPressure ?? 0);
    contestAdjustment = rimHelp + pressure - Math.min(14, spacing) * (isRimShot ? .8 : .45) - screen;
  }

  const contest = rollContestLevel(
    shooterDefender.attributes.defense.contest + contestAdjustment,
    shooterDefender.attributes.defense.closeout + contestAdjustment, rng,
    mods.shot.contestEffectiveness, mods.shot.closeoutEffectiveness, mods.shot.heavilyContestedShotFrequency,
  );

  // Block check happens before the make/miss roll. At the rim, the defense's best shot-blocker often rotates over
  // to challenge (weak-side help), which is why real blocks concentrate on centers.
  let helper = isRimShot ? defense.reduce((best, d) => blockSkill(d) > blockSkill(best) ? d : best, defense[0]) : shooterDefender;
  let helpPower = createAnythingBlockPower(helper.flags);
  for (const defender of defense) {
    const power = createAnythingBlockPower(defender.flags);
    if (power > helpPower) {
      helper = defender;
      helpPower = power;
    }
  }
  const helpChance = isRimShot ? HELP_BLOCK_SHARE + 0.55 * helpPower : 0.72 * helpPower;
  let blocker = helper !== shooterDefender && rng.chance(helpChance) ? helper : shooterDefender;
  // Role-v5: with recorded rates on the whole defense, blocks come at the rate those five block twos, from the players who block them.
  const swatters = input.recordedRates && defense.every(d => d.historical?.blockPct != null);
  if (swatters) blocker = defense[rng.weightedPick(defense.map(d => d.historical!.blockPct! + .05))];
  const blockProb = swatters
    ? Math.min(.45, defense.reduce((n, d) => n + d.historical!.blockPct!, 0) / 100 * (isThree ? .08 : isRimShot ? 1.08 : .54) * mods.blockFrequency * mods.blockSuccess)
      * (1 - 0.96 * createAnythingShotPower(shooter.flags, shotType))
    : computeBlockProbability(
    blocker.attributes, shotType, shooter.attributes.offense.finishing, blocker.flags,
    mods.blockFrequency * mods.blockSuccess, mods.rimProtection,
  ) * (1 - 0.96 * createAnythingShotPower(shooter.flags, shotType));
  addDelta(statDeltas, blocker.playerId, { blkAtt: 1 });
  if (rng.chance(blockProb)) {
    if (narrate) events.push(`${blocker.playerId} BLOCK`);
    addDelta(statDeltas, blocker.playerId, { blk: 1 });
    addDelta(statDeltas, shooter.playerId, {
      fga: 1,
      tpa: isThree ? 1 : 0,
      rimAttempts: isThree ? 0 : 1,
      possessionsUsed: 1,
      ba: 1,
    });
    const { winnerId: reboundWinner, credited } = resolveReboundStep(offense, defense, isThree, rng, statDeltas, mods, input.recordedRates);
    const offensiveRebound = offense.some(p => p.playerId === reboundWinner);
    if (narrate) events.push(credited ? `Rebound: ${reboundWinner}` : 'Out of bounds: team rebound');
    if (narrate && offensiveRebound) events.push(`Offensive rebound: ${credited ? reboundWinner : 'the offense'} keeps it alive`);
    return { ballHandlerId: bh.playerId, events, result: 'MISS', statDeltas, pointsScored: 0, debug: { playCall: action, blockProbability: blockProb, shotType, offensiveRebound } };
  }

  // Shooting foul check: a foul here sends the shooter to the line without the shot counting
  // as a field goal attempt, matching real basketball scoring rules.
  const foulDrawing = historical?.shootingFoulMultiplier ?? 1;
  const foulProb = foulDrawProbability(shotType, contest, shooterDefender.attributes.mental.discipline, input.foulFrequencyMultiplier, mods.freeThrowFrequency) * foulDrawing;
  if (rng.chance(foulProb)) {
    addDelta(statDeltas, shooterDefender.playerId, { pf: 1 });
    const ftAttempts = isThree ? 3 : 2;
    let ftMakes = 0;
    const freeThrowOutcomes: boolean[] = [];
    for (let i = 0; i < ftAttempts; i++) {
      const made = resolveFreeThrow(shooter.attributes.offense.freeThrow, rng, mods.shot.freeThrowDifficulty, shooter.flags, historical?.freeThrows);
      freeThrowOutcomes.push(made);
      if (made) ftMakes++;
    }
    addDelta(statDeltas, shooter.playerId, { fta: ftAttempts, ftm: ftMakes, points: ftMakes, possessionsUsed: 1, clutchPoints: input.isClutch ? ftMakes : 0 });
    if (narrate) events.push(`${shooterDefender.playerId} shooting foul on ${shooter.playerId} (${ftMakes}/${ftAttempts} FT)`);
    return { ballHandlerId: bh.playerId, events, result: 'FOUL', statDeltas, pointsScored: ftMakes, debug: { playCall: action, foulProbability: foulProb, shotType, contest, freeThrowOutcomes } };
  }

  // Four-point line (a league office rule): some of the deepest threes are from behind it, harder and worth four.
  // The roll only happens under the rule, so games without it replay exactly as before.
  const deep = mods.fourPointLine && DEEP_TYPES.includes(shotType) && rng.chance(FOUR_POINT_SHARE);
  const fatigueMult = fatiguePenaltyMultiplier(shooter.fatigue, shooter.flags);
  // Fatigue scales the offensive block only (defense/mental untouched for shot math). A fresh player shoots with
  // his ratings as they are; otherwise only the offense numbers are copied (this used to deep-copy every rating).
  let effectiveAttrsForShot: Attributes = shooter.attributes;
  if (fatigueMult !== 1) {
    const offense = {} as Attributes['offense'];
    const source = shooter.attributes.offense as unknown as Record<string, unknown>;
    for (const k in source) (offense as unknown as Record<string, unknown>)[k] = typeof source[k] === 'number' ? (source[k] as number) * fatigueMult : source[k];
    effectiveAttrsForShot = { ...shooter.attributes, offense };
  }

  const creation = assistCandidate ? passingPower(assistCandidate) : 0;
  const shotResult = resolveShot(
    effectiveAttrsForShot,
    {
      type: shotType, contest, fatigueLevel: shooter.fatigue.level, isClutch: input.isClutch, isPlayoffs: input.isPlayoffs,
      shootingVariance: input.shootingVariance, action, wasAssisted: assistCandidate != null,
      defenderDefensiveIQ: shooterDefender.attributes.defense.defensiveIQ,
      // His own shots are better picks; everyone gets better looks with him on the floor.
      superBoost: iqs[offense.indexOf(shooter)] * 0.05 + floorGeneral * 0.04,
      hotHandBonus: shooterForm?.historic?.accuracy,
      historicalAccuracy: isThree ? historical?.threeAccuracy : historical?.twoAccuracy,
      historicalNeutral: isThree ? historical?.neutralThree : historical?.neutralTwo,
      // Live contests, fatigue and blocks suppress makes more than the archive's neutral shot mix.
      historicalCalibration: historical?.freeThrows ? (isThree ? .010 : .017) : undefined,
      teamShotQuality: input.teamShotQuality,
      passQuality: (assistCandidate?.impact?.playmaking ?? 0) * (contest === 'open' ? .004 : .009),
      createdLook: 0.5 * creation,
      ruleMods: deep ? { ...mods.shot, threePointDifficulty: mods.shot.threePointDifficulty + FOUR_POINT_DIFFICULTY } : mods.shot,
    },
    shooter.flags,
    rng,
  );

  addDelta(statDeltas, shooter.playerId, {
    fga: 1,
    tpa: isThree ? 1 : 0,
    possessionsUsed: 1,
  });

  if (shotResult.made) {
    let points = deep ? 4 : isThree ? 3 : 2;
    const freeThrowOutcomes: boolean[] = [];
    if (narrate) events.push(`${shooter.playerId} ${shotType} MAKE (+${points})`);
    addDelta(statDeltas, shooter.playerId, { points, fgm: 1, tpm: isThree ? 1 : 0, clutchPoints: input.isClutch ? points : 0 });

    // And-1: made shot despite contact draws the foul for a bonus free throw.
    if (rng.chance(andOneProbability(shotType, contest) * (.5 + .5 * foulDrawing))) {
      addDelta(statDeltas, shooterDefender.playerId, { pf: 1 });
      const bonusMade = resolveFreeThrow(shooter.attributes.offense.freeThrow, rng, mods.shot.freeThrowDifficulty, shooter.flags, historical?.freeThrows);
      freeThrowOutcomes.push(bonusMade);
      addDelta(statDeltas, shooter.playerId, { fta: 1, ftm: bonusMade ? 1 : 0, points: bonusMade ? 1 : 0 });
      if (bonusMade) points += 1;
      if (narrate) events.push(`${shooter.playerId} AND-1 (${bonusMade ? 'made' : 'missed'} FT)`);
    }

    if (assistCandidate) {
      // Not every pass before a make is an assist (the shooter often beats his man first).
      const base = Math.min(0.9, (0.6 + assistCandidate.attributes.offense.passingIQ * 0.0042 + assistCandidate.role.primaryBallHandler * 0.0008) * mods.assistFrequency + iqs[offense.indexOf(assistCandidate)] * 0.12);
      const assistChance = Math.min(1, base + (1 - base) * creation + .045 * (assistCandidate.impact?.playmaking ?? 0));
      if (assistCandidate.flags.automaticAssist || rng.chance(assistChance)) {
        addDelta(statDeltas, assistCandidate.playerId, { ast: 1 });
        if (narrate) events.push(`${assistCandidate.playerId} AST`);
      }
    }
    return { ballHandlerId: bh.playerId, events, result: 'MAKE', statDeltas, pointsScored: points, debug: { playCall: action, makeProbability: shotResult.probability, shotType, contest, freeThrowOutcomes, ...(deep ? { deep } : {}) } };
  }

  if (narrate) events.push(`${shooter.playerId} ${shotType} MISS`);
  const { winnerId: reboundWinner, credited } = resolveReboundStep(offense, defense, isThree, rng, statDeltas, mods, input.recordedRates);
  const offensiveRebound = offense.some(p => p.playerId === reboundWinner);
  if (narrate) events.push(credited ? `Rebound: ${reboundWinner}` : 'Out of bounds: team rebound');
  if (narrate && offensiveRebound) events.push(`Offensive rebound: ${credited ? reboundWinner : 'the offense'} keeps it alive`);
  return { ballHandlerId: bh.playerId, events, result: 'MISS', statDeltas, pointsScored: 0, debug: { playCall: action, makeProbability: shotResult.probability, shotType, contest, offensiveRebound, ...(deep ? { deep } : {}) } };
}

/** Under the four-point line: the share of pull-up, step-back and above-the-break threes taken from behind it, and how much harder they are. */
const DEEP_TYPES = ['pullUp3', 'stepback', 'aboveBreak3'];
export const FOUR_POINT_SHARE = 0.3, FOUR_POINT_DIFFICULTY = 0.16;

/** Chance per possession of a non-shooting defensive foul (average discipline), and how often one comes in the bonus. */
export const NON_SHOOTING_FOUL_BASE = 0.088;
export const BONUS_SHARE = 0.28;

/** How often a rim attempt is challenged by the best shot-blocker on the floor instead of the shooter's own man. */
export const HELP_BLOCK_SHARE = 0.38;
function blockSkill(p: OnCourtPlayer): number {
  const d = p.attributes.defense;
  return (d.block * 0.35 + d.rimProtection * 0.2 + d.blockIQ * 0.15 + d.blockTiming * 0.15 + p.attributes.physical.vertical * 0.15) * blockLength(p.attributes.physical.heightInches);
}

/** Share of missed shots that end as uncredited team rebounds: out of bounds, tipped loose (NBA: roughly one in ten).
 * Tuned with the rebound weights so team rebounding lands near 42-43 a game with ~10 offensive. */
export const TEAM_REBOUND_SHARE = 0.09;

function resolveReboundStep(
  offense: OnCourtPlayer[],
  defense: OnCourtPlayer[],
  wasThree: boolean,
  rng: RNG,
  statDeltas: Record<PlayerId, Partial<PlayerStatLine>>,
  mods: RuleMods,
  byRate = false,
): { winnerId: PlayerId; credited: boolean } {
  const candidates: RebounderCandidate[] = [
    ...offense.map((p) => ({ playerId: p.playerId, attributes: p.attributes, flags: p.flags, isOffense: true, historicalRate: p.historical?.offensiveReboundRate, glass: p.impact?.glass })),
    ...defense.map((p) => ({ playerId: p.playerId, attributes: p.attributes, flags: p.flags, isOffense: false, historicalRate: p.historical?.defensiveReboundRate, glass: p.impact?.glass })),
  ];
  const winnerId = resolveRebound(candidates, wasThree, rng, mods.reboundOffense, mods.reboundDefense, byRate);
  const winnerIsOffense = offense.some((p) => p.playerId === winnerId);
  // Some misses go out of bounds or are tipped around: official stats credit those to the team, not a player.
  const credited = !rng.chance(TEAM_REBOUND_SHARE);
  if (credited) addDelta(statDeltas, winnerId, winnerIsOffense ? { oreb: 1 } : { dreb: 1 });
  return { winnerId, credited };
}
