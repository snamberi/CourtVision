import { RELIC_BY_ID } from '../src/relics/relics';
import { SHOP_COSMETIC_BY_KEY, SECRET_COSMETIC_BY_KEY } from '../src/relics/shopCosmetics';
import { getUser, rest, json, bearer, type SupaEnv, type Fetch } from './supabase';

/*
 * /api/social: friend gifts and profile visitors (tables in supabase/migrations/2026-10-12-gifts-visitors.sql).
 *   gifts    today's sends (who you already gifted, how many left) and the gifts waiting for you
 *   send     a free gift to a GM you follow: 150 coins and a Lucky Spin for them, nothing spent by you.
 *            Ten a day, one per friend per day (UTC).
 *   send-many   the same gift to several GMs you follow in one go
 *   invite   a signed link that makes you and whoever accepts it follow each other (nothing is stored)
 *   invite-info   who made an invite link (no sign-in needed, so a new player sees who asked)
 *   invite-accept   both follows, once the signed-in player agreed
 *   owner-giveaway   publish one reward to the accounts registered at the time of sending
 *   claim    collects every waiting gift; each is marked claimed before it is returned, so it pays out once
 *   view     notes that you looked at someone's profile (once a day per profile)
 *   visitors how many GMs looked at your profile today and this week
 */

export const GIFT_COINS = 150;
export const GIFT_LUCKY = 1;
export const GIFTS_PER_DAY = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const dayOf = (d: Date) => d.toISOString().slice(0, 10);
/** A missing table (the migration not run yet) reads as "not set up" instead of a crash. */
const notSetUp = (e: unknown) => /PGRST205|42P01|relation .* does not exist|Could not find the table/i.test(String(e instanceof Error ? e.message : e));

interface GiftRow { message?: string; spins?: number; gems?: number; items?: string[]; cosmetics?: string[]; id: string; sender: string | null; recipient: string; day: string; coins: number; lucky: number; claimed: boolean; created_at: string }

export async function handleSocial(req: Request, env: SupaEnv | null, now = new Date(), f: Fetch = fetch): Promise<Response> {
  if (!env) return json({ error: 'Accounts are not set up on this site yet.' }, 503);
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  let body: { code?: unknown; action?: string; to?: string | string[]; target?: string; title?: unknown; message?: unknown; coins?: unknown; lucky?: unknown; spins?: unknown; gems?: unknown; items?: unknown; cosmetics?: unknown };
  try { body = JSON.parse(await req.text()) ?? {}; } catch { return json({ error: 'Bad request.' }, 400); }
  if (body.action === 'invite-info') {
    try {
      const from = await readInvite(env, body.code, now);
      const card = from && await publicCard(env, from, f);
      return card ? json({ from: card }) : json({ error: INVITE_OVER }, 410);
    } catch { return json({ error: 'Something went wrong. Try again in a moment.' }, 500); }
  }
  const token = bearer(req);
  const user = token ? await getUser(env, token, f).catch(() => null) : null;
  if (!user) return json({ error: 'Please sign in again.' }, 401);
  const me = user.id, day = dayOf(now);
  try {
    if (body.action === 'gifts') {
      const [sent, waiting] = await Promise.all([
        rest(env, 'GET', `gifts?sender=eq.${me}&day=eq.${day}&select=recipient`, undefined, undefined, f) as Promise<{ recipient: string }[]>,
        rest(env, 'GET', `gifts?recipient=eq.${me}&claimed=eq.false&select=id,sender,coins,lucky,created_at,message,spins,gems,items,cosmetics&order=created_at.desc&limit=50`, undefined, undefined, f) as Promise<GiftRow[]>,
      ]);
      const names = await usernames(env, waiting.flatMap(g => g.sender ? [g.sender] : []), f);
      return json({ day, sentTo: sent.map(s => s.recipient), left: Math.max(0, GIFTS_PER_DAY - sent.length), perDay: GIFTS_PER_DAY,
        waiting: waiting.map(g => ({ id: g.id, from: g.sender ? names.get(g.sender) ?? 'A friend' : 'CourtVision', fromId: g.sender ?? undefined,
          giveaway: g.sender === null, coins: g.coins, lucky: g.lucky, message: g.message, spins: g.spins, gems: g.gems,
          items: g.items, cosmetics: g.cosmetics, at: g.created_at })) });
    }
    if (body.action === 'owner-send' || body.action === 'owner-giveaway') {
      const giveaway = body.action === 'owner-giveaway';
      const profiles = await rest(env, 'GET', `profiles?id=eq.${me}&select=role,banned`, undefined, undefined, f) as { role: string; banned: boolean }[];
      if (profiles[0]?.role !== 'owner' || profiles[0]?.banned) return json({ error: 'Only the game owner can send these rewards.' }, 403);
      const to = String(body.to ?? '');
      if (!giveaway && (!UUID.test(to) || to === me)) return json({ error: 'Choose another account.' }, 400);
      const number = (v: unknown, max: number) => v === undefined ? 0 : typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= max ? v : null;
      const coins = number(body.coins, 10_000_000), spins = number(body.spins, 10_000), lucky = number(body.lucky, 10_000), gems = number(body.gems, 100_000);
      const list = (v: unknown) => v === undefined ? [] : Array.isArray(v) && v.length <= 20 && v.every(x => typeof x === 'string') ? [...new Set(v)] as string[] : null;
      const items = list(body.items), cosmetics = list(body.cosmetics), message = typeof body.message === 'string' ? body.message.trim() : '';
      if ([coins, spins, lucky, gems].includes(null) || !items || !cosmetics || message.length > (giveaway ? 237 : 300) || items.some(id => !RELIC_BY_ID.has(id)) || cosmetics.some(id => !SHOP_COSMETIC_BY_KEY.has(id) && !SECRET_COSMETIC_BY_KEY.has(id))) return json({ error: 'Invalid gift amount, collectible, or message length.' }, 400);
      if (!coins && !spins && !lucky && !gems && !items.length && !cosmetics.length) return json({ error: 'Add a reward to the gift.' }, 400);
      if (giveaway) {
        const title = typeof body.title === 'string' ? body.title.trim() : '';
        if (title.length < 3 || title.length > 60) return json({ error: 'Enter a giveaway title between 3 and 60 characters.' }, 400);
        try {
          const result = await rest(env, 'POST', 'rpc/cv_publish_giveaway', {
            p_owner: me, p_title: title, p_reward: { coins, spins, lucky, gems, items: items.sort(), cosmetics: cosmetics.sort(), message },
          }, undefined, f) as { recipients: number; alreadyPublished: boolean } | { conflict: boolean };
          if ('conflict' in result) return json({ error: 'That giveaway title is already in use. Choose a new title for a different giveaway.' }, 409);
          return json({ ok: true, ...result });
        } catch (error) {
          if (/PGRST202|42883/.test(String(error)) || notSetUp(error)) {
            return json({ error: 'Giveaways need the 50.1 database migration.', setup: true }, 503);
          }
          throw error;
        }
      }
      try { await rest(env, 'POST', 'gifts', [{ sender: me, recipient: to, day, coins, spins, lucky, gems, items, cosmetics, message, created_at: now.toISOString() }], 'return=minimal', f); }
      catch (e) { if (/23505|duplicate/i.test(String(e))) return json({ error: 'A gift was already sent to this account today.' }, 409); throw e; }
      return json({ ok: true });
    }
    if (body.action === 'send') {
      const to = String(body.to ?? '');
      if (!UUID.test(to) || to === me) return json({ error: 'Pick a friend to send a gift to.' }, 400);
      const follows = await rest(env, 'GET', `follows?user_id=eq.${me}&target_id=eq.${to}&select=target_id`, undefined, undefined, f) as unknown[];
      if (!follows.length) return json({ error: 'Follow this GM first: gifts go to your friends.' }, 403);
      const sent = await rest(env, 'GET', `gifts?sender=eq.${me}&day=eq.${day}&select=recipient`, undefined, undefined, f) as { recipient: string }[];
      if (sent.some(s => s.recipient === to)) return json({ error: 'You already sent them a gift today.' }, 409);
      if (sent.length >= GIFTS_PER_DAY) return json({ error: `That's ${GIFTS_PER_DAY} gifts today. More tomorrow!` }, 429);
      try {
        await rest(env, 'POST', 'gifts', [{ sender: me, recipient: to, day, coins: GIFT_COINS, lucky: GIFT_LUCKY, created_at: now.toISOString() }], 'return=minimal', f);
      } catch (e) {
        if (/23505|duplicate/i.test(String(e))) return json({ error: 'You already sent them a gift today.' }, 409);
        throw e;
      }
      return json({ ok: true, left: GIFTS_PER_DAY - sent.length - 1 });
    }
    if (body.action === 'send-many') {
      const asked = Array.isArray(body.to) ? [...new Set(body.to)].filter(id => typeof id === 'string' && UUID.test(id) && id !== me).slice(0, 50) : [];
      if (!asked.length) return json({ error: 'Pick a friend to send a gift to.' }, 400);
      const [follows, sent] = await Promise.all([
        rest(env, 'GET', `follows?user_id=eq.${me}&target_id=in.(${asked.join(',')})&select=target_id`, undefined, undefined, f) as Promise<{ target_id: string }[]>,
        rest(env, 'GET', `gifts?sender=eq.${me}&day=eq.${day}&select=recipient`, undefined, undefined, f) as Promise<{ recipient: string }[]>,
      ]);
      const mine = new Set(follows.map(x => x.target_id)), done = new Set(sent.map(x => x.recipient)), left = Math.max(0, GIFTS_PER_DAY - sent.length);
      const to = asked.filter(id => mine.has(id) && !done.has(id)).slice(0, left);
      if (!to.length) return left ? json({ ok: true, sent: [], left }) : json({ error: `That's ${GIFTS_PER_DAY} gifts today. More tomorrow!` }, 429);
      await rest(env, 'POST', 'gifts?on_conflict=sender,recipient,day', to.map(id => ({ sender: me, recipient: id, day, coins: GIFT_COINS, lucky: GIFT_LUCKY, created_at: now.toISOString() })), 'resolution=ignore-duplicates,return=minimal', f);
      return json({ ok: true, sent: to, left: left - to.length });
    }
    if (body.action === 'invite') return json({ code: await makeInvite(env, me, now), days: INVITE_DAYS });
    if (body.action === 'invite-accept') {
      const from = await readInvite(env, body.code, now);
      const card = from && await publicCard(env, from, f);
      if (!from || !card) return json({ error: INVITE_OVER }, 410);
      if (from === me) return json({ error: "That's your own invite link. Send it to a friend." }, 400);
      try {
        await rest(env, 'POST', 'follows?on_conflict=user_id,target_id', [{ user_id: me, target_id: from }, { user_id: from, target_id: me }], 'resolution=ignore-duplicates,return=minimal', f);
      } catch (e) {
        // The follow guard in the database said no (a block, or a full list): pass its own words on.
        const said = /"message":\s*"([^"]{1,160})"/.exec(String(e))?.[1];
        if (/P0001/.test(String(e)) && said) return json({ error: said }, 403);
        throw e;
      }
      return json({ ok: true, id: from, username: card.username });
    }
    if (body.action === 'claim') return json({ error: 'Refresh CourtVision to collect gifts with recoverable receipts.' }, 409);
    if (body.action === 'view') {
      const target = String(body.target ?? '');
      if (!UUID.test(target) || target === me) return json({ ok: true });
      await rest(env, 'POST', 'profile_views?on_conflict=viewer,target,day', [{ viewer: me, target, day }], 'resolution=ignore-duplicates,return=minimal', f);
      return json({ ok: true });
    }
    if (body.action === 'visitors') {
      const weekAgo = dayOf(new Date(now.getTime() - 6 * 86_400_000));
      const rows = await rest(env, 'GET', `profile_views?target=eq.${me}&day=gte.${weekAgo}&select=viewer,day`, undefined, undefined, f) as { viewer: string; day: string }[];
      return json({ today: new Set(rows.filter(r => r.day === day).map(r => r.viewer)).size, week: new Set(rows.map(r => r.viewer)).size });
    }
    return json({ error: 'Unknown action.' }, 400);
  } catch (e) {
    if (notSetUp(e)) return json({ error: 'Gifts and visitors are not set up on this site yet.', setup: true }, 503);
    return json({ error: 'Something went wrong. Try again in a moment.' }, 500);
  }
}

// ---------------------------------------------------------------- invite links

/*
 * An invite code is the maker's account id and an end date, signed with a key only the server can derive: 16 + 4 + 16
 * bytes, 48 letters. It can't be made in someone else's name, it needs no row in the database, and it stops working
 * after a week.
 */
export const INVITE_DAYS = 7;
const INVITE_OVER = 'This invite link has ended. Ask your friend for a new one.';
const HEAD = 20, MARK = 16;
async function inviteMark(env: SupaEnv, head: Uint8Array): Promise<Uint8Array> {
  const text = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', text.encode(env.serviceKey), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const label = text.encode('courtvision-friend-invite-1:'), data = new Uint8Array(label.length + head.length);
  data.set(label); data.set(head, label.length);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, data)).slice(0, MARK);
}
export async function makeInvite(env: SupaEnv, from: string, now: Date): Promise<string> {
  const code = new Uint8Array(HEAD + MARK), hex = from.replace(/-/g, '');
  for (let i = 0; i < 16; i++) code[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  new DataView(code.buffer).setUint32(16, Math.floor(now.getTime() / 1000) + INVITE_DAYS * 86_400);
  code.set(await inviteMark(env, code.slice(0, HEAD)), HEAD);
  return btoa(String.fromCharCode(...code)).replace(/\+/g, '-').replace(/\//g, '_');
}
/** The account that made a code, or null when it isn't one of ours or its week is over. */
export async function readInvite(env: SupaEnv, code: unknown, now: Date): Promise<string | null> {
  if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{48}$/.test(code)) return null;
  const bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const mark = await inviteMark(env, bytes.slice(0, HEAD));
  let off = 0;
  for (let i = 0; i < MARK; i++) off |= mark[i] ^ bytes[HEAD + i];
  if (off || new DataView(bytes.buffer).getUint32(16) * 1000 < now.getTime()) return null;
  const hex = [...bytes.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
async function publicCard(env: SupaEnv, id: string, f: Fetch): Promise<{ id: string; username: string } | null> {
  const rows = await rest(env, 'GET', `lb_users?id=eq.${id}&select=id,username,level,icon,color,title,avatar`, undefined, undefined, f) as { id: string; username: string }[];
  return rows[0] ?? null;
}

async function usernames(env: SupaEnv, ids: string[], f: Fetch): Promise<Map<string, string>> {
  const uniq = [...new Set(ids)].filter(id => UUID.test(id));
  if (!uniq.length) return new Map();
  const rows = await rest(env, 'GET', `profiles?id=in.(${uniq.join(',')})&select=id,username`, undefined, undefined, f) as { id: string; username: string | null }[];
  return new Map(rows.filter(r => r.username).map(r => [r.id, r.username!]));
}
