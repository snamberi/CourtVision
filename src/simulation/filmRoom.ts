import type { League } from './league';

export interface FilmMoment {
  title: string;
  index: number;
  playerId: string;
  teamId: string;
  kind: string;
  clock: string;
}

export interface FilmBookmark extends FilmMoment {
  id: string;
  season: string;
  gameId: string;
}

export function saveFilmMoment(league: League, gameId: string, moment: FilmMoment): League {
  const season = league.season ?? '';
  const id = JSON.stringify([season, gameId, moment.index]);
  const bookmark = { ...moment, season, gameId, id };
  const collection = league.filmRoom ?? [];
  const exists = collection.some(saved => saved.id === id);
  return { ...league, filmRoom: exists ? collection.map(saved => saved.id === id ? bookmark : saved) : [bookmark, ...collection] };
}

export function canWatchFilm(league: League, film: FilmBookmark): boolean {
  if (film.season !== (league.season ?? '')) return false;
  const result = league.schedule.find(g => g.id === film.gameId)?.result;
  return !!result && ((result.possessionLog?.length ?? 0) > film.index || !!result.packedLog);
}
