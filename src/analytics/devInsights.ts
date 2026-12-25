import type { ActivityDay } from './devDashboardMetrics';

/*
 * The sums behind the Dev Panel's graphs. Everything here works on numbers the panel has already loaded, so a graph
 * that comes from this file costs no extra download.
 */

/** What cv_dev_insights() answers (supabase/migrations/20261226100000_dev_insights.sql). Counts only, no names. */
export interface DevInsights {
  asOf: string;
  visitsFrom: string | null;
  storage: { total: number; saves: number; tables: [name: string, bytes: number][] };
  saves: { count: number; largest: number; total: number; buckets: number[] };
  history: [day: string, accounts: number, visitors: number | null, seconds: number | null, active7: number | null, active30: number | null, dbBytes: number | null, savesBytes: number | null][];
  curve: [eligible: number, back: number][];
  cohorts: { week: string; size: number; back: number[] }[];
  status: { fresh: number; active: number; cooling: number; quiet: number };
  levels: number[];
  played: number[];
  hours: number[];
  starts: Record<string, number[]>;
  startsTo: string;
  boards: [week: string, board: string, entries: number][];
  work: [day: string, runs: number, failedRuns: number, saveFailed: number, saveRecovered: number, medianMs: number | null][];
  features: Record<string, number>;
}

/** Supabase's free plan stops taking writes at this database size. */
export const FREE_DATABASE_BYTES = 500 * 1024 * 1024;
export const LEVEL_BANDS = ['1–4', '5–9', '10–19', '20–29', '30–49', '50–99', '100+'];
export const PLAYED_BANDS = ['None', 'Under 1 h', '1–5 h', '5–20 h', '20–50 h', '50 h +'];
export const SAVE_BANDS = ['Under 10 KB', '10–50 KB', '50–200 KB', '200–500 KB', '500 KB–1 MB', 'Over 1 MB'];
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const DAY = 86_400_000;
export const addDays = (day: string, n: number) => new Date(Date.parse(day + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10);
/** 0 for Monday to 6 for Sunday. */
export const weekdayOf = (day: string) => (new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / DAY);
const mean = (values: number[]) => values.length ? values.reduce((n, v) => n + v, 0) / values.length : null;

/** The average of each day and the six before it. Days with nothing recorded are skipped, and it needs three to say anything. */
export function movingAverage(values: (number | null | undefined)[], span = 7): (number | null)[] {
  return values.map((_, i) => {
    const seen = values.slice(Math.max(0, i - span + 1), i + 1).filter((v): v is number => v != null);
    return seen.length >= 3 ? mean(seen) : null;
  });
}

/** Average signed-in visitors on each weekday, from complete tracked days (never today or the day tracking began). */
export function weekdayPattern(series: ActivityDay[], trackingStarted: string | null) {
  const days: number[][] = WEEKDAYS.map(() => []);
  for (const d of series.slice(0, -1)) if (d.active != null && trackingStarted != null && d.day > trackingStarted) days[weekdayOf(d.day)].push(d.active);
  const averages = days.map(mean);
  const known = averages.flatMap((v, i) => v == null ? [] : [{ i, v }]).sort((a, b) => b.v - a.v);
  return { averages, samples: days.map(d => d.length), best: known.length >= 5 && known[0].v > 0 ? WEEKDAYS[known[0].i] : null };
}

const MILESTONES = [25, 50, 100, 150, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 5000, 7500, 10_000, 15_000, 20_000, 30_000, 50_000, 75_000, 100_000];
export const nextMilestone = (n: number) => MILESTONES.find(m => m > n) ?? Math.ceil((n + 1) / 50_000) * 50_000;

/** Where registrations are heading if the last four complete weeks simply carry on. */
export function projectAccounts(series: ActivityDay[], ahead = 30, window = 28) {
  const recent = series.slice(0, -1).slice(-window);
  const last = series.at(-1);
  if (!last || recent.length < 7) return null;
  const pace = recent.reduce((n, d) => n + d.new, 0) / recent.length;
  const goal = nextMilestone(last.total);
  const days = pace > 0 ? Math.ceil((goal - last.total) / pace) : null;
  return {
    pace, goal, days, date: days == null || days > 730 ? null : addDays(last.day, days),
    line: Array.from({ length: ahead }, (_, i) => ({ day: addDays(last.day, i + 1), total: last.total + pace * (i + 1) })),
  };
}

/** How fast the database is filling up, from the nightly sizes, and when it would reach the limit. Null until a week is on record. */
export function storageForecast(history: DevInsights['history'], total: number, limit = FREE_DATABASE_BYTES) {
  const sizes = history.filter(h => h[6] != null).map(h => ({ day: h[0], bytes: h[6]! })).slice(-60);
  const first = sizes[0], last = sizes.at(-1);
  if (!first || !last) return null;
  const span = daysBetween(first.day, last.day);
  if (span < 7) return null;
  const perDay = (last.bytes - first.bytes) / span;
  const days = perDay > 0 ? Math.max(0, Math.floor((limit - total) / perDay)) : null;
  return { perDay, days, date: days == null || days > 3650 ? null : addDays(last.day, days) };
}

/** Counts how many values fall in each band; `edges` are the bands' lower ends, and the last one is open. */
export function histogram(values: number[], edges: number[]): number[] {
  const out = edges.map(() => 0);
  for (const v of values) {
    let i = -1;
    while (i + 1 < edges.length && v >= edges[i + 1]) i++;
    if (i >= 0) out[i]++;
  }
  return out;
}

const tbilisiDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tbilisi' });
export const dayInTbilisi = (at: string | number | Date) => tbilisiDay.format(new Date(at));

/**
 * Gifts sent each day, claimed and still waiting, for up to `span` days. The panel only holds the newest 100 gifts, so when
 * there are that many the graph starts the day after the oldest one, which may be cut short.
 */
export function giftsByDay(gifts: { created_at: string; claimed: boolean }[], today: string, span = 30) {
  const oldest = gifts.reduce<string | null>((low, g) => { const d = dayInTbilisi(g.created_at); return low == null || d < low ? d : low; }, null);
  const from = gifts.length >= 100 && oldest ? addDays(oldest, 1) : addDays(today, 1 - span);
  const start = from > addDays(today, 1 - span) ? from : addDays(today, 1 - span);
  const days = Array.from({ length: Math.max(1, daysBetween(start, today) + 1) }, (_, i) => addDays(start, i));
  const at = new Map(days.map((d, i) => [d, i]));
  const claimed = days.map(() => 0), waiting = days.map(() => 0);
  for (const g of gifts) {
    const i = at.get(dayInTbilisi(g.created_at));
    if (i != null) (g.claimed ? claimed : waiting)[i]++;
  }
  return { days, claimed, waiting };
}

/** The busiest hour of the week, as "Fri 21:00", from the 168 hourly counts (Monday 00:00 first). */
export function busiestHour(hours: number[]) {
  const top = hours.reduce((best, n, i) => n > hours[best] ? i : best, 0);
  return hours[top] > 0 ? { label: `${WEEKDAYS[Math.floor(top / 24)]} ${String(top % 24).padStart(2, '0')}:00`, count: hours[top] } : null;
}

export type Tone = 'good' | 'info' | 'warn' | 'bad';
export type DevPage = 'overview' | 'audience' | 'playtime' | 'retention' | 'modes' | 'simulation' | 'economy' | 'records' | 'live' | 'directory' | 'gifts' | 'boosts' | 'desk' | 'events' | 'storage' | 'release' | 'audit';
export interface Notice { id: string; tone: Tone; text: string; page?: DevPage; action?: string }

const people = (n: number, one: string, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** The short list at the top of the Overview: only things that are out of the ordinary, worst first. */
export function notices(input: {
  series: ActivityDay[]; trackingStarted: string | null; signupChange: number | null; recentSignups: number | null; previousSignups: number | null;
  desk: { cases: number; reports: number; appeals: number; nominations: number } | null;
  insights: DevInsights | null; insightsMissing: boolean;
}): Notice[] {
  const out: Notice[] = [];
  const { insights, desk } = input;
  if (insights) {
    const used = insights.storage.total / FREE_DATABASE_BYTES;
    if (used >= 0.6) out.push({ id: 'storage', tone: used >= 0.85 ? 'bad' : 'warn', page: 'storage', action: 'See what uses it',
      text: `The database is at ${Math.round(used * 100)}% of the free 500 MB.` });
    const week = dayInTbilisi(Date.parse(insights.asOf) - 6 * DAY);
    const recent = insights.work.filter(w => w[0] >= week);
    const failed = recent.reduce((n, w) => n + Math.max(0, w[3] - w[4]), 0);
    if (failed > 0) out.push({ id: 'saves', tone: 'bad', page: 'simulation', action: 'Check',
      text: `${people(failed, 'save')} failed in the last 7 days without recovering.` });
  }
  if (desk?.reports || desk?.appeals) out.push({ id: 'reports', tone: 'warn', page: 'desk', action: 'Review',
    text: [desk.reports ? people(desk.reports, 'report') : '', desk.appeals ? people(desk.appeals, 'appeal') : ''].filter(Boolean).join(' and ') + ' to review.' });
  if (desk?.cases) out.push({ id: 'cases', tone: 'info', page: 'desk', action: 'Open', text: `${people(desk.cases, 'support message')} open.` });
  if (desk?.nominations) out.push({ id: 'nominations', tone: 'info', page: 'desk', action: 'Open', text: `${people(desk.nominations, 'spotlight nomination')} to look at.` });
  if (input.signupChange != null && (input.previousSignups ?? 0) >= 5 && Math.abs(input.signupChange) >= 0.3) {
    const up = input.signupChange > 0;
    out.push({ id: 'signups', tone: up ? 'good' : 'warn', page: 'audience', action: 'See growth',
      text: `Sign-ups are ${up ? 'up' : 'down'} ${Math.round(Math.abs(input.signupChange) * 100)}% on the week before (${input.recentSignups} against ${input.previousSignups}).` });
  }
  const tracked = input.series.filter(d => d.active != null && input.trackingStarted != null && d.day > input.trackingStarted);
  const today = tracked.at(-1), before = tracked.slice(0, -1);
  if (today?.active && before.length >= 7 && today.active > Math.max(...before.map(d => d.active ?? 0)))
    out.push({ id: 'record', tone: 'good', page: 'audience', action: 'See visitors', text: `Today is the busiest day on record: ${people(today.active, 'player')} so far.` });
  if (input.insightsMissing) out.push({ id: 'insights', tone: 'info', page: 'storage', action: 'How to turn them on', text: 'Some graphs are waiting for one database file.' });
  const rank: Record<Tone, number> = { bad: 0, warn: 1, good: 2, info: 3 };
  return out.sort((a, b) => rank[a.tone] - rank[b.tone]);
}

export function bytes(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  const sign = n < 0 ? '-' : '', v = Math.abs(n);
  if (v < 1024) return `${sign}${Math.round(v)} B`;
  if (v < 1024 ** 2) return `${sign}${(v / 1024).toFixed(v < 10_240 ? 1 : 0)} KB`;
  return `${sign}${(v / 1024 ** 2).toFixed(v < 100 * 1024 ** 2 ? 1 : 0)} MB`;
}
