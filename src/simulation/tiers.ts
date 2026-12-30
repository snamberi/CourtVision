import type { League, LeagueTeam, ScheduledGame, StandingsRow } from './league';
import { computeStandings, generateSeasonSchedule } from './league';
import { calculateOverall } from './engine/overall';

/*
 * Promotion and relegation, as an option (League settings > Season and games; off unless you choose it).
 *
 * The league splits into two or three divisions with their own tables and schedules. Only the First Division plays for
 * the title. Every summer the best teams of a lower division swap places with the worst of the one above, and a lower
 * division earns less money. Conferences wait on the side and come back when the option is switched off.
 * Saved: one digit for a team below the First Division, the conferences to give back, and who moved each summer.
 */
export interface Tiers { n: 2 | 3; conf: Record<string, [string?, string?]>; log: { season: string; up: string[]; down: string[] }[] }
export const TIER_NAMES = ['First Division', 'Second Division', 'Third Division'] as const;
export const tierOf = (team: Pick<LeagueTeam, 'tier'> | undefined): 1 | 2 | 3 => team?.tier ?? 1;
/** How many divisions a league of this size can have: 1 means it can't. */
export const maxTiers = (league: League): 1 | 2 | 3 => league.online || league.worldLeague || league.rebuildChallenge || league.scenarioChallenge || league.decade || league.teams.length < 12 ? 1 : league.teams.length < 24 ? 2 : 3;
/** The table your team plays in: its division, or everyone. */
export function tableFor(league: League, teamId: string | null | undefined, rows = computeStandings(league)): StandingsRow[] {
  if (!league.tiers) return rows;
  const mine = tierOf(league.teams.find(t => t.teamId === teamId)), of = new Map(league.teams.map(t => [t.teamId, tierOf(t)]));
  return rows.filter(r => of.get(r.teamId) === mine);
}
export const divisionTables = (league: League): StandingsRow[][] => { const rows = computeStandings(league), of = new Map(league.teams.map(t => [t.teamId, tierOf(t)])); return ([1, 2, 3] as const).map(n => rows.filter(r => of.get(r.teamId) === n)).filter(t => t.length); };
/** Two teams move each way in a small division, three in a full one. */
export const movers = (upper: number, lower: number) => Math.min(upper, lower) >= 10 ? 3 : 2;
/** Where this team would go if the season ended now. */
export function headed(league: League, teamId: string): 'up' | 'down' | null {
  if (!league.tiers) return null;
  const tables = divisionTables(league), at = tables.findIndex(t => t.some(r => r.teamId === teamId)), table = tables[at], place = table?.findIndex(r => r.teamId === teamId) ?? -1;
  if (place < 0) return null;
  if (at > 0 && place < movers(tables[at - 1].length, table.length)) return 'up';
  return at < tables.length - 1 && place >= table.length - movers(table.length, tables[at + 1].length) ? 'down' : null;
}
/** The First Division has the title to itself: eight teams in the playoffs, four in a small one. */
export const titleField = (league: League) => { const rows = divisionTables(league)[0] ?? []; return { rows, size: (rows.length >= 8 ? 8 : 4) as 4 | 8 }; };
/** What a division earns next to the First. */
export const tierMoney = (team: Pick<LeagueTeam, 'tier'>) => [1, 0.86, 0.75][tierOf(team) - 1];

function place(league: League, order: string[], n: 2 | 3): LeagueTeam[] {
  const each = 2 * Math.max(1, Math.round(order.length / n / 2)), tier = new Map(order.map((id, i) => [id, Math.min(n, Math.floor(i / each) + 1)]));
  return league.teams.map(t => withTier(t, tier.get(t.teamId) ?? n));
}
const withTier = (t: LeagueTeam, n: number): LeagueTeam => { const { tier: _t, conferenceId: _c, divisionId: _d, ...rest } = t; return n > 1 ? { ...rest, tier: n as 2 | 3 } : rest; };
const strength = (t: LeagueTeam) => t.seasons.map(calculateOverall).sort((a, b) => b - a).slice(0, 8).reduce((a, b) => a + b, 0);
/** Every division's own schedule, side by side. */
export function tierSchedule(league: League, games: number): ScheduledGame[] {
  if (!league.tiers) return generateSeasonSchedule(league.teams.map(t => t.teamId), games);
  const all = ([1, 2, 3] as const).flatMap(n => { const ids = league.teams.filter(t => tierOf(t) === n).map(t => t.teamId); return ids.length > 1 ? generateSeasonSchedule(ids, games) : []; });
  return all.sort((a, b) => a.round - b.round).map((g, i) => ({ ...g, id: `s${i}` }));
}
/** Before a new schedule: moves teams up and down, or starts or ends the divisions if the option changed. */
export function settleTiers(league: League): League {
  const want = Math.min(league.rulesSettings?.divisions ?? 1, maxTiers(league)) as 1 | 2 | 3, now = league.tiers;
  if (want === 1) {
    if (!now) return league;
    const { tiers: _gone, ...rest } = league;
    return { ...rest, teams: league.teams.map(t => { const [c, d] = now.conf[t.teamId] ?? []; return { ...withTier(t, 1), ...(c ? { conferenceId: c as 'east' | 'west' } : {}), ...(d ? { divisionId: d } : {}) }; }) };
  }
  const rows = computeStandings(league), played = rows.some(r => r.wins + r.losses > 0);
  if (!now || now.n !== want) {
    const order = played ? rows.map(r => r.teamId) : [...league.teams].sort((a, b) => strength(b) - strength(a)).map(t => t.teamId);
    // Three divisions become two (or back) by where teams stood: division first, then table.
    if (now) { const of = new Map(league.teams.map(t => [t.teamId, tierOf(t)])); order.sort((a, b) => of.get(a)! - of.get(b)!); }
    const conf = now?.conf ?? Object.fromEntries(league.teams.filter(t => t.conferenceId).map(t => [t.teamId, [t.conferenceId, t.divisionId] as [string?, string?]]));
    return { ...league, cup: undefined, teams: place(league, order, want), tiers: { n: want, conf, log: now?.log ?? [] } };
  }
  if (!played) return league;
  const go = new Map(league.teams.map(t => [t.teamId, headed(league, t.teamId)])), ids = (d: 'up' | 'down') => rows.map(r => r.teamId).filter(id => go.get(id) === d), up = ids('up'), down = ids('down');
  // A team that joined the league this summer starts at the bottom.
  const known = new Set(league.schedule.flatMap(g => [g.homeTeamId, g.awayTeamId]));
  const ended = `${Number.parseInt(league.season ?? '2026', 10) - 1}`; // the new season has its name already
  return { ...league, cup: undefined, teams: league.teams.map(t => withTier(t, !known.has(t.teamId) ? want : tierOf(t) + (go.get(t.teamId) === 'up' ? -1 : go.get(t.teamId) === 'down' ? 1 : 0))),
    tiers: { ...now, log: [...now.log, { season: ended, up, down }].slice(-30) } };
}
/** Whether the option can start right now: nobody has played yet. */
export const tiersStartNow = (league: League) => (league.seasonPhase ?? 'regular_season') === 'regular_season' && !league.schedule.some(g => g.played);
export function startTiers(league: League): League {
  const games = league.teams[0] ? league.schedule.filter(g => g.homeTeamId === league.teams[0].teamId || g.awayTeamId === league.teams[0].teamId).length || 82 : 82, set = settleTiers(league);
  return set === league ? league : { ...set, schedule: tierSchedule(set, games), ...(set.frontOffice ? { frontOffice: { ...set.frontOffice, goals: [], goalsSeason: undefined } } : {}) };
}
