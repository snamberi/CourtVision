import { cloudEnabled, supa } from './account';
import { requestCache } from './requestCache';

/*
 * GM of the Week, Month and Year (supabase/migrations/20261218110000_gm_awards.sql). The server gives each one to the
 * GM who gained the most profile XP in that period: the week on Monday 00:00 UTC, the month on the 1st and the year on
 * 30 December. Awards belong to the profile and stay on it.
 */

export type GmAwardKind = 'year' | 'month' | 'week';
export const GM_AWARD_KINDS: readonly GmAwardKind[] = ['year', 'month', 'week'];
export const GM_AWARD_NAME: Record<GmAwardKind, string> = { year: 'GM of the Year', month: 'GM of the Month', week: 'GM of the Week' };
export const GM_AWARD_ICON: Record<GmAwardKind, string> = { year: 'crown', month: 'trophy', week: 'medal' };

export interface GmAward {
  kind: GmAwardKind;
  period: string;
  userId: string;
  username: string;
  title?: string;
  icon?: string;
  color?: string;
  xpGained: number;
  awardedAt: string;
}

const PERIOD: Record<GmAwardKind, RegExp> = { year: /^\d{4}$/, month: /^\d{4}-(0[1-9]|1[0-2])$/, week: /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/ };
const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

/** One row of lb_gm_awards, or null when it doesn't look right. */
export function readGmAward(row: unknown): GmAward | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  const kind = r.kind as GmAwardKind;
  if (!GM_AWARD_KINDS.includes(kind) || typeof r.period !== 'string' || !PERIOD[kind].test(r.period)) return null;
  const xp = Number(r.xp_gained);
  if (typeof r.user_id !== 'string' || !r.user_id || typeof r.username !== 'string' || !r.username || !Number.isFinite(xp) || xp <= 0) return null;
  return { kind, period: r.period, userId: r.user_id, username: r.username, title: text(r.title), icon: text(r.icon), color: text(r.color), xpGained: Math.round(xp), awardedAt: typeof r.awarded_at === 'string' ? r.awarded_at : '' };
}

/** "2026", "December 2026" or "Week 51, 2026". */
export function gmAwardPeriod(kind: GmAwardKind, period: string): string {
  if (kind === 'year') return period;
  if (kind === 'month') {
    const [y, m] = period.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  }
  const [y, w] = period.split('-W');
  return `Week ${Number(w)}, ${y}`;
}

export const gmAwardKey = (a: Pick<GmAward, 'kind' | 'period'>) => `${a.kind}:${a.period}`;

/** The latest winner of each award: Year, then Month, then Week. */
export function currentGmAwards(awards: readonly GmAward[]): GmAward[] {
  return GM_AWARD_KINDS.flatMap(kind => {
    const latest = awards.filter(a => a.kind === kind).sort((a, b) => b.period.localeCompare(a.period))[0];
    return latest ? [latest] : [];
  });
}

export interface GmAwardShelf { kind: GmAwardKind; count: number; latest: GmAward; periods: string[] }
/** Every award one GM has won, grouped by kind, newest first within each. */
export function gmAwardsOf(awards: readonly GmAward[], userId: string | null | undefined): GmAwardShelf[] {
  if (!userId) return [];
  return GM_AWARD_KINDS.flatMap(kind => {
    const won = awards.filter(a => a.kind === kind && a.userId === userId).sort((a, b) => b.period.localeCompare(a.period));
    return won.length ? [{ kind, count: won.length, latest: won[0], periods: won.map(a => a.period) }] : [];
  });
}

/** The current winners this device hasn't been shown yet. */
export function unseenGmAwards(awards: readonly GmAward[], seen: ReadonlySet<string>): GmAward[] {
  return currentGmAwards(awards).filter(a => !seen.has(gmAwardKey(a)));
}

const SEEN_KEY = 'cv-gm-awards-seen-v1';
export function readSeenGmAwards(): Set<string> {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]');
    return new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []);
  } catch { return new Set(); }
}
export function markGmAwardsSeen(awards: readonly GmAward[]) {
  const ids = new Set([...readSeenGmAwards(), ...awards.map(gmAwardKey)]);
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...ids].slice(-200))); } catch { /* shown again next time */ }
}

const cache = requestCache<GmAward[]>(60_000, 1);
/** Every award given so far (a few dozen rows a year). */
export function loadGmAwards(): Promise<GmAward[]> {
  if (!cloudEnabled) return Promise.resolve([]);
  return cache.get('all', async () => {
    const client = await supa();
    const { data, error } = await client.from('lb_gm_awards')
      .select('kind,period,user_id,username,title,icon,color,xp_gained,awarded_at')
      .order('awarded_at', { ascending: false }).limit(1000);
    if (error) throw error;
    return ((data ?? []) as unknown[]).map(readGmAward).filter((a): a is GmAward => a !== null);
  });
}
