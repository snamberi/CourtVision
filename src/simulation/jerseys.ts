import type { League, LeagueTeam } from './league';
import type { PlayerSeason, SeasonStatTotals } from './types';
import { plausibleJerseyNumber, realJerseyNumber } from '../history/jerseyNumbers';
import { formatSeason, formatSeasonYear } from './calendar';

/*
 * Every jersey a player has worn: one for each team and number. A past season keeps its number only when it differs
 * from the last one kept (`no` on the season or on a mid-season stint), so an unchanged number costs a save nothing.
 * Seasons from before that come from the real numbers where they're known, and otherwise from the number he wears in
 * the game, marked `guess` for a real player so no page passes it off as a fact.
 */

export interface WornJersey {
  teamId: string;
  /** The team's name back then (SEA), when it isn't today's. */
  label?: string;
  number: number;
  seasons: string[];
  games: number;
  /** The one he wears now. */
  current: boolean;
  /** Some of it is real history whose number isn't on record: this is the one the game gives him. */
  guess: boolean;
}

/** What a season that just ended has to remember about his number: nothing while it stays the same. */
export function numberNote(p: PlayerSeason): { no?: number } {
  if (p.jerseyNumber == null) return {};
  const last = [...(p.careerHistory ?? [])].reverse().find(c => c.no != null)?.no;
  return last === p.jerseyNumber ? {} : { no: p.jerseyNumber };
}

/** The oldest number this save knows: what he wore before the first one kept. */
const firstKnown = (p: PlayerSeason) => (p.careerHistory ?? []).flatMap(c => [...(c.stints ?? []).map(s => s.no), c.no]).find(n => n != null) ?? p.seasonStints?.find(s => s.no != null)?.no ?? p.jerseyNumber ?? undefined;

/** Gives him a new number. The seasons behind him keep the old one. */
export function changeNumber(p: PlayerSeason, number: number): PlayerSeason {
  if (number === p.jerseyNumber) return p;
  const past = p.careerHistory ?? [], old = p.jerseyNumber;
  const careerHistory = old != null && past.length && !past.some(c => c.no != null) ? [...past.slice(0, -1), { ...past.at(-1)!, no: old }] : p.careerHistory;
  return { ...p, jerseyNumber: number, ...(careerHistory ? { careerHistory } : {}) };
}

const played = (s: SeasonStatTotals | undefined) => (s?.gamesPlayed ?? 0) > 0;

export function jerseysWorn(p: PlayerSeason, now?: { teamId: string | null; retired?: boolean }): WornJersey[] {
  const out = new Map<string, WornJersey>();
  const realId = p.real?.id;
  const add = (teamId: string | null | undefined, label: string | undefined, season: string, games: number, number: number | undefined, guess: boolean, current = false) => {
    if (!teamId || number == null) return;
    const key = `${teamId}|${label ?? ''}|${number}`;
    const j = out.get(key) ?? { teamId, ...(label ? { label } : {}), number, seasons: [], games: 0, current: false, guess };
    if (!j.seasons.includes(season)) j.seasons.push(season);
    j.games += games;
    j.current ||= current;
    j.guess ||= guess;
    out.set(key, j);
  };
  const first = firstKnown(p);
  const unknown = (team: string | null, season: string): [number | undefined, boolean] => {
    const real = realId ? realJerseyNumber(realId, team, Number(formatSeasonYear(season))) : undefined;
    return real != null ? [real, false] : [first ?? (realId ? plausibleJerseyNumber(realId) : undefined), !!realId];
  };
  let kept: number | undefined;
  for (const c of p.careerHistory ?? []) {
    kept = c.no ?? kept;
    const rows = c.stints?.length ? c.stints : [{ teamId: c.teamId, teamLabel: c.teamLabel, stats: c.stats, no: undefined }];
    for (const r of rows) {
      if (!played(r.stats) && !(c === p.careerHistory!.at(-1) && played(c.playoffStats))) continue;
      const known = r.no ?? kept;
      const [number, guess] = known != null ? [known, false] : unknown(r.teamLabel ?? r.teamId, c.season);
      add(r.teamId, r.teamLabel, c.season, r.stats.gamesPlayed, number, guess);
    }
  }
  // This season: the teams he has left, then the shirt on his back.
  let closed = 0;
  for (const s of p.seasonStints ?? []) { closed += s.stats.gamesPlayed; add(s.teamId, undefined, p.season, s.stats.gamesPlayed, s.no ?? p.jerseyNumber, false); }
  const teamId = now?.retired ? null : now ? now.teamId : p.teamId;
  add(teamId, undefined, p.season, Math.max(0, (p.seasonStats?.gamesPlayed ?? 0) - closed), p.jerseyNumber, false, true);
  return [...out.values()];
}

/** When he wore a number for a team, first season to last. Null when the league doesn't know. */
export function wornYears(league: League, freeAgents: PlayerSeason[], teamId: string, playerId: string, number: number): string | null {
  const here = league.teams.find(t => t.seasons.some(p => p.playerId === playerId)), gone = league.retiredPlayers?.find(r => r.playerId === playerId)?.finalSeasonData;
  const p = here?.seasons.find(s => s.playerId === playerId) ?? freeAgents.find(s => s.playerId === playerId) ?? gone;
  const seasons = p && jerseysWorn(p, { teamId: here?.teamId ?? null, retired: !here && p === gone }).filter(j => j.teamId === teamId && j.number === number && !j.guess).flatMap(j => j.seasons).sort();
  return seasons?.length ? seasons[0] === seasons.at(-1) ? formatSeason(seasons[0]) : `${formatSeason(seasons[0])} to ${formatSeason(seasons.at(-1)!)}` : null;
}

/** The number he is remembered by with a team: the one he wore there the longest. */
export function numberWith(p: PlayerSeason, teamId: string): number | undefined {
  return jerseysWorn(p, { teamId: null, retired: true }).filter(j => j.teamId === teamId).sort((a, b) => b.games - a.games || b.seasons.length - a.seasons.length)[0]?.number;
}

export const isRetired = (team: LeagueTeam | undefined, number: number, playerId: string) => !!team?.retiredJerseys?.some(j => j.number === number && j.playerId === playerId);

const COMMON = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 20, 21, 22, 23, 24, 25, 30, 31, 32, 33, 34, 35, 40, 41, 42, 44, 45, 50, 55];

/**
 * A player who joins a team: the number he had there before, his real one with that team, or his own. When a teammate
 * wears it or it hangs in the rafters (for someone else), he takes the next free one. Your own Career player never changes.
 */
export function numberOnJoining(p: PlayerSeason, team: LeagueTeam, season: string | undefined): PlayerSeason {
  if (p.careerPlayer) return p;
  const before = numberWith(p, team.teamId);
  const real = p.real ? realJerseyNumber(p.real.id, team.teamId, Number(formatSeasonYear(season ?? p.season))) : undefined;
  const wish = before ?? real ?? p.jerseyNumber;
  if (wish == null) return p;
  const blocked = new Set([...team.seasons.filter(s => s.playerId !== p.playerId).map(s => s.jerseyNumber), ...(team.retiredJerseys ?? []).filter(j => j.playerId !== p.playerId).map(j => j.number)]);
  let number = wish;
  if (blocked.has(wish)) {
    const own = p.jerseyNumber;
    const from = COMMON.findIndex(n => n >= wish);
    const order = [...(own != null ? [own] : []), ...COMMON.slice(Math.max(0, from)), ...COMMON.slice(0, Math.max(0, from)), ...Array.from({ length: 100 }, (_, n) => n)];
    number = order.find(n => !blocked.has(n)) ?? wish;
  }
  return changeNumber(p, number);
}

/** Everyone who joined a team between two moments gets his number there. Players already on it keep theirs. */
export function numberNewcomers(before: League, after: League): League {
  let changed = false;
  const teams = after.teams.map(t => {
    const old = before.teams.find(x => x.teamId === t.teamId);
    if (!old || old.seasons === t.seasons) return t;
    const was = new Set(old.seasons.map(s => s.playerId));
    let team = t;
    for (const p of t.seasons) {
      if (was.has(p.playerId)) continue;
      const next = numberOnJoining(p, team, after.season);
      if (next !== p) { team = { ...team, seasons: team.seasons.map(s => s.playerId === p.playerId ? next : s) }; changed = true; }
    }
    return team;
  });
  return changed ? { ...after, teams } : after;
}

export interface NumberWearer { player: PlayerSeason; status: 'active' | 'free' | 'retired'; jerseys: WornJersey[]; games: number; points: number; hangs: string[] }
/** Everyone who wore each number, for any team, greatest first. Real history whose number isn't on record is left out. */
const lineages = new WeakMap<League['teams'], Map<number, NumberWearer[]>>();
export function numberLineage(league: League, freeAgents: PlayerSeason[], number: number): NumberWearer[] {
  let index = lineages.get(league.teams);
  if (!index) {
    index = new Map();
    const hung = new Set(league.teams.flatMap(t => (t.retiredJerseys ?? []).map(j => `${t.teamId}|${j.number}|${j.playerId}`))), seen = new Set<string>();
    const add = (player: PlayerSeason, status: NumberWearer['status'], now: string | null) => {
      if (seen.has(player.playerId)) return;
      seen.add(player.playerId);
      const by = new Map<number, WornJersey[]>();
      for (const j of jerseysWorn(player, { teamId: now, retired: status === 'retired' })) if (!j.guess) by.set(j.number, [...(by.get(j.number) ?? []), j]);
      const points = new Map([...(player.careerHistory ?? []), ...(player.seasonStats ? [{ season: player.season, stats: player.seasonStats }] : [])].map(c => [c.season, c.stats.points] as const));
      for (const [n, jerseys] of by) index!.set(n, [...(index!.get(n) ?? []), { player, status, jerseys, games: jerseys.reduce((a, j) => a + j.games, 0),
        points: Math.round([...new Set(jerseys.flatMap(j => j.seasons))].reduce((a, s) => a + (Number.isFinite(points.get(s)) ? points.get(s)! : 0), 0)), hangs: jerseys.filter(j => hung.has(`${j.teamId}|${n}|${player.playerId}`)).map(j => j.teamId) }]);
    };
    for (const t of league.teams) for (const p of t.seasons) add(p, 'active', t.teamId);
    for (const p of freeAgents) add(p, 'free', null);
    for (const r of league.retiredPlayers ?? []) if (r.finalSeasonData) add(r.finalSeasonData, 'retired', null);
    for (const rows of index.values()) rows.sort((a, b) => b.points - a.points || b.games - a.games);
    lineages.set(league.teams, index);
  }
  return index.get(number) ?? [];
}

/** Everyone who ever wore this team's jersey, with those jerseys: today's players, free agents, other teams' and the retired. */
export function woreTheJersey(league: League, freeAgents: PlayerSeason[], teamId: string): { player: PlayerSeason; status: 'here' | 'away' | 'retired'; jerseys: WornJersey[] }[] {
  const rows: { player: PlayerSeason; status: 'here' | 'away' | 'retired'; jerseys: WornJersey[] }[] = [];
  const add = (player: PlayerSeason, status: 'here' | 'away' | 'retired', now: string | null) => {
    const jerseys = jerseysWorn(player, { teamId: now, retired: status === 'retired' }).filter(j => j.teamId === teamId);
    if (jerseys.length) rows.push({ player, status, jerseys });
  };
  for (const t of league.teams) for (const p of t.seasons) add(p, t.teamId === teamId ? 'here' : 'away', t.teamId);
  for (const p of freeAgents) add(p, 'away', null);
  for (const r of league.retiredPlayers ?? []) if (r.finalSeasonData) add(r.finalSeasonData, 'retired', null);
  const games = (r: typeof rows[number]) => r.jerseys.reduce((n, j) => n + j.games, 0);
  return rows.sort((a, b) => games(b) - games(a));
}
