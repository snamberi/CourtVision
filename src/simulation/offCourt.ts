import type { League, LeagueTeam } from './league';
import type { PlayerSeason } from './types';
import { calculateOverall } from './engine/overall';
import { getPlayerAwardsHistory } from './leagueAnalytics';
import { personalityOf } from './personality';
import { hashOf, homeOf } from './hometown';
import { bondKey } from './chemistryWeb';

/*
 * Who a player is away from the ball: what he's into, who his friends are, and what he still wants from his career.
 * All of it is worked out from the league (his name, his team-mates over the years, his honours), so nothing is saved
 * and old leagues have it too. A real player's interests are the game's own invention, and the page says so.
 */

export const INTERESTS = ['Chess', 'Fishing', 'Cooking', 'Sneakers', 'Video games', 'Golf', 'Making music', 'Photography', 'Painting', 'Old cars', 'Poker nights', 'Stand-up comedy',
  'Reading', 'Movies', 'Fashion', 'Yoga', 'Hiking', 'Coaching kids', 'Bowling', 'Gardening'] as const;
export function interestsOf(p: PlayerSeason): string[] {
  const h = hashOf(`${p.playerId}|into`), a = h % INTERESTS.length, b = (a + 1 + Math.floor(h / 97) % (INTERESTS.length - 1)) % INTERESTS.length;
  return [INTERESTS[a], INTERESTS[b]];
}

// ---- Friends ----
export interface Friendship { playerId: string; teamId: string | null; why: string; score: number }
/** Seasons two players shared a team in, this one included. */
function yearsTogether(a: PlayerSeason, b: PlayerSeason): number {
  const spots = (p: PlayerSeason) => [...(p.careerHistory ?? []).flatMap(c => (c.stints?.length ? c.stints.map(s => s.teamId) : [c.teamId]).map(t => `${c.season}|${t}`)), ...(p.teamId ? [`now|${p.teamId}`] : [])];
  const mine = new Set(spots(a));
  return new Set(spots(b).filter(s => mine.has(s)).map(s => s.split('|')[0])).size;
}
const FRIENDS_FROM = 45;
/** How close two players are (friends from 45), with the best reason. Cheap things first, so most pairs stop early. */
export function closeness(a: PlayerSeason, b: PlayerSeason, bond = 0, teams?: LeagueTeam[]): { score: number; why: string } {
  const why: [number, string][] = [];
  const noise = hashOf([a.playerId, b.playerId].sort().join('|')) % 41 - 20;
  if (a.college && a.college === b.college && Math.abs(a.age - b.age) <= 2) why.push([30, `Played at ${a.college} together`]);
  if (a.nationality && a.nationality !== 'USA' && a.nationality === b.nationality) why.push([24, `Both from ${a.nationality}`]);
  const home = homeOf(a, teams), same = home && home.place === homeOf(b, teams)?.place && Math.abs(a.age - b.age) <= 6;
  if (same && home.place !== a.nationality) why.push([26, `Both from ${home.place.split(',')[0]}`]);
  const shared = interestsOf(a).find(i => interestsOf(b).includes(i));
  if (shared) why.push([12, `Share a love of ${shared.toLowerCase()}`]);
  const years = yearsTogether(a, b);
  if (years) why.push([Math.min(48, years * 11), years === 1 ? 'Team-mates for a season' : `Team-mates for ${years} seasons`]);
  if (bond) why.push([bond * 0.25, 'Close on the floor']);
  const score = why.reduce((n, w) => n + w[0], 0) + noise - (Math.abs(a.age - b.age) > 8 ? 12 : 0);
  return { score, why: why.sort((x, y) => y[0] - x[0])[0]?.[1] ?? '' };
}
export const areFriends = (a: PlayerSeason, b: PlayerSeason, bond = 0) => closeness(a, b, bond).score >= FRIENDS_FROM;

/** His closest friends in the league, at most three. */
export function friendsOf(p: PlayerSeason, league: League, freeAgents: PlayerSeason[] = [], max = 3): Friendship[] {
  const out: Friendship[] = [];
  const look = (o: PlayerSeason, team: LeagueTeam | null) => {
    if (o.playerId === p.playerId) return;
    const c = closeness(p, o, team && team.teamId === p.teamId ? team.bonds?.[bondKey(p.playerId, o.playerId)] ?? 0 : 0, league.teams);
    if (c.score >= FRIENDS_FROM && c.why) out.push({ playerId: o.playerId, teamId: team?.teamId ?? null, why: c.why, score: c.score });
  };
  for (const t of league.teams) for (const o of t.seasons) look(o, t);
  for (const o of freeAgents) look(o, null);
  return out.sort((a, b) => b.score - a.score).slice(0, max);
}
/** His friends on one team. */
export const friendsThere = (p: PlayerSeason, team: LeagueTeam): string[] =>
  team.seasons.filter(o => o.playerId !== p.playerId && areFriends(p, o, team.teamId === p.teamId ? team.bonds?.[bondKey(p.playerId, o.playerId)] ?? 0 : 0)).map(o => o.playerId);

// ---- What he wants ----
export type GoalId = 'ring' | 'mvp' | 'allStar' | 'scoring' | 'points' | 'home' | 'loyal' | 'starter' | 'prove' | 'mentor' | 'allLeague';
export interface CareerGoal { id: GoalId; text: string; done: boolean; /** Where he stands, in a few words. */ note: string }

const career = (p: PlayerSeason) => {
  let points = p.seasonStats?.points ?? 0, games = p.seasonStats?.gamesPlayed ?? 0;
  const teams = new Set<string>(p.teamId ? [p.teamId] : []);
  for (const c of p.careerHistory ?? []) { points += c.stats.points; games += c.stats.gamesPlayed; for (const s of c.stints ?? []) if (s.teamId) teams.add(s.teamId); if (c.teamId) teams.add(c.teamId); }
  return { points, games, teams };
};
/** The points milestone in front of him. */
const nextMilestone = (points: number) => [1000, 5000, 10_000, 15_000, 20_000, 25_000, 30_000, 35_000, 40_000].find(n => n > points) ?? 50_000;

/**
 * What a player wants from his career, the most important first. Who he is decides the order; what he has already done
 * decides what is left. The first one that isn't done is the one he talks about.
 */
export function goalsOf(p: PlayerSeason, league: League): CareerGoal[] {
  const per = personalityOf(p), ovr = calculateOverall(p), c = career(p), h = (k: string) => hashOf(`${p.playerId}|goal|${k}`) % 40;
  const won = getPlayerAwardsHistory(league, p.playerId, p), count = (...keys: string[]) => won.filter(a => keys.includes(a.key)).length;
  const titles = count('champion'), home = homeOf(p, league.teams), homeTeam = home?.teamId ? league.teams.find(t => t.teamId === home.teamId) : undefined;
  const list: [number, CareerGoal][] = [];
  const add = (weight: number, goal: CareerGoal) => { list.push([weight + h(goal.id), goal]); };
  add(20 + per.winning * 0.5 + Math.max(0, p.age - 28) * 4, { id: 'ring', text: titles ? 'Win another title' : 'Win a title', done: false, note: titles ? `${titles} so far` : 'None yet' });
  if (ovr >= 84) add(30 + per.ego * 0.4, { id: 'mvp', text: 'Be the MVP', done: count('mvp') > 0, note: count('mvp') ? `${count('mvp')} won` : 'Not yet' });
  if (ovr >= 70) add(38 + per.ego * 0.25, { id: 'allStar', text: 'Make an All-Star team', done: count('allStar') > 0, note: count('allStar') ? `${count('allStar')} so far` : 'Not yet' });
  if (ovr >= 78) add(22 + per.ego * 0.3, { id: 'allLeague', text: 'Make an All-League team', done: count('allLeague1', 'allLeague2', 'allLeague3') > 0, note: count('allLeague1', 'allLeague2', 'allLeague3') ? 'Done' : 'Not yet' });
  if (c.games >= 150 && c.points / c.games >= 9) { const to = nextMilestone(c.points); add(18 + per.ego * 0.2, { id: 'points', text: `Reach ${to.toLocaleString('en-US')} points`, done: false, note: `${(to - c.points).toLocaleString('en-US')} to go` }); }
  if (homeTeam) add(8 + per.loyalty * 0.35, { id: 'home', text: `Play for ${homeTeam.name}, close to home`, done: c.teams.has(homeTeam.teamId), note: p.teamId === homeTeam.teamId ? 'He is there' : c.teams.has(homeTeam.teamId) ? 'He has done it' : home!.place });
  if (per.loyalty >= 62 && c.teams.size === 1 && (p.careerHistory?.length ?? 0) >= 2) { const t = league.teams.find(x => x.teamId === p.teamId); if (t) add(20 + per.loyalty * 0.5, { id: 'loyal', text: `Spend a whole career with ${t.name}`, done: false, note: `${(p.careerHistory?.length ?? 0) + 1} seasons in` }); }
  if (ovr >= 52 && ovr < 72 && p.age <= 28) add(52, { id: 'starter', text: 'Win a starting spot', done: (p.minutes?.target ?? 0) >= 28, note: (p.minutes?.target ?? 0) >= 28 ? 'He starts' : `${Math.round(p.minutes?.target ?? 0)} minutes a game now` });
  if (p.age <= 27 && (p.draftRound === 2 || (p.draftRound == null && p.draftYear === null))) add(34 + per.winning * 0.2, { id: 'prove', text: 'Prove the draft wrong', done: ovr >= 74, note: p.draftPick ? `Picked #${p.draftPick}` : 'Never drafted' });
  if (p.age >= 32 && per.leadership >= 65) add(44, { id: 'mentor', text: 'Leave young players better than they were', done: false, note: 'He stays late with them' });
  return list.sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => x[1]);
}
export const currentGoal = (p: PlayerSeason, league: League) => goalsOf(p, league).find(g => !g.done) ?? null;

/** Does this team help with what he wants most right now? 1 yes, -1 no, 0 neither. */
export function goalFit(goal: CareerGoal | null, p: PlayerSeason, team: LeagueTeam, winPct: number | null): { sign: 1 | 0 | -1; text: string } {
  if (!goal) return { sign: 0, text: '' };
  if (goal.id === 'ring') return winPct == null ? { sign: 0, text: '' } : winPct >= 0.6 ? { sign: 1, text: 'Chasing a title here' } : winPct < 0.35 && p.age >= 29 ? { sign: -1, text: 'Running out of time for a title' } : { sign: 0, text: '' };
  if (goal.id === 'home') return goal.text.includes(team.name) ? { sign: 1, text: 'Playing close to home' } : { sign: 0, text: '' };
  if (goal.id === 'loyal') return { sign: 1, text: `Wants to stay with ${team.name} for good` };
  if (goal.id === 'starter') return (p.minutes?.target ?? 0) < 14 ? { sign: -1, text: 'Wants a real chance to start' } : { sign: 0, text: '' };
  if (goal.id === 'mentor') return team.seasons.filter(o => o.age <= 23).length >= 3 ? { sign: 1, text: 'Enjoys teaching the young players' } : { sign: 0, text: '' };
  return { sign: 0, text: '' };
}
