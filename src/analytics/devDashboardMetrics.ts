export type ActivityDay = { day: string; new: number; total: number; active: number | null };
export type PlayArea = { mode: string; hours: number };
export type DevMetric = { label: string; value: number | string | null; detail: string; suffix?: string };

export function rate(numerator: number | null, denominator: number | null): number | null {
  return numerator == null || denominator == null || denominator <= 0 ? null : numerator / denominator;
}

export function activityInsights(
  series: ActivityDay[], range: number, trackingStarted: string | null,
  active7: number, returningToday: number, activeToday: number,
) {
  // Today is still in progress, and the first tracking date may only contain part of a day.
  const completed = series.slice(0, -1);
  const week = completed.slice(-7);
  const previousWeek = completed.slice(-14, -7);
  const countNew = (days: ActivityDay[]) => days.reduce((sum, day) => sum + day.new, 0);
  const comparable = week.length === 7 && previousWeek.length === 7;
  const recentSignups = comparable ? countNew(week) : null;
  const previousSignups = comparable ? countNew(previousWeek) : null;
  const signupDelta = recentSignups == null || previousSignups == null ? null : recentSignups - previousSignups;

  const isTracked = (day: ActivityDay) => day.active != null && trackingStarted != null && day.day > trackingStarted;
  const hasFullWindow = (length: number) => series.length >= length && series.slice(-length).every(isTracked);
  const visits = (days: ActivityDay[]) => days.reduce((sum, day) => sum + (day.active ?? 0), 0);
  const selectedDays = series.slice(-range).slice(0, -1);
  const trackedDays = selectedDays.filter(isTracked);
  const fullWeek = hasFullWindow(7);
  return {
    recentSignups, previousSignups, signupDelta,
    signupChange: rate(signupDelta, previousSignups),
    fullWeek, fullMonth: hasFullWindow(30),
    averageDailyVisitors: rate(visits(trackedDays), trackedDays.length),
    trackedDays: trackedDays.length, completedDays: selectedDays.length,
    returningShare: rate(returningToday, activeToday),
    visitsPerWeeklyVisitor: fullWeek ? rate(visits(series.slice(-7)), active7) : null,
  };
}

export function playtimeMix(modes: PlayArea[]) {
  const areas = modes.filter(m => Number.isFinite(m.hours) && m.hours > 0).sort((a, b) => b.hours - a.hours);
  const total = areas.reduce((sum, m) => sum + m.hours, 0);
  return areas.map(area => ({ ...area, share: area.hours / total }));
}

const breakdowns = {
  Simulation: [
    ['Career titles per 100 seasons', 'Career championships', 'Career seasons', 'Stored career titles ÷ stored career seasons × 100', 100, ''],
    ['PvP series pending', 'PvP pending series', 'PvP series stored', 'Pending series ÷ stored series', 100, '%'],
  ],
  'Game modes': [
    ['Daily challenge win rate', 'Daily challenges won', 'Daily challenge entries', 'Wins ÷ recorded daily challenge entries', 100, '%'],
    ['Hunt wins per 100 recorded runs', 'Hunt wins · total', 'Hunt runs · total', 'Synced Hunt wins ÷ synced runs × 100', 100, ''],
  ],
  'Social & economy': [
    ['Gift claim rate', 'Gifts claimed', 'Gifts sent', 'Claimed gifts ÷ community gifts sent', 100, '%'],
    ['Coins per gift', 'Coins gifted', 'Gifts sent', 'Coins gifted ÷ all community gifts sent', 1, ''],
  ],
} as const;

export function calculatedBreakdown(tab: string, metrics: DevMetric[]): DevMetric[] {
  if (!Object.hasOwn(breakdowns, tab)) return [];
  const values = new Map(metrics.map(metric => [metric.label, metric.value]));
  const get = (label: string) => {
    const value = values.get(label);
    return value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
  };
  return breakdowns[tab as keyof typeof breakdowns].map(([label, numerator, denominator, detail, scale, suffix]) => {
    const value = rate(get(numerator), get(denominator));
    return { label, value: value == null ? null : value * scale, detail, suffix };
  });
}
