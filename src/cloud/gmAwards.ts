import { cloudEnabled, supa } from './account';
import { requestCache } from './requestCache';

/*
 * Profile awards (supabase/migrations/20261218110000_gm_awards.sql), kept on the winner's profile for good:
 * - GM of the Week, Month and Year: the GM with the best award score in that period. The week is given on Monday
 *   00:00 UTC, the month on the 1st and the year on 30 December.
 * - All-GM First, Second and Third Teams: places 1-5, 6-10 and 11-15 by award score that year, given with GM of the Year.
 * - Award score (0-100): 45% profile XP gained, 45% trophies gained, 8% Ranked points gained, 2% weekly board wins,
 *   each scored against the period's best.
 * - Legacy Maker: the GM whose Career player retired that month with the highest Legacy score, given on the 1st.
 */

export type GmAwardKind = 'year' | 'all-gm-1' | 'all-gm-2' | 'all-gm-3' | 'month' | 'legacy' | 'week';
export const GM_AWARD_KINDS: readonly GmAwardKind[] = ['year', 'all-gm-1', 'all-gm-2', 'all-gm-3', 'month', 'legacy', 'week'];
export const GM_AWARD_NAME: Record<GmAwardKind, string> = {
  year: 'GM of the Year', 'all-gm-1': 'All-GM First Team', 'all-gm-2': 'All-GM Second Team', 'all-gm-3': 'All-GM Third Team',
  month: 'GM of the Month', legacy: 'Legacy Maker', week: 'GM of the Week',
};
export const GM_AWARD_ICON: Record<GmAwardKind, string> = { year: 'crown', 'all-gm-1': 'star', 'all-gm-2': 'star', 'all-gm-3': 'star', month: 'trophy', legacy: 'medal', week: 'medal' };
/** Teams have five winners; every other award has one. */
export const isTeamAward = (kind: GmAwardKind) => kind.startsWith('all-gm-');

type PeriodKind = 'year' | 'month' | 'week';
const periodKind = (kind: GmAwardKind): PeriodKind => (kind === 'week' ? 'week' : kind === 'month' || kind === 'legacy' ? 'month' : 'year');

export interface GmAward {
  kind: GmAwardKind;
  period: string;
  /** 1 for single awards; 1-5 on an All-GM team. */
  place: number;
  userId: string;
  username: string;
  title?: string;
  icon?: string;
  color?: string;
  /** Award score x 100 (1-10000), or the Legacy score for Legacy Maker. */
  value: number;
  /** Legacy Maker: the Career player's name. */
  detail?: string;
  /** Other awards: what the winner gained in the period. */
  gains?: GmAwardGains;
  awardedAt: string;
}

export interface GmAwardGains { xp: number; trophies: number; ranked: number; weeklyWins: number }
/** "xp=5300;tr=12000;rp=40;ww=1", as the server writes it. */
export function readGains(detail: unknown): GmAwardGains | undefined {
  if (typeof detail !== 'string') return undefined;
  const m = /^xp=(\d{1,12});tr=(\d{1,12});rp=(\d{1,12});ww=(\d{1,6})$/.exec(detail);
  return m ? { xp: Number(m[1]), trophies: Number(m[2]), ranked: Number(m[3]), weeklyWins: Number(m[4]) } : undefined;
}

const PERIOD: Record<PeriodKind, RegExp> = { year: /^\d{4}$/, month: /^\d{4}-(0[1-9]|1[0-2])$/, week: /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/ };
const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

/** One row of lb_gm_awards, or null when it doesn't look right. */
export function readGmAward(row: unknown): GmAward | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  const kind = r.kind as GmAwardKind;
  if (!GM_AWARD_KINDS.includes(kind) || typeof r.period !== 'string' || !PERIOD[periodKind(kind)].test(r.period)) return null;
  const value = Number(r.value), place = r.place == null ? 1 : Number(r.place);
  if (!Number.isInteger(place) || place < 1 || place > (isTeamAward(kind) ? 5 : 1)) return null;
  if (typeof r.user_id !== 'string' || !r.user_id || typeof r.username !== 'string' || !r.username || !Number.isFinite(value) || value <= 0) return null;
  if (kind !== 'legacy' && value > 10_000) return null;
  const legacy = kind === 'legacy';
  return { kind, period: r.period, place, userId: r.user_id, username: r.username, title: text(r.title), icon: text(r.icon), color: text(r.color),
    value: Math.round(value), detail: legacy ? text(r.detail)?.slice(0, 60) : undefined, gains: legacy ? undefined : readGains(r.detail),
    awardedAt: typeof r.awarded_at === 'string' ? r.awarded_at : '' };
}

/** "2026", "December 2026" or "Week 51, 2026". */
export function gmAwardPeriod(kind: GmAwardKind, period: string): string {
  const p = periodKind(kind);
  if (p === 'year') return period;
  if (p === 'month') {
    const [y, m] = period.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  }
  const [y, w] = period.split('-W');
  return `Week ${Number(w)}, ${y}`;
}

/** What the winner did: "Score 87.4 · +5,300 XP · +12,000 trophies · +40 Ranked · 1 weekly win" or "Legacy 142 with Jay Cole". */
export function gmAwardFeat(a: GmAward): string {
  if (a.kind === 'legacy') return `Legacy ${a.value.toLocaleString()}${a.detail ? ` with ${a.detail}` : ''}`;
  const g = a.gains, parts = [`Score ${(a.value / 100).toFixed(1)}`];
  if (g) {
    if (g.xp) parts.push(`+${g.xp.toLocaleString()} XP`);
    if (g.trophies) parts.push(`+${g.trophies.toLocaleString()} trophies`);
    if (g.ranked) parts.push(`+${g.ranked.toLocaleString()} Ranked`);
    if (g.weeklyWins) parts.push(`${g.weeklyWins} weekly win${g.weeklyWins === 1 ? '' : 's'}`);
  }
  return parts.join(' · ');
}

export const gmAwardKey = (a: Pick<GmAward, 'kind' | 'period'>) => `${a.kind}:${a.period}`;

export interface GmAwardGroup { kind: GmAwardKind; period: string; winners: GmAward[] }
/** The latest winners of each award, in GM_AWARD_KINDS order. A team lists its five in place order. */
export function currentGmAwards(awards: readonly GmAward[]): GmAwardGroup[] {
  return GM_AWARD_KINDS.flatMap(kind => {
    const mine = awards.filter(a => a.kind === kind);
    const period = mine.map(a => a.period).sort().at(-1);
    return period ? [{ kind, period, winners: mine.filter(a => a.period === period).sort((a, b) => a.place - b.place) }] : [];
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
export function unseenGmAwards(awards: readonly GmAward[], seen: ReadonlySet<string>): GmAwardGroup[] {
  return currentGmAwards(awards).filter(g => !seen.has(gmAwardKey(g)));
}

const SEEN_KEY = 'cv-gm-awards-seen-v1';
export function readSeenGmAwards(): Set<string> {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]');
    return new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []);
  } catch { return new Set(); }
}
export function markGmAwardsSeen(groups: readonly GmAwardGroup[]) {
  const ids = new Set([...readSeenGmAwards(), ...groups.map(gmAwardKey)]);
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...ids].slice(-300))); } catch { /* shown again next time */ }
}

const cache = requestCache<GmAward[]>(60_000, 1);
/** Every award given so far (a few hundred rows a year at most). */
export function loadGmAwards(): Promise<GmAward[]> {
  if (!cloudEnabled) return Promise.resolve([]);
  return cache.get('all', async () => {
    const client = await supa();
    const { data, error } = await client.from('lb_gm_awards')
      .select('kind,period,place,user_id,username,title,icon,color,value,detail,awarded_at')
      .order('awarded_at', { ascending: false }).limit(2000);
    if (error) throw error;
    return ((data ?? []) as unknown[]).map(readGmAward).filter((a): a is GmAward => a !== null);
  });
}

export interface NextGmAward { kinds: GmAwardKind[]; at: number }
/** When the next awards are given, soonest first: GM of the Week on Monday 00:00 UTC, GM of the Month and Legacy Maker on the
 *  1st at 00:00 UTC, and GM of the Year with the All-GM Teams on 30 December at 00:00 UTC. The server gives them within the hour. */
export function nextGmAwardTimes(now: Date): NextGmAward[] {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const week = today + (8 - (new Date(today).getUTCDay() || 7)) * 86_400_000;
  const month = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
  const thisYear = Date.UTC(now.getUTCFullYear(), 11, 30);
  const year = now.getTime() < thisYear ? thisYear : Date.UTC(now.getUTCFullYear() + 1, 11, 30);
  return [
    { kinds: ['week'] as GmAwardKind[], at: week },
    { kinds: ['month', 'legacy'] as GmAwardKind[], at: month },
    { kinds: ['year', 'all-gm-1', 'all-gm-2', 'all-gm-3'] as GmAwardKind[], at: year },
  ].sort((a, b) => a.at - b.at);
}

/** Past winners of each award, newest period first: up to `perKind` periods of each, in GM_AWARD_KINDS order. */
export function recentGmAwards(awards: readonly GmAward[], perKind = 4): GmAwardGroup[] {
  return GM_AWARD_KINDS.flatMap(kind => {
    const mine = awards.filter(a => a.kind === kind);
    const periods = [...new Set(mine.map(a => a.period))].sort().reverse().slice(0, perKind);
    return periods.map(period => ({ kind, period, winners: mine.filter(a => a.period === period).sort((a, b) => a.place - b.place) }));
  });
}

/** GM of the Week race so far (supabase/migrations/20261223150000_gm_award_race.sql). */
export interface AwardRaceRow { place: number; username?: string; score: number; detail: string }
export interface AwardRace { from: string; to: string; players: number; top: AwardRaceRow[]; me: AwardRaceRow | null }
export async function loadAwardRace(): Promise<AwardRace | null> {
  if (!cloudEnabled) return null;
  try {
    const client = await supa();
    const { data, error } = await client.rpc('cv_gm_award_race');
    return error || !data ? null : data as AwardRace;
  } catch { return null; }
}
/** What the leader gained that you haven't yet, from the two detail strings ("xp=;tr=;rp=;ww="). */
export function raceGap(me: AwardRaceRow, leader: AwardRaceRow): { xp: number; trophies: number; ranked: number } {
  const a = readGains(me.detail), b = readGains(leader.detail);
  return { xp: Math.max(0, (b?.xp ?? 0) - (a?.xp ?? 0)), trophies: Math.max(0, (b?.trophies ?? 0) - (a?.trophies ?? 0)), ranked: Math.max(0, (b?.ranked ?? 0) - (a?.ranked ?? 0)) };
}
