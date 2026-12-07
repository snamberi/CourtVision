import type { TeamBoxScore } from '../simulation/boxscore';
import type { League } from '../simulation/league';

export interface UniverseGame {
  id: string;
  round: number;
  home: TeamBoxScore;
  away: TeamBoxScore;
}

export interface UniverseSeason {
  season?: string;
  games: UniverseGame[];
}

/** Keep the player's box scores before rollover clears the schedule. */
export function captureUniverseSeason(league: League, playerId: string): UniverseSeason {
  const games: UniverseGame[] = [];
  for (const game of league.schedule) {
    if (!game.played || !game.result) continue;
    const { homeBox: home, awayBox: away } = game.result;
    if ((home.players[playerId]?.minutes ?? 0) > 0 || (away.players[playerId]?.minutes ?? 0) > 0) {
      games.push({ id: game.id, round: game.round, home, away });
    }
  }
  return { season: league.season, games: games.sort((a, b) => a.round - b.round) };
}
