import type { League, LeagueTeam } from './league';
import type { PlayerSeason } from './types';
import type { PlayerStatLine } from './boxscore';
import { defaultCoachTendencies } from './league';
import { generatePlayer } from './leagueGenerator';
import { simulateBackgroundGame } from './engine/backgroundGame';
import { calculateOverall } from './engine/overall';
import { rescaleToOverall } from '../history/realPlayers';
import { previousSeasonsPlayed } from './rookieEligibility';
import { RNG } from './engine/rng';

/*
 * Your G League team: 34 real games a season, played alongside your NBA schedule by the same engine that plays the
 * rest of the league. Your two-way players and the young ones you send down get the big minutes; the rest of both
 * teams are G League regulars made up on the spot, so nothing about them is saved. What is saved is each score, and one
 * line of totals per prospect. How much he played and how well decides how much he grows next summer.
 */
export const G_GAMES = 34, MAX_DOWN = 3;
/** gp, min, pts, reb, ast, stl, blk, tov, fgm, fga, tpm, tpa */
export type GLine = number[];
export interface GLeagueSeason {
  season: string; teamId: string;
  /** Games handled so far, the ones without a prospect of yours included. */ n: number;
  games: [opponent: string, us: number, them: number][];
  lines: Record<string, GLine>;
  /** Players on standard contracts you sent down. */ down?: string[];
  /** The best scoring night: who, how many, in which of `games`. */ high?: [string, number, number];
}

const seedOf = (key: string) => { let h = 2166136261; for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const gLeagueOf = (league: League, teamId: string | null | undefined): GLeagueSeason | undefined => (league.gLeague && league.gLeague.teamId === teamId && league.gLeague.season === league.season ? league.gLeague : undefined);
/** On assignment tonight: a standard-contract player you sent down. */
export const isSentDown = (league: League, teamId: string, playerId: string) => !!gLeagueOf(league, teamId)?.down?.includes(playerId);
export const canSendDown = (p: PlayerSeason) => !p.twoWay && !p.careerPlayer && p.age <= 24 && previousSeasonsPlayed(p) <= 2;
/** Everyone of yours who plays there right now. */
export const prospectsOf = (league: League, team: LeagueTeam): PlayerSeason[] => team.seasons.filter(p => (p.twoWay && !p.calledUp) || isSentDown(league, team.teamId, p.playerId));

export function sendDown(league: League, teamId: string, playerId: string, down: boolean): League {
  const team = league.teams.find(t => t.teamId === teamId), p = team?.seasons.find(s => s.playerId === playerId);
  const now = gLeagueOf(league, teamId) ?? blank(league, teamId), list = (now.down ?? []).filter(id => id !== playerId && team?.seasons.some(s => s.playerId === id));
  if (down) { if (!p || !canSendDown(p) || list.length >= MAX_DOWN) return league; list.push(playerId); }
  const next = { ...now };
  if (list.length) next.down = list; else delete next.down;
  return { ...league, gLeague: next };
}
/** NBA games your team has played, out of its schedule. */
function progress(league: League, teamId: string): { played: number; all: number } {
  let played = 0, all = 0;
  for (const g of league.schedule) if (g.homeTeamId === teamId || g.awayTeamId === teamId) { all++; if (g.played) played++; }
  return { played, all };
}
/** A season you join halfway has only its remaining games. */
const blank = (league: League, teamId: string): GLeagueSeason => { const { played, all } = progress(league, teamId); return { season: league.season ?? '', teamId, n: all ? Math.floor(played / all * G_GAMES) : 0, games: [], lines: {} }; };

const crew = new Map<string, PlayerSeason[]>();
/** Eleven G League regulars for one team this season, the same ones every time. */
function regulars(league: League, teamId: string): PlayerSeason[] {
  const key = `${league.season}|${teamId}`;
  let list = crew.get(key);
  if (!list) {
    const rng = new RNG(seedOf(`gl|${key}`)), level = 47 + rng.next() * 7;
    list = Array.from({ length: 11 }, (_, i) => { const p = generatePlayer(`GL ${teamId} ${i + 1}`, league.season ?? '2026', teamId, 22 + rng.nextInt(7), rng.nextInt(1000), rng, { caliber: Math.round(level + (rng.next() - 0.5) * 12 - i * 0.6) }); return rescaleToOverall(p, Math.round(level + 3 - i * 0.9 + (rng.next() - 0.5) * 5)); });
    if (crew.size > 60) crew.clear();
    crew.set(key, list);
  }
  return list;
}
const squad = (list: PlayerSeason[], prospects = 0) => list.map((p, i) => ({ ...p, rotationRole: i < 5 ? 'starter' as const : 'bench' as const,
  minutes: { mode: 'TARGET' as const, target: i < prospects ? 34 : Math.max(8, Math.round((240 - 34 * prospects) / Math.max(1, 10 - prospects) * (i < 5 ? 1.2 : 0.85))) } }));
const read = (l: PlayerStatLine): GLine => [1, l.minutes, l.points, l.oreb + l.dreb, l.ast, l.stl, l.blk, l.tov, l.fgm, l.fga, l.tpm, l.tpa];

/** Plays every G League game that is due by now. Returns the same league when there is nothing to play. */
export function catchUpGLeague(league: League, teamId: string | null | undefined, finish = false): League {
  const team = teamId ? league.teams.find(t => t.teamId === teamId) : undefined;
  if (!team || league.teams.length < 2) return league;
  const { played, all } = progress(league, team.teamId);
  if (!all) return league;
  const known = gLeagueOf(league, team.teamId), due = finish && played >= all ? G_GAMES : Math.floor(played / all * G_GAMES);
  // The page and this season's file start with the first prospect.
  const down = prospectsOf(league, team).filter(p => !((league.injuries?.[p.playerId]?.gamesRemaining ?? 0) > 0)).sort((a, b) => calculateOverall(b) - calculateOverall(a)).slice(0, 5);
  if (!known && !down.length) return league;
  const now = known ?? blank(league, team.teamId);
  if (due <= now.n) return known ? league : { ...league, gLeague: now };
  if (!down.length) return { ...league, gLeague: { ...now, n: due } };
  const next: GLeagueSeason = { ...now, games: [...now.games], lines: { ...now.lines } }, others = league.teams.filter(t => t.teamId !== team.teamId);
  const coach = { ...defaultCoachTendencies(), rotationDepth: 10 }, mine = squad([...down, ...regulars(league, team.teamId)].slice(0, 10), down.length), ids = new Set(down.map(p => p.playerId));
  for (; next.n < due; next.n++) {
    const seed = seedOf(`gl|${league.season}|${team.teamId}|${next.n}`), foe = others[seed % others.length].teamId, home = seed % 2 === 0;
    const us = { teamId: team.teamId, seasons: mine, coach, chemistry: 50 }, them = { teamId: foe, seasons: squad(regulars(league, foe).slice(0, 10)), coach, chemistry: 50 };
    const { result } = simulateBackgroundGame({ capture: 'simulation', home: home ? us : them, away: home ? them : us, settings: { ...league.settings, seed, teamChemistryEnabled: false, injuriesEnabled: false }, rules: league.rulesSettings }, true);
    const box = home ? result.homeBox : result.awayBox;
    next.games.push([foe, home ? result.homeScore : result.awayScore, home ? result.awayScore : result.homeScore]);
    for (const l of Object.values(box.players)) {
      if (!ids.has(l.playerId) || !(l.minutes > 0)) continue;
      const row = read(l), old = next.lines[l.playerId];
      next.lines[l.playerId] = row.map((v, i) => Math.round((v + (old?.[i] ?? 0)) * 10) / 10);
      if (l.points > (next.high?.[1] ?? 0)) next.high = [l.playerId, l.points, next.games.length - 1];
    }
  }
  return { ...league, gLeague: next };
}

export interface GPerGame { gp: number; min: number; pts: number; reb: number; ast: number; fg: number; tp: number; /** Game score per 36 minutes: about 10 is a regular there. */ form: number }
export function perGame(l: GLine): GPerGame {
  const [gp, min, pts, reb, ast, stl, blk, tov, fgm, fga, tpm, tpa] = l, g = Math.max(1, gp);
  const score = pts + 0.4 * fgm - 0.7 * fga + 0.5 * reb + 0.7 * ast + stl + 0.7 * blk - tov;
  return { gp, min: min / g, pts: pts / g, reb: reb / g, ast: ast / g, fg: fga ? fgm / fga : 0, tp: tpa ? tpm / tpa : 0, form: min ? score / min * 36 : 0 };
}
/** What the season down there is worth next summer, in rating points: 0 to 3, by minutes first, then by how well he played. */
export function gLeagueBonus(l: GLine | undefined, age: number): number {
  if (!l) return 0;
  const { form } = perGame(l), share = Math.min(1, l[1] / (G_GAMES * 28));
  return Math.min(3, Math.round(share * ((age <= 21 ? 1.6 : 0.9) + Math.max(0, Math.min(1.4, (form - 9) / 7)))));
}
/** Next season's ratings for one of your prospects. */
export const gLeagueSummer = (before: PlayerSeason, developed: PlayerSeason, bonus: number): PlayerSeason => bonus > 0 ? rescaleToOverall(developed, Math.max(calculateOverall(developed), calculateOverall(before)) + bonus) : developed;
/** "22.4 points in 30 G League games" */
export const gLineText = (l: GLine) => { const s = perGame(l); return `${s.pts.toFixed(1)} points, ${s.reb.toFixed(1)} rebounds and ${s.ast.toFixed(1)} assists in ${s.gp} G League game${s.gp === 1 ? '' : 's'}`; };
