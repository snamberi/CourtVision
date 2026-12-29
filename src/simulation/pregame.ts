/**
 * The header's games list: a team's results this season and its win chance in the next game. The chance is the game
 * engine's own: the coming game is played many times over with other seeds, using exactly what tonight's game would
 * use (who dresses, rotation, home edge, coaches), and the margins make the percentage. Nothing here is saved.
 */
import type { GameResult } from './boxscore';
import type { League, PreparedGame } from './league';
import { previewGameInput } from './league';
import type { PlayoffBracket } from './playoffs';
import { previewPlayoffGame } from './playoffs';
import { simulateGame } from './engine/game';

/** Enough games that the percentage settles to within a few points; about half a second of work, off the page. */
export const PREGAME_RUNS = 72;

const normalCdf = (z: number) => {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail = Math.exp(-z * z / 2) * 0.3989423 * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - tail : tail;
};

/** The home team's chance to win, 0.01 to 0.99, from `runs` plays of the same game. The same game always reads the same. */
export function pregameHomeChance(input: PreparedGame['input'], runs = PREGAME_RUNS): number {
  let sum = 0, squares = 0;
  for (let i = 0; i < runs; i++) {
    const r = simulateGame({ ...input, capture: 'box', recordTargets50: undefined, liveCoaching: undefined, settings: { ...input.settings, seed: 917_003 + i * 104_729 } });
    const margin = r.homeScore - r.awayScore;
    sum += margin; squares += margin * margin;
  }
  const mean = sum / runs, spread = Math.sqrt(Math.max(1, squares / runs - mean * mean));
  return Math.min(.99, Math.max(.01, normalCdf(mean / Math.max(6, spread))));
}

export interface StripGame {
  /** Schedule game id, to open its box score. Postseason games have none. */
  gameId?: string;
  homeTeamId: string; awayTeamId: string; homeScore: number; awayScore: number;
  won: boolean; overtime: boolean; label?: string;
}

/** Overtime shows in the minutes: five players a side for the whole of regulation, and more only after that. */
function wentToOvertime(result: GameResult, league: League): boolean {
  const last = result.possessionLog.at(-1);
  if (last) return last.quarter > (result.regulationPeriods ?? 4);
  const { numberOfQuarters, quarterLengthMinutes } = league.settings.era;
  const lines = Object.values(result.homeBox.players).filter(l => l.minutes > 0);
  const minutes = lines.reduce((n, l) => n + l.minutes, 0) / Math.min(5, Math.max(1, lines.length));
  return minutes > numberOfQuarters * quarterLengthMinutes + 2;
}

/** A team's games this season, oldest first: the regular season, then the postseason. */
export function seasonGames(league: League, teamId: string, bracket: PlayoffBracket | null | undefined, limit = 20): StripGame[] {
  const plays = (g: { homeTeamId: string; awayTeamId: string }) => g.homeTeamId === teamId || g.awayTeamId === teamId;
  const strip = (r: GameResult, gameId?: string, label?: string): StripGame => ({ gameId, homeTeamId: r.homeTeamId, awayTeamId: r.awayTeamId, homeScore: r.homeScore, awayScore: r.awayScore,
    won: (r.homeTeamId === teamId) === (r.homeScore > r.awayScore), overtime: wentToOvertime(r, league), ...(label ? { label } : {}) });
  const season = league.schedule.filter(g => g.played && g.result && plays(g)).sort((a, b) => a.round - b.round).slice(-limit).map(g => strip(g.result!, g.id));
  const post: StripGame[] = [];
  for (const g of bracket?.playIn ?? []) if (g.result && plays(g.result)) post.push(strip(g.result, undefined, 'Play-in'));
  for (const s of bracket?.rounds.flat() ?? []) s.games.forEach((r, i) => { if (plays(r)) post.push(strip(r, undefined, `Round ${s.round + 1}, game ${i + 1}`)); });
  return [...season, ...post].slice(-limit);
}

export interface TeamRecord { wins: number; losses: number }
export function seasonRecord(league: League, teamId: string): TeamRecord {
  let wins = 0, losses = 0;
  for (const g of league.schedule) {
    if (!g.played || !g.result || (g.homeTeamId !== teamId && g.awayTeamId !== teamId)) continue;
    if ((g.homeTeamId === teamId) === (g.result.homeScore > g.result.awayScore)) wins++; else losses++;
  }
  return { wins, losses };
}

export interface NextGame { key: string; homeTeamId: string; awayTeamId: string; label: string; input: () => PreparedGame['input'] | null }

/** The team's next game, regular season or postseason, or null when nothing is waiting to be played. */
export function nextGameFor(league: League, teamId: string, bracket: PlayoffBracket | null | undefined): NextGame | null {
  const phase = league.seasonPhase ?? 'regular_season';
  if (phase === 'playoffs') {
    if (!bracket) return null;
    const next = previewPlayoffGame(bracket, league, teamId);
    return next && { key: `${next.homeTeamId}:${next.awayTeamId}:${next.label}`, homeTeamId: next.homeTeamId, awayTeamId: next.awayTeamId, label: next.label, input: () => next.input };
  }
  if (phase !== 'regular_season') return null;
  const game = league.schedule.filter(g => !g.played && (g.homeTeamId === teamId || g.awayTeamId === teamId)).sort((a, b) => a.round - b.round)[0];
  return game ? { key: game.id, homeTeamId: game.homeTeamId, awayTeamId: game.awayTeamId, label: 'Next game', input: () => previewGameInput(league, game.id) } : null;
}
