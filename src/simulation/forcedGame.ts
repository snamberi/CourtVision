/**
 * God mode: a team's next game ends the way the player asked. The game is still played by the engine, with a real box
 * score: it is played again with other seeds until the right team wins, and the right team is helped along a little
 * more each time if luck alone won't do it. Nothing here touches a league that isn't in god mode.
 */
import type { GameResult } from './boxscore';
import type { League, PreparedGame } from './league';
import type { PlayerSeason } from './types';
import { simulateGame } from './engine/game';

export type NextResult = 'win' | 'loss';
type Input = PreparedGame['input'];

/** Who has to win this game: 'home', 'away', or nobody in particular. A win asked for beats a loss asked for. */
export function forcedWinner(league: League, homeId: string, awayId: string): 'home' | 'away' | null {
  const next = league.settings.sandboxMode && !league.online ? league.god?.next : undefined;
  if (!next) return null;
  if (next[homeId] === 'win' || (next[awayId] === 'loss' && next[awayId] !== undefined)) return 'home';
  if (next[awayId] === 'win' || next[homeId] === 'loss') return 'away';
  return null;
}

const LUCK = 14, TRIES = 70;

function tilt(players: PlayerSeason[], by: number): PlayerSeason[] {
  const move = <T extends object>(ratings: T): T => Object.fromEntries(Object.entries(ratings).map(([key, value]) => [key, typeof value === 'number' ? Math.min(99, Math.max(1, value + by)) : value])) as T;
  return players.map(p => ({ ...p, attributes: { ...p.attributes, offense: move(p.attributes.offense), defense: move(p.attributes.defense) },
    // A God Mode career player can't be out-rated, so the losing side plays without him being one.
    ...(by <= -30 && p.careerGodMode ? { careerGodMode: undefined } : {}) }));
}

/** The result as asked for. Returns the same result when nothing was asked, or when it already went that way. */
export function forceResult(winner: 'home' | 'away' | null, input: Input, result: GameResult): GameResult {
  const right = (r: GameResult) => (r.homeScore > r.awayScore) === (winner === 'home');
  if (!winner || right(result)) return result;
  const seed = input.settings.seed ?? 1;
  for (let i = 1; i <= TRIES; i++) {
    const by = Math.max(0, i - LUCK);
    const home = by ? { ...input.home, seasons: tilt(input.home.seasons, winner === 'home' ? by : -by) } : input.home;
    const away = by ? { ...input.away, seasons: tilt(input.away.seasons, winner === 'away' ? by : -by) } : input.away;
    // In full, so the replay, the shot chart and the players' practice notes all come from this game.
    const next = simulateGame({ ...input, capture: undefined, liveCoaching: undefined, home, away, settings: { ...input.settings, seed: seed + i * 7919 } });
    if (right(next)) return next;
  }
  return result;
}

/** The asked-for game has been played: the wish is used up. */
export function clearForced(league: League, ...teamIds: string[]): League {
  const next = league.god?.next;
  if (!next || !teamIds.some(id => next[id])) return league;
  const left = Object.fromEntries(Object.entries(next).filter(([id]) => !teamIds.includes(id)));
  const { next: _used, ...god } = league.god!;
  return { ...league, god: Object.keys(left).length ? { ...god, next: left } : Object.keys(god).length ? god : undefined };
}
