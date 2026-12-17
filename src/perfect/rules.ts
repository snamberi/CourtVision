import { weekKey, weekStart } from '../retention/week';

/** First Monday UTC on the tougher shared rules. Legacy boards keep their original IDs and rows. */
export const PERFECT_HARD_FIRST_WEEK = '2026-W52';
const WEEK_MS = 7 * 86_400_000;
const LAST_LEGACY_MONDAY = weekStart(PERFECT_HARD_FIRST_WEEK)!.getTime() - WEEK_MS;
export const PERFECT_LEGACY_LAST_WEEK = weekKey(new Date(LAST_LEGACY_MONDAY));
export const perfectLegacyWeeks = () => {
  const weeks: string[] = [];
  for (let monday = LAST_LEGACY_MONDAY; weekKey(new Date(monday)) >= '2026-W39'; monday -= WEEK_MS) {
    weeks.push(weekKey(new Date(monday)));
  }
  return weeks;
};
/** Historical milestone reported by the game's owner; not a new leaderboard result. */
export const PERFECT_LEGACY_MILESTONE_WINS = 67;
export type PerfectWeeklyBoard = 'perfect' | 'category' | 'perfect_hard' | 'category_hard';
export const perfectHardWeek = (week: string) => week >= PERFECT_HARD_FIRST_WEEK;

export function perfectDayWeek(day: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  const date = new Date(`${day}T12:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) return;
  return weekKey(date);
}

export const perfectWeeklyBoard = (kind: 'perfect' | 'category', week: string): PerfectWeeklyBoard =>
  perfectHardWeek(week) ? (kind === 'perfect' ? 'perfect_hard' : 'category_hard') : kind;

export function perfectRunCountsForWeek(run: { harderOpponents?: boolean }, week: string) {
  return (run.harderOpponents === true) === perfectHardWeek(week);
}
