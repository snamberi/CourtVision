import { useEffect, useSyncExternalStore } from 'react';
import { cloudEnabled, getAccount, supa, useAccount } from './account';
import { requestCache } from './requestCache';
import { lastSeenLabel } from './lastSeen';

/*
 * Who you follow, who follows you, and who you blocked: one small list, read once and shared by every page
 * (Friends, the boards, search, CourtChat, profiles, rivals and the notifications). Two GMs who follow each other are
 * friends. Follows live in public.follows, which Ninefold's other games share, so nothing about that table changes:
 * a "new follower" is worked out from when the follow was made, and no notice is stored anywhere.
 *
 * Blocking and removing a follower need the database update in supabase/migrations/20261226130000_friends.sql. Until it
 * has run, `blocked` is null and the pages leave those two buttons out.
 */

export type Relation = 'self' | 'friends' | 'following' | 'follower' | 'none';
export interface FriendCard { id: string; username: string; level: number; title?: string; icon?: string; color?: string; avatar?: string; lastSeen?: string }
/** A GM on your lists, and when the newest of the two follows was made. */
export interface Person extends FriendCard { relation: Relation; followedYouAt?: string }

export interface FollowState {
  me: string | null;
  loaded: boolean;
  /** Account id → when the follow was made. */
  following: ReadonlyMap<string, string>;
  followers: ReadonlyMap<string, string>;
  /** undefined: not read yet. null: blocking isn't set up on this site's database. */
  blocked: ReadonlySet<string> | null | undefined;
}
/** Also held by the database (see the migration), so a list always fits in one request. */
export const FOLLOW_MAX = 200;
const ROWS_MAX = 1000;
const empty = (me: string | null): FollowState => ({ me, loaded: false, following: new Map(), followers: new Map(), blocked: undefined });

let state = empty(null);
let readAt = 0;
let reading: { me: string; promise: Promise<FollowState> } | null = null;
const listeners = new Set<() => void>();
const changed = new Set<() => void>();
const set = (next: FollowState) => { state = next; listeners.forEach(l => l()); };
/** Calls back after you follow, unfollow, remove or block someone (cached boards and profiles start over). */
export const onFollowsChanged = (cb: () => void) => { changed.add(cb); return () => { changed.delete(cb); }; };

const MISSING = new Set(['42P01', '42883', 'PGRST202', 'PGRST205']);
const missing = (e: { code?: string; message?: string } | null) => !!e && (MISSING.has(e.code ?? '') || /does not exist|could not find the/i.test(e.message ?? ''));

/** What the store holds for the signed-in account (empty for anyone else's, e.g. just after switching accounts). */
export function followState(): FollowState {
  const me = getAccount().userId ?? null;
  if (state.me !== me) { state = empty(me); readAt = 0; }
  return state;
}

interface FollowRow { user_id: string; target_id: string; created_at: string }
/** Sorts follow rows into the ones you made and the ones made to you. Pure, for testing. */
export function splitFollows(me: string, rows: FollowRow[]): Pick<FollowState, 'following' | 'followers'> {
  const following = new Map<string, string>(), followers = new Map<string, string>();
  for (const r of rows) {
    if (r.user_id === me) following.set(r.target_id, r.created_at);
    else if (r.target_id === me) followers.set(r.user_id, r.created_at);
  }
  return { following, followers };
}

/** Your follows both ways, at most `maxAge` old. One request, shared by everything that asks at the same time. */
export async function loadFollows(maxAge = 90_000): Promise<FollowState> {
  const { me, loaded } = followState();
  if (!me || !cloudEnabled) return state;
  if (loaded && Date.now() - readAt < maxAge) return state;
  if (reading?.me === me) return reading.promise;
  const promise = (async () => {
    const client = await supa();
    const columns = 'user_id,target_id,created_at';
    const { data, error } = await client.from('follows').select(columns).or(`user_id.eq.${me},target_id.eq.${me}`).order('created_at', { ascending: false }).limit(ROWS_MAX);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as FollowRow[];
    // A GM with a very long follower list: the ones you follow must still all be there.
    if (rows.length === ROWS_MAX) {
      const own = await client.from('follows').select(columns).eq('user_id', me).limit(ROWS_MAX);
      if (own.error) throw new Error(own.error.message);
      rows.push(...(own.data ?? []) as FollowRow[]);
    }
    if (followState().me === me) { readAt = Date.now(); set({ ...state, ...splitFollows(me, rows), loaded: true }); }
    return state;
  })();
  reading = { me, promise };
  try { return await promise; } finally { if (reading?.promise === promise) reading = null; }
}
/** Reads the list again now, after the server changed it (an accepted invite). */
export async function refreshFollows(): Promise<void> { await loadFollows(0); changed.forEach(cb => cb()); }
/** The ids of the GMs you follow. */
export const followingIds = async (): Promise<string[]> => [...(await loadFollows()).following.keys()];

let readingBlocks: { me: string; promise: Promise<void> } | null = null;
/** The GMs you blocked (only you can read them). Read once a visit. */
export async function loadBlocks(): Promise<void> {
  const { me, blocked } = followState();
  if (!me || !cloudEnabled || blocked !== undefined) return;
  if (readingBlocks?.me === me) return readingBlocks.promise;
  const promise = (async () => {
    const client = await supa();
    const { data, error } = await client.from('gm_blocks').select('target_id').limit(ROWS_MAX);
    if (error && !missing(error)) throw new Error(error.message);
    if (followState().me === me) set({ ...state, blocked: error ? null : new Set(((data ?? []) as { target_id: string }[]).map(r => r.target_id)) });
  })();
  readingBlocks = { me, promise };
  try { await promise; } finally { if (readingBlocks?.promise === promise) readingBlocks = null; }
}

export function relationTo(s: FollowState, id: string): Relation {
  if (s.me === id) return 'self';
  const out = s.following.has(id), back = s.followers.has(id);
  return out && back ? 'friends' : out ? 'following' : back ? 'follower' : 'none';
}

/** The store, kept current while a page shows it. `blocks` also reads who you blocked. */
export function useFollows(blocks = false): FollowState {
  const { status, userId } = useAccount();
  const s = useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, followState, followState);
  useEffect(() => {
    if (status !== 'signedIn' || !userId) return;
    void loadFollows().catch(() => {});
    if (blocks) void loadBlocks().catch(() => {});
  }, [status, userId, blocks]);
  return s;
}

const signedIn = () => { const { me } = followState(); if (!me) throw new Error('Sign in first.'); return me; };
function edit(change: { following?: [string, boolean]; followers?: [string, boolean]; blocked?: [string, boolean] }) {
  const put = (from: ReadonlyMap<string, string>, e?: [string, boolean]) => {
    if (!e) return from;
    const next = new Map(from);
    if (e[1]) next.set(e[0], next.get(e[0]) ?? new Date().toISOString()); else next.delete(e[0]);
    return next;
  };
  let blocked = state.blocked;
  if (change.blocked) { const next = new Set(blocked ?? []); if (change.blocked[1]) next.add(change.blocked[0]); else next.delete(change.blocked[0]); blocked = next; }
  set({ ...state, following: put(state.following, change.following), followers: put(state.followers, change.followers), blocked });
  changed.forEach(cb => cb());
}

/** Follow or unfollow a GM. */
export async function follow(id: string, on: boolean): Promise<void> {
  const client = await supa();
  const me = signedIn();
  const { error } = on ? await client.from('follows').insert({ user_id: me, target_id: id }) : await client.from('follows').delete().eq('user_id', me).eq('target_id', id);
  if (error && error.code !== '23505') throw new Error(error.message);
  if (followState().me === me) edit({ following: [id, on] });
}

/** Someone stops following you. They aren't told. */
export async function removeFollower(id: string): Promise<void> {
  const client = await supa();
  const me = signedIn();
  const { data, error } = await client.from('follows').delete().eq('user_id', id).eq('target_id', me).select('user_id');
  if (error) throw new Error(error.message);
  // Before the database update a GM can only delete their own follows: nothing comes back.
  if (!data?.length && state.followers.has(id)) throw new Error('Removing a follower is not switched on for this site yet.');
  if (followState().me === me) edit({ followers: [id, false] });
}

/** Block a GM (both follows end, and neither of you can follow the other) or let them back. */
export async function block(id: string, on: boolean): Promise<void> {
  const client = await supa();
  const me = signedIn();
  const { error } = await client.rpc('cv_block_gm', { p_target: id, p_on: on });
  if (missing(error)) throw new Error('Blocking is not switched on for this site yet.');
  if (error) throw new Error(error.message);
  if (followState().me === me) edit(on ? { following: [id, false], followers: [id, false], blocked: [id, true] } : { blocked: [id, false] });
}

// ---------------------------------------------------------------- names, looks and levels

const CARD = 'id,username,level,icon,color,title,avatar,lastSeen:stats->>lastSeen';
const CARD_AGE = 600_000, CARDS_AT_ONCE = 100;
const cards = new Map<string, { at: number; card: FriendCard | null }>();
type CardRow = { [K in keyof FriendCard]?: FriendCard[K] | null };
const toCard = (r: CardRow): FriendCard => ({ id: r.id!, username: r.username!, level: Number(r.level ?? 1), icon: r.icon ?? undefined, color: r.color ?? undefined, title: r.title ?? undefined, avatar: r.avatar ?? undefined, lastSeen: r.lastSeen ?? undefined });
const keep = (card: FriendCard) => { cards.set(card.id, { at: Date.now(), card }); return card; };

/** Public cards for these accounts, from what this page already has where it can. Banned and nameless accounts drop out. */
export async function loadCards(ids: string[], maxAge = CARD_AGE): Promise<FriendCard[]> {
  const fresh = (id: string) => { const c = cards.get(id); return c && Date.now() - c.at < maxAge ? c : null; };
  const need = [...new Set(ids)].filter(id => !fresh(id));
  if (need.length) {
    const client = await supa();
    for (let i = 0; i < need.length; i += CARDS_AT_ONCE) {
      const batch = need.slice(i, i + CARDS_AT_ONCE);
      const { data, error } = await client.from('lb_users').select(CARD).in('id', batch);
      if (error) throw new Error(error.message);
      const at = Date.now();
      batch.forEach(id => cards.set(id, { at, card: null }));
      for (const r of (data ?? []) as CardRow[]) keep(toCard(r));
    }
  }
  return [...new Set(ids)].flatMap(id => cards.get(id)?.card ?? []);
}

const seenAt = (c: FriendCard) => Date.parse(c.lastSeen ?? '') || 0;
/** Online and recently seen GMs first, then by name. */
export const bySeen = (a: FriendCard, b: FriendCard) => seenAt(b) - seenAt(a) || a.username.localeCompare(b.username);
const FOLLOWERS_SHOWN = 200;

/** Everyone you follow and everyone who follows you, with how you know them. */
export async function loadPeople(s = followState()): Promise<Person[]> {
  const ids = [...new Set([...s.following.keys(), ...[...s.followers.keys()].slice(0, FOLLOWERS_SHOWN)])];
  if (!ids.length) return [];
  // "Online now" should be about now: these cards are at most two minutes old.
  return (await loadCards(ids, 120_000)).map(c => ({ ...c, relation: relationTo(s, c.id), followedYouAt: s.followers.get(c.id) })).sort(bySeen);
}

// ---------------------------------------------------------------- new followers

/** When you last looked at what the GMs you follow have been up to (this device). */
export const ACTIVITY_SEEN_KEY = 'cv-activity-seen';
const DAY = 86_400_000;
const NOTICE_DAYS = 30, NOTICES = 5;
const seenKey = (me: string) => `courtvision-followers-seen:${me}`;
export function followersSeenAt(me: string): number { try { return Number(localStorage.getItem(seenKey(me))) || 0; } catch { return 0; } }
export function markFollowersSeen(me: string, now = Date.now()): void { try { localStorage.setItem(seenKey(me), String(now)); } catch { /* storage blocked */ } }

/** Followers from the last month, newest first. */
export function recentFollowers(s: FollowState, now = Date.now()): { id: string; at: string }[] {
  return [...s.followers].map(([id, at]) => ({ id, at })).filter(f => now - Date.parse(f.at) < NOTICE_DAYS * DAY && s.blocked?.has(f.id) !== true)
    .sort((a, b) => b.at.localeCompare(a.at));
}
/** How many followed you since you last opened Friends on this device. */
export const newFollowerCount = (s: FollowState, now = Date.now()) => (s.me ? recentFollowers(s, now).filter(f => Date.parse(f.at) > followersSeenAt(s.me!)).length : 0);

export interface FollowNotice { id: string; username?: string; accountId?: string; at: string; friends: boolean; more?: number }
/**
 * Follow notices for the inbox: the five newest by name, and the rest as one line a day, however many there are. A GM
 * who unfollows and follows again keeps the same notice, so they can't ring the bell twice.
 */
export function followNotices(s: FollowState, names: ReadonlyMap<string, string>, now = Date.now()): FollowNotice[] {
  const recent = recentFollowers(s, now);
  const known = recent.filter(f => names.has(f.id)).slice(0, NOTICES);
  const out: FollowNotice[] = known.map(f => ({ id: `follow:${f.id}`, accountId: f.id, username: names.get(f.id)!, at: f.at, friends: s.following.has(f.id) }));
  const rest = recent.length > NOTICES ? recent.filter(f => !known.includes(f)) : [];
  if (rest.length) out.push({ id: `follow-more:${rest[0].at.slice(0, 10)}`, at: rest[0].at, friends: false, more: rest.length });
  return out;
}
/** Read for the inbox: the follow list is asked for again at most every five minutes. */
export async function loadFollowNotices(): Promise<FollowNotice[]> {
  const s = await loadFollows(300_000);
  const recent = recentFollowers(s).slice(0, NOTICES);
  if (!recent.length) return [];
  const known = await loadCards(recent.map(f => f.id));
  return followNotices(s, new Map(known.map(c => [c.id, c.username])));
}

// ---------------------------------------------------------------- GMs to follow

export interface Suggestion extends FriendCard { why: string }
interface SuggestInput {
  state: FollowState; myLevel: number; pool: FriendCard[]; clan: ReadonlySet<string>;
  /** Account id → the GMs you follow who follow them. */
  via: ReadonlyMap<string, string[]>; now?: number; limit?: number;
}
/** GMs worth following: they follow you, share your clan, are followed by GMs you follow, or are active near your level. */
export function rankSuggestions({ state: s, myLevel, pool, clan, via, now = Date.now(), limit = 6 }: SuggestInput): Suggestion[] {
  const scored = new Map<string, { score: number; card: Suggestion }>();
  for (const c of pool) {
    if (c.id === s.me || s.following.has(c.id) || s.blocked?.has(c.id)) continue;
    const days = seenAt(c) ? (now - seenAt(c)) / DAY : Infinity;
    const friends = via.get(c.id) ?? [], gap = Math.abs(c.level - myLevel);
    const online = lastSeenLabel(c.lastSeen, now) === 'Online now';
    const known = s.followers.has(c.id) ? 'Follows you' : clan.has(c.id) ? 'In your clan'
      : friends.length ? `Followed by @${friends[0]}${friends.length > 1 ? ` and ${friends.length - 1} more you follow` : ''}` : null;
    if (!known && days > 14) continue;
    const score = (s.followers.has(c.id) ? 100 : 0) + (clan.has(c.id) ? 60 : 0) + Math.min(3, friends.length) * 25 + (days < 1 ? 20 : days < 7 ? 12 : 0) + Math.max(0, 15 - gap / 2);
    scored.set(c.id, { score, card: { ...c, why: known ?? (online ? 'Online now' : gap <= 5 ? 'Close to your level' : days < 1 ? 'Played today' : days < 7 ? 'Played this week' : 'Played lately') } });
  }
  return [...scored.values()].sort((a, b) => b.score - a.score || bySeen(a.card, b.card)).slice(0, limit).map(x => x.card);
}

const pools = requestCache<Omit<SuggestInput, 'state' | 'myLevel'>>(CARD_AGE, 4);
const POOL = 30;
/** What the suggestions are picked from: the 30 GMs seen last, your clan, and who the GMs you follow follow. */
export async function loadSuggestions(): Promise<Omit<SuggestInput, 'state' | 'myLevel'>> {
  const s = await loadFollows();
  const me = s.me;
  if (!me) return { pool: [], clan: new Set(), via: new Map() };
  return pools.get(me, async () => {
    const client = await supa();
    const following = [...s.following.keys()].slice(0, 50);
    const [active, mates, second] = await Promise.all([
      // The boards' own list: the game owner's account isn't on it.
      client.from('lb_gms').select(CARD).order('stats->>lastSeen', { ascending: false, nullsFirst: false }).limit(POOL),
      client.from('club_members').select('club_id').eq('user_id', me).maybeSingle().then(async r => {
        const club = (r.data as { club_id?: string } | null)?.club_id;
        return club ? ((await client.from('club_members').select('user_id').eq('club_id', club).limit(50)).data ?? []) as { user_id: string }[] : [];
      }),
      following.length ? client.from('follows').select('user_id,target_id').in('user_id', following).limit(300) : null,
    ]);
    if (active.error) throw new Error(active.error.message);
    const pool = ((active.data ?? []) as CardRow[]).map(r => keep(toCard(r)));
    const names = new Map((await loadCards(following)).map(c => [c.id, c.username]));
    const via = new Map<string, string[]>();
    for (const r of (second?.data ?? []) as { user_id: string; target_id: string }[]) {
      const name = names.get(r.user_id);
      if (name && r.target_id !== me) via.set(r.target_id, [...via.get(r.target_id) ?? [], name]);
    }
    const clan = new Set(mates.map(m => m.user_id));
    const have = new Set(pool.map(c => c.id));
    const extra = [...new Set([...s.followers.keys(), ...clan, ...via.keys()])].filter(id => !have.has(id) && !s.following.has(id) && id !== me).slice(0, POOL);
    return { pool: [...pool, ...await loadCards(extra)], clan, via };
  });
}
/** Which of the GMs you follow also follow this one ("Followed by @ana and @sam"). */
export async function followedByFriends(id: string): Promise<string[]> {
  const s = await loadFollows();
  const following = [...s.following.keys()].filter(x => x !== id).slice(0, 100);
  if (!s.me || !following.length) return [];
  const client = await supa();
  const { data } = await client.from('follows').select('user_id').eq('target_id', id).in('user_id', following).limit(20);
  return (await loadCards(((data ?? []) as { user_id: string }[]).map(r => r.user_id))).map(c => c.username).sort((a, b) => a.localeCompare(b));
}

/** A GM's League Hunt squad, for a friendly 1v1. */
export async function squadOf(id: string): Promise<unknown> {
  const client = await supa();
  const { data } = await client.from('hunt_ghosts').select('squad').eq('user_id', id).maybeSingle();
  return (data as { squad?: unknown } | null)?.squad ?? null;
}

/** Finds an account by GM name (CourtChat only carries names). */
export async function idOf(username: string): Promise<string | null> {
  const key = username.trim().toLowerCase();
  for (const { card } of cards.values()) if (card?.username.toLowerCase() === key) return card.id;
  const client = await supa();
  const { data, error } = await client.from('lb_users').select(CARD).ilike('username', key.replace(/[\\%_]/g, m => `\\${m}`)).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? keep(toCard(data as CardRow)).id : null;
}
/** Starts over (for tests). */
export function resetFollows(): void { state = empty(getAccount().userId ?? null); readAt = 0; reading = null; readingBlocks = null; cards.clear(); pools.clear(); }
