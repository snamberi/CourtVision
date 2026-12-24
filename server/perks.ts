import { count, rest, type SupaEnv, type Fetch } from './supabase';
import { eventPays, eventReceipt, eventReceiptId, readEvent, type CommunityEvent } from '../src/cloud/communityEvents';
import { weekKey } from '../src/retention/week';
import type { Delivery } from '../src/relics/deliveries';

/** The events still paying, read at most once a minute per server. A database without the table yet has none. */
let cache: { url: string; at: number; events: CommunityEvent[] } | null = null;
async function payingEvents(env: SupaEnv, now: Date, f: Fetch): Promise<CommunityEvent[]> {
  if (!cache || cache.url !== env.url || Math.abs(now.getTime() - cache.at) > 60_000) {
    const since = weekKey(new Date(now.getTime() - 28 * 86_400_000));
    const rows = await rest(env, 'GET', `community_events?week=gte.${since}&select=id,title,board,week,goal,coins,spins,lucky,gems&order=id.desc&limit=20`, undefined, undefined, f).catch(() => []);
    cache = { url: env.url, at: now.getTime(), events: (Array.isArray(rows) ? rows : []).map(readEvent).filter((e): e is CommunityEvent => !!e) };
  }
  return cache.events.filter(e => eventPays(e, now));
}
/** Tests start each case with nothing remembered. */
export const forgetEvents = () => { cache = null; };

/**
 * Community event rewards this player has earned and not been paid: they have a score on the event's weekly board and
 * the event reached its goal. Their own score may not be on the board yet (it is written later in the same sync), so
 * the others are counted and one is added.
 */
export async function eventReceipts(env: SupaEnv, id: string, weekly: readonly { board: string; week: string }[], paid: Record<string, unknown>, now: Date, f: Fetch): Promise<Delivery[]> {
  if (!weekly.length) return [];
  try {
    const mine = (await payingEvents(env, now, f)).filter(e => !Object.hasOwn(paid, eventReceiptId(e)) && weekly.some(w => w.board === e.board && w.week === e.week));
    const reached = await Promise.all(mine.map(async e =>
      (await count(env, `lb_weekly?select=user_id&board=eq.${e.board}&week=eq.${encodeURIComponent(e.week)}&user_id=neq.${id}`, f)) + 1 >= e.goal));
    return mine.filter((_, i) => reached[i]).map(eventReceipt);
  } catch { return []; }
}

/** Honors for the GM awards a player has won: a title to wear for each kind. Null when they can't be read. */
export async function awardHonors(env: SupaEnv, id: string, f: Fetch): Promise<string[]> {
  const rows = await rest(env, 'GET', `gm_awards?user_id=eq.${id}&select=kind`, undefined, undefined, f).catch(() => null) as { kind?: unknown }[] | null;
  if (!Array.isArray(rows)) return [];
  const kinds = new Set(rows.map(r => String(r.kind)));
  return [...(['year', 'month', 'legacy', 'week'].filter(k => kinds.has(k)).map(k => `award-${k}`)), ...([...kinds].some(k => k.startsWith('all-gm-')) ? ['award-all-gm'] : [])];
}
