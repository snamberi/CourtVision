import { benchOf, commandsFor, readEdge, readsFor, rivalRead, type RivalMove } from './rivalCoach';
import { playbackFromPossession } from '../gamePlayback';
import { recordsTendencies } from '../../history/datasetInfo';
import { setScoringOption, withScoringOptions } from '../scoringOptions';
import { topPlaysFor } from '../highlights';
import type { GameSettings, PlayerId, PlayerSeason, Badge } from '../types';
import type { CoachTendencies } from '../league';
import { defaultCoachTendencies } from '../league';
import type { LeagueRulesSettings } from '../leagueRules';
import { computeRuleMods } from './ruleMods';
import { applyEraRules } from '../eraRules';
import { RNG } from './rng';
import { godModeBurst, godModeLabel, isCareerGod, isCareerGrowth } from './godMode';
import { resolveEffectivePlayer, onCourtRatingCap } from './effective';
import { balanceCourtSkills, competitiveRatingGain } from './ratingBalance';
import { historicalImpactFor, impactSkills, usesCurrentBalance, usesMatchupBalance, usesPlayerImpact, continuingRole, usesRecordedRates } from './playerImpact';
import { historicalRotationMargin, teamMatchup, type HistoricalTeamStyle } from './teamMatchup';
import { withSoloOpponent } from './soloDifficulty';
import { simulatePossession, type OnCourtPlayer, type PlayCall, type LastShotType, type PossessionResult } from './possession';
import { shotFeet } from '../shotDistance';
import { computeMatchups } from './matchups';
import { LiveRotation } from './liveRotation';
import { superFactor, athleticismOf, starLift, STAR_DEFENSE_SHARE, pureScorerShare } from './superstar';
import { gameOverall } from './overall';
import { applyCoachingPlan } from './coachingPlan';
import { freshFatigue, nextFatigueLevel, type FatigueState } from './fatigue';
import { bodyFor, rollInjury } from './injuries';
import { emptyStatLine, type GameResult, type PlayerStatLine, type PossessionLogEntry, type TeamBoxScore } from '../boxscore';
import { coachPerformanceModifiers, type CoachIdentity } from '../coaching';
import type { ShotType } from './shot';
import { createMilestonePerformance, historicEndgame, recordMilestoneShot, updateHistoricForm } from './milestonePerformance';

export interface TeamInput {
  teamId: string;
  historicalStyle?: HistoricalTeamStyle;
  rotationOrder?: string[];
  doubleTargetId?: string;
  /** 1st/2nd/3rd scoring options (scoringOptions.ts). */
  scoringOptions?: import('../scoringOptions').ScoringOptions;
  seasons: PlayerSeason[];
  coach?: CoachTendencies;
  chemistry?: number;
  coachIdentity?: CoachIdentity; // the named head coach — their traits/relationships modify in-game outcomes
  /** Extra decision-making/help-defense points per player for this game: a loud home arena, a strong duo (see chemistryWeb.ts). */
  boost?: Record<PlayerId, number>;
}

export interface SimulateGameOptions {
  /** Headless output. Development retains the events used by training and season feats. */
  capture?: 'development' | 'simulation' | 'box';
  recordTargets50?: import('../replayStories50').RecordTarget50[];
  moraleImpact?: number;
  home: TeamInput;
  away: TeamInput;
  /** Team controlled or represented by the solo player. Neutral games omit this. */
  soloTeamId?: string | null;
  settings: GameSettings;
  customBadges?: Badge[];
  isPlayoffs?: boolean;
  rules?: LeagueRulesSettings; // League Rules panel - see engine/ruleMods.ts for exactly which fields this actually changes
  /** Watch-and-coach decisions. Each applies from `atPossession` onward, so every earlier possession
   * (same seed, same inputs) replays bit-for-bit identically and the live replay never jumps. */
  liveCoaching?: LiveCoachingCommand[];
  /** The team whose coach reads the game and adjusts to what is hurting it (rivalCoach.ts). */
  rivalCoach?: string;
}

export type LivePace = 'slow' | 'normal' | 'fast';
export type LiveDefense = NonNullable<CoachTendencies['defensiveScheme']>;
export type LiveCoachingCommand =
  | { kind: 'timeout'; atPossession: number; teamId: string }
  | { kind: 'lineup'; atPossession: number; teamId: string; lineup: PlayerId[] }
  | { kind: 'pace'; atPossession: number; teamId: string; pace: LivePace }
  | { kind: 'defense'; atPossession: number; teamId: string; defense: LiveDefense }
  /** A play call for this team's offense until changed ('motion' = back to the normal offense). */
  | { kind: 'play'; atPossession: number; teamId: string; play: 'motion' | 'pnr' | 'iso' | 'post' | 'threes'; focusId?: PlayerId }
  /** Double-team a player whenever he has the ball: 'hot' = the opponent's top scorer on the floor tonight. */
  | { kind: 'double'; atPossession: number; teamId: string; target: 'none' | 'hot' | PlayerId }
  /** Draw up the next shot: who takes it and what kind (applies to this team's next trip only). */
  | { kind: 'lastShot'; atPossession: number; teamId: string; shooterId: PlayerId; shot: LastShotType }
  /** The halftime speech: each player's reaction, worked out when it was given (see halftime.ts), holds for the rest of the game. */
  | { kind: 'speech'; atPossession: number; teamId: string; speech: string; boost: Record<PlayerId, number>; margin?: number };
export const TIMEOUTS_PER_GAME = 7;
/** A run this long (unanswered points) gives the scoring team momentum; the other bench calls timeout at RUN_TIMEOUT. */
export const MOMENTUM_RUN = 8, RUN_TIMEOUT = 10;
/** Past this lead the game starts pulling back together (see the lead edge in the possession loop). */
export const BLOWOUT_START = 10;
/**
 * Role-v5: the same pull from a smaller lead. NBA teams that trail score a little better and leaders ease off, which is
 * why real games end about 12 points apart and not 15.
 */
export const scoreEffect = (lead: number) => -Math.sign(lead) * Math.min(.13, Math.max(0, Math.abs(lead) - 3) * .0068);
const PACE_DURATION: Record<LivePace, number> = { slow: 1.22, normal: 1, fast: 0.8 };

/** The possession's debug record, plus the shot's distance in feet when a field goal was tried. */
function shotDebug(result: PossessionResult, rng: RNG, line: number, buzzer: boolean, evidenceOnly = false): Record<string, unknown> | undefined {
  const type = result.debug.shotType;
  if (typeof type !== 'string' || !Object.values(result.statDeltas).some(d => (d.fga ?? 0) > 0)) return evidenceOnly ? undefined : result.debug;
  const feet = shotFeet(type, rng, { line, deep: result.debug.deep === true, buzzer });
  return evidenceOnly ? { shotFeet: feet } : { ...result.debug, shotFeet: feet };
}

export function possessionsPerQuarter(quarterLengthMinutes: number, pacePreset: GameSettings['pacePreset'], paceModifier: number, rulesPaceMultiplier = 1): number {
  // secPerPossession is the average seconds between one TEAM's own consecutive possessions
  // (i.e. the standard basketball "pace" cycle: my possession -> opponent's possession -> my next one).
  // Real NBA pace is ~96-102 team-possessions per 48 minutes, i.e. roughly 28-30 seconds per cycle.
  const paceSecondsPerPossession: Record<GameSettings['pacePreset'], number> = {
    realistic: 28,
    balanced: 27,
    arcade: 21,
    chaos: 16,
    simulation: 29,
    custom: 26,
  };
  const paceFactor = (1 - ((paceModifier - 50) / 50) * 0.15) / rulesPaceMultiplier;
  const secPerPoss = paceSecondsPerPossession[pacePreset] * paceFactor;
  // possessionsThisQuarter below counts each TEAM's own possessions in the quarter; the game loop
  // alternates offense so the quarter contains possessionsThisQuarter * 2 total possession events.
  return Math.max(4, Math.round((quarterLengthMinutes * 60) / secPerPoss));
}

type StaticOnCourt = Omit<OnCourtPlayer, 'fatigue'>;
export function buildStaticOnCourt(season: PlayerSeason, customBadges: Badge[], sandboxMode: boolean, chemistryModifier: number,
  balance?: GameSettings['ratingBalance']): StaticOnCourt {
  const eff = resolveEffectivePlayer(season, customBadges, sandboxMode);
  const usesImpact = usesPlayerImpact(season, balance, sandboxMode);
  const ratingGain = usesImpact ? 0 : competitiveRatingGain(season, sandboxMode, balance);
  if (ratingGain) balanceCourtSkills(eff.attributes, ratingGain);
  const cap = eff.sandboxMode ? Math.max(200, onCourtRatingCap(season)) : onCourtRatingCap(season);
  const clamp = (v: number) => Math.max(0, Math.min(cap, v));
  // Team chemistry nudges communication/decision-making attributes without overpowering raw ability.
  if (chemistryModifier !== 0) {
    eff.attributes.offense.passingIQ = clamp(eff.attributes.offense.passingIQ + chemistryModifier);
    eff.attributes.offense.decisionMaking = clamp(eff.attributes.offense.decisionMaking + chemistryModifier);
    eff.attributes.defense.helpDefense = clamp(eff.attributes.defense.helpDefense + chemistryModifier);
    eff.attributes.defense.defensiveAwareness = clamp(eff.attributes.defense.defensiveAwareness + chemistryModifier);
  }
  const shotTendencies: Record<ShotType, number> = {
    rim: season.tendencies.shot.rim,
    close: season.tendencies.shot.close,
    layup: season.tendencies.shot.layup,
    dunk: season.tendencies.shot.dunk,
    midrange: season.tendencies.shot.midrange,
    longMidrange: season.tendencies.shot.longMidrange,
    stepback: season.tendencies.shot.stepback,
    fadeaway: season.tendencies.shot.fadeaway,
    postShot: season.tendencies.shot.postShot,
    hook: season.tendencies.shot.hook,
    corner3: season.tendencies.shot.corner3,
    aboveBreak3: season.tendencies.shot.aboveBreak3,
    pullUp3: season.tendencies.shot.pullUp3,
    catchAndShoot3: season.tendencies.shot.catchAndShoot3,
  };
  return {
    playerId: season.playerId,
    attributes: eff.attributes,
    positions: season.positions,
    flags: eff.flags,
    ballHandlerPriority: season.ballHandlerPriority,
    role: season.tendencies.role,
    shotTendencies,
    ...(recordsTendencies(season.real?.attributeModel) ? { driving: season.tendencies.driving } : {}),
    ...(usesImpact ? { impact: impactSkills(eff.attributes, season, shotTendencies, balance), historical: historicalImpactFor(season)?.role ?? (usesRecordedRates(balance) ? continuingRole(season) : undefined) } : {}),
    ballDominance: season.tendencies.ballDominance,
    ...(season.careerDefense ? { careerDefense: season.careerDefense } : {}),
    ...(ratingGain ? { roleUsageWeight: 1 + ratingGain * .04 } : {}),
    passing: season.tendencies.passing,
    threePointTarget: season.tendencies.threePointTargets?.target,
    // Pure Scorer reads his raw Finishing (the court view above halves ratings past 99).
    ...(season.careerPlayer || season.highRatings ? (pureScorerShare(season.attributes) ? { pureScorer: pureScorerShare(season.attributes) } : {}) : {}),
  };
}

function teamWithMinuteOverride(team: TeamInput, settings: GameSettings): TeamInput {
  const override = settings.playerGameOverride;
  if (!override?.regulationMinutes || !team.seasons.some(p => p.playerId === override.playerId)) return team;
  const [low, high] = override.regulationMinutes;
  const minutes = low + new RNG((settings.seed ?? 1) ^ 0x7d84295f).nextInt(high - low + 1);
  const coach = team.coach;
  const policy = coach?.rotationPolicy;
  const starters = policy?.starters.filter(id => id !== override.playerId) ?? [];
  if (override.rotationRole === 'starter') starters.unshift(override.playerId);
  return {
    ...team,
    ...(coach && policy && override.rotationRole ? { coach: { ...coach, rotationPolicy: { ...policy, starters: starters.slice(0, 5) } } } : {}),
    seasons: team.seasons.map(p => p.playerId === override.playerId ? {
      ...p, rotationRole: override.rotationRole ?? p.rotationRole,
      minutes: { mode: 'EXACT', target: Math.min(minutes, settings.era.numberOfQuarters * settings.era.quarterLengthMinutes) },
    } : p),
  };
}

/** Pick the usual historical rotation when the team is still on its automatic depth chart. */
export function teamWithHistoricalRotation(team: TeamInput, settings: GameSettings): TeamInput {
  if (!usesCurrentBalance(settings.ratingBalance) || team.rotationOrder?.length
    || team.coach?.rotationPolicy?.starters.length || team.seasons.some(p => p.minutes.mode !== 'AI' || p.rotationRole)) return team;
  const recorded = team.seasons.map(player => ({ player, profile: historicalImpactFor(player) }));
  if (recorded.filter(entry => entry.profile).length < Math.max(7, team.seasons.length - 3)
    || recorded.some(entry => !entry.player.real)) return team;
  const minutes = (entry: typeof recorded[number]) => entry.profile?.minutes ?? entry.player.minutes.target * 8;
  recorded.sort((a, b) => (b.profile?.starts ?? 0) - (a.profile?.starts ?? 0) || minutes(b) - minutes(a));
  const starters = recorded.slice(0, 5);
  const reserves = recorded.slice(5).sort((a, b) => minutes(b) - minutes(a));
  const rotation = [...starters, ...reserves];
  const games = settings.gamesPerSeason ?? 82;
  return { ...team, rotationOrder: rotation.map(({ player }) => player.playerId), seasons: rotation.map(({ player, profile }, index) => {
    const target = profile ? Math.min(42, profile.minutes / profile.games) * (index < 5 ? 1 : .65 + .35 * Math.min(1, profile.games / games)) : player.minutes.target;
    return { ...player, rotationRole: index < 5 ? 'starter' : 'bench',
      minutes: index < 9 ? { mode: 'TARGET', target } : { mode: 'AI', target: 0 } };
  }) };
}

export function simulateGame(opts: SimulateGameOptions): GameResult {
  const { settings } = opts;
  const override = settings.playerGameOverride;
  const homeRotationInput = teamWithHistoricalRotation(opts.home, settings);
  const awayRotationInput = teamWithHistoricalRotation(opts.away, settings);
  const home = override ? teamWithMinuteOverride(homeRotationInput, settings) : homeRotationInput;
  const away = override ? teamWithMinuteOverride(awayRotationInput, settings) : awayRotationInput;
  const recordLog = opts.capture !== 'box';
  const detailed = opts.capture === undefined;
  const evidenceOnly = opts.capture === 'simulation';
  const emptyEvents: string[] = [];
  const streaksEnabled = settings.milestonePerformance !== 'classic';
  const historic = settings.milestonePerformance === 'historic-v2';
  const customBadges = opts.customBadges ?? [];
  const rng = new RNG(settings.seed);
  const ruleMods = applyEraRules(computeRuleMods(opts.rules), settings);
  const matchup = withSoloOpponent(teamMatchup(home, away, settings, historicalRotationMargin(home, away, settings)), opts);
  const recordedRates = usesRecordedRates(settings.ratingBalance);
  const trackShotVolume = usesMatchupBalance(settings.ratingBalance)
    && [...home.seasons, ...away.seasons].some(player => historicalImpactFor(player)?.role || (recordedRates && player.real));
  const homeCoach = home.coach ?? defaultCoachTendencies();
  const awayCoach = away.coach ?? defaultCoachTendencies();
  const paceModifier = (homeCoach.paceTendency + awayCoach.paceTendency) / 2;
  const homeChemMod = settings.teamChemistryEnabled ? (((home.chemistry ?? 70) - 50) / 50) * 6 : 0;
  const awayChemMod = settings.teamChemistryEnabled ? (((away.chemistry ?? 70) - 50) / 50) * 6 : 0;
  // Franchise stars (superstar.ts): each player's lift, fixed for the game (0 for everyone below a superstar).
  const lifts = new Map<PlayerId, number>();
  for (const season of [...home.seasons, ...away.seasons]) {
    if (usesPlayerImpact(season, settings.ratingBalance, settings.sandboxMode)) continue;
    const lift = starLift(gameOverall(season, settings.ratingBalance));
    if (lift > 0) lifts.set(season.playerId, lift);
  }
  const liftOf = (ids: PlayerId[]) => { let m = 0; for (const id of ids) m = Math.max(m, lifts.get(id) ?? 0); return m; };

  const numQuarters = settings.era.numberOfQuarters;
  const qLen = settings.era.quarterLengthMinutes;
  const rotationRng = new RNG((settings.seed ?? 1) + 80321);
  // Shot distances for the by-distance splits come from their own stream: they never change how the game plays out.
  const shotRng = new RNG((settings.seed ?? 1) + 50707);
  const totalSeconds = Math.round(numQuarters * qLen * 60);
  // Growth players take part in the closing sequence, which gives them an exact line for the season.
  const rotatingHome = home.seasons.some(isCareerGrowth) ? home.seasons.filter(p => !isCareerGrowth(p)) : home.seasons;
  const rotatingAway = away.seasons.some(isCareerGrowth) ? away.seasons.filter(p => !isCareerGrowth(p)) : away.seasons;
  const homeRotation = new LiveRotation(rotatingHome, totalSeconds, homeCoach, opts.rules, rotationRng, home.rotationOrder, opts.isPlayoffs, rotatingAway, streaksEnabled, settings.ratingBalance);
  const awayRotation = new LiveRotation(rotatingAway, totalSeconds, awayCoach, opts.rules, rotationRng, away.rotationOrder, opts.isPlayoffs, rotatingHome, streaksEnabled, settings.ratingBalance);
  const impact = opts.rules?.coachingImpact ?? 100;
  let hMods = applyCoachingPlan(ruleMods, homeCoach, awayCoach, home.coachIdentity, away.coachIdentity, home.seasons, away.seasons, impact, opts.moraleImpact);
  let aMods = applyCoachingPlan(ruleMods, awayCoach, homeCoach, away.coachIdentity, home.coachIdentity, away.seasons, home.seasons, impact, opts.moraleImpact);
  // Live coaching overrides (none unless a person is coaching this game while watching it).
  const commands = [...(opts.liveCoaching ?? [])].sort((a, b) => a.atPossession - b.atPossession);
  const applied = new Set<LiveCoachingCommand>();
  // The coach on the other bench (none unless you play this one).
  const rivalIsHome = opts.rivalCoach === home.teamId, rival = rivalIsHome ? home : opts.rivalCoach === away.teamId ? away : undefined;
  const rivalSkill = rival?.coachIdentity?.profile?.attributes.adjustments ?? 50, reads = rival ? readsFor(rivalSkill) : [], rivalMoves: RivalMove[] = [];
  let edge: { closeout: number; rim: number } | null = null;
  let bench = benchOf((rivalIsHome ? homeCoach : awayCoach).defensiveScheme, rival?.doubleTargetId), sinceRead: { yours: number; star: number } | null = null;
  const livePace: Record<string, LivePace> = {};
  let homeDefenseCoach = homeCoach, awayDefenseCoach = awayCoach;
  const livePlay: Record<string, PlayCall | undefined> = {};
  const liveDouble: Record<string, 'none' | 'hot' | PlayerId | undefined> = { [home.teamId]: home.doubleTargetId, [away.teamId]: away.doubleTargetId };
  const lastShot: Record<string, PlayCall | undefined> = {};
  const timeoutsUsed: Record<string, number> = { [home.teamId]: 0, [away.teamId]: 0 };
  // A team a person is coaching gets no automatic timeouts from its first decision on (its earlier ones replay as they were).
  const humanFrom: Record<string, number> = {};
  for (const c of commands) humanFrom[c.teamId] = Math.min(humanFrom[c.teamId] ?? Infinity, c.atPossession);
  // Momentum: unanswered points by one team.
  let run: { teamId: string | null; points: number } = { teamId: null, points: 0 };
  const playerCache = new Map<PlayerId, OnCourtPlayer>();
  const speechBoost: Record<string, Record<PlayerId, number>> = {};
  const hPerformance = coachPerformanceModifiers(home.coachIdentity, home.seasons);
  const aPerformance = coachPerformanceModifiers(away.coachIdentity, away.seasons);
  const coachingScale = (value: number) => 1 + (value - 1) * impact / 100;

  const fatigue: Record<PlayerId, FatigueState> = {};
  for (const s of [...home.seasons, ...away.seasons]) {
    const ignoresFatigue = override?.playerId === s.playerId && override.ignoreFatigue;
    fatigue[s.playerId] = settings.fatigueEnabled && !ignoresFatigue ? { level: Math.min(.35, (s.training?.workload ?? 0) / 280) } : freshFatigue();
  }

  const homeBox: TeamBoxScore = { teamId: home.teamId, points: 0, players: {} };
  const awayBox: TeamBoxScore = { teamId: away.teamId, points: 0, players: {} };
  for (const s of home.seasons) homeBox.players[s.playerId] = emptyStatLine(s.playerId);
  for (const s of away.seasons) awayBox.players[s.playerId] = emptyStatLine(s.playerId);

  // Fixed for the whole game, so worked out once rather than on every possession for every player.
  const allSeasons = [...home.seasons, ...away.seasons];
  const allowsThrees = settings.era.threePointLineDistance > 0;
  const performance = streaksEnabled ? createMilestonePerformance(allSeasons, settings.seed ?? 1, allowsThrees, historic, settings.ratingBalance) : undefined;
  const historicRotation = historic ? performance : undefined;
  const gods = allSeasons.filter(isCareerGod);
  const godRng = gods.length ? new RNG((settings.seed ?? 1) + 90137) : undefined;
  const playerLoads = allSeasons.map((s) => {
    const isHome = !!homeBox.players[s.playerId];
    const coach = isHome ? homeCoach : awayCoach;
    const fatigueMultiplier = 0.5 * coachingScale((isHome ? hPerformance : aPerformance).fatigue) * coachingScale(coach.offensiveSystem === 'pace-space' ? 1.08 : coach.offensiveSystem === 'isolation' && s.ballHandlerPriority > 65 ? 1.1 : 1);
    const athleticism = superFactor(athleticismOf(s.attributes));
    return { s, fatigueMultiplier, athleticism };
  });
  const possessionLog: PossessionLogEntry[] = [];
  let loggedPossessions = 0;
  const onCourtById = new Map<PlayerId, OnCourtPlayer>();
  // Scoring options (1st/2nd/3rd, set on the Roster page) steer who gets the ball and the shots; teams without any play as before.
  const homeBySeasonId = new Map(withScoringOptions(home.seasons, home.scoringOptions).map((s) => [s.playerId, s]));
  const awayBySeasonId = new Map(withScoringOptions(away.seasons, away.scoringOptions).map((s) => [s.playerId, s]));
  const onCourt = (ids: string[], isHome: boolean) => {
    const roster = isHome ? homeBySeasonId : awayBySeasonId;
    const side = isHome ? home : away;
    const chemistry = isHome ? homeChemMod : awayChemMod;
    const lineup: OnCourtPlayer[] = [];
    for (const id of ids) {
      const season = roster.get(id);
      if (!season) continue;
      let player = playerCache.get(id);
      if (!player) {
        const boost = chemistry + (side.boost?.[id] ?? 0) + (speechBoost[side.teamId]?.[id] ?? 0);
        player = { ...buildStaticOnCourt(season, customBadges, settings.sandboxMode, boost, settings.ratingBalance), fatigue: fatigue[id] };
        if (override?.playerId === id) {
          player.usageMultiplier = override.usageMultiplier;
          player.threePointMultiplier = override.threePointMultiplier;
          if (override.ignoreFatigue) player.flags.infiniteStamina = true;
        }
        playerCache.set(id, player);
      }
      lineup.push(player);
    }
    return lineup;
  };
  let homeIds: string[] | undefined, awayIds: string[] | undefined;
  let homePlayers: OnCourtPlayer[] = [], awayPlayers: OnCourtPlayer[] = [];
  let homeMatchups: number[] | undefined, awayMatchups: number[] | undefined;
  const injuredPlayers = new Set<PlayerId>();
  const injuries: GameResult['injuries'] = [];

  const applyDeltaRouted = (deltas: Record<PlayerId, Partial<PlayerStatLine>>) => {
    for (const pid in deltas) {
      const patch = deltas[pid];
      const box = homeBox.players[pid] ? homeBox : awayBox.players[pid] ? awayBox : null;
      if (!box) continue;
      const line = box.players[pid];
      for (const k in patch) {
        if (k === 'turnoverBreakdown') continue;
        const v = (patch as any)[k];
        if (typeof v === 'number') (line as any)[k] = ((line as any)[k] ?? 0) + v;
      }
      if (patch.points) box.points += patch.points;
    }
  };

  let elapsed = 0;
  const targetScore50 = !godRng && Number.isFinite(opts.rules?.targetScore50) && opts.rules!.targetScore50! > 0 ? Math.max(10, Math.min(500, Math.round(opts.rules!.targetScore50!))) : undefined;
  // Overtime uses the same clock and substitution system; the safety cap handles degenerate sandbox rosters.
  periods50: for (let q = 0; q < numQuarters || (targetScore50 ? Math.max(homeBox.points, awayBox.points) < targetScore50 && q < numQuarters + 48 : homeBox.points === awayBox.points && q < numQuarters + 6); q++) {
    const periodMinutes = q < numQuarters ? qLen : Math.max(1, settings.era.overtimeLengthMinutes);
    const periodSeconds = Math.round(periodMinutes * 60);
    const possessionsThisQuarter = possessionsPerQuarter(periodMinutes, settings.pacePreset, paceModifier, ruleMods.paceMultiplier * (settings.eraPace ?? 1) * matchup.pace);
    const averageDuration = periodSeconds / (possessionsThisQuarter * 2);
    let clock = periodSeconds;
    let poss = 0;
    // Home has the ball to open every period (as before). Possession flips on makes, turnovers, fouls and defensive
    // rebounds; an offensive rebound keeps it for a quick second-chance attempt.
    let offenseIsHome = true;
    let secondChance = false;
    const teamFouls = [0, 0];
    const lateFouls = [0, 0];
    let previousHome: string[] = [];
    let previousAway: string[] = [];
    while (clock > 0) {
      const timeoutEvents: string[] = [];
      if (rival && reads.length && !secondChance && elapsed / totalSeconds >= reads[0] && humanFrom[rival.teamId] == null) {
        while (reads.length && elapsed / totalSeconds >= reads[0]) reads.shift();
        const his = rivalIsHome ? homeBox : awayBox, yours = rivalIsHome ? awayBox : homeBox;
        const read = rivalRead(bench, his, yours, Math.max(.1, Math.min(1, elapsed / totalSeconds)), sinceRead);
        for (const m of read.moves) rivalMoves.push({ ...m, q: q + 1, at: loggedPossessions });
        commands.push(...commandsFor(rival.teamId, loggedPossessions, bench, read.next));
        if (read.next.hot !== bench.hot) {
          // He becomes the first option from here on.
          const first = withScoringOptions(rival.seasons, setScoringOption(rival.scoringOptions, read.next.hot!, 1));
          for (const s of first) { (rivalIsHome ? homeBySeasonId : awayBySeasonId).set(s.playerId, s); playerCache.delete(s.playerId); }
          homeIds = awayIds = undefined;
        }
        edge = readEdge(read.next, rivalSkill);
        bench = read.next; sinceRead = { yours: yours.points, star: read.star };
      }
      for (const cmd of commands) {
        if (applied.has(cmd) || cmd.atPossession > loggedPossessions) continue;
        applied.add(cmd);
        const isHome = cmd.teamId === home.teamId;
        if (!isHome && cmd.teamId !== away.teamId) continue;
        if (cmd.kind === 'lineup') (isHome ? homeRotation : awayRotation).pin(cmd.lineup, q);
        else if (cmd.kind === 'pace') livePace[cmd.teamId] = cmd.pace;
        else if (cmd.kind === 'defense') {
          // A new scheme changes the opponent's shot quality and this team's foul/steal profile.
          if (isHome) { homeDefenseCoach = { ...homeCoach, defensiveScheme: cmd.defense }; aMods = applyCoachingPlan(ruleMods, awayCoach, homeDefenseCoach, away.coachIdentity, home.coachIdentity, away.seasons, home.seasons, impact, opts.moraleImpact); }
          else { awayDefenseCoach = { ...awayCoach, defensiveScheme: cmd.defense }; hMods = applyCoachingPlan(ruleMods, homeCoach, awayDefenseCoach, home.coachIdentity, away.coachIdentity, home.seasons, away.seasons, impact, opts.moraleImpact); }
        } else if (cmd.kind === 'timeout') {
          // A timeout is a rest: everyone on the calling team recovers some legs, and it stops the other side's run.
          for (const s of (isHome ? home : away).seasons) if (settings.fatigueEnabled && fatigue[s.playerId]) fatigue[s.playerId].level *= 0.55;
          timeoutEvents.push(`${cmd.teamId} timeout`);
          timeoutsUsed[cmd.teamId]++;
          if (run.teamId && run.teamId !== cmd.teamId) run = { teamId: run.teamId, points: 0 };
        } else if (cmd.kind === 'play') livePlay[cmd.teamId] = cmd.play === 'motion' ? undefined : { kind: cmd.play, focusId: cmd.focusId };
        else if (cmd.kind === 'double') liveDouble[cmd.teamId] = cmd.target;
        else if (cmd.kind === 'lastShot') lastShot[cmd.teamId] = { kind: 'lastShot', focusId: cmd.shooterId, shot: cmd.shot };
        else if (cmd.kind === 'speech') {
          speechBoost[cmd.teamId] = cmd.boost;
          // Ratings are cached per game; the speech changes them from here on.
          for (const s of (isHome ? home : away).seasons) playerCache.delete(s.playerId);
          homeIds = awayIds = undefined;
        }
      }
      // AI benches call timeout to stop a big run (no random draws, so games stay reproducible).
      if (!secondChance && run.teamId && run.points >= RUN_TIMEOUT) {
        const other = run.teamId === home.teamId ? away.teamId : home.teamId;
        const human = humanFrom[other] != null && loggedPossessions >= humanFrom[other];
        if (!human && timeoutsUsed[other] < TIMEOUTS_PER_GAME) {
          timeoutEvents.push(`${other} timeout`);
          timeoutsUsed[other]++;
          run = { teamId: run.teamId, points: 0 };
        }
      }
      const margin = homeBox.points - awayBox.points;
      const offenseMargin = offenseIsHome ? margin : -margin;
      const endgame = historic && q >= numQuarters - 1 && clock <= 180 ? historicEndgame(offenseMargin, clock, allowsThrees, true) : undefined;
      const defendingSide = offenseIsHome ? 1 : 0;
      const stopClock = !!endgame?.canFoul && !secondChance && rotationRng.chance(clock <= 24 ? .86 : .68);
      // The rotation still decides every trip (it reviews on an interval, so a change right on a putback is rare);
      // that keeps exact-minute budgets and injury replacements precise.
      const hOnCourtIds = homeRotation.choose(q, clock, qLen * 60, elapsed, margin, injuredPlayers, homeBox.players, fatigue, historicRotation);
      const aOnCourtIds = awayRotation.choose(q, clock, qLen * 60, elapsed, -margin, injuredPlayers, awayBox.players, fatigue, historicRotation);
      const offenseTeamId = offenseIsHome ? home.teamId : away.teamId;
      const paceFactor = PACE_DURATION[livePace[offenseTeamId] ?? 'normal'];
      // A putback or kick-out after an offensive board uses a fraction of a full trip (shot clock resets to 14).
      const durationScale = secondChance ? 0.18 + rotationRng.next() * 0.3 : (0.55 + rotationRng.next() * 0.9) * paceFactor;
      const possessionSeconds = stopClock ? 1 + rotationRng.nextInt(4) : averageDuration * durationScale * (endgame?.hurry ? (clock <= 24 ? .42 : .65) : 1);
      const secondsPerPossession = Math.max(1, Math.min(clock,
        Math.round(possessionSeconds),
        settings.era.shotClockSeconds > 0 ? Math.min(settings.era.shotClockSeconds, secondChance ? 14 : Infinity) : Infinity,
        homeRotation.limitDuration(hOnCourtIds, q, qLen * 60), awayRotation.limitDuration(aOnCourtIds, q, qLen * 60)));
      homeRotation.credit(hOnCourtIds, secondsPerPossession);
      awayRotation.credit(aOnCourtIds, secondsPerPossession);
      const offenseIds = offenseIsHome ? hOnCourtIds : aOnCourtIds;
      const defenseIds = offenseIsHome ? aOnCourtIds : hOnCourtIds;
      if (homeIds !== hOnCourtIds || awayIds !== aOnCourtIds) {
        // Assemble each lineup and its matchup once per rotation change. Fatigue records stay live.
        if (offenseIsHome) {
          if (homeIds !== hOnCourtIds) homePlayers = onCourt(hOnCourtIds, true);
          if (awayIds !== aOnCourtIds) awayPlayers = onCourt(aOnCourtIds, false);
        } else {
          if (awayIds !== aOnCourtIds) awayPlayers = onCourt(aOnCourtIds, false);
          if (homeIds !== hOnCourtIds) homePlayers = onCourt(hOnCourtIds, true);
        }
        homeIds = hOnCourtIds;
        awayIds = aOnCourtIds;
        homeMatchups = awayMatchups = undefined;
        onCourtById.clear();
        for (const player of homePlayers) onCourtById.set(player.playerId, player);
        for (const player of awayPlayers) onCourtById.set(player.playerId, player);
      }
      const offenseOnCourt = offenseIsHome ? homePlayers : awayPlayers;
      const defenseOnCourt = offenseIsHome ? awayPlayers : homePlayers;
      if (!offenseOnCourt.length || !defenseOnCourt.length) { clock -= secondsPerPossession; elapsed += secondsPerPossession; poss++; offenseIsHome = !offenseIsHome; secondChance = false; continue; }
      const matchups = offenseIsHome ? homeMatchups ??= computeMatchups(homePlayers, awayPlayers)
        : awayMatchups ??= computeMatchups(awayPlayers, homePlayers);

      const isClutch = historic ? endgame?.clutch === true : q >= numQuarters - 1 && clock < 300 && Math.abs(homeBox.points - awayBox.points) <= 10;
      const defenseCoach = offenseIsHome ? awayDefenseCoach : homeDefenseCoach;
      const defenseTeamId = offenseIsHome ? away.teamId : home.teamId;
      // The coach's call: a drawn-up last shot first (used once), then the standing play call.
      const drawn = lastShot[offenseTeamId];
      const playCall = drawn && offenseIds.includes(drawn.focusId!) ? drawn : livePlay[offenseTeamId];
      if (drawn) lastShot[offenseTeamId] = undefined;
      const doubling = liveDouble[defenseTeamId];
      const offenseBox = offenseIsHome ? homeBox : awayBox;
      const defenseBox = offenseIsHome ? awayBox : homeBox;
      if (trackShotVolume) {
        const rotation = offenseIsHome ? homeRotation : awayRotation;
        for (const player of offenseOnCourt) {
          if (!player.historical || player.usageMultiplier != null) continue;
          const line = offenseBox.players[player.playerId];
          const expected = player.historical.shotRate * rotation.seconds[player.playerId] / 60;
          const difference = expected - (line.fga + .4 * line.fta);
          player.shotOpportunity = 1 + Math.max(-.42, Math.min(.42, .9 * difference / Math.max(5, expected)));
        }
      }
      const doubleTargetId = !doubling || doubling === 'none' ? undefined
        : doubling === 'hot' ? [...offenseIds].sort((a, b) => (offenseBox.players[b]?.points ?? 0) - (offenseBox.players[a]?.points ?? 0))[0]
        : offenseIds.includes(doubling) ? doubling : undefined;
      // A team on a run plays with a little extra confidence.
      let possessionMods = offenseIsHome ? hMods : aMods;
      if (run.teamId === offenseTeamId && run.points >= MOMENTUM_RUN) possessionMods = { ...possessionMods, shot: { ...possessionMods.shot, offensiveEfficiency: possessionMods.shot.offensiveEfficiency * (1 + Math.min(0.03, (run.points - 6) * 0.004)) } };
      if (edge && defenseTeamId === rival?.teamId) possessionMods = { ...possessionMods, shot: { ...possessionMods.shot, closeoutEffectiveness: possessionMods.shot.closeoutEffectiveness * edge.closeout, interiorDefenseImpact: possessionMods.shot.interiorDefenseImpact * edge.rim } };
      // Big leads shrink: the trailing team plays with urgency and the leader eases off (fewer 30-point blowouts).
      const lead = offenseBox.points - (offenseIsHome ? awayBox.points : homeBox.points);
      const leadEdge = recordedRates ? scoreEffect(lead)
        : lead < -BLOWOUT_START ? Math.min(0.12, (-lead - BLOWOUT_START) * 0.009) : lead > BLOWOUT_START ? -Math.min(0.1, (lead - BLOWOUT_START) * 0.007) : 0;
      if (leadEdge) possessionMods = { ...possessionMods, shot: { ...possessionMods.shot, offensiveEfficiency: possessionMods.shot.offensiveEfficiency * (1 + leadEdge) } };
      // A franchise star on the floor lifts his team's offense, and his defense makes the other team's worse.
      const starEdge = lifts.size ? (1 + liftOf(offenseIds)) / (1 + liftOf(defenseIds) * STAR_DEFENSE_SHARE) : 1;
      if (starEdge !== 1) possessionMods = { ...possessionMods, shot: { ...possessionMods.shot, offensiveEfficiency: possessionMods.shot.offensiveEfficiency * starEdge } };

      const intentionalFoul = stopClock ? {
        foulerId: defenseIds.reduce((best, id) => defenseBox.players[id].pf < defenseBox.players[best].pf ? id : best),
        bonus: teamFouls[defendingSide] + 1 >= Math.max(1, (opts.rules?.bonusRuleFoulCount ?? 5) - Number(q >= numQuarters))
          || (clock <= 120 && lateFouls[defendingSide] >= 1),
      } : undefined;
      const result = simulatePossession({
        teamShotQuality: offenseIsHome ? matchup.home : matchup.away,
        performance,
        historicEndgame: endgame,
        intentionalFoul,
        captureEvents: recordLog && !evidenceOnly,
        recordedRates,
        offense: offenseOnCourt,
        defense: defenseOnCourt,
        matchups,
        quarter: q + 1,
        clockSeconds: clock,
        isClutch,
        isPlayoffs: opts.isPlayoffs ?? false,
        shootingVariance: settings.shootingVariance,
        turnoverFrequencyMultiplier: settings.turnoverFrequencyMultiplier
          * coachingScale((offenseIsHome ? hPerformance : aPerformance).turnover) * (isClutch ? coachingScale(1 - (((offenseIsHome ? home : away).coachIdentity?.profile?.attributes.adjustments ?? 50) - 50) / 1500) : 1),
        foulFrequencyMultiplier: settings.foulFrequency * coachingScale((0.8 + defenseCoach.defensiveAggression / 250) * (defenseCoach.defensiveScheme === 'pressure' ? 1.18 : 1)),
        doubleTeamProbability: (defenseCoach.doubleTeamFrequency / 100) * 0.15,
        offenseTeamId: offenseIsHome ? home.teamId : away.teamId,
        rng,
        ruleMods: possessionMods,
        ...(playCall ? { playCall } : {}),
        ...(doubleTargetId ? { doubleTargetId } : {}),
      });
      if (result.pointsScored > 0) run = run.teamId === offenseTeamId ? { teamId: run.teamId, points: run.points + result.pointsScored } : { teamId: offenseTeamId, points: result.pointsScored };

      applyDeltaRouted(result.statDeltas);
      if (performance) for (const id in result.statDeltas) {
        const line = result.statDeltas[id];
        const player = performance.get(id);
        if (player && line.fga) recordMilestoneShot(player, !!line.fgm);
        if (historic && player && (line.fga || line.points)) {
          updateHistoricForm(player, (homeBox.players[id] ?? awayBox.players[id]), (elapsed + secondsPerPossession) / totalSeconds);
        }
        if (historic && line.pf && defenseBox.players[id]) {
          teamFouls[defendingSide] += line.pf;
          if (clock <= 120) lateFouls[defendingSide] += line.pf;
        }
      }

      const extraEvents = timeoutEvents;
      if (detailed) for (const [side, current, previous] of [[home.teamId, hOnCourtIds, previousHome], [away.teamId, aOnCourtIds, previousAway]] as const) {
        if (current === previous || !previous.length) continue;
        const entered = current.filter(id => !previous.includes(id));
        if (entered.length) extraEvents.push(`${side} substitution: ${entered.join(', ')} in; ${previous.filter(id => !current.includes(id)).join(', ')} out`);
      }
      previousHome = hOnCourtIds;
      previousAway = aOnCourtIds;

      if (settings.fatigueEnabled || settings.injuriesEnabled) for (const { s, fatigueMultiplier, athleticism } of playerLoads) {
        const onCourtPlayer = onCourtById.get(s.playerId);
        const current = fatigue[s.playerId];
        if (settings.fatigueEnabled && (onCourtPlayer || current.level > 0)) {
          const exertion = historic && onCourtPlayer && result.statDeltas[s.playerId]?.fga ? 1.12 : 1;
          current.level = nextFatigueLevel(current.level, !!onCourtPlayer, fatigueMultiplier * exertion, s.attributes.physical.stamina,
            !!onCourtPlayer?.flags.infiniteStamina, secondsPerPossession, athleticism);
        }

        if (settings.injuriesEnabled && onCourtPlayer && !injuredPlayers.has(s.playerId)) {
          const outcome = rollInjury(
            current.level, ...bodyFor(opts.rules, s),
            // Athleticism past 99: the extra minutes don't come with extra injuries.
            settings.injuryFrequencyMultiplier * (1 - 0.6 * Math.min(1, athleticism)), onCourtPlayer.flags, rng,
          );
          if (outcome.occurred) {
            injuredPlayers.add(s.playerId);
            injuries.push({ playerId: s.playerId, severity: outcome.severity!, quarter: q + 1, recoveryGamesEstimate: outcome.recoveryGamesEstimate! });
            extraEvents.push(`${s.playerId} is INJURED (${outcome.severity})`);
          }
        }
      }

      loggedPossessions++;
      if (recordLog) possessionLog.push({
        quarter: q + 1,
        clockSeconds: Math.round(clock),
        durationSeconds: secondsPerPossession,
        offenseTeamId: offenseIsHome ? home.teamId : away.teamId,
        ballHandlerId: result.ballHandlerId,
        playback: playbackFromPossession(result, evidenceOnly, matchups),
        action: result.debug.action as string ?? result.debug.shotType as string ?? 'possession',
        events: evidenceOnly ? emptyEvents : extraEvents.length > 0 ? [...result.events, ...extraEvents] : result.events,
        result: result.result as PossessionLogEntry['result'],
        debug: shotDebug(result, shotRng, settings.era.threePointLineDistance, clock <= 2 && secondsPerPossession >= clock, evidenceOnly),
        onCourtHome: evidenceOnly ? hOnCourtIds : hOnCourtIds.slice(),
        onCourtAway: evidenceOnly ? aOnCourtIds : aOnCourtIds.slice(),
        homeScoreAfter: homeBox.points,
        awayScoreAfter: awayBox.points,
        ...(secondChance ? { secondChance: true } : {}),
      });

      clock -= secondsPerPossession;
      elapsed += secondsPerPossession;
      poss++;
      if (targetScore50 && Math.max(homeBox.points, awayBox.points) >= targetScore50) break periods50;
      // Offensive rebound: same team goes again. Anything else hands the ball over.
      const keptBall = result.result === 'MISS' && result.debug.offensiveRebound === true;
      secondChance = keptBall;
      if (!keptBall && result.debug.retainsBall !== true) offenseIsHome = !offenseIsHome;
    }
    if (godRng && q < numQuarters) for (const { playerId, careerGodMode, careerGrowthSeasons } of gods) {
      const growth = careerGodMode === 'growth';
      if (growth && q !== numQuarters - 1) continue;
      const isHome = !!homeBox.players[playerId];
      const rotation = isHome ? homeRotation : awayRotation;
      const opponentRotation = isHome ? awayRotation : homeRotation;
      if (!growth && !rotation.seconds[playerId]) continue;
      const teammates = Object.keys(rotation.seconds).filter(id => id !== playerId && rotation.seconds[id] > 0);
      const opponents = Object.keys(opponentRotation.seconds).filter(id => opponentRotation.seconds[id] > 0);
      if (!opponents.length) continue;
      let onCourtHome = previousHome;
      let onCourtAway = previousAway;
      if (growth) {
        const donorId = teammates.find(id => rotation.seconds[id] >= 60) ?? teammates[0];
        if (!donorId) continue;
        const seconds = Math.min(60, rotation.seconds[donorId]);
        rotation.seconds[donorId] -= seconds;
        rotation.seconds[playerId] = seconds;
        const lineup = [...(isHome ? previousHome : previousAway)];
        const benchIndex = lineup.indexOf(donorId);
        if (benchIndex === -1) lineup.unshift(playerId);
        else lineup[benchIndex] = playerId;
        if (lineup.length > 5) lineup.pop();
        if (isHome) onCourtHome = lineup;
        else onCourtAway = lineup;
      }
      const burst = godModeBurst(playerId, teammates, opponents, numQuarters, settings.era.threePointLineDistance > 0, godRng, careerGodMode, careerGrowthSeasons);
      applyDeltaRouted(burst.deltas);
      loggedPossessions++;
      if (recordLog) possessionLog.push({
        quarter: q + 1, clockSeconds: 0, durationSeconds: 0,
        offenseTeamId: isHome ? home.teamId : away.teamId, ballHandlerId: playerId,
        action: godModeLabel(careerGodMode), result: 'MAKE',
        events: [`${playerId} ${growth ? 'closes the game' : 'warps the court'} · +${burst.points} PTS · ${burst.rebounds} REB · ${burst.assists} AST · ${burst.steals} STL · ${burst.blocks} BLK`],
        onCourtHome, onCourtAway,
        homeScoreAfter: homeBox.points, awayScoreAfter: awayBox.points,
      });
    }
  }

  if (targetScore50 && Math.max(homeBox.points, awayBox.points) < targetScore50) throw new Error('Target score was not reached. Increase player shooting ratings or lower the target.');
  for (const [id, seconds] of Object.entries(homeRotation.seconds)) homeBox.players[id].minutes = seconds / 60;
  for (const [id, seconds] of Object.entries(awayRotation.seconds)) awayBox.players[id].minutes = seconds / 60;

  const result: GameResult = {
    regulationPeriods: numQuarters,
    ...(targetScore50 ? { targetScore: targetScore50 } : {}),
    shotClockSeconds: settings.era.shotClockSeconds,
    ...(opts.recordTargets50 ? { recordTargets50: opts.recordTargets50 } : {}),
    endingFatigue50: Object.fromEntries(Object.entries(fatigue).map(([id, f]) => [id, f.level])),
    homeTeamId: home.teamId,
    awayTeamId: away.teamId,
    homeScore: homeBox.points,
    awayScore: awayBox.points,
    homeBox,
    awayBox,
    possessionLog,
    seed: settings.seed ?? -1,
    injuries,
    ...(rivalMoves.length ? { rivalMoves } : {}),
  };
  if (detailed) result.topPlays = topPlaysFor(result);
  return result;
}
