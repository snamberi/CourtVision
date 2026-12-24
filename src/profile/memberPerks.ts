import type { Delivery } from '../relics/deliveries';

/*
 * What a registered player gets: a welcome pack once, account anniversaries, and community event rewards.
 *
 * None of it needs a database row. The server works the rewards out at each sync from the day the account was made
 * (Supabase's own clock, never the device's) and puts them in the player's vault as receipts. A receipt's id is the
 * same for everyone, so a vault can hold each one only once: a second device, another sync, or a new account made on
 * the same progress finds the receipt already there and pays nothing.
 */

/** Cosmetics only registered players can have. The server decides who holds them, so they can't be typed into a save. */
export const MEMBER_COSMETICS = {
  icon: 'member-ball', color: 'member-ink', halfYearColor: 'member-letterman', yearIcon: 'member-year-ball',
} as const;
const YEAR_WORDS = ['One', 'Two', 'Three', 'Four', 'Five'];
/** "One-Year GM" to "Five-Year GM", each with its own vault key. */
export const YEAR_TITLES = YEAR_WORDS.map((word, i) => ({ title: `${word}-Year GM`, key: `member-year-title-${i + 1}`, how: `Keep your account for ${i + 1} year${i ? 's' : ''}` }));
export const isMemberCosmetic = (key: string) => key.startsWith('member-');

export const WELCOME_ID = 'member-welcome';
export const WELCOME_PACK: Delivery = {
  id: WELCOME_ID, coins: 1000, spins: 5, lucky: 1, gems: 20, items: [],
  cosmetics: [MEMBER_COSMETICS.icon, MEMBER_COSMETICS.color], label: 'Welcome pack',
};

type Pay = Pick<Delivery, 'coins' | 'spins' | 'lucky' | 'gems' | 'cosmetics'>;
const MONTH_REWARDS: { months: number; id: string; name: string; pay: Pay }[] = [
  { months: 1, id: 'member-1m', name: '1 month', pay: { coins: 500, spins: 2, lucky: 0, gems: 0, cosmetics: [] } },
  { months: 6, id: 'member-6m', name: '6 months', pay: { coins: 1500, spins: 5, lucky: 1, gems: 10, cosmetics: [MEMBER_COSMETICS.halfYearColor] } },
];
const yearPay = (year: number): Pay => ({ coins: 3000, spins: 10, lucky: 2, gems: 25,
  cosmetics: [...(year === 1 ? [MEMBER_COSMETICS.yearIcon] : []), ...(YEAR_TITLES[year - 1] ? [YEAR_TITLES[year - 1].key] : [])] });

export interface Anniversary { id: string; name: string; at: Date; reward: Delivery }

/** The same day of the month, `months` later (the 31st becomes the last day of a shorter month). */
export function addMonths(from: Date, months: number): Date {
  const first = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(from.getUTCDate(), last));
  return first;
}

/** Every anniversary up to `until`, plus the next one after it. */
export function anniversaries(createdAt: string | number | Date, until: Date): Anniversary[] {
  const created = new Date(createdAt);
  if (!Number.isFinite(created.getTime())) return [];
  const make = (id: string, name: string, months: number, pay: Pay): Anniversary =>
    ({ id, name, at: addMonths(created, months), reward: { id, items: [], label: `Account anniversary · ${name}`, ...pay } });
  const out = MONTH_REWARDS.map(m => make(m.id, m.name, m.months, m.pay));
  for (let year = 1; year <= 50; year++) {
    const a = make(`member-year-${year}`, `${year} year${year > 1 ? 's' : ''}`, year * 12, yearPay(year));
    out.push(a);
    if (a.at > until) break;
  }
  const due = out.filter(a => a.at <= until), next = out.find(a => a.at > until);
  return next ? [...due, next] : due;
}
export const nextAnniversary = (createdAt: string | number | Date, now = new Date()) => anniversaries(createdAt, now).find(a => a.at > now) ?? null;

/** The receipts an account has earned by `now`: the welcome pack, then each anniversary that has come. */
export function memberReceipts(createdAt: string | undefined, now: Date): Delivery[] {
  const created = createdAt ? new Date(createdAt) : null;
  if (!created || !Number.isFinite(created.getTime()) || created > now) return [];
  return [WELCOME_PACK, ...anniversaries(created, now).filter(a => a.at <= now).map(a => a.reward)];
}

/** The names of what a receipt's cosmetics are, for the reward card and the popup. */
const COSMETIC_NAMES: Record<string, string> = {
  [MEMBER_COSMETICS.icon]: 'Members\' Ball icon', [MEMBER_COSMETICS.color]: 'Signed Ink name colour',
  [MEMBER_COSMETICS.halfYearColor]: 'Letterman name colour', [MEMBER_COSMETICS.yearIcon]: 'Anniversary Ball icon',
  ...Object.fromEntries(YEAR_TITLES.map(t => [t.key, `"${t.title}" title`])),
};
const count = (n: number, one: string, many = `${one}s`) => (n ? [`${n.toLocaleString('en-US')} ${n === 1 ? one : many}`] : []);
/** "1,000 coins, 5 Relic Spins, 1 Lucky Spin, 20 gems, Members' Ball icon". */
export function rewardText(d: Pick<Delivery, 'coins' | 'spins' | 'lucky' | 'gems'> & { cosmetics?: string[] }): string {
  return [...count(d.coins, 'coin'), ...count(d.spins, 'Relic Spin'), ...count(d.lucky, 'Lucky Spin'), ...count(d.gems, 'gem'),
    ...(d.cosmetics ?? []).flatMap(k => (COSMETIC_NAMES[k] ? [COSMETIC_NAMES[k]] : []))].join(', ');
}

// ---------------------------------------------------------------- the reward card on the main menu

/** Receipts that get their own card: the welcome pack, anniversaries and community events. */
export const isMemberReceipt = (id: string) => id.startsWith('member-') || id.startsWith('event:');
const SEEN_KEY = 'cv-member-rewards-seen';
export const readSeenRewards = (): string[] => { try { const v: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } };
export function markRewardsSeen(ids: string[]): void {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...readSeenRewards(), ...ids])].slice(-200))); } catch { /* storage blocked */ }
}
