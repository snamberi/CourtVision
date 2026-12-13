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

export function runClutchPossession(game: GameResult, moment: CourtMoment, handler: string, action: 'shoot' | 'drive' | 'pass', receiver: string,
    settings: GameSettings = DEFAULT_GAME_SETTINGS, rules?: LeagueRulesSettings) {
  const toCourt = (player: PlayerSeason) => ({
    ...buildStaticOnCourt(player, [], !!settings.sandboxMode, 0, settings.ratingBalance),
    fatigue: freshFatigue(),
  });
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
