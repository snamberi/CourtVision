import type { GameResult } from './boxscore';
import { gameLog, hasGameLog, packResult } from './logPacking';
import type { League } from './league';

export interface FilmMoment {
  title: string;
  index: number;
  playerId: string;
  teamId: string;
  kind: string;
  clock: string;
  wholeGame?: boolean;
  /** Your own note on the clip. */
  note?: string;
  /** Short labels such as "clutch" or "defense", lower case. */
  tags?: string[];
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
  const collection = league.filmRoom ?? [];
  const earlier = collection.find(saved => saved.id === id);
  // Saving the same clip again keeps the note and tags you already wrote.
  const bookmark = { note: earlier?.note, tags: earlier?.tags, ...moment, season, gameId, id };
  const exists = !!earlier;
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

/** Turn "Clutch, defense  clutch" into ["clutch", "defense"]: lower case, no repeats, at most 6 tags of 24 letters. */
export function parseFilmTags(text: string): string[] {
  const tags = text.split(/[,#]+/).map(tag => tag.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 24)).filter(Boolean);
  return [...new Set(tags)].slice(0, 6);
}

/** Write a note and tags on a saved clip. An empty note or tag list removes it. */
export function setFilmNotes(league: League, id: string, note: string, tags: string[]): League {
  const trimmed = note.trim().slice(0, 280);
  return { ...league, filmRoom: league.filmRoom?.map(film => film.id === id
    ? { ...film, note: trimmed || undefined, tags: tags.length ? tags : undefined } : film) };
}

/** A clip someone shared with you: what happened on the play, without the whole game. */
export interface SharedClip {
  id: string;
  title: string;
  note?: string;
  tags?: string[];
  season: string;
  clock: string;
  kind: string;
  playerId: string;
  offense: string;
  defense: string;
  score?: string;
  events: string[];
}

const CLIP_PREFIX = 'CVF1-';
const MAX_CLIP_CODE = 4000;

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): string {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(binary, char => char.charCodeAt(0)));
}

function filmResult(league: League, film: FilmBookmark): GameResult | undefined {
  return league.filmGames?.[filmGameKey(film.season, film.gameId)]?.result
    ?? (film.season === (league.season ?? '') ? league.schedule.find(g => g.id === film.gameId)?.result : undefined);
}

/** A short code a friend can paste into their Film Room to read the clip: the teams, score, clock and play-by-play. */
export function makeClipCode(league: League, film: FilmBookmark): string {
  const teamName = (teamId: string) => league.teams.find(t => t.teamId === teamId)?.name ?? teamId;
  const result = filmResult(league, film);
  const entry = result && !film.wholeGame ? gameLog(result)[film.index] : undefined;
  const otherTeam = result ? (film.teamId === result.homeTeamId ? result.awayTeamId : result.homeTeamId) : '';
  const score = entry ? `${entry.awayScoreAfter}–${entry.homeScoreAfter}` : result ? `${result.awayScore}–${result.homeScore}` : undefined;
  const clip = {
    t: film.title.slice(0, 80), n: film.note, g: film.tags, s: film.season, c: film.clock, k: film.kind, p: film.playerId,
    o: teamName(film.teamId), d: otherTeam ? teamName(otherTeam) : '', r: score, e: (entry?.events ?? []).slice(0, 12).map(e => e.slice(0, 120)),
  };
  const code = CLIP_PREFIX + toBase64Url(JSON.stringify(clip));
  if (code.length > MAX_CLIP_CODE) throw new Error('This clip is too long to share as a code.');
  return code;
}

const text = (value: unknown, max: number) => typeof value === 'string' ? value.slice(0, max) : '';

/** Read a friend's clip code. Throws a readable error for anything that isn't one. */
export function readClipCode(input: string): SharedClip {
  const code = input.trim();
  if (!code.startsWith(CLIP_PREFIX) || code.length > MAX_CLIP_CODE || !/^[A-Za-z0-9_-]+$/.test(code.slice(CLIP_PREFIX.length)))
    throw new Error('Enter a valid CourtVision clip code.');
  let data: Record<string, unknown>;
  try { data = JSON.parse(fromBase64Url(code.slice(CLIP_PREFIX.length))); } catch { throw new Error('The clip code looks incomplete.'); }
  if (!data || typeof data !== 'object' || !text(data.t, 80)) throw new Error('The clip code looks incomplete.');
  return {
    id: code.slice(-24), title: text(data.t, 80), note: text(data.n, 280) || undefined,
    tags: Array.isArray(data.g) ? parseFilmTags(data.g.filter(tag => typeof tag === 'string').join(',')) : undefined,
    season: text(data.s, 12), clock: text(data.c, 24), kind: text(data.k, 24), playerId: text(data.p, 60),
    offense: text(data.o, 60), defense: text(data.d, 60), score: text(data.r, 16) || undefined,
    events: Array.isArray(data.e) ? data.e.filter(e => typeof e === 'string').slice(0, 12).map(e => e.slice(0, 120)) : [],
  };
}

/** Keep a shared clip in this league's Film Room (newest first, up to 30). */
export function addSharedClip(league: League, clip: SharedClip): League {
  const others = (league.sharedFilm ?? []).filter(saved => saved.id !== clip.id);
  return { ...league, sharedFilm: [clip, ...others].slice(0, 30) };
}

export function removeSharedClip(league: League, id: string): League {
  return { ...league, sharedFilm: league.sharedFilm?.filter(clip => clip.id !== id) };
}

export type FilmSort = 'newest' | 'oldest' | 'season' | 'player';
export const FILM_SORT_LABEL: Record<FilmSort, string> = { newest: 'Newest saved', oldest: 'Oldest saved', season: 'Latest season', player: 'Player name' };

/** Bookmarks in the chosen order. The collection is stored newest saved first, which breaks ties in every order. */
export function sortFilm<T extends Pick<FilmBookmark, 'season' | 'playerId'>>(films: readonly T[], sort: FilmSort): T[] {
  if (sort === 'newest') return [...films];
  if (sort === 'oldest') return [...films].reverse();
  const order = new Map(films.map((film, index) => [film, index]));
  return [...films].sort((a, b) => (sort === 'season' ? b.season.localeCompare(a.season) : a.playerId.localeCompare(b.playerId))
    || order.get(a)! - order.get(b)!);
}
