import { localRead, type Read } from '../lib/kv';
import { addFeaturedXp, type FeaturedMode } from '../retention/modeOfWeek';

/*
 * XP by the hour (since Update 51.4): every mode pays 4,000 XP an hour on its easiest setting and 5,000 on its
 * hardest, for the time you really play. The clock (usePlayClock) runs only while the game is in front of you and you
 * have touched it lately, and the time is paid when something finishes: a run, a season, a game of yours. So a quick
 * loss on purpose pays no better than a long run, and time spent on an open page alone pays nothing.
 *
 * Old progress keeps the XP it always had. Records still count new runs for the boards and achievements, so what those
 * records would add for a run that was paid by the clock is taken off again (`o`): the same run never pays twice.
 *
 * Saved: a handful of totals per device (they add up, so two devices never overwrite each other), about 60 letters each.
 */
export type PayMode = 'gm' | 'rebuild' | 'career' | 'hunt' | 'perfect' | 'survival' | 'story' | 'quick' | 'mycareer' | 'world' | 'milestone' | 'college';
type Totals = Partial<Record<PayMode, number>>;
export interface XpPay { /** XP paid, by device and mode. */ p: Record<string, Totals>; /** XP in the records that the clock already paid for. */ o: Totals }

export const XP_PAY_KEY = 'cv-xp-pay', XP_CLOCK_KEY = 'cv-xp-clock', XP_DEVICE_KEY = 'cv-xp-device';
export const XP_EASY = 4000, XP_HARD = 5000;
/** The longest stretch one payment covers, in seconds. */
const MOST = 3600;
const FEATURED: Partial<Record<PayMode, FeaturedMode>> = { hunt: 'legends', perfect: 'perfect', career: 'career', rebuild: 'rebuild' };
/** How hard each named setting is, from 0 (easiest) to 1. */
const HARD: Record<string, number> = { rookie: 0, easy: 0, Hard: 0, pro: 0.5, normal: 0.5, 'Very hard': 0.5, legend: 1, hard: 1, Brutal: 1 };
export const xpPerHour = (level: string | number | undefined = 'pro') => XP_EASY + (XP_HARD - XP_EASY) * Math.max(0, Math.min(1, typeof level === 'number' ? level : HARD[level] ?? 0.5));

const whole = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(50_000_000, Math.round(v)) : 0;
const clean = (t: unknown): Totals => Object.fromEntries(Object.entries((t && typeof t === 'object' ? t : {}) as Totals).flatMap(([k, v]) => (/^[a-z]{2,10}$/.test(k) && whole(v) ? [[k, whole(v)]] : [])));
export function readXpPay(read: Read = localRead): XpPay {
  try {
    const r = JSON.parse(read(XP_PAY_KEY) ?? 'null') as Partial<XpPay> | null;
    return { p: Object.fromEntries(Object.entries(r?.p ?? {}).filter(([k]) => /^[a-z0-9]{1,12}$/.test(k)).slice(0, 40).map(([k, t]) => [k, clean(t)])), o: clean(r?.o) };
  } catch { return { p: {}, o: {} }; }
}
const most = (a: Totals = {}, b: Totals = {}): Totals => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(k => [k, Math.max(a[k as PayMode] ?? 0, b[k as PayMode] ?? 0)]));
export const mergeXpPay = (a: XpPay, b: XpPay): XpPay => ({ p: Object.fromEntries([...new Set([...Object.keys(a.p), ...Object.keys(b.p)])].map(d => [d, most(a.p[d], b.p[d])])), o: most(a.o, b.o) });

export const paidXp = (pay: XpPay, mode: PayMode) => Object.values(pay.p).reduce((n, t) => n + (t[mode] ?? 0), 0);
/** A mode's XP: what its records are worth, less what the clock paid for instead, plus the clock. */
export const modeXp = (pay: XpPay, mode: PayMode, records = 0) => Math.max(0, records - (pay.o[mode] ?? 0)) + paidXp(pay, mode);

function device(): string {
  const known = localStorage.getItem(XP_DEVICE_KEY);
  if (known && /^[a-z0-9]{1,12}$/.test(known)) return known;
  const id = Math.random().toString(36).slice(2, 8) || 'here';
  localStorage.setItem(XP_DEVICE_KEY, id);
  return id;
}
const clock = (): Totals => { try { return JSON.parse(localStorage.getItem(XP_CLOCK_KEY) ?? '{}') as Totals; } catch { return {}; } };
/** Seconds played in a mode that haven't been paid yet. */
export const unpaidSeconds = (mode: PayMode) => clock()[mode] ?? 0;
export function addUnpaid(mode: PayMode, seconds: number): void {
  const c = clock();
  try { localStorage.setItem(XP_CLOCK_KEY, JSON.stringify({ ...c, [mode]: Math.min(MOST, (c[mode] ?? 0) + seconds) })); } catch { /* storage blocked */ }
}
/** The records just gained (or are about to gain) this much XP for something the clock pays: it isn't counted twice. */
export function replaceXp(mode: PayMode, xp: number): void {
  if (!(xp > 0)) return;
  try { const pay = readXpPay(); localStorage.setItem(XP_PAY_KEY, JSON.stringify({ ...pay, o: { ...pay.o, [mode]: (pay.o[mode] ?? 0) + Math.round(xp) } })); } catch { /* storage blocked */ }
}
/** Something finished: pays for the time it took. Returns the XP. */
export function payXp(mode: PayMode, level?: string | number, now = new Date()): number {
  const seconds = unpaidSeconds(mode), rate = xpPerHour(level), xp = Math.floor(seconds * rate / 3600);
  if (xp <= 0) return 0;
  try {
    const me = device(), pay = readXpPay(), mine = pay.p[me] ?? {};
    localStorage.setItem(XP_PAY_KEY, JSON.stringify({ ...pay, p: { ...pay.p, [me]: { ...mine, [mode]: (mine[mode] ?? 0) + xp } } }));
    localStorage.setItem(XP_CLOCK_KEY, JSON.stringify({ ...clock(), [mode]: 0 }));
    if (FEATURED[mode]) addFeaturedXp(FEATURED[mode], me, xp, now);
    window.dispatchEvent(new Event('courtvision:progress'));
  } catch { return 0; }
  return xp;
}
/** Forgets a mode's unpaid time: it went into something that earns no XP (a sandbox league, a Create Anything career). */
export function dropUnpaid(mode: PayMode): void {
  if (!unpaidSeconds(mode)) return;
  try { localStorage.setItem(XP_CLOCK_KEY, JSON.stringify({ ...clock(), [mode]: 0 })); } catch { /* storage blocked */ }
}
