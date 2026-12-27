import { useSyncExternalStore } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { LOGIN_WRONG, cloudBuild, cloudPublicKey, explainAuthError, getAccount, signOut } from './account';
import { dropEmailLink, exchangeAuthCallback, exchangeEmailLink, insideToken, waitingEmailLink, wayIn } from './authCallback';
import { forgot } from './password';
import { MAX_ACCOUNTS, SLOTS, authKey, canKeepAccounts, clearSlot, freeSlot, hasSignIn, moveTo, noteAccount, pageSlot, readRegistry, slotOf, slotOwner, type SavedAccount, type Slot } from './accountSlots';

/*
 * What a player does with the accounts saved on this device: add one, change to another, sign out, take one off.
 * How they are kept apart is in accountSlots.ts.
 */

/** Lets the game write down what it is holding in memory (a league waiting to be saved) before its account is put away. */
export const LEAVING_EVENT = 'courtvision:account-leaving';
export async function saveEverything(): Promise<void> {
  const work: Promise<unknown>[] = [];
  window.dispatchEvent(new CustomEvent(LEAVING_EVENT, { detail: work }));
  // Some modes save when the page is hidden for good, which is what is about to happen.
  window.dispatchEvent(new Event('pagehide'));
  const failed = (await Promise.allSettled(work)).find(r => r.status === 'rejected');
  if (failed) throw failed.reason instanceof Error ? failed.reason : new Error('Your league could not be saved.');
}
const lastSave = () => saveEverything();

/** A line for the page that opens next (shown once by the account window or a toast). */
const NOTE_KEY = 'courtvision-account-note';
export interface AccountNote { text: string; ok: boolean; /** Open the account list or sign-in with it. */ open?: 'signin' | 'accounts' }
export function leaveNote(note: AccountNote): void { try { sessionStorage.setItem(NOTE_KEY, JSON.stringify(note)); } catch { /* only a message */ } }
export function takeNote(): AccountNote | null {
  try { const raw = sessionStorage.getItem(NOTE_KEY); if (!raw) return null; sessionStorage.removeItem(NOTE_KEY); return JSON.parse(raw) as AccountNote; } catch { return null; }
}
let note: AccountNote | null = null;
const noteSubs = new Set<() => void>();
export function showNote(next: AccountNote | null): void { note = next; noteSubs.forEach(f => f()); }
export const useAccountNote = () => useSyncExternalStore(f => { noteSubs.add(f); return () => { noteSubs.delete(f); }; }, () => note, () => null);

/** The database gives a new player a name of this shape until they pick their own. */
export const GENERATED_NAME = /^player[1-9][0-9]{6}$/;
/** Says who is playing now, unless there is something more important to say or a name still has to be picked. */
export function sayLoggedIn(): void {
  const { status, profile } = getAccount();
  if (status !== 'signedIn' || note || !profile?.username || GENERATED_NAME.test(profile.username)) return;
  showNote({ text: `You're logged in as @${profile.username}.`, ok: true });
}

export const nameOf = (a: Pick<SavedAccount, 'name'> | undefined | null) => (a?.name ? `@${a.name}` : 'this account');

/** What the list and its warnings say about the account that is being put away. */
async function describe(synced: boolean): Promise<Partial<SavedAccount>> {
  const [{ listSaves }, { listCareers }, { myAvatarCode }, { equipped }] = await Promise.all([import('../storage/saves'), import('../career/storage'), import('../profile/avatarCode'), import('../profile/profile')]);
  const leagues = await listSaves().then(s => s.length, () => undefined), careers = await listCareers().then(c => c.filter(x => x.status !== 'retired').length, () => undefined);
  let avatar: string | null = null;
  try { avatar = myAvatarCode(equipped().avatarFrame); } catch { /* the icon shows instead */ }
  return { unsynced: !synced, leagues, careers, avatar, at: Date.now() };
}
/** The same, for a warning about the account in use. */
export const describeHere = () => describe(true).then(({ leagues, careers }) => ({ leagues, careers }));
async function putAwayNotes(synced: boolean) { const owner = slotOwner(); if (owner) noteAccount(owner, await describe(synced).catch(() => ({ unsynced: !synced }))); }

let busy: string | null = null;
const busySubs = new Set<() => void>();
const setBusy = (what: string | null) => { busy = what; busySubs.forEach(f => f()); };
/** What is being done while an account is put away (null when nothing is): the game underneath can't be used then. */
export const useAccountBusy = () => useSyncExternalStore(f => { busySubs.add(f); return () => { busySubs.delete(f); }; }, () => busy, () => null);

/** Changes to another saved account. Resolves with why not when it can't; otherwise the page reloads as that account. */
export async function switchAccount(to: Slot): Promise<string | null> {
  const target = readRegistry().slots[to];
  if (busy || to === pageSlot || !target) return null;
  setBusy(`Switching to ${nameOf(target)}`);
  try {
    await saveEverything();
    const mine = getAccount().status === 'signedIn', { syncToLeave } = await import('./sync');
    const synced = mine ? await syncToLeave() : !readRegistry().slots[pageSlot]?.unsynced;
    const from = readRegistry().slots[pageSlot];
    await putAwayNotes(synced);
    const kept = mine && !synced ? ` ${nameOf(from)}'s latest progress couldn't sync, so it's kept on this device and goes up when you switch back.` : '';
    leaveNote(hasSignIn(to) ? { text: `You're playing as ${nameOf(target)}.${kept}`, ok: true }
      : { text: `Log in again to use ${nameOf(target)}. Its progress on this device is still here.${kept}`, ok: false, open: 'signin' });
    await moveTo(to, undefined, lastSave);
    return null;
  } catch (e) {
    takeNote(); setBusy(null);
    return `Couldn't switch: ${e instanceof Error ? e.message : String(e)} Nothing was changed.`;
  }
}

export const accountCount = () => SLOTS.filter(s => readRegistry().slots[s]).length;
export const roomForMore = () => accountCount() < MAX_ACCOUNTS && freeSlot() !== null;

/** What removeAccount answers when removing now would lose progress. */
export const UNSYNCED = 'unsynced';
/**
 * Takes a saved account off this device: its sign-in, and its progress here. What has synced stays in the account.
 * For the account in use, the next saved one opens (or the game starts fresh, as a guest); it stays when its latest
 * progress can't be synced first, unless the player says to lose it (`anyway`).
 */
export async function removeAccount(slot: Slot, anyway = false): Promise<string | null> {
  if (busy) return null;
  const gone = readRegistry().slots[slot];
  if (slot !== pageSlot) { await endSession(slot); await clearSlot(slot); return null; }
  setBusy(`Taking ${nameOf(gone)} off this device`);
  try {
    if (getAccount().status === 'signedIn') {
      const { syncToLeave } = await import('./sync');
      if (!anyway && !(await syncToLeave())) { setBusy(null); return UNSYNCED; }
      await signOut({ sync: false });
    }
    const r = readRegistry(), others = SLOTS.filter(s => s !== pageSlot && r.slots[s]).sort((a, b) => Number(hasSignIn(b)) - Number(hasSignIn(a)) || (r.slots[b]!.at ?? 0) - (r.slots[a]!.at ?? 0));
    const to = others[0] ?? freeSlot(r);
    if (to == null) throw new Error('Try again in a moment.');
    leaveNote({ text: `${nameOf(gone)} is off this device.${others.length ? ` You're playing as ${nameOf(r.slots[to])}.` : ''}`, ok: true });
    // The page that opens next deletes this slot's databases: they are open here.
    await moveTo(to, next => { const { [pageSlot]: _, ...slots } = next.slots; return { ...next, slots, trash: [...new Set([...(next.trash ?? []), pageSlot])] }; });
    return null;
  } catch (e) {
    takeNote(); setBusy(null);
    return `Couldn't take it off: ${e instanceof Error ? e.message : String(e)}`;
  }
}

/** Tells the server the sign-in of an account that isn't in use is over. Without a connection it is only forgotten here. */
async function endSession(slot: Slot): Promise<void> {
  try {
    const token = (JSON.parse(localStorage.getItem(authKey(slot)) ?? 'null') as { access_token?: string } | null)?.access_token;
    if (token) await endToken(token);
  } catch { /* its sign-in is removed from this device either way */ }
}
async function endToken(token: string): Promise<void> {
  if (!cloudBuild.url) return;
  await fetch(`${cloudBuild.url}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: cloudPublicKey ?? '', Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(4_000) }).catch(() => {});
}

/** Before leaving for the sign-in page to add an account: what this one did goes up first. */
export async function readyToAdd(): Promise<string | null> {
  if (!roomForMore()) return `This device keeps up to ${MAX_ACCOUNTS} accounts. Remove one to add another.`;
  if (!(await canKeepAccounts())) return 'This browser (or a private window) can\'t keep a second account. Log out first to use another one.';
  try { await saveEverything(); } catch (e) { return `Couldn't start: ${e instanceof Error ? e.message : String(e)}`; }
  const { syncToLeave } = await import('./sync');
  await putAwayNotes(await syncToLeave(6_000));
  return null;
}

/**
 * A sign-in that just came back. It is exchanged by a client of its own, so whoever is signed in here isn't touched,
 * and then goes to the place that account has on this device (a new one for a new account).
 */
async function newcomer(): Promise<{ client: SupabaseClient; session: () => string | null }> {
  const { createClient } = await import('@supabase/supabase-js');
  const mine = 'courtvision-auth-new';
  const memory = new Map<string, string>();
  // The secret that goes with the code was stored under the slot the sign-in started from, usually this one.
  const places = (key: string) => [pageSlot, ...SLOTS.filter(s => s !== pageSlot)].map(s => key.replace(mine, authKey(s)));
  const storage = {
    getItem: (key: string) => { if (memory.has(key)) return memory.get(key)!; if (!key.endsWith('code-verifier')) return null; for (const k of places(key)) { const v = localStorage.getItem(k); if (v != null) return v; } return null; },
    setItem: (key: string, value: string) => { memory.set(key, value); },
    removeItem: (key: string) => { memory.delete(key); if (key.endsWith('code-verifier') && !key.includes('-flows-')) for (const k of places(key)) localStorage.removeItem(k); },
  };
  const client = createClient(cloudBuild.url!, cloudPublicKey!, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: false, detectSessionInUrl: false, storageKey: mine, storage } });
  return { client, session: () => memory.get(mine) ?? null };
}
interface StoredSignIn { access_token?: string; user?: { id?: string; app_metadata?: { provider?: string }; email_confirmed_at?: string; last_sign_in_at?: string } }
async function settle(client: SupabaseClient, session: string | null): Promise<{ moving?: true; problem?: string }> {
  const stored = session ? JSON.parse(session) as StoredSignIn : null, user = stored?.user;
  if (!session || !user?.id) return { problem: explainAuthError('no session') };
  const placed = await placeSignIn(session, user.id, wayIn(stored?.access_token ?? '', user.app_metadata?.provider));
  // Not taken in: that sign-in is ended again, so none is left open that nobody can see.
  if (placed.problem) await client.auth.signOut({ scope: 'local' }).catch(() => {});
  return placed;
}
export async function finishSignIn(code: string, flowId: string | null): Promise<{ moving?: true; problem?: string }> {
  const { client, session } = await newcomer();
  const problem = await exchangeAuthCallback(client, code, flowId);
  return problem ? { problem: explainAuthError(problem) } : settle(client, session());
}

/**
 * Logs in with a name or an email, and the password. An email goes straight to Supabase; a name is looked up by the game's
 * own server (/api/login), which hands back the sign-in and nothing else.
 */
export async function logIn(who: string, password: string): Promise<{ moving?: true; problem?: string }> {
  const name = who.trim().replace(/^@/, '');
  if (!name || !password) return { problem: 'Enter your name or email, and your password.' };
  try {
    const { client, session } = await newcomer();
    if (name.includes('@')) {
      const { error } = await client.auth.signInWithPassword({ email: name, password });
      if (error) return { problem: explainAuthError(error.message) };
    } else {
      const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, password }) });
      const got = await res.json().catch(() => null) as { access_token?: string; refresh_token?: string; error?: string; wait?: number; all?: boolean } | null;
      if (res.status === 401) return { problem: LOGIN_WRONG };
      if (got?.wait) {
        const minutes = Math.max(1, Math.ceil(got.wait / 60));
        return { problem: `Too many wrong tries${got.all ? '' : ' for this name'}. Wait ${minutes} minute${minutes === 1 ? '' : 's'}, or use Google or a link by email.` };
      }
      if (!res.ok || !got?.access_token || !got.refresh_token) return { problem: got?.error ?? 'The log in server didn\'t answer. Try again in a moment, or use your email instead of your name.' };
      const { error } = await client.auth.setSession({ access_token: got.access_token, refresh_token: got.refresh_token });
      if (error) return { problem: explainAuthError(error.message) };
    }
    return await settle(client, session());
  } catch (e) { return { problem: explainAuthError(e instanceof Error ? e.message : String(e)) }; }
}

/** Whether this very sign-in is stored on this device: the link was finished here before. */
const alreadyHere = (id?: string) => !!id && SLOTS.some(s => { try { return insideToken((JSON.parse(localStorage.getItem(authKey(s)) ?? 'null') as { access_token?: string } | null)?.access_token ?? '').session_id === id; } catch { return false; } });

let finishing: Promise<{ moving?: true; problem?: string; again?: boolean; done?: true }> | null = null;
/** Finishes the email link this tab is holding. A second press while it runs gets the same answer. */
export function finishEmailLink(): NonNullable<typeof finishing> {
  return finishing ??= takeEmailLink().finally(() => { finishing = null; });
}
async function takeEmailLink(): Promise<{ moving?: true; problem?: string; again?: boolean; done?: true }> {
  const link = waitingEmailLink();
  if (!link) return { done: true };
  if (link.kind === 'session' && alreadyHere(insideToken(link.access).session_id)) { dropEmailLink(); return { done: true }; }
  const { client, session } = await newcomer();
  const failed = await exchangeEmailLink(client, link);
  if (failed) {
    if (!failed.again) dropEmailLink();
    return { problem: explainAuthError(failed.problem), again: failed.again };
  }
  dropEmailLink();
  await dropOldPassword(client, session());
  return settle(client, session());
}
/**
 * The first link opened for an address proves who owns it. A password already waiting there was typed by somebody who hadn't
 * proved anything (the game only takes one afterwards), so it is replaced by one nobody knows.
 */
async function dropOldPassword(client: SupabaseClient, session: string | null): Promise<void> {
  const user = session ? (JSON.parse(session) as StoredSignIn).user : undefined;
  const proved = Date.parse(user?.email_confirmed_at ?? ''), cameIn = Date.parse(user?.last_sign_in_at ?? '');
  if (!(Math.abs(cameIn - proved) < 2_000)) return; // the same request sets both the first time
  const nobodyKnows = `aA1!${[...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('')}`;
  await client.auth.updateUser({ password: nobodyKnows, data: { has_password: null } }).catch(() => {});
}
/** The player doesn't want it here. A sign-in Supabase had already opened is ended again; our own link stays good. */
export async function refuseEmailLink(): Promise<void> {
  const link = waitingEmailLink();
  dropEmailLink();
  if (link?.kind === 'session' && !alreadyHere(insideToken(link.access).session_id)) await endToken(link.access);
}

export async function placeSignIn(session: string, user: string, provider: string | null): Promise<{ moving?: true; problem?: string }> {
  const here = () => { localStorage.setItem(authKey(), session); noteAccount(user, { provider, at: Date.now(), gone: false }); return {}; };
  const owner = slotOwner();
  if (owner === user && hasSignIn(pageSlot) && !forgot(user)) showNote({ text: 'That is the account you are already using. To add another one, pick a different one on Google\'s or Discord\'s page.', ok: false });
  if (!owner || owner === user) return here();
  const known = slotOf(user), to = known ?? (roomForMore() ? freeSlot() : null), signedIn = hasSignIn(pageSlot);
  if (to === null) return { problem: `This device already keeps ${MAX_ACCOUNTS} accounts. Remove one from your account list, then log in again.` };
  if (!(await canKeepAccounts())) {
    // One place only: as before this update, the new account takes over a device that was signed out.
    return signedIn ? { problem: 'This browser can\'t keep a second account. Log out first, then log in with the other one.' } : here();
  }
  localStorage.setItem(authKey(to), session);
  if (!readRegistry().slots[pageSlot]) noteAccount(owner);
  setBusy(known !== null ? 'Opening your other account' : 'Adding your account');
  try {
    leaveNote({ text: known !== null ? 'You\'re logged in again.' : 'Account added. Switch between your accounts with the Account button on your Profile.', ok: true });
    await moveTo(to, r => ({ ...r, slots: { ...r.slots, [to]: { ...r.slots[to], user, provider, at: Date.now(), gone: false } } }));
    return { moving: true };
  } catch (e) {
    takeNote(); setBusy(null); localStorage.removeItem(authKey(to));
    return { problem: `Couldn't add the account: ${e instanceof Error ? e.message : String(e)} Nothing was changed.` };
  }
}

/** The account list's order: the one in use, then the most recently used. */
export function savedAccounts(): { slot: Slot; account: SavedAccount; current: boolean; signedIn: boolean }[] {
  const r = readRegistry();
  return SLOTS.flatMap(slot => { const account = r.slots[slot]; return account ? [{ slot, account, current: slot === pageSlot, signedIn: hasSignIn(slot) }] : []; })
    .sort((a, b) => Number(b.current) - Number(a.current) || (b.account.at ?? 0) - (a.account.at ?? 0));
}
