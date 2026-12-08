import type { GameResult } from './boxscore';
import { hasGameLog, packResult } from './logPacking';
import type { League } from './league';

export interface FilmMoment {
  title: string;
  index: number;
  playerId: string;
  teamId: string;
  kind: string;
  clock: string;
  wholeGame?: boolean;
}

export interface FilmBookmark extends FilmMoment {
  id: string;
  season: string;
  gameId: string;
}

export interface FilmGame {
  result: GameResult;
  season: string;
}

export function filmGameKey(season: string, gameId: string): string {
  return 'film:' + JSON.stringify([season, gameId]);
}

export function saveFilmMoment(league: League, gameId: string, moment: FilmMoment): League {
  const season = league.season ?? '';
  const id = JSON.stringify([season, gameId, moment.wholeGame ? 'game' : moment.index]);
  const bookmark = { ...moment, season, gameId, id };
  const collection = league.filmRoom ?? [];
  const exists = collection.some(saved => saved.id === id);
  const key = filmGameKey(season, gameId);
  const result = league.schedule.find(g => g.id === gameId)?.result;
  const filmGames = !league.filmGames?.[key] && result && hasGameLog(result)
    ? { ...league.filmGames, [key]: { season, result: packResult(result) } } : league.filmGames;
  return { ...league, filmGames, filmRoom: exists ? collection.map(saved => saved.id === id ? bookmark : saved) : [bookmark, ...collection] };
}

export function removeFilmMoment(league: League, id: string): League {
  const filmRoom = league.filmRoom?.filter(film => film.id !== id);
  const filmGames = league.filmGames && Object.fromEntries(Object.entries(league.filmGames).filter(([key]) =>
    filmRoom?.some(film => filmGameKey(film.season, film.gameId) === key)));
  return { ...league, filmRoom, filmGames };
}

export function canWatchFilm(league: League, film: FilmBookmark): boolean {
  if (league.filmGames?.[filmGameKey(film.season, film.gameId)]) return true;
  if (film.season !== (league.season ?? '')) return false;
  const result = league.schedule.find(g => g.id === film.gameId)?.result;
  return !!result && ((result.possessionLog?.length ?? 0) > film.index || !!result.packedLog);
}
