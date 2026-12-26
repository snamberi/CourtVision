import { friendActivity, type ActivityItem } from './boards';
import { loadGifts, type WaitingGift } from './social';
import { loadDevRewards, type DevNotice } from './devRewards';
import { loadFollowNotices, type FollowNotice } from './friends';

export interface InboxItem {
  id: string;
  kind: 'gift' | 'activity' | 'developer' | 'follow';
  /** The GM a follow notice is about, for its Follow back button. */
  gm?: { id: string; username: string };
  developer?: boolean;
  at: string;
  title: string;
  body: string;
}
export const INBOX_EVENT = 'courtvision:inbox-read';
// Device-local and account-scoped. Never include another account's read history in cloud merges.
const key = (userId: string) => `courtvision-inbox-read:${userId}`;
export function readInboxIds(userId: string): Set<string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key(userId)) ?? '[]');
    return new Set(Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []);
  } catch { return new Set(); }
}
export function markInboxRead(userId: string, ids: string[]): boolean {
  if (!userId || !ids.length) return true;
  try {
    localStorage.setItem(key(userId), JSON.stringify([...new Set([...readInboxIds(userId), ...ids])].slice(-1000)));
    window.dispatchEvent(new Event(INBOX_EVENT));
    return true;
  } catch { return false; }
}
export function inboxDeveloperItems(updates: DevNotice[]): InboxItem[] {
  return updates.map(item => ({ ...item, kind: item.kind === 'gift' ? 'gift' : 'developer', developer: true }));
}
export function inboxItems(activity: ActivityItem[], gifts: WaitingGift[]): InboxItem[] {
  const items: InboxItem[] = [
    ...gifts.map(g => ({ id: `gift:${g.id}`, kind: 'gift' as const, at: g.at,
      title: `Gift from @${g.from}`, body: g.message || 'A gift is waiting. Open Friends to collect it.' })),
    ...activity.map(a => ({ id: `activity:${JSON.stringify([a.username, a.at, a.text])}`, kind: 'activity' as const,
      at: a.at, title: `@${a.username}`, body: a.text })),
  ];
  return [...new Map(items.map(item => [item.id, item])).values()]
    .sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0) || a.id.localeCompare(b.id)).slice(0, 100);
}
export function inboxFollowItems(notices: FollowNotice[]): InboxItem[] {
  return notices.map(n => n.more ? { id: n.id, kind: 'follow', at: n.at, title: `${n.more} more GM${n.more === 1 ? '' : 's'} followed you`, body: 'See everyone who follows you on your Friends page.' }
    : { id: n.id, kind: 'follow', at: n.at, title: `@${n.username} follows you`, gm: { id: n.accountId!, username: n.username! },
      body: n.friends ? 'You follow each other: you\'re friends.' : 'Follow them back to be friends.' });
}
export interface InboxSnapshot { items: InboxItem[]; errors: string[] }
/** Retain a failed source's previous entries and report partial failures explicitly. */
export async function loadInbox(previous: InboxItem[] = []): Promise<InboxSnapshot> {
  const [activity, gifts, developer, follows] = await Promise.allSettled([friendActivity(30), loadGifts(), loadDevRewards(undefined, 45_000), loadFollowNotices()]);
  const fresh = inboxItems(activity.status === 'fulfilled' ? activity.value : [], gifts.status === 'fulfilled' ? gifts.value.waiting : []);
  const errors: string[] = [];
  if (activity.status === 'rejected') { errors.push('Friend activity could not refresh.'); fresh.push(...previous.filter(i => i.kind === 'activity')); }
  if (gifts.status === 'rejected') { errors.push('Gifts could not refresh.'); fresh.push(...previous.filter(i => i.kind === 'gift' && !i.developer)); }
  if (developer.status === 'fulfilled') fresh.push(...inboxDeveloperItems(developer.value.updates));
  else fresh.push(...previous.filter(i => i.developer && (i.kind !== 'gift' || gifts.status === 'rejected')));
  // Follow notices are a nicety: a failed read keeps the last ones without an error line.
  fresh.push(...(follows.status === 'fulfilled' ? inboxFollowItems(follows.value) : previous.filter(i => i.kind === 'follow')));
  const unique = [...new Map(fresh.map(item => [item.id, item])).values()];
  return { items: unique.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0)).slice(0, 100), errors };
}
