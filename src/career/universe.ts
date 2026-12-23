import type { TeamBoxScore } from '../simulation/boxscore';
import type { FranchiseRole } from '../simulation/coachOnly';
import type { League } from '../simulation/league';
import type { CareerMeta, CareerYear } from './career';

export interface UniverseGame {
  id: string;
  round: number;
  stage?: string;
  series?: { id: string; winner: string };
  home: TeamBoxScore;
  away: TeamBoxScore;
}

export interface UniverseSeason {
  season?: string;
  games: UniverseGame[];
}

export interface UniverseChapter {
  careerId: string;
  playerId: string;
  lastSeason?: UniverseSeason;
  earlierSeasons?: UniverseSeason[];
  draft?: CareerMeta['draft'];
  seasons?: Pick<CareerYear, 'season' | 'teamId' | 'teamName' | 'finish' | 'awards'>[];
  retired?: Pick<NonNullable<CareerMeta['retired']>, 'season' | 'hallOfFame' | 'legacy'>;
  job?: { teamId: string; role: FranchiseRole };
  /** Update 51: the box scores live in the Universe vault (career/universeVault.ts) and load when opened. */
  stashed?: boolean;
}

export interface UniverseLineage extends UniverseChapter {
  past?: UniverseChapter[];
}

export function universeChapterList(lineage?: UniverseLineage): UniverseChapter[] {
  if (!lineage) return [];
  const { past, ...current } = lineage;
  return [...(past ?? []), current];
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
  for (const [index, game] of (league.playoffBracket?.playIn ?? []).entries()) {
    if (!game.result) continue;
    const { homeBox: home, awayBox: away } = game.result;
    if ((home.players[playerId]?.minutes ?? 0) > 0 || (away.players[playerId]?.minutes ?? 0) > 0) {
      games.push({ id: game.id, stage: 'Play-in', round: index + 1, home, away });
    }
  }
  for (const series of league.playoffBracket?.rounds.flat() ?? []) {
    series.games.forEach((result, index) => {
      const { homeBox: home, awayBox: away } = result;
      if ((home.players[playerId]?.minutes ?? 0) > 0 || (away.players[playerId]?.minutes ?? 0) > 0) {
        games.push({ id: `${series.id}-${index}`, stage: `Playoffs · Round ${series.round + 1}`, round: index + 1, home, away,
          series: series.winnerTeamId ? { id: series.id, winner: series.winnerTeamId } : undefined });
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
