import { EMAIL_RETURN, captureEmailLink, readAuthCallback, waitingEmailLink, wayIn } from './authCallback';
import { noteFoundingAccount } from '../profile/founding';
import { useSyncExternalStore } from 'react';
import type { SupabaseClient, Session } from '@supabase/supabase-js';
import { noteFeat } from '../profile/feats';
import { noteHonors } from '../profile/cosmetics';
import { noteOwnerAccess } from '../profile/ownerAccess';
import { setOwnerLuck, setOwnerSpinBonus } from '../profile/ownerLuck';
import { setDevBoosts } from '../profile/devBoosts';
import { clearRewardSchedule } from '../profile/rewardMultipliers';
import { TIERS } from './ranked';
import { IS_DESKTOP_BUILD } from '../appMode';
import { nameChangeError } from '../profile/nameRule';
import { authKey, hasSignIn, noteAccount, pageIsCurrent, pageSlot, readRegistry } from './accountSlots';

/*
 * Accounts (web only): sign in with Google, Discord, a link by email, or a password through Supabase Auth. Signing in is optional;
 * everything works signed out, as before. The Supabase library is loaded only when it is needed (a stored session,
 * a sign-in link coming back, or the player opening sign-in), so it costs nothing for everyone else.
 *
 * The site address and public key are baked in at build time from the Vercel ↔ Supabase integration's variables.
 */

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY_ = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const cloudEnabled = !IS_DESKTOP_BUILD && !!URL_ && !!KEY_;
/** What this build was given (yes/no, plus the public project address), for the Online status check. */
export const cloudBuild = { url: URL_ || null, hasKey: !!KEY_, desktop: IS_DESKTOP_BUILD };
/** The public (anon) key is already in the page bundle; the status check sends it, as Supabase requires. */
export const cloudPublicKey = KEY_ || null;
/** Where this account's session is kept (outside the "cv-" and "courtvision:" keys, so backups never carry it). */
export const AUTH_STORAGE_KEY = authKey();

export interface CloudProfile { id: string; username: string | null; title: string; frame: string; icon?: string; color?: string; level: number; xp: number; stats: Record<string, unknown> }
export interface AccountState {
  status: 'off' | 'idle' | 'loading' | 'signedOut' | 'signedIn';
  userId: string | null; email: string | null; provider: string | null;
  /** When the account was made (Supabase's clock): the anniversaries count from it. */
  since?: string | null;
  /** The services this account is linked to (google, discord, email). */
  ways?: string[];
  /** The player has chosen a password for this account (password.ts). */
  hasPassword?: boolean;
  /** Signed in here before, but the server can't be reached to confirm it: it happens by itself once it can. */
  waiting?: boolean;
  /** The sign-in stored here has ended (this visit found out): it has to be done again. */
  expired?: boolean;
  profile: CloudProfile | null;
  sync: { state: 'idle' | 'syncing' | 'ok' | 'error'; at: number | null; publishedAt?: number; message: string | null; /** The last upload: unpacked bytes, bytes sent (compressed), and the careers' share. */ size?: { raw: number; wire: number; careers: number } };
}

let state: AccountState = { status: cloudEnabled ? 'idle' : 'off', userId: null, email: null, provider: null, profile: null, sync: { state: 'idle', at: null, message: null } };
const listeners = new Set<() => void>();
export function setAccount(patch: Partial<AccountState>) {
  const changedOwner = patch.userId !== undefined && patch.userId !== state.userId;
  state = { ...state, ...patch, ...(changedOwner ? { sync: { state: 'idle' as const, at: null, message: null } } : {}) };
  listeners.forEach(l => l());
}
export const getAccount = () => state;
export const useAccount = () => useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, getAccount, getAccount);

let clientPromise: Promise<SupabaseClient> | null = null;
let session: Session | null = null;
export const accessToken = () => session?.access_token ?? null;

/** The Supabase client (loads the library the first time). */
export function supa(): Promise<SupabaseClient> {
  if (!cloudEnabled) return Promise.reject(new Error('Accounts are not available here.'));
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) => {
    const client = createClient(URL_!, KEY_!, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: AUTH_STORAGE_KEY } });
    client.auth.onAuthStateChange((event, s) => {
      const had = !!session;
      void applySession(client, s);
      // Ended from somewhere else while the game is open (another device, or the server): say so instead of quietly playing on.
      if (event === 'SIGNED_OUT' && had && pageIsCurrent() && !readRegistry().slots[pageSlot]?.out) setAccount({ expired: true });
    });
    return client;
  });
  return clientPromise;
}

async function applySession(client: SupabaseClient, s: Session | null) {
  // A session for anyone but the account this page belongs to is not taken in: that account has a place of its own.
  const owner = readRegistry().slots[pageSlot]?.user;
  if (s && owner && owner !== s.user.id) return;
  const before = session?.user.id;
  session = s;
  if (!s || before !== s.user.id) { setOwnerLuck(null); setOwnerSpinBonus(0); setDevBoosts([]); clearRewardSchedule(); }
  void import('./push').then(m => m.clearForeignPush(s?.user.id ?? null)).catch(() => {});
  // Passes belong to the account: signed out, this browser forgets them (they come back on sign-in).
  if (!s) { setAccount({ status: 'signedOut', userId: null, email: null, provider: null, since: null, ways: [], hasPassword: false, waiting: false, profile: null }); if (before) noteOwnerAccess(false); return; }
  const provider = wayIn(s.access_token, s.user.app_metadata?.provider as string | undefined);
  setAccount({ status: 'signedIn', waiting: false, expired: false, userId: s.user.id, email: s.user.email ?? null, provider, since: s.user.created_at ?? null, ways: (s.user.app_metadata?.providers as string[] | undefined) ?? [], hasPassword: s.user.user_metadata?.has_password === true,
    ...(before !== s.user.id ? { profile: null } : {}) });
  if (before !== s.user.id) noteAccount(s.user.id, { provider, at: Date.now(), out: false });
  noteFoundingAccount();
  if (before !== s.user.id || !state.profile) await refreshProfile(client);
  if (before !== s.user.id && session?.user.id === s.user.id) window.dispatchEvent(new Event(SIGNED_IN_EVENT));
}

export const SIGNED_IN_EVENT = 'courtvision:signed-in';

export async function refreshProfile(client?: SupabaseClient): Promise<CloudProfile | null> {
  const c = client ?? await supa();
  const roleUser = session?.user.id;
  if (!roleUser) return null;
  // The role (profiles.role, set only from the SQL editor) comes along; a database without that column, or without icons
  // and name colours, is read without them and leaves owner access as it was.
  const read = async (columns: string) => c.from('profiles').select(columns).eq('id', roleUser).maybeSingle();
  let { data, error } = await read('id, username, title, frame, icon, color, level, xp, stats, role');
  if (session?.user.id !== roleUser) return null;
  if (error) ({ data, error } = await read('id, username, title, frame, icon, color, level, xp, stats'));
  if (error) ({ data, error } = await read('id, username, title, frame, level, xp, stats'));
  if (error || session?.user.id !== roleUser) return null;
  const { role, ...row } = (data ?? {}) as unknown as CloudProfile & { role?: string | null };
  const profile = data ? row : null, owner = role === undefined ? undefined : role === 'owner';
  if (owner) {
    try {
      const [luck, bonus] = await Promise.all([c.rpc('cv_dev_get_luck'), c.rpc('cv_dev_get_spin_bonus')]);
      if (session?.user.id === roleUser) { setOwnerLuck(luck.error ? null : luck.data == null ? null : Number(luck.data)); setOwnerSpinBonus(bonus.error || bonus.data == null ? 0 : Number(bonus.data)); }
    } catch { if (session?.user.id === roleUser) { setOwnerLuck(null); setOwnerSpinBonus(0); } }
  } else { setOwnerLuck(null); setOwnerSpinBonus(0); }
  if (session?.user.id !== roleUser) return null;
  applyProfile(profile, owner);
  return profile;
}

/** Takes in the player's own profile row, from the database or from a sync that just wrote it. */
export function applyProfile(profile: CloudProfile | null, owner?: boolean): void {
  // Leaderboard honors are granted by the server at sync; they unlock titles, the medal icon and the prism colour.
  noteHonors(profile?.stats?.honors);
  if (owner !== undefined) noteOwnerAccess(owner);
  const best = profile?.stats?.rankedBest;
  if (typeof best === 'string') {
    try { localStorage.setItem('cv-ranked-best', best); } catch { /* storage blocked */ }
    noteFeat('rankedTier', TIERS.findIndex(t => t.id === best), 'max');
  }
  setAccount({ profile });
  if (profile && profile.id === state.userId) noteAccount(profile.id, { name: profile.username, icon: profile.icon ?? null, color: profile.color ?? null, title: profile.title || null, level: profile.level });
}

/** Why the last sign-in didn't finish (shown in the sign-in dialog), or null. */
let authError: string | null = null;
const errorSubs = new Set<() => void>();
export const getAuthError = () => authError;
export function setAuthError(e: string | null) { authError = e; errorSubs.forEach(f => f()); }
export const useAuthError = () => useSyncExternalStore(cb => { errorSubs.add(cb); return () => errorSubs.delete(cb); }, getAuthError, getAuthError);

/** An email link that can't be used any more. The sign-in window puts it on top, over the box that sends a new one. */
export const LINK_USED = 'This link has expired or was already used. Some mail apps open links to check them, which uses them up. Send yourself a new one.';

/** The one answer to a wrong name, email or password: it doesn't say which it was. */
export const LOGIN_WRONG = 'That doesn\'t match. Check your GM name or email, and your password. No password yet? Use Google or a link by email below, then add one.';

/** A log in error in words a player can act on. */
export function explainAuthError(raw: string): string {
  const m = raw.toLowerCase();
  if (/code verifier|flow state|pkce|both auth code and code verifier/.test(m))
    return 'That log in expired, or it was started in another browser. Start it again here. If you opened an email link, ask for a new one: it works in any browser.';
  if (/otp_expired|invalid or has expired|token has expired|session from session_id|refresh token|invalid jwt|token is expired/.test(m)) return LINK_USED;
  // Google or Discord let the player through, but the two services don't agree with each other: nothing a player can put right.
  if (/exchange external code|getting user profile from external/.test(m)) return 'That way in isn\'t working right now. The problem is on our side, not yours. Use Google or your email instead.';
  if (/invalid login credentials/.test(m)) return LOGIN_WRONG;
  if (/email not confirmed/.test(m)) return 'Open the link in the email we sent you first. Then your password works.';
  // The mails of the whole game share one hourly limit.
  if (/email rate limit/.test(m)) return 'The game has sent all the emails it can for now. Try again in an hour, or continue with Google, which works right away.';
  if (/not authorized/.test(m) && /email/.test(m)) return 'We can\'t send an email to that address yet. Continue with Google instead.';
  const wait = /after (\d+) seconds?/.exec(m)?.[1];
  if (wait) return `You can ask for another link in ${wait} second${wait === '1' ? '' : 's'}. Until then, check your inbox and spam folder.`;
  if (/rate.limit|too many requests/.test(m))
    return 'Too many tries. Wait a moment and try again.';
  if (/access_denied|cancel/.test(m)) return 'You cancelled that. Try again whenever you like.';
  if (/disallowed_useragent|webview/.test(m)) return 'Google doesn\'t work inside this app. Open the site in Chrome, Safari or Edge and log in there.';
  if (/fetch|network|failed to fetch|load failed/.test(m)) return 'The connection dropped. Check your internet and try again.';
  return `That didn't work: ${raw}. Please try again.`;
}

/** On start: restore a stored session, or finish a sign-in that just came back. Loads nothing otherwise. */
let accountStartup: Promise<void> | null = null;
export function startAccounts(): Promise<void> {
  return accountStartup ??= initializeAccounts();
}

async function initializeAccounts(): Promise<void> {
  if (!cloudEnabled) return;
  const stored = hasSignIn(pageSlot);
  // A sign-in finished in another tab for this same account counts here too.
  window.addEventListener('storage', e => { if (e.key === AUTH_STORAGE_KEY && e.newValue && state.status === 'signedOut') void restoreSession().catch(() => {}); });
  captureEmailLink();
  const { code, flowId, failed, cleanUrl } = readAuthCallback(location.href);
  if (!stored && !code && !failed) { setAccount({ status: 'signedOut' }); await finishFromEmail(); return; }
  setAccount({ status: 'loading' });
  // Drop ?code=… from the address straight away, so a reload never tries to use it twice.
  if (code || failed) history.replaceState(history.state, '', cleanUrl);
  try {
    if (failed) setAuthError(explainAuthError(failed));
    else if (code) {
      const { finishSignIn } = await import('./accountSwitch');
      const done = await finishSignIn(code, flowId);
      if (done.moving) return; // the page is about to reload as the other account
      if (done.problem) setAuthError(done.problem);
    }
    await restoreSession();
    if (getAccount().status === 'signedIn' && !failed && !code) setAuthError(null);
    else if (code && !getAuthError()) (await import('./accountSwitch')).sayLoggedIn();
  } catch (e) {
    setAccount({ status: 'signedOut' });
    if (code || failed) setAuthError(explainAuthError(e instanceof Error ? e.message : String(e)));
  }
  // An old link opened once more by somebody who is signed in here needs no new one.
  if (failed && getAuthError() === LINK_USED && getAccount().status === 'signedIn') {
    setAuthError(null);
    const { showNote } = await import('./accountSwitch');
    showNote({ text: 'That link was already used or has expired. You\'re still logged in.', ok: true });
  }
  await finishFromEmail();
  // A sign-in that didn't finish opens the dialog again, with what went wrong.
  if (getAuthError()) { const { openSignIn } = await import('./signIn'); openSignIn({ add: getAccount().status === 'signedIn' }); }
}

/** An email link waits for the player's word: scanners open pages too, and the account may not be the one in use here. */
async function finishFromEmail(): Promise<void> {
  if (!waitingEmailLink()) return;
  const { openEmailLink } = await import('./signIn');
  openEmailLink();
}

/** Takes in the sign-in stored for this account, renewing it when it has run out. */
export async function restoreSession(): Promise<void> {
  if (!hasSignIn(pageSlot)) { setAccount({ status: 'signedOut' }); return; }
  const client = await supa();
  const asked = client.auth.getSession();
  // Without a good connection the library keeps trying for half a minute: the game doesn't wait for it to be played.
  const slow = setTimeout(() => { if (state.status === 'loading') setAccount({ status: 'signedOut', waiting: true }); }, navigator.onLine === false ? 0 : 4_000);
  const { data } = await asked.finally(() => clearTimeout(slow));
  const owner = readRegistry().slots[pageSlot]?.user;
  if (data.session && owner && owner !== data.session.user.id) {
    // A tab still running an older version signed someone else in here: they get their own place, like anyone else.
    const { placeSignIn } = await import('./accountSwitch');
    localStorage.removeItem(AUTH_STORAGE_KEY);
    const placed = await placeSignIn(JSON.stringify(data.session), data.session.user.id, wayIn(data.session.access_token, data.session.user.app_metadata?.provider as string | undefined));
    if (placed.moving) return;
    if (placed.problem) setAuthError(placed.problem);
  } else if (data.session) await applySession(client, data.session);
  // Offline, the stored sign-in stays and is used once there is a connection; one that has ended is gone.
  if (getAccount().status === 'signedIn') return;
  const waiting = hasSignIn(pageSlot);
  setAccount({ status: 'signedOut', waiting });
  if (!waiting) setAccount({ expired: true });
}

export type Provider = 'discord' | 'google';
/** Sign-in comes back to the address it started from: the sign-in secret is kept there (www and not are different). */
const redirectTo = () => `${location.origin}/`;

/** In-app browsers (Instagram, TikTok, Facebook, Snapchat...) where Google refuses to sign anyone in. */
export const inAppBrowser = (ua = typeof navigator !== 'undefined' ? navigator.userAgent : '') => /Instagram|FBAN|FBAV|FB_IAB|musical_ly|TikTok|Bytedance|Snapchat|Line\/|; wv\)/i.test(ua);

export async function signInWith(provider: Provider): Promise<void> {
  setAuthError(null);
  const client = await supa();
  const { error } = await client.auth.signInWithOAuth({
    provider,
    // Google: always show the account picker, so a browser signed in to several accounts never stalls or picks the wrong one.
    options: { redirectTo: redirectTo(), ...(provider === 'google' ? { queryParams: { prompt: 'select_account' } } : {}) },
  });
  if (error) throw error;
}

/**
 * Sends a sign-in link that any browser or device can finish. A client of its own asks for it, without the secret (PKCE)
 * that would tie the link to this browser; Google and Discord keep using that one.
 */
export async function signInWithEmail(email: string): Promise<void> {
  setAuthError(null);
  if (!cloudEnabled) throw new Error('Accounts are not available here.');
  const { createClient } = await import('@supabase/supabase-js');
  const client = createClient(URL_!, KEY_!, { auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'courtvision-auth-mail' } });
  const { error } = await client.auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: redirectTo() + EMAIL_RETURN, shouldCreateUser: true },
  });
  if (error) throw error;
}

/**
 * Signs this account out on this device only: other devices, and the other accounts saved here, stay signed in. One last
 * sync goes first; false means it didn't get through, and the progress it would have sent stays on this device.
 */
export async function signOut(opts: { sync?: boolean } = {}): Promise<boolean> {
  const client = await supa();
  let synced = true;
  if (opts.sync !== false) { const { syncToLeave } = await import('./sync'); synced = await syncToLeave(); }
  const user = state.userId;
  if (user) noteAccount(user, { unsynced: !synced, out: true });
  await client.auth.signOut({ scope: 'local' }).catch(() => {});
  // Without a connection the library can keep a sign-in that has run out: it goes all the same.
  if (hasSignIn(pageSlot)) { try { localStorage.removeItem(AUTH_STORAGE_KEY); } catch { /* storage blocked */ } }
  if (state.userId) await applySession(client, null);
  return synced;
}

/** Username, title, frame, icon and name colour: the only profile fields a player writes directly (the database allows no others). */
export async function updateProfile(patch: Partial<Pick<CloudProfile, 'username' | 'title' | 'frame' | 'icon' | 'color'>>): Promise<string | null> {
  const userId = session?.user.id;
  if (!userId) return 'Log in first.';
  const client = await supa();
  if (session?.user.id !== userId) return 'Log in first.';
  let { error } = await client.from('profiles').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', userId);
  // A database not yet updated for icons and colours (schema.sql run before them): save the rest.
  if (error && /icon|color/.test(error.message) && ('icon' in patch || 'color' in patch)) {
    const { icon: _i, color: _c, ...rest } = patch;
    ({ error } = await client.from('profiles').update({ ...rest, updated_at: new Date().toISOString() }).eq('id', userId));
  }
  if (error) return nameChangeError(error.message) ?? (error.code === '23505' ? 'That name is taken.' : (error.code === '23514' || error.code === '23502') ? 'Use 1-18 letters, numbers or underscores.' : error.message);
  if (session?.user.id !== userId) return 'Log in first.';
  const saved = await refreshProfile(client);
  if (patch.username !== undefined && saved?.username !== patch.username) return 'We could not confirm your saved name. Try again.';
  return null;
}

/** Deletes the account and everything stored with it (progress on this device stays). */
export async function deleteAccount(): Promise<string | null> {
  const token = accessToken();
  if (!token) return 'Log in first.';
  const res = await fetch('/api/sync', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) return ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? 'Could not delete the account.';
  await import('./cloudCopy').then(m => m.forgetCloudCopy()).catch(() => {});
  if (state.userId) noteAccount(state.userId, { gone: true });
  await signOut({ sync: false }).catch(() => {});
  return null;
}
