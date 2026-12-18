import type { GameResult, PossessionLogEntry } from './boxscore';
import { freshFatigue } from './engine/fatigue';
import { buildStaticOnCourt } from './engine/game';
import { computeMatchups } from './engine/matchups';
import { simulatePossession } from './engine/possession';
import { RNG } from './engine/rng';
import { computeRuleMods } from './engine/ruleMods';
import { applyEraRules } from './eraRules';
import type { LeagueRulesSettings } from './leagueRules';
import { DEFAULT_GAME_SETTINGS, type GameSettings, type PlayerSeason } from './types';

export interface CourtMoment {
  index: number;
  entry: PossessionLogEntry;
  score: { home: number; away: number };
  offense: PlayerSeason[];
  defense: PlayerSeason[];
}

export function clutchPossessions(game: GameResult, home: PlayerSeason[], away: PlayerSeason[]): CourtMoment[] {
  const roster = new Map([...home, ...away].map(player => [player.playerId, player]));
  const moments: CourtMoment[] = [];
  for (let index = game.possessionLog.length - 1; index > 0 && moments.length < 3; index--) {
    const entry = game.possessionLog[index];
    if (entry.quarter < (game.regulationPeriods ?? 4) || entry.clockSeconds > 120) continue;
    const previous = game.possessionLog[index - 1];
    if (Math.abs(previous.homeScoreAfter - previous.awayScoreAfter) > 5) continue;
    const h = entry.onCourtHome.map(id => roster.get(id)).filter(player => player !== undefined);
    const a = entry.onCourtAway.map(id => roster.get(id)).filter(player => player !== undefined);
    if (h.length !== 5 || a.length !== 5) continue;
    const [offense, defense] = entry.offenseTeamId === game.homeTeamId ? [h, a] : [a, h];
    moments.push({ index, entry, offense, defense, score: { home: previous.homeScoreAfter, away: previous.awayScoreAfter } });
  }
  return moments.reverse();
}

const onCourt = (settings: GameSettings) => (player: PlayerSeason) => ({
  ...buildStaticOnCourt(player, [], !!settings.sandboxMode, 0, settings.ratingBalance),
  fatigue: freshFatigue(),
});

export function runClutchPossession(game: GameResult, moment: CourtMoment, handler: string, action: 'shoot' | 'drive' | 'pass', receiver: string,
    settings: GameSettings = DEFAULT_GAME_SETTINGS, rules?: LeagueRulesSettings) {
  const toCourt = onCourt(settings);
  const offense = moment.offense.map(toCourt);
  const defense = moment.defense.map(toCourt);
  return simulatePossession({
    offense, defense, matchups: computeMatchups(offense, defense),
    quarter: moment.entry.quarter, clockSeconds: moment.entry.clockSeconds,
    isClutch: true, isPlayoffs: false,
    shootingVariance: settings.shootingVariance, turnoverFrequencyMultiplier: settings.turnoverFrequencyMultiplier,
    foulFrequencyMultiplier: settings.foulFrequency, doubleTeamProbability: 0,
    offenseTeamId: moment.entry.offenseTeamId,
    rng: new RNG(game.seed + (moment.index + 1) * 65537),
    ruleMods: applyEraRules(computeRuleMods(rules), settings),
    playCall: { kind: 'lastShot', focusId: handler, shot: action === 'drive' ? 'drive' : 'three', ...(action === 'pass' ? { passToId: receiver } : {}) },
  });
}

/** Seconds each trip takes in the play-out (the last trip uses whatever clock is left). */
const TRIP_SECONDS = 14;

export interface PlayOut {
  /** Final score after the rest of the period, starting from the score after your call. */
  home: number;
  away: number;
  /** The original final score. */
  originalHome: number;
  originalAway: number;
  /** One line per trip after your call. */
  trips: { clock: number; teamId: string; points: number; events: string[] }[];
  /** 'flipped' when the winner changed, 'overtime' when the period ends tied, otherwise 'same'. */
  verdict: 'flipped' | 'same' | 'overtime';
}

/** After your new call, play the rest of the period with the same ten players so you can see whether the result flips.
 *  Trips alternate between the two teams and each uses up to 14 seconds of clock. The saved game is never changed. */
export function playOutRest(game: GameResult, moment: CourtMoment, call: { pointsScored: number },
    settings: GameSettings = DEFAULT_GAME_SETTINGS, rules?: LeagueRulesSettings): PlayOut {
  const toCourt = onCourt(settings);
  const sides = [moment.offense.map(toCourt), moment.defense.map(toCourt)];
  const teamIds = [moment.entry.offenseTeamId, moment.entry.offenseTeamId === game.homeTeamId ? game.awayTeamId : game.homeTeamId];
  const homeFirst = teamIds[0] === game.homeTeamId;
  let home = moment.score.home + (homeFirst ? call.pointsScored : 0);
  let away = moment.score.away + (homeFirst ? 0 : call.pointsScored);
  const ruleMods = applyEraRules(computeRuleMods(rules), settings);
  const rng = new RNG(game.seed + (moment.index + 1) * 65537 + 977);
  const trips: PlayOut['trips'] = [];
  let clock = moment.entry.clockSeconds - Math.min(TRIP_SECONDS, moment.entry.clockSeconds);
  for (let side = 1; clock > 0 && trips.length < 40; side = 1 - side) {
    const offense = sides[side], defense = sides[1 - side];
    const result = simulatePossession({
      offense, defense, matchups: computeMatchups(offense, defense),
      quarter: moment.entry.quarter, clockSeconds: clock, isClutch: true, isPlayoffs: false,
      shootingVariance: settings.shootingVariance, turnoverFrequencyMultiplier: settings.turnoverFrequencyMultiplier,
      foulFrequencyMultiplier: settings.foulFrequency, doubleTeamProbability: 0,
      offenseTeamId: teamIds[side], rng, ruleMods,
    });
    if (teamIds[side] === game.homeTeamId) home += result.pointsScored; else away += result.pointsScored;
    trips.push({ clock, teamId: teamIds[side], points: result.pointsScored, events: result.events });
    clock -= Math.min(TRIP_SECONDS, clock);
  }
  const winner = (h: number, a: number) => Math.sign(h - a);
  const verdict = home === away ? 'overtime' : winner(home, away) !== winner(game.homeScore, game.awayScore) ? 'flipped' : 'same';
  return { home, away, originalHome: game.homeScore, originalAway: game.awayScore, trips, verdict };
}
