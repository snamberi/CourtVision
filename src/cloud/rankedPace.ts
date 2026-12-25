import { seasonEndsAt, tierFor, type RankedEvent, type Tier } from './ranked';
import { weekKey } from '../retention/week';

const DAY = 86_400_000;

export interface SeasonPace { projected: number; tier: Tier; daysIn: number }

/** Points this monthly season is on track for, at the rate earned so far. Null in the first day or with no points yet. */
export function seasonPace(points: number, now: Date): SeasonPace | null {
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const end = seasonEndsAt(now);
  const elapsed = now.getTime() - start;
  if (points <= 0 || elapsed < DAY) return null;
  const projected = Math.round(points * (end - start) / elapsed);
  return { projected, tier: tierFor(projected).tier, daysIn: Math.floor(elapsed / DAY) };
}

export interface EarnedRow { prefix: 'dl' | 'wr' | 'wc'; label: string; period: 'today' | 'this week'; earned: number; max: number }

/** What the daily and weekly events have already paid out today (UTC day) and this week (ISO week), against each limit. */
export function earnedNow(rows: readonly RankedEvent[], now: Date): EarnedRow[] {
  const day = now.toISOString().slice(0, 10), week = weekKey(now);
  const points = (event: string) => rows.filter(row => row.event === event).reduce((total, row) => total + row.points, 0);
  return [
    { prefix: 'dl', label: 'Daily Legend', period: 'today', earned: points(`dl:${day}`), max: 40 },
    { prefix: 'wr', label: 'Weekly Rebuild', period: 'this week', earned: points(`wr:${week}`), max: 100 },
    { prefix: 'wc', label: 'Career of the Week', period: 'this week', earned: points(`wc:${week}`), max: 100 },
  ];
}
