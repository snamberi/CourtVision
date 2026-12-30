import type { FranchiseHistoryRecord, League } from './league';
import type { PlayerSeason } from './types';
import { getPlayerAwardsHistory } from './leagueAnalytics';
import { primaryPosition } from './teamStatus';

/*
 * All-Decade teams: the best players of every ten years, from every career the league knows. Win shares say most of it,
 * and the honours he won in those years the rest. Worked out when it is asked for; nothing is saved.
 */
export type DecadeSpot = 'G' | 'F' | 'C';
export interface DecadeStar { player: PlayerSeason; spot: DecadeSpot; score: number; seasons: number; games: number; ppg: number; rpg: number; apg: number; teams: string[]; honors: string[] }
export interface Decade { start: number; /** Seasons played in it so far, out of ten. */ played: number; done: boolean; best: DecadeStar | null; teams: DecadeStar[][] }

export const startYear = (season: string) => Number(/^\d{4}/.exec(season)?.[0] ?? NaN);
export const decadeOf = (season: string) => Math.floor(startYear(season) / 10) * 10;
const HONOR: Record<string, [points: number, word: string]> = { mvp: [8, 'MVP'], fmvp: [4, 'Finals MVP'], champion: [2.5, 'title'], dpoy: [3, 'Defensive Player of the Year'], allLeague1: [5, 'All-League first team'], allLeague2: [3, ''], allLeague3: [2, ''], allStar: [1.5, 'All-Star'] };
const SHAPE: DecadeSpot[] = ['G', 'G', 'F', 'F', 'C'];
const spotOf = (p: PlayerSeason): DecadeSpot => { const at = primaryPosition(p); return at === 'C' ? 'C' : at === 'PG' || at === 'SG' ? 'G' : 'F'; };
const finite = (n: number | undefined) => n != null && Number.isFinite(n) ? n : 0;

const cache = new WeakMap<FranchiseHistoryRecord[], Decade[]>();
export function allDecadeTeams(league: League, freeAgents: PlayerSeason[] = []): Decade[] {
  const history = league.franchiseHistory;
  if (!history?.length) return [];
  const known = cache.get(history);
  if (known) return known;
  const seasons = new Map<number, Set<string>>();
  for (const h of history) { const d = decadeOf(h.season); if (Number.isFinite(d)) seasons.set(d, (seasons.get(d) ?? new Set()).add(h.season)); }
  type Line = { player: PlayerSeason; ws: number; seasons: number; games: number; pts: number; reb: number; ast: number; teams: Set<string> };
  const lines = new Map<number, Map<string, Line>>(), seen = new Set<string>();
  const add = (p: PlayerSeason) => {
    if (seen.has(p.playerId)) return;
    seen.add(p.playerId);
    for (const c of p.careerHistory ?? []) {
      const d = decadeOf(c.season);
      if (!seasons.get(d)?.has(c.season) || !c.stats.gamesPlayed) continue;
      const of = lines.get(d) ?? new Map<string, Line>();
      const l = of.get(p.playerId) ?? { player: p, ws: 0, seasons: 0, games: 0, pts: 0, reb: 0, ast: 0, teams: new Set<string>() };
      const s = c.stats, made = finite(s.points) + finite(s.oreb) + finite(s.dreb) + finite(s.ast) * 1.4;
      l.ws += c.advanced?.ws != null && Number.isFinite(c.advanced.ws) ? c.advanced.ws : made / 330;
      l.seasons++; l.games += s.gamesPlayed; l.pts += finite(s.points); l.reb += finite(s.oreb) + finite(s.dreb); l.ast += finite(s.ast);
      if (c.teamId) l.teams.add(c.teamId);
      of.set(p.playerId, l); lines.set(d, of);
    }
  };
  for (const t of league.teams) t.seasons.forEach(add);
  freeAgents.forEach(add);
  for (const r of league.retiredPlayers ?? []) if (r.finalSeasonData) add(r.finalSeasonData);
  const out = [...seasons].filter(([, s]) => s.size >= 3).sort((a, b) => b[0] - a[0]).map(([start, played]): Decade => {
    // Honours cost a lookup, so only players with a real case get one.
    const pool = [...(lines.get(start)?.values() ?? [])].sort((a, b) => b.ws - a.ws), of = (spot: DecadeSpot) => pool.filter(l => spotOf(l.player) === spot).slice(0, 22);
    const stars = [...of('G'), ...of('F'), ...of('C')].map((l): DecadeStar => {
      const counts = new Map<string, number>();
      for (const a of getPlayerAwardsHistory(league, l.player.playerId, l.player)) if (HONOR[a.key] && played.has(a.season)) counts.set(a.key, (counts.get(a.key) ?? 0) + 1);
      return { player: l.player, spot: spotOf(l.player), seasons: l.seasons, games: l.games, ppg: l.pts / l.games, rpg: l.reb / l.games, apg: l.ast / l.games, teams: [...l.teams],
        score: l.ws + [...counts].reduce((n, [k, c]) => n + HONOR[k][0] * c, 0),
        honors: ['mvp', 'champion', 'fmvp', 'allStar'].filter(k => counts.has(k)).map(k => { const c = counts.get(k)!, w = HONOR[k][1]; return k === 'allStar' ? `${c}x All-Star` : `${c} ${w}${c > 1 ? 's' : ''}`; }) };
    }).sort((a, b) => b.score - a.score);
    const taken = new Set<DecadeStar>();
    const teams = [0, 1, 2].map(() => SHAPE.flatMap(spot => { const s = stars.find(x => x.spot === spot && !taken.has(x)); if (!s) return []; taken.add(s); return [s]; })).filter(t => t.length === 5);
    return { start, played: played.size, done: played.has([...played].find(s => startYear(s) === start + 9) ?? '-'), best: stars[0] ?? null, teams };
  }).filter(d => d.teams.length);
  cache.set(history, out);
  return out;
}
