import type { League, PlayoffFinish } from './league';
import type { GMLeagueExtras } from './gm';
import type { PlayerSeason, SeasonStatTotals } from './types';
import { jerseysWorn } from './jerseys';

/*
 * Who and what belongs in a franchise's hall: its greatest players and best teams, from every career the league knows,
 * real history included. Worked out when the page opens; nothing is saved.
 */

export interface HallGreat { player: PlayerSeason; number?: number; seasons: number; from: string; to: string; games: number; points: number; ws: number; here: boolean; retired: boolean }
export interface HallTeam { season: string; name?: string; wins: number; losses: number; finish: string | null; stars: { playerId: string; number?: number }[] }

interface Line { player: PlayerSeason; season: string; games: number; points: number; ws: number }
const finite = (n: number | undefined) => n != null && Number.isFinite(n) ? n : 0;

/** Every season anyone played for this team. */
function lines(league: League, extras: GMLeagueExtras | undefined, teamId: string): { rows: Line[]; here: Set<string>; retired: Set<string> } {
  const rows: Line[] = [], seen = new Set<string>(), here = new Set<string>(), retired = new Set<string>();
  const add = (p: PlayerSeason, now: string | null) => {
    if (seen.has(p.playerId)) return;
    seen.add(p.playerId);
    const push = (season: string, s: SeasonStatTotals | undefined, ws: number | undefined) => { if (s && s.gamesPlayed > 0) rows.push({ player: p, season, games: s.gamesPlayed, points: finite(s.points), ws: finite(ws) }); };
    for (const c of p.careerHistory ?? []) {
      if (c.stints?.length) for (const st of c.stints) { if (st.teamId === teamId) push(c.season, st.stats, st.advanced?.ws); }
      else if (c.teamId === teamId) push(c.season, c.stats, c.advanced?.ws);
    }
    if (now === teamId && p.careerHistory?.at(-1)?.season !== p.season) push(p.season, p.seasonStats, undefined);
  };
  for (const t of league.teams) for (const p of t.seasons) { if (t.teamId === teamId) here.add(p.playerId); add(p, t.teamId); }
  for (const p of extras?.freeAgents ?? []) add(p, null);
  for (const r of league.retiredPlayers ?? []) if (r.finalSeasonData) { retired.add(r.playerId); add(r.finalSeasonData, null); }
  return { rows, here, retired };
}

const FINISH: Partial<Record<PlayoffFinish, number>> = { Champion: .3, Finals: .14, 'Conference Finals': .07, 'Second Round': .03 };

export function franchiseHall(league: League, extras: GMLeagueExtras | undefined, teamId: string, seasons: { season: string; wins: number | null; losses: number | null; finish: string | null; teamName?: string; inProgress?: boolean }[], many = 8): { greats: HallGreat[]; best: HallTeam[] } {
  const { rows, here, retired } = lines(league, extras, teamId);
  const totals = new Map<string, HallGreat>();
  for (const r of rows) {
    const g = totals.get(r.player.playerId) ?? { player: r.player, seasons: 0, from: r.season, to: r.season, games: 0, points: 0, ws: 0, here: here.has(r.player.playerId), retired: retired.has(r.player.playerId) };
    g.seasons++; g.games += r.games; g.points += r.points; g.ws += r.ws;
    if (r.season < g.from) g.from = r.season;
    if (r.season > g.to) g.to = r.season;
    totals.set(r.player.playerId, g);
  }
  const number = (p: PlayerSeason) => jerseysWorn(p, { teamId: here.has(p.playerId) ? teamId : null, retired: !here.has(p.playerId) }).filter(j => j.teamId === teamId).sort((a, b) => b.games - a.games)[0]?.number;
  // Win shares say most about what he did here; points settle it where they weren't kept.
  const greats = [...totals.values()].sort((a, b) => (b.ws + b.points / 900) - (a.ws + a.points / 900)).slice(0, many).map(g => ({ ...g, number: number(g.player) }));
  const best = seasons.filter(s => !s.inProgress && s.wins != null && s.losses != null && s.wins + s.losses > 0)
    .map(s => ({ s, score: s.wins! / (s.wins! + s.losses!) + (FINISH[s.finish as PlayoffFinish] ?? 0) })).sort((a, b) => b.score - a.score || b.s.season.localeCompare(a.s.season)).slice(0, 3)
    .map(({ s }) => ({ season: s.season, ...(s.teamName ? { name: s.teamName } : {}), wins: s.wins!, losses: s.losses!, finish: s.finish,
      stars: rows.filter(r => r.season === s.season).sort((a, b) => (b.ws + b.points / 900) - (a.ws + a.points / 900)).slice(0, 5).map(r => ({ playerId: r.player.playerId, number: number(r.player) })) }));
  return { greats, best };
}
