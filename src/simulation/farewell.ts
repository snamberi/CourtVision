import type { League, RetiredPlayerRecord } from './league';
import type { PlayerSeason } from './types';
import { buildHallOfFameCase, HOF_THRESHOLD } from './hallOfFame';
import { careerSummary } from './careerStats';
import { jerseysWorn, numberWith, isRetired, type WornJersey } from './jerseys';
import { jerseyHonorFor } from './jerseyRetirement';

/* Who gets a ceremony when a summer's retirements are in: legends of the league, and players who gave your team their best years. */
export interface Farewell {
  player: PlayerSeason; record: RetiredPlayerRecord;
  /** The team that honours him: yours if he gave it enough, otherwise the one he belonged to. */
  teamId: string; yours: boolean; number?: number; hangs: boolean;
  legend: boolean; seasons: number; games: number; points: number; honors: string[]; jerseys: WornJersey[];
}
export function farewellOf(league: League, record: RetiredPlayerRecord, yourTeamId: string | null): Farewell | null {
  const player = record.finalSeasonData, career = player?.careerHistory ?? [];
  if (!player || record.preStart || career.length < 4) return null;
  const years = (id: string) => career.filter(c => c.teamId === id || c.stints?.some(s => s.teamId === id)).length;
  const total = careerSummary(player).totals, kase = buildHallOfFameCase(player, record, league), legend = kase.score >= HOF_THRESHOLD, here = yourTeamId ? years(yourTeamId) : 0;
  const yours = !!yourTeamId && (here >= 6 && kase.score >= 45 || legend && here >= 3), main = jerseyHonorFor(league, record)?.teamId ?? [...new Set(career.map(c => c.teamId).filter((t): t is string => !!t))].sort((a, b) => years(b) - years(a))[0];
  if (!legend && !yours || !main) return null;
  const teamId = yours ? yourTeamId! : main, number = numberWith(player, teamId), team = league.teams.find(t => t.teamId === teamId);
  return { player, record, teamId, yours, number, hangs: number != null && isRetired(team, number, player.playerId), legend, seasons: career.length, games: total.gamesPlayed, points: Math.round(total.points), honors: kase.resume.slice(0, 4), jerseys: jerseysWorn(player, { teamId: null, retired: true }) };
}
/** This summer's farewells, yours first, then the greatest: at most three. */
export function summerFarewells(league: League, yourTeamId: string | null, retired: RetiredPlayerRecord[]): Farewell[] {
  return retired.flatMap(r => farewellOf(league, r, yourTeamId) ?? []).sort((a, b) => Number(b.yours) - Number(a.yours) || b.points - a.points).slice(0, 3);
}
