import type { PlayerSeason } from './types';
import type { League } from './league';
import { calculateOverall } from './engine/overall';
import { rescaleToOverall } from '../history/realPlayers';
import { appendHistoryEvent } from './playerHistory';

/* Two-way contracts: up to two young players per team play in the G League. They are not part of the 15-man roster,
 * suit up for NBA games only when called up, are not playoff eligible, and develop faster from the G League minutes.
 * The deal is with that team alone: a player who leaves (trade, waiver, free agency, sandbox move) is on a standard contract
 * wherever he goes, so nobody can arrive as a third one. */

export const TWO_WAY_SLOTS = 2;
export const TWO_WAY_MAX_AGE = 25;
export const TWO_WAY_MAX_OVERALL = 62;

/** Open two-way slots, never below zero. */
export const twoWayRoom = (team: { seasons: PlayerSeason[] }) => Math.max(0, TWO_WAY_SLOTS - team.seasons.filter(p => p.twoWay).length);

/** Ends his two-way deal because he changes teams. */
export const offTwoWay = (p: PlayerSeason): PlayerSeason => (p.twoWay || p.calledUp != null ? { ...p, twoWay: undefined, calledUp: undefined } : p);

/** Saves from before two-way deals ended with a move can hold a team with too many: the newest ones become standard contracts. */
export function capTwoWays(league: League): League {
  if (league.teams.every(t => t.seasons.filter(p => p.twoWay).length <= TWO_WAY_SLOTS)) return league;
  return { ...league, teams: league.teams.map(t => { let used = 0; return { ...t, seasons: t.seasons.map(p => (p.twoWay && ++used > TWO_WAY_SLOTS ? offTwoWay(p) : p)) }; }) };
}

export function twoWayEligible(p: PlayerSeason): boolean {
  return p.age <= TWO_WAY_MAX_AGE && calculateOverall(p) <= TWO_WAY_MAX_OVERALL && !p.careerPlayer && !p.stick;
}

/** Why a player can't be moved to a two-way deal right now, or null when he can. */
export function twoWayBlocker(team: { seasons: PlayerSeason[] }, p: PlayerSeason): string | null {
  if (p.twoWay) return null;
  if (!twoWayEligible(p)) return `Two-way deals are for players ${TWO_WAY_MAX_AGE} or younger rated ${TWO_WAY_MAX_OVERALL} or lower.`;
  if (!twoWayRoom(team)) return `Both two-way slots are full (${TWO_WAY_SLOTS} per team).`;
  return null;
}

/** Moves a player onto (or off) a two-way deal. Leaving a two-way deal also ends any call-up. */
export function setTwoWay(league: League, teamId: string, playerId: string, on: boolean): League {
  const team = league.teams.find(t => t.teamId === teamId), p = team?.seasons.find(s => s.playerId === playerId);
  if (!team || !p || (on && twoWayBlocker(team, p))) return league;
  const next = appendHistoryEvent(on ? { ...p, twoWay: true, calledUp: false } : { ...p, twoWay: undefined, calledUp: undefined },
    'signed', on ? `Moved to a two-way contract with ${team.name} (G League)` : `Converted to a standard contract with ${team.name}`, teamId);
  // From here his deal decides whether he is up or down, not the list of players you sent down.
  const g = league.gLeague, down = on && g?.teamId === teamId && g.down?.includes(playerId) ? g.down.filter(id => id !== playerId) : null;
  return { ...league, ...(down ? { gLeague: { ...g!, down: down.length ? down : undefined } } : {}), teams: league.teams.map(t => t === team ? { ...t, seasons: t.seasons.map(s => s === p ? next : s) } : t) };
}

export function setCalledUp(league: League, teamId: string, playerId: string, calledUp: boolean): League {
  return { ...league, teams: league.teams.map(t => t.teamId !== teamId ? t : { ...t, seasons: t.seasons.map(p => (p.playerId === playerId && p.twoWay ? { ...p, calledUp } : p)) }) };
}

/** Roster spots that count toward the 15-man limit (two-way players do not). */
export const standardRosterCount = (team: { seasons: PlayerSeason[] }) => team.seasons.filter(p => !p.twoWay).length;

/** End-of-season G League bump: young two-way players gain one to two more points than they otherwise would. */
export function gLeagueGrowth(before: PlayerSeason, developed: PlayerSeason): PlayerSeason {
  if (before.age > TWO_WAY_MAX_AGE) return developed;
  const was = calculateOverall(before), now = calculateOverall(developed);
  const bonus = before.age <= 21 ? 2 : 1;
  return rescaleToOverall(developed, Math.max(now, was) + bonus);
}
