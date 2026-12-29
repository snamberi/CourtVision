import type { League } from './league';
import { computeStandings } from './league';
import type { PlayerSeason } from './types';
import { calculateOverall } from './engine/overall';
import { strengthRanking } from './freeAgentDecision';
import { primaryPosition } from './teamStatus';

/* How front offices see themselves and their players: where the team is headed, who it is built around, who it has too
 * many of. What anyone is worth in a trade is worked out in pricing.ts. */

export type TeamDirection = 'contender' | 'rebuilding' | 'middle';

const directionCache = new WeakMap<League, Map<string, TeamDirection>>();
export function teamDirection(league: League, teamId: string): TeamDirection {
  let map = directionCache.get(league);
  if (!map) {
    map = new Map();
    const ranking = strengthRanking(league), n = Math.max(1, ranking.length);
    const standings = new Map(computeStandings(league).map(r => [r.teamId, r]));
    for (const [i, id] of ranking.entries()) {
      const row = standings.get(id), games = row ? row.wins + row.losses : 0;
      const pct = games >= 10 ? row!.winPct : null;
      // Contending and rebuilding only mean something in a real league; tiny sandboxes stay neutral.
      if (n < 6) { map.set(id, 'middle'); continue; }
      const byStrength = i < Math.round(n * 0.27) ? 'contender' : i >= n - Math.round(n * 0.3) ? 'rebuilding' : 'middle';
      map.set(id, pct == null ? byStrength : pct >= 0.6 ? 'contender' : pct <= 0.38 ? 'rebuilding' : byStrength);
    }
    directionCache.set(league, map);
  }
  return map.get(teamId) ?? 'middle';
}

/**
 * A team's leader: its best player. His own team holds on to him (and asks more for him, see pricing.ts) unless
 * it is tanking (rebuilding) and he is past CORNERSTONE_YOUNG, or he asked out.
 */
const CORNERSTONE_YOUNG = 27;
export function isProtectedCornerstone(p: PlayerSeason, league: League, teamId: string): boolean {
  const team = league.teams.find(t => t.teamId === teamId);
  if (!team || !team.seasons.some(s => s.playerId === p.playerId)) return false;
  if (p.morale?.tradeRequest) return false;
  const overall = calculateOverall(p);
  if (team.seasons.some(s => s.playerId !== p.playerId && calculateOverall(s) > overall)) return false;
  return teamDirection(league, teamId) !== 'rebuilding' || p.age <= CORNERSTONE_YOUNG;
}
/** The one youngster a team that isn't chasing a title builds around. */
export function isUntouchableProspect(p: PlayerSeason, league: League, teamId: string): boolean {
  const potential = (x: PlayerSeason) => x.development?.potential ?? 0;
  if (p.age > 22 || potential(p) < 82 || p.morale?.tradeRequest || teamDirection(league, teamId) === 'contender') return false;
  const team = league.teams.find(t => t.teamId === teamId);
  return !!team?.seasons.some(s => s.playerId === p.playerId) && !team.seasons.some(s => s.age <= 22 && s.playerId !== p.playerId && potential(s) > potential(p));
}

/** Everyone's Overall by position on a team, best first. */
const depthCache = new WeakMap<League['teams'][number], Map<string, { id: string; overall: number }[]>>();
function depthAt(team: League['teams'][number], position: string) {
  let chart = depthCache.get(team);
  if (!chart) {
    chart = new Map();
    for (const s of team.seasons) { const at = primaryPosition(s); chart.set(at, [...(chart.get(at) ?? []), { id: s.playerId, overall: calculateOverall(s) }]); }
    for (const list of chart.values()) list.sort((a, b) => b.overall - a.overall);
    depthCache.set(team, chart);
  }
  return chart.get(position) ?? [];
}
/**
 * How a player fits what a team has at his position: a clear upgrade on its best man there is worth a little more, a
 * third or fourth man behind better ones much less. A team lets go of its own extra bodies a little cheaper too.
 */
export function rosterFit(p: PlayerSeason, league: League, teamId: string): number {
  const team = league.teams.find(t => t.teamId === teamId);
  if (!team || team.seasons.length < 8) return 1;
  const overall = calculateOverall(p), mine = team.seasons.some(s => s.playerId === p.playerId);
  const others = depthAt(team, primaryPosition(p)).filter(s => s.id !== p.playerId), better = others.filter(s => s.overall >= overall).length;
  if (mine) return better >= 3 ? 0.88 : better === 2 ? 0.95 : 1;
  if (better === 0) return overall - (others[0]?.overall ?? 0) >= 5 && overall >= 60 ? 1.06 : 1;
  return better >= 3 ? 0.72 : better === 2 ? 0.86 : 1;
}
/** Where a player stands in his league, 0 (the last man) to 1 (the best): leagues with made-up players have their own stars. */
const standingCache = new WeakMap<League['teams'], number[]>();
export function leagueStanding(p: PlayerSeason, league: League): number {
  let all = standingCache.get(league.teams);
  if (!all) { all = league.teams.flatMap(t => t.seasons.map(calculateOverall)).sort((a, b) => a - b); standingCache.set(league.teams, all); }
  const overall = calculateOverall(p);
  let low = 0, high = all.length;
  while (low < high) { const mid = (low + high) >> 1; if (all[mid] < overall) low = mid + 1; else high = mid; }
  return all.length > 1 ? Math.min(1, low / (all.length - 1)) : 1;
}
