import type { TeamBoxScore } from '../simulation/boxscore';
import type { League } from '../simulation/league';

export interface UniverseGame {
  id: string;
  round: number;
  stage?: string;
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
  games.sort((a, b) => a.round - b.round);
  for (const series of league.playoffBracket?.rounds.flat() ?? []) {
    series.games.forEach((result, index) => {
      const { homeBox: home, awayBox: away } = result;
      if ((home.players[playerId]?.minutes ?? 0) > 0 || (away.players[playerId]?.minutes ?? 0) > 0) {
        games.push({ id: `${series.id}-${index}`, stage: `Playoffs · Round ${series.round + 1}`, round: index + 1, home, away });
      }
    });
  }
  return { season: league.season, games };
}

export function universeSeasonList(last: UniverseSeason | undefined, earlier?: UniverseSeason[]): UniverseSeason[] {
  const bySeason = new Map((earlier ?? []).map(entry => [entry.season, entry]));
  if (last) bySeason.set(last.season, last);
  return [...bySeason.values()].reverse();
}
