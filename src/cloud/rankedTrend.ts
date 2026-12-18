import { tierFor } from './ranked';
import type { RankedSeasonRecap } from './rankedLedger';

export interface TrendPoint { season: string; points: number; place: number; division: string; color: string }

/** The last `months` Ranked seasons, oldest first, with each month's points and division. */
export function rankedTrend(recaps: RankedSeasonRecap[], months = 12): TrendPoint[] {
  return [...recaps].sort((a, b) => a.season.localeCompare(b.season)).slice(-months).map(row => {
    const { tier } = tierFor(row.points);
    return { season: row.season, points: row.points, place: row.place, division: tier.name, color: tier.color };
  });
}

/** How the newest month compares with the one before: points gained or lost and whether the division changed. */
export function trendChange(trend: TrendPoint[]): { points: number; divisionChange: 'up' | 'down' | 'same' } | null {
  if (trend.length < 2) return null;
  const [before, latest] = trend.slice(-2);
  const rank = (point: TrendPoint) => tierFor(point.points).tier.min;
  return {
    points: latest.points - before.points,
    divisionChange: rank(latest) > rank(before) ? 'up' : rank(latest) < rank(before) ? 'down' : 'same',
  };
}
