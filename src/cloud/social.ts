/*
 * Friend gifts, invite links and profile visitors (server/social.ts). A gift is free for the sender: 150 coins and a Lucky Spin
 * for the friend, ten friends a day. Collected gifts go straight into the Relic Vault.
 */
import { accessToken, getAccount } from './account';
import { claimRewardRpc } from './deliveries';
import { noteFeat } from '../profile/feats';
import type { FriendCard } from './friends';

export interface WaitingGift { message?: string; spins?: number; gems?: number; items?: string[]; cosmetics?: string[]; giveaway?: boolean; id: string; from: string; /** The sender's account (none on a giveaway). */ fromId?: string; coins: number; lucky: number; at: string }
export interface GiftStatus { day: string; sentTo: string[]; left: number; perDay: number; waiting: WaitingGift[] }

async function call<T>(body: Record<string, unknown>, signedOut = false): Promise<T> {
  const token = accessToken();
  if (!token && !signedOut) throw new Error('Sign in first.');
  const res = await fetch('/api/social', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  const out = await res.json().catch(() => null) as (T & { error?: string }) | null;
  if (!res.ok || !out) throw new Error(out?.error ?? `Something went wrong (${res.status}).`);
  return out;
}

let askingGifts: Promise<GiftStatus> | null = null;
/** Today's gifts. The menu phone and the inbox ask at the same moment: they share one request. */
export function loadGifts(): Promise<GiftStatus> {
  askingGifts ??= call<GiftStatus>({ action: 'gifts' }).finally(() => { askingGifts = null; });
  return askingGifts;
}
export async function sendGift(to: string): Promise<{ ok: true; left: number }> {
  const out = await call<{ ok: true; left: number }>({ action: 'send', to });
  noteFeat('giftsSent', 1);
  return out;
}

/** Sends today's gift to several GMs at once (the ones already gifted today are skipped). */
export async function sendGifts(to: string[]): Promise<{ ok: true; sent: string[]; left: number }> {
  const out = await call<{ ok: true; sent: string[]; left: number }>({ action: 'send-many', to });
  if (out.sent.length) noteFeat('giftsSent', out.sent.length);
  return out;
}

/** Collects every waiting gift into the Relic Vault. Returns what came in. */
export async function claimGifts(): Promise<{ coins: number; lucky: number; from: string[]; spins?: number; gems?: number; items?: string[]; cosmetics?: string[] }> {
  const rewards = await claimRewardRpc('claim_gifts_v2').catch(error => {
    void import('./devExpansion').then(m => m.noteGiftClaimError()).catch(() => {});
    throw error;
  });
  const got = { coins: rewards.reduce((n, r) => n + r.coins, 0), lucky: rewards.reduce((n, r) => n + r.lucky, 0),
    spins: rewards.reduce((n, r) => n + r.spins, 0), gems: rewards.reduce((n, r) => n + r.gems, 0),
    items: rewards.flatMap(r => r.items), cosmetics: rewards.flatMap(r => r.cosmetics), from: rewards.map(r => r.label) };
  if (rewards.length) noteFeat('giftsCollected', rewards.length);
  return got;
}

/** Notes a visit to someone's profile (quietly: a failure doesn't matter). */
export function noteProfileView(target: string): void {
  if (!accessToken() || target === getAccount().userId) return;
  void call({ action: 'view', target }).catch(() => {});
}
export const loadVisitors = () => call<{ today: number; week: number }>({ action: 'visitors' });

/*
 * Invite links: a link you make says "the GM who made this wants to be friends" and is signed by the server, so nobody
 * can make one in your name and nothing is stored. Opening it asks first; accepting makes both of you follow each other.
 */
export const createInvite = () => call<{ code: string; days: number }>({ action: 'invite' });
export const readInvite = (code: string) => call<{ from: FriendCard }>({ action: 'invite-info', code }, true).then(r => r.from);
export const acceptInvite = (code: string) => call<{ ok: true; id: string; username: string }>({ action: 'invite-accept', code });
type OwnerReward = { message: string; coins: number; spins: number; lucky: number; gems: number; items: string[]; cosmetics: string[] };
export const sendOwnerGift = (gift: OwnerReward & { to: string }) => call<{ ok: true }>({ action: 'owner-send', ...gift });
export const publishGiveaway = (gift: OwnerReward & { title: string }) =>
  call<{ ok: true; recipients: number; alreadyPublished: boolean }>({ action: 'owner-giveaway', ...gift });
