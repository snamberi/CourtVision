import { localRead, type Read } from '../lib/kv';

/*
 * Your favourite team and player (set on the Profile tab). The team is picked for you wherever you choose a team (you
 * can still change it); the player comes up more often in the Career Mode wheel and the League Hunt reels: when a spin
 * lands on his rarity, FAV_BOOST more chance it is him, until you get him once in that run. Shared-seed modes (the
 * weekly career, the Daily Legend) leave the odds alone so everyone plays the same draw.
 */

export const FAVORITES_KEY = 'cv-favorites';
export const FAVORITES_EVENT = 'courtvision:favorites';
/** The extra chance to land your favourite player when a spin lands on his rarity. */
export const FAV_BOOST = 0.15;

export interface Favorites {
  team?: string; player?: string; /** His name and the team of his best season, for the profile card (older saves fill these in on the next search). */ playerName?: string; playerTeam?: string;
  /** Up to FAV_PLAYERS_MAX favourite players, top pick first (the top pick is `player` too, the one the wheels favour). */
  players?: FavPlayer[];
}
export interface FavPlayer { id: string; name: string; team?: string }
/** How many favourite players the profile shows. */
export const FAV_PLAYERS_MAX = 5;

/** Today's franchises by city (the game ships no official team names). */
export const REAL_FRANCHISES: { id: string; city: string }[] = [
  ['ATL', 'Atlanta'], ['BOS', 'Boston'], ['BRK', 'Brooklyn'], ['CHO', 'Charlotte'], ['CHI', 'Chicago'], ['CLE', 'Cleveland'],
  ['DAL', 'Dallas'], ['DEN', 'Denver'], ['DET', 'Detroit'], ['GSW', 'Golden State'], ['HOU', 'Houston'], ['IND', 'Indiana'],
  ['LAC', 'LA'], ['LAL', 'Los Angeles'], ['MEM', 'Memphis'], ['MIA', 'Miami'], ['MIL', 'Milwaukee'], ['MIN', 'Minnesota'],
  ['NOP', 'New Orleans'], ['NYK', 'New York'], ['OKC', 'Oklahoma City'], ['ORL', 'Orlando'], ['PHI', 'Philadelphia'], ['PHO', 'Phoenix'],
  ['POR', 'Portland'], ['SAC', 'Sacramento'], ['SAS', 'San Antonio'], ['TOR', 'Toronto'], ['UTA', 'Utah'], ['WAS', 'Washington'],
].map(([id, city]) => ({ id, city }));

/** Where each franchise played before (so a 1990s league still finds your team). */
const LINEAGE: Record<string, string[]> = {
  ATL: ['STL', 'MLH', 'TRI'], BRK: ['NJN', 'NYN'], CHO: ['CHA', 'CHH'], DET: ['FTW'], GSW: ['SFW', 'PHW'], HOU: ['SDR'],
  LAC: ['SDC', 'BUF'], LAL: ['MNL'], MEM: ['VAN'], NOP: ['NOH', 'NOK'], OKC: ['SEA'], PHI: ['SYR'], SAC: ['KCK', 'KCO', 'CIN', 'ROC'],
  UTA: ['NOJ'], WAS: ['WSB', 'CAP', 'BAL', 'CHZ', 'CHP'],
};

export function readFavorites(read: Read = localRead): Favorites {
  try {
    const f = JSON.parse(read(FAVORITES_KEY) ?? '{}') as Favorites;
    const str = (v: unknown) => typeof v === 'string' && v ? v.slice(0, 60) : undefined;
    const out: Favorites = {};
    if (str(f.team)) out.team = str(f.team);
    if (str(f.player)) { out.player = str(f.player); if (str(f.playerName)) out.playerName = str(f.playerName); if (str(f.playerTeam)) out.playerTeam = str(f.playerTeam); }
    if (Array.isArray(f.players)) {
      const seen = new Set<string>(), list: FavPlayer[] = [];
      for (const p of f.players as unknown[]) {
        const r = (p ?? {}) as Record<string, unknown>, id = str(r.id), name = str(r.name);
        if (!id || !name || seen.has(id) || list.length >= FAV_PLAYERS_MAX) continue;
        seen.add(id); list.push(str(r.team) ? { id, name, team: str(r.team) } : { id, name });
      }
      // The top pick is the boosted player: when an older save set only `player`, it leads the list.
      if (out.player && list[0]?.id !== out.player) { const i = list.findIndex(p => p.id === out.player); const top = i >= 0 ? list.splice(i, 1)[0] : out.playerName ? { id: out.player, name: out.playerName, ...(out.playerTeam ? { team: out.playerTeam } : {}) } : null; if (top) list.unshift(top); list.length = Math.min(list.length, FAV_PLAYERS_MAX); }
      if (list.length) out.players = list;
    }
    return out;
  } catch { return {}; }
}

export function setFavorites(next: Favorites): void {
  try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(FAVORITES_EVENT));
}

/** Your favourite players, top pick first: the list, or the one favourite an older save kept. */
export function favoritePlayers(f: Favorites = readFavorites()): FavPlayer[] {
  if (f.players?.length) return f.players;
  return f.player && f.playerName ? [{ id: f.player, name: f.playerName, ...(f.playerTeam ? { team: f.playerTeam } : {}) }] : [];
}

/** Favourites with this player list; the first becomes the top pick the wheels favour. */
export function withPlayers(f: Favorites, players: FavPlayer[]): Favorites {
  const list = players.slice(0, FAV_PLAYERS_MAX), top = list[0];
  const { player: _p, playerName: _n, playerTeam: _t, players: _l, ...rest } = f;
  if (!top) return rest;
  return { ...rest, player: top.id, playerName: top.name, ...(top.team ? { playerTeam: top.team } : {}), players: list };
}

/** Your favourite team among these team ids (or the city it played in back then), if it is there. */
export function favoriteTeamIn(teamIds: string[], fav = readFavorites().team): string | undefined {
  if (!fav) return undefined;
  const ids = new Map(teamIds.map(id => [id.toUpperCase(), id]));
  for (const id of [fav, ...(LINEAGE[fav] ?? [])]) { const hit = ids.get(id); if (hit) return hit; }
  return undefined;
}

/** The team a picker starts on: your favourite when it is in the list, else the first. */
export const defaultTeam = (teamIds: string[]) => favoriteTeamIn(teamIds) ?? teamIds[0] ?? '';
