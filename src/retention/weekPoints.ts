import type { LogMode, WeekEntry } from './weekLog';

/*
 * Weekly standings (Update 51.4): one board a week that every mode counts toward. A finished run scores, winning it
 * scores double, and a mode counts up to a cap, so a week in several modes beats a week in one. The points live in the
 * week log (cv-week-log), which travels with the account. The server adds this week's and last week's totals to the
 * player's public stats (server/derive.ts), so the board needs no table of its own. No imports beyond types: the
 * server and the game share this file.
 */

export type PointMode = 'franchise' | 'career' | 'rebuild' | 'draft' | 'perfect' | 'hunt' | 'ranked' | 'survival' | 'story' | 'worldGames' | 'milestone' | 'quick' | 'goals' | 'daily' | 'college';
interface PointRule { name: string; how: string; cap: number }
export const POINT_CAP = 300;
export const POINT_RULES: Record<PointMode, PointRule> = {
  franchise: { name: 'Franchise', how: '1 a win, 30 a finished season, double with a title', cap: POINT_CAP },
  career: { name: 'Career', how: '10 a season, double with a title; 30 a finished career, double in the Hall of Fame', cap: POINT_CAP },
  rebuild: { name: 'Rebuild Challenge', how: '40, double with a title', cap: POINT_CAP },
  draft: { name: 'All-Time Draft', how: '20 a draft', cap: 100 },
  perfect: { name: '82-0 Challenge', how: '15 a run, double with a title', cap: POINT_CAP },
  hunt: { name: 'League Hunt', how: '15 a run, double for beating the boss', cap: POINT_CAP },
  ranked: { name: 'Ranked Hunt', how: '40, double for winning it', cap: 80 },
  survival: { name: 'Survival', how: '15 a run, double with ten wins', cap: POINT_CAP },
  story: { name: 'Story Mode', how: '30 a story', cap: POINT_CAP },
  worldGames: { name: 'World Games', how: '20, double for gold', cap: POINT_CAP },
  college: { name: 'College Coach', how: '10 a season and 30 a finished contract, double with a tournament title', cap: POINT_CAP },
  milestone: { name: 'Milestone Hunt', how: '10 a hunt', cap: 100 },
  quick: { name: 'Minigames', how: '5 a game, double for a win', cap: 150 },
  goals: { name: 'Daily goals', how: '10 a goal, in Franchise and in Career', cap: 420 },
  daily: { name: 'Daily Challenge', how: '20 a day', cap: 140 },
};
export const POINT_MODES = Object.keys(POINT_RULES) as PointMode[];
const RUN: Partial<Record<PointMode, number>> = { franchise: 30, rebuild: 40, draft: 20, perfect: 15, hunt: 15, ranked: 40, survival: 15, story: 30, worldGames: 20, milestone: 10, quick: 5, career: 30, college: 30 };
export const GOAL_POINTS = 10, DAILY_CHALLENGE_POINTS = 20;
export const CAREER_SEASON_POINTS = 10;

const QUICK_MODES: readonly LogMode[] = ['guess', 'hilo', 'bracket', 'quiz', 'grid', 'categorize', 'guessTeam', 'dailyDraft'];
/** What a finished run in the week log is worth. */
export function runPoints(mode: LogMode, won: boolean): { mode: PointMode; points: number } | null {
  const to: PointMode = QUICK_MODES.includes(mode) ? 'quick' : mode as PointMode;
  const points = RUN[to];
  return points ? { mode: to, points: won ? points * 2 : points } : null;
}

export type ModePoints = Partial<Record<PointMode, number>>;
export function addPoints(points: ModePoints | undefined, mode: PointMode, more: number): ModePoints {
  return { ...points, [mode]: Math.min(POINT_RULES[mode].cap, (points?.[mode] ?? 0) + Math.max(0, Math.round(more))) };
}

export interface WeekTotal { total: number; /** Modes with points this week. */ modes: number; top: PointMode | null; by: { mode: PointMode; points: number }[] }
/** A week's points, best mode first. Anything over a cap, or that isn't a mode, doesn't count. */
export function weekTotal(entry: Pick<WeekEntry, 'pts'> | undefined): WeekTotal {
  const by = POINT_MODES.flatMap(mode => {
    const n = Number(entry?.pts?.[mode] ?? 0);
    return Number.isFinite(n) && n >= 1 ? [{ mode, points: Math.min(POINT_RULES[mode].cap, Math.floor(n)) }] : [];
  }).sort((a, b) => b.points - a.points);
  return { total: by.reduce((sum, x) => sum + x.points, 0), modes: by.length, top: by[0]?.mode ?? null, by };
}

/** A week as a plain key ("w202653"), so the board can be read and sorted straight from the public stats. */
export const pointsKey = (week: string) => `w${week.replace('-W', '')}`;
/** What the board shows of a week: points, how many modes, the best one. */
export interface PublicWeek { p: number; n: number; t: PointMode }
export const readPointMode = (v: unknown): PointMode | null => (typeof v === 'string' && Object.hasOwn(POINT_RULES, v) ? v as PointMode : null);
