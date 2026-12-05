import { describe, expect, it } from 'vitest';
import { activityInsights, calculatedBreakdown, playtimeMix, type ActivityDay } from '../analytics/devDashboardMetrics';

const days: ActivityDay[] = Array.from({ length: 15 }, (_, i) => ({
  day: `2026-11-${String(i + 1).padStart(2, '0')}`,
  new: i < 7 ? 1 : i < 14 ? 2 : 50,
  total: 100 + i,
  active: i < 14 ? 10 : 30,
}));

describe('Dev Panel analytics', () => {
  it('uses comparable complete weeks for signups and distinct weekly visitors for visit frequency', () => {
    const stats = activityInsights(days, 7, '2026-10-01', 40, 24, 30);
    expect(stats).toMatchObject({
      recentSignups: 14, previousSignups: 7, signupChange: 1,
      fullWeek: true, fullMonth: false, visitsPerWeeklyVisitor: 2.25,
      averageDailyVisitors: 10, trackedDays: 6, completedDays: 6, returningShare: 0.8,
    });
  });

  it('excludes the first tracking date and distinguishes unavailable history from zero activity', () => {
    const partial = days.map((day, i) => ({ ...day, active: i === 13 ? 0 : day.active }));
    expect(activityInsights(partial, 7, '2026-11-13', 30, 0, 0)).toMatchObject({
      fullWeek: false, averageDailyVisitors: 0, trackedDays: 1, completedDays: 6,
      returningShare: null, visitsPerWeeklyVisitor: null,
    });
    expect(activityInsights([], 30, null, 0, 0, 0)).toMatchObject({
      recentSignups: null, signupChange: null, averageDailyVisitors: null, trackedDays: 0,
    });
    const noPreviousSignups = days.map((day, i) => ({ ...day, new: i < 7 ? 0 : day.new }));
    expect(activityInsights(noPreviousSignups, 30, null, 0, 0, 0)).toMatchObject({ signupDelta: 14, signupChange: null });
  });

  it('calculates playtime shares from reported area hours', () => {
    expect(playtimeMix([{ mode: 'arcade', hours: 5 }, { mode: 'gm', hours: 0 }, { mode: 'career', hours: 15 }]))
      .toEqual([{ mode: 'career', hours: 15, share: 0.75 }, { mode: 'arcade', hours: 5, share: 0.25 }]);
    expect(playtimeMix([])).toEqual([]);
  });

  it('derives rates from the matching aggregates and leaves missing bases unavailable', () => {
    const metric = (label: string, value: number | string | null) => ({ label, value, detail: '' });
    expect(calculatedBreakdown('Social & economy', [
      metric('Gifts sent', '8'), metric('Gifts claimed', 6), metric('Coins gifted', 2000),
    ])).toMatchObject([{ value: 75, suffix: '%' }, { value: 250 }]);
    expect(calculatedBreakdown('Game modes', [
      metric('Daily challenge entries', 10), metric('Daily challenges won', 0), metric('Hunt wins · total', 5),
    ])).toMatchObject([{ value: 0 }, { value: null }]);
    expect(calculatedBreakdown('Database', [])).toEqual([]);
  });
});
