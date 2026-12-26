import { GM_AWARD_KINDS, type GmAward, type GmAwardKind } from './gmAwards';
import { weekKey, weekStart } from '../retention/week';

/*
 * Award History (Update 51.2): what the list of GM awards says about the community so far. Everything here is worked
 * out on the device from that one list; nothing else is stored or downloaded.
 */

/** The year an award belongs to: "2026" for the year's awards, "2026-12" and "2026-W52" for the others. */
export const awardYear = (a: Pick<GmAward, 'period'>) => a.period.slice(0, 4);
const isRace = (a: GmAward) => a.kind === 'week' || a.kind === 'month' || a.kind === 'year';

/** The period after this one: "2026-W53" → "2027-W01", "2026-12" → "2027-01", "2026" → "2027". */
export function nextPeriod(period: string): string {
  const monday = weekStart(period);
  if (monday) return weekKey(new Date(monday.getTime() + 7 * 86_400_000));
  const [y, m] = period.split('-').map(Number);
  return m ? (m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`) : String(y + 1);
}

export interface YearBook {
  year: string;
  gm: GmAward | null;
  teams: { kind: GmAwardKind; winners: GmAward[] }[];
  /** Newest first. */
  months: { period: string; gm: GmAward | null; legacy: GmAward | null }[];
  weeks: GmAward[];
}
/** Every award by year, newest first. */
export function yearBooks(awards: readonly GmAward[]): YearBook[] {
  const years = [...new Set(awards.map(awardYear))].sort().reverse();
  return years.map(year => {
    const mine = awards.filter(a => awardYear(a) === year);
    const one = (kind: GmAwardKind, period: string) => mine.find(a => a.kind === kind && a.period === period) ?? null;
    const months = [...new Set(mine.filter(a => a.kind === 'month' || a.kind === 'legacy').map(a => a.period))].sort().reverse();
    return {
      year, gm: one('year', year),
      teams: (['all-gm-1', 'all-gm-2', 'all-gm-3'] as const).map(kind => ({ kind, winners: mine.filter(a => a.kind === kind).sort((a, b) => a.place - b.place) })).filter(t => t.winners.length),
      months: months.map(period => ({ period, gm: one('month', period), legacy: one('legacy', period) })),
      weeks: mine.filter(a => a.kind === 'week').sort((a, b) => b.period.localeCompare(a.period)),
    };
  });
}

export interface DecoratedGm { rank: number; gm: GmAward; total: number; counts: Partial<Record<GmAwardKind, number>>; first: string; latest: string }
/** The most decorated GMs: most awards first, then the bigger awards (GM_AWARD_KINDS runs from GM of the Year down). */
export function mostDecorated(awards: readonly GmAward[]): DecoratedGm[] {
  const by = new Map<string, GmAward[]>();
  for (const a of awards) by.set(a.userId, [...by.get(a.userId) ?? [], a]);
  const rows = [...by.values()].map(list => {
    const counts: Partial<Record<GmAwardKind, number>> = {};
    for (const a of list) counts[a.kind] = (counts[a.kind] ?? 0) + 1;
    const dates = list.map(a => a.awardedAt).sort();
    return { rank: 0, gm: list[0], total: list.length, counts, first: dates[0], latest: dates.at(-1)! };
  });
  const better = (a: DecoratedGm, b: DecoratedGm) => {
    if (a.total !== b.total) return b.total - a.total;
    for (const kind of GM_AWARD_KINDS) { const d = (b.counts[kind] ?? 0) - (a.counts[kind] ?? 0); if (d) return d; }
    return 0;
  };
  rows.sort((a, b) => better(a, b) || a.gm.username.localeCompare(b.gm.username));
  // GMs with exactly the same awards share a place.
  rows.forEach((r, i) => { r.rank = i && better(rows[i - 1], r) === 0 ? rows[i - 1].rank : i + 1; });
  return rows;
}

export interface Streak { gm: GmAward; length: number; from: string; to: string }
/** The longest run of one award in a row, the most recent when tied. */
export function longestStreak(awards: readonly GmAward[], kind: 'week' | 'month' | 'year'): Streak | null {
  const list = awards.filter(a => a.kind === kind).sort((a, b) => a.period.localeCompare(b.period));
  const runs: Streak[] = [];
  for (const a of list) {
    const last = runs.at(-1);
    if (last && last.gm.userId === a.userId && nextPeriod(last.to) === a.period) { last.gm = a; last.length++; last.to = a.period; }
    else runs.push({ gm: a, length: 1, from: a.period, to: a.period });
  }
  return runs.reduce<Streak | null>((best, r) => (!best || r.length >= best.length ? r : best), null);
}

/** How far ahead of second place a race was won, in award-score points. */
export const margin = (a: GmAward) => (isRace(a) && a.runnerUp ? (a.value - a.runnerUp.value) / 100 : null);

export interface AwardRecord { id: string; label: string; value: string; award: GmAward; note?: string }
const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
/** The record book. A record appears once there is something to compare: two races, two wins in a row. */
export function awardRecords(awards: readonly GmAward[]): AwardRecord[] {
  const races = awards.filter(isRace);
  const top = (list: readonly GmAward[], of: (a: GmAward) => number | null, low = false) => {
    let best: GmAward | null = null, at: number | null = null;
    for (const a of list) { const v = of(a); if (v != null && (at == null || (low ? v < at : v > at))) { best = a; at = v; } }
    return best && at != null ? { a: best, v: at } : null;
  };
  const out: AwardRecord[] = [];
  const add = (id: string, label: string, hit: { a: GmAward; v: number } | null, value: (v: number) => string, note?: (a: GmAward) => string | undefined) => { if (hit) out.push({ id, label, value: value(hit.v), award: hit.a, note: note?.(hit.a) }); };
  add('score', 'Highest winning score', top(races, a => a.value / 100), v => v.toFixed(1));
  const decided = races.filter(a => a.runnerUp), over = (a: GmAward) => (a.runnerUp?.username ? `over @${a.runnerUp.username}` : undefined);
  if (decided.length) add('close', 'Closest race', top(decided, margin, true), v => `${v.toFixed(v < 0.1 ? 2 : 1)} points`, over);
  if (decided.length > 1) add('blowout', 'Biggest win', top(decided, margin), v => `${v.toFixed(1)} points`, over);
  for (const [kind, label] of [['week', 'GM of the Week'], ['month', 'GM of the Month'], ['year', 'GM of the Year']] as const) {
    const s = longestStreak(awards, kind);
    if (s && s.length > 1) out.push({ id: `streak-${kind}`, label: `Longest ${label} streak`, value: `${s.length} in a row`, award: s.gm });
  }
  add('legacy', 'Greatest Legacy Maker', top(awards.filter(a => a.kind === 'legacy'), a => a.value), v => `Legacy ${v.toLocaleString()}`, a => a.detail);
  add('xp', 'Most XP in a winning week', top(awards.filter(a => a.kind === 'week' && a.gains?.xp), a => a.gains!.xp), v => `+${v.toLocaleString()}`);
  add('trophies', 'Most trophies in a winning week', top(awards.filter(a => a.kind === 'week' && a.gains?.trophies), a => a.gains!.trophies), v => `+${v.toLocaleString()}`);
  if (races.some(a => a.field)) add('field', 'Biggest race', top(races, a => a.field ?? null), v => plural(v, 'GM'));
  return out;
}

export interface GmHistory { gm: GmAward; awards: GmAward[]; years: { year: string; awards: GmAward[] }[]; counts: Partial<Record<GmAwardKind, number>>; bestScore: GmAward | null; streak: Streak | null; rank: number }
/** One GM's awards, newest first; null when they haven't won any. */
export function gmHistory(awards: readonly GmAward[], username: string): GmHistory | null {
  const name = username.toLowerCase(), order = (a: GmAward) => GM_AWARD_KINDS.indexOf(a.kind);
  const mine = awards.filter(a => a.username.toLowerCase() === name).sort((a, b) => b.awardedAt.localeCompare(a.awardedAt) || order(a) - order(b));
  if (!mine.length) return null;
  const row = mostDecorated(awards).find(d => d.gm.userId === mine[0].userId)!;
  const years = [...new Set(mine.map(awardYear))].sort().reverse();
  const streak = longestStreak(mine, 'week');
  return {
    gm: mine[0], awards: mine, years: years.map(year => ({ year, awards: mine.filter(a => awardYear(a) === year) })), counts: row.counts, rank: row.rank,
    bestScore: mine.filter(isRace).reduce<GmAward | null>((best, a) => (!best || a.value > best.value ? a : best), null), streak: streak && streak.length > 1 ? streak : null,
  };
}
