import { DAILY_EVENT, todayUtc } from '../profile/dailyGoals';
import { localRead, type Read } from '../lib/kv';
import { noteWeekPoints } from '../retention/weekLog';
import { CAREER_SEASON_POINTS, GOAL_POINTS } from '../retention/weekPoints';
import type { CareerYear } from './career';
import { countsForCareerRewards } from './modes';

/*
 * Career Mode's daily goals (Update 51.4): three a day, the same for everyone, new at 00:00 UTC, met by the seasons you
 * play that day. They pay trophies and weekly points and nothing else: XP would add rating points to Your Player, and a
 * goal must never make a player better. Create Anything and Universe careers don't count, as with other rewards.
 */

export interface CareerGoal { id: string; text: string; /** Seasons it takes. */ target: number; meets: (y: CareerYear, before?: CareerYear) => boolean }
const per = (y: CareerYear, n: number) => n / Math.max(1, y.stats.gamesPlayed);
const seasons = (n: number): CareerGoal => ({ id: `seasons${n}`, text: `Play ${n} seasons`, target: n, meets: () => true });
export const CAREER_GOALS: CareerGoal[] = [
  seasons(2), seasons(3), seasons(5),
  { id: 'points20', text: 'Average 20+ points in a season', target: 1, meets: y => per(y, y.stats.points) >= 20 },
  { id: 'allRound', text: 'Average 8+ rebounds or 6+ assists', target: 1, meets: y => per(y, y.stats.oreb + y.stats.dreb) >= 8 || per(y, y.stats.ast) >= 6 },
  { id: 'defense', text: 'Average 2+ steals and blocks together', target: 1, meets: y => per(y, y.stats.stl + y.stats.blk) >= 2 },
  { id: 'forty', text: 'Score 40+ in a game', target: 1, meets: y => (y.highs?.gameHighPoints ?? 0) >= 40 },
  { id: 'doubles', text: 'Record 15 double-doubles in a season', target: 1, meets: y => (y.highs?.doubleDoubles ?? 0) >= 15 },
  { id: 'healthy', text: 'Play 75+ games in a season', target: 1, meets: y => y.stats.gamesPlayed >= 75 },
  { id: 'wins50', text: 'Win 50+ games with your team', target: 1, meets: y => (y.record?.w ?? 0) >= 50 },
  { id: 'playoffs', text: 'Play in the playoffs', target: 1, meets: y => (y.playoffs?.gamesPlayed ?? 0) > 0 },
  { id: 'better', text: 'Raise your player’s overall by 2+', target: 1, meets: (y, before) => !!before && y.overall - before.overall >= 2 },
  { id: 'award', text: 'Win an award or make an All-Star team', target: 1, meets: y => y.awards.length > 0 },
];
const BY_ID = new Map(CAREER_GOALS.map(g => [g.id, g]));
export const careerGoal = (id: string) => BY_ID.get(id);
/** Today's progress (this device), and how many goals were done each day (synced). */
export const CAREER_DAILY_KEY = 'cv-career-goals', CAREER_DAILY_HISTORY = 'cv-career-daily';

/** The day's three: a number of seasons, then two different feats. */
export function careerGoalsFor(date: string): CareerGoal[] {
  let s = 2166136261;
  for (const ch of `career-goals|${date}`) { s ^= ch.charCodeAt(0); s = Math.imul(s, 16777619); }
  const next = (n: number) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return Math.floor(s / 2 ** 32 * n); };
  const counts = CAREER_GOALS.filter(g => g.target > 1), feats = CAREER_GOALS.filter(g => g.target === 1);
  const count = counts[next(counts.length)], a = next(feats.length), b = (a + 1 + next(feats.length - 1)) % feats.length;
  return [count, feats[a], feats[b]];
}

export interface CareerDaily { date: string; goals: { id: string; progress: number; done: boolean }[]; /** Seasons already counted today ("career:season"). */ counted: string[] }
export function loadCareerDaily(date = todayUtc()): CareerDaily {
  try {
    const s = JSON.parse(localStorage.getItem(CAREER_DAILY_KEY) ?? 'null') as CareerDaily | null;
    if (s?.date === date && Array.isArray(s.goals) && s.goals.every(g => BY_ID.has(g.id))) return { date, goals: s.goals, counted: Array.isArray(s.counted) ? s.counted : [] };
  } catch { /* a fresh day */ }
  return { date, goals: careerGoalsFor(date).map(g => ({ id: g.id, progress: 0, done: false })), counted: [] };
}

/** Career goals done over every day (what the trophies are counted from). */
export function careerGoalsDone(read: Read = localRead): number {
  try {
    return Object.values(JSON.parse(read(CAREER_DAILY_HISTORY) ?? '{}') as Record<string, unknown>)
      .reduce((n: number, done) => n + (Number.isInteger(done) ? Math.min(3, Math.max(0, done as number)) : 0), 0);
  } catch { return 0; }
}

/** A career season just ended: weekly points, and the goals it finishes (each season counts once). */
export function noteCareerSeason(career: { id: string; mode?: string; years: readonly CareerYear[] }, year: CareerYear, date = todayUtc()): CareerGoal[] {
  if (!countsForCareerRewards(career)) return [];
  const s = loadCareerDaily(date), key = `${career.id}:${year.season}`;
  if (s.counted.includes(key)) return [];
  s.counted = [...s.counted, key].slice(-100);
  const at = career.years.findIndex(y => y.season === year.season), before = at > 0 ? career.years[at - 1] : undefined;
  const finished: CareerGoal[] = [];
  for (const g of s.goals) {
    const goal = BY_ID.get(g.id)!;
    if (g.done || !goal.meets(year, before)) continue;
    g.progress++;
    if (g.progress >= goal.target) { g.done = true; finished.push(goal); }
  }
  try {
    localStorage.setItem(CAREER_DAILY_KEY, JSON.stringify(s));
    if (finished.length) {
      const history = JSON.parse(localStorage.getItem(CAREER_DAILY_HISTORY) ?? '{}') as Record<string, number>;
      history[date] = s.goals.filter(g => g.done).length;
      localStorage.setItem(CAREER_DAILY_HISTORY, JSON.stringify(history));
    }
  } catch { return []; }
  const title = year.awards.some(a => a.key === 'champion');
  noteWeekPoints('career', CAREER_SEASON_POINTS * (title ? 2 : 1));
  noteWeekPoints('goals', finished.length * GOAL_POINTS);
  window.dispatchEvent(new Event(DAILY_EVENT));
  return finished;
}
