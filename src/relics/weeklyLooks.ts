import { spendCoins, type RelicState } from './relics';

/*
 * This week's looks: 24 cheap pieces in kinds coins couldn't buy before (pet outfits, phone cases, card frames, court
 * floors, picture frames and app themes). Four are on show, four new ones every Monday, and all of them come round
 * again after six weeks. The shop's other cosmetics keep their own days and prices.
 */
export type WeeklyLookKind = 'pet' | 'phone' | 'frame' | 'floor' | 'avatarFrame' | 'look';
export interface WeeklyLook { key: string; kind: WeeklyLookKind; id: string; name: string; label: string; price: number }
export const WEEKLY_LOOK_PRICE: Record<WeeklyLookKind, number> = { pet: 300, phone: 300, frame: 600, floor: 900, avatarFrame: 1500, look: 2500 };
const LABEL: Record<WeeklyLookKind, string> = { pet: 'Pet outfit', phone: 'Phone case', frame: 'Card frame', floor: 'Court floor', avatarFrame: 'Picture frame', look: 'App theme' };
const p = (kind: WeeklyLookKind, id: string, name: string): WeeklyLook => ({ key: `look-${kind}-${id}`, kind, id, name, label: LABEL[kind], price: WEEKLY_LOOK_PRICE[kind] });

/** Six weeks of four. */
export const WEEKLY_LOOK_WEEKS: WeeklyLook[][] = [
  [p('pet', 'headband', 'Sweatband'), p('phone', 'bubblegum', 'Bubblegum'), p('floor', 'clay', 'Clay tiles'), p('look', 'rosegold', 'Rose Gold')],
  [p('pet', 'cap', 'Ball cap'), p('phone', 'scoreboard', 'Scoreboard'), p('frame', 'chalk', 'Chalkboard'), p('avatarFrame', 'laurel', 'Laurel wreath')],
  [p('pet', 'scarf', 'Striped scarf'), p('phone', 'denim', 'Denim'), p('frame', 'ticket', 'Ticket stub'), p('floor', 'bluewood', 'Blue stain')],
  [p('pet', 'flower', 'Flower'), p('phone', 'mint', 'Mint'), p('frame', 'varsity', 'Varsity stripes'), p('look', 'deepsea', 'Deep Sea')],
  [p('pet', 'medal', 'Medal'), p('phone', 'sunset', 'Sunset'), p('floor', 'schoolgym', 'School gym'), p('avatarFrame', 'hoopnet', 'Rim and net')],
  [p('frame', 'mosaic', 'Mosaic'), p('floor', 'pastel', 'Pastel tiles'), p('avatarFrame', 'stitched', 'Game leather'), p('look', 'claycourt', 'Clay Court')],
];
export const WEEKLY_LOOKS = WEEKLY_LOOK_WEEKS.flat();
export const WEEKLY_LOOK_BY_KEY = new Map(WEEKLY_LOOKS.map(l => [l.key, l]));

const WEEK_MS = 7 * 86_400_000, FIRST_MONDAY = Date.UTC(2026, 11, 28);
const weekNumber = (now: Date) => Math.floor((now.getTime() - FIRST_MONDAY) / WEEK_MS);
const slot = (n: number) => ((n % WEEKLY_LOOK_WEEKS.length) + WEEKLY_LOOK_WEEKS.length) % WEEKLY_LOOK_WEEKS.length;
/** The four on show in this week (Monday to Sunday, UTC, like the weekly board). */
export const looksThisWeek = (now = new Date()): WeeklyLook[] => WEEKLY_LOOK_WEEKS[slot(weekNumber(now))];
/** How many weeks until a look is on show: 0 is now. */
export const weeksUntil = (key: string, now = new Date()) => slot(WEEKLY_LOOK_WEEKS.findIndex(w => w.some(l => l.key === key)) - weekNumber(now));

export function buyWeeklyLook(state: RelicState, key: string, now = new Date()): RelicState | null {
  const look = looksThisWeek(now).find(l => l.key === key);
  if (!look || (state.cosmetics ?? []).includes(key)) return null;
  const paid = spendCoins(state, look.price, look.name);
  return paid && { ...paid, cosmetics: [...(paid.cosmetics ?? []), key] };
}
