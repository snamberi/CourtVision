import { localRead, type Read } from '../lib/kv';
import { changeGems, earn, loadRelics, saveRelics, type RelicState } from '../relics/relics';
import { readActivity } from './activity';
import { readStreak } from './streak';

/*
 * Welcome back: a gift and a short recap for someone returning after a week or more away. The last few days you played
 * (UTC) are kept with your account, so a device you hadn't opened for a while never mistakes you for a returning player
 * when you were playing on another one. Everything else is read from what the device already has.
 */

export const VISITS_KEY = 'cv-visits';
export const AWAY_DAYS = 7;
/** A gift that wasn't collected on the day you came back waits this many days more. */
const WAITS = 3;
const KEEP = 8;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayOf = (at: number | Date) => new Date(at).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
const tidy = (days: readonly unknown[]) => [...new Set(days.filter((d): d is string => typeof d === 'string' && DAY.test(d) && Number.isFinite(Date.parse(d))))].sort().slice(-KEEP);

export interface Visits { days: string[] }
export function readVisits(read: Read = localRead): Visits {
  try { const v = JSON.parse(read(VISITS_KEY) ?? 'null') as Partial<Visits> | null; return { days: tidy(Array.isArray(v?.days) ? v.days : []) }; } catch { return { days: [] }; }
}
export const mergeVisits = (a: Visits, b: Visits): Visits => ({ days: tidy([...a.days, ...b.days]) });

/**
 * Notes today. Call it before the daily streak notes its own visit: on the first day with this list, the day before
 * today comes from the streak (and from the last thing you finished).
 */
export function noteVisitDay(now = new Date()): Visits {
  const today = dayOf(now), v = readVisits();
  if (v.days.includes(today)) return v;
  const before: string[] = [];
  const last = readStreak().last;
  if (last && last < today) before.push(last, ...readActivity().map(a => dayOf(a.at)).filter(d => d < today));
  const next = { days: tidy([...v.days, ...before, today]) };
  try { localStorage.setItem(VISITS_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  return next;
}

export interface Absence { /** The last day played before it. */ from: string; days: number }
const giftKey = (from: string) => `welcome-back:${from}`;

/** The week or more you just came back from, while its gift is still to be collected. */
export function currentAbsence(now = new Date(), read: Read = localRead): Absence | null {
  const today = dayOf(now), days = readVisits(read).days.filter(d => d <= today);
  for (let i = days.length - 1; i > 0; i--) {
    if (daysBetween(days[i], today) > WAITS) return null;
    const away = daysBetween(days[i - 1], days[i]);
    if (away >= AWAY_DAYS) return loadRelics(read).granted.includes(giftKey(days[i - 1])) ? null : { from: days[i - 1], days: away };
  }
  return null;
}

export interface Gift { spins: number; coins: number; gems: number }
/** Bigger the longer you were away, and always less than the daily chests of the days you missed. */
export const giftFor = (days: number): Gift => days >= 30 ? { spins: 8, coins: 1_500, gems: 50 } : days >= 14 ? { spins: 5, coins: 800, gems: 30 } : { spins: 3, coins: 400, gems: 15 };

/** Pays the gift once, whichever device collects it. */
export function withGift(state: RelicState, absence: Absence): RelicState {
  const key = giftKey(absence.from), gift = giftFor(absence.days);
  if (state.granted.includes(key)) return state;
  const paid = earn({ ...state, spins: state.spins + gift.spins, granted: [...state.granted, key].slice(-2000) }, gift.coins, 'Welcome back');
  return changeGems(paid, gift.gems, key);
}
export function collectGift(absence: Absence): void {
  const before = loadRelics(), after = withGift(before, absence);
  if (after !== before) saveRelics(after);
}
