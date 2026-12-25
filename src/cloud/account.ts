import { readAuthCallback, exchangeAuthCallback } from './authCallback';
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

/*
 * Accounts (web only): sign in with Discord, Google, or email through Supabase Auth. Signing in is optional;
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
/** Where the session is kept (outside the "cv-" and "courtvision:" keys, so backups never carry it). */
export const AUTH_STORAGE_KEY = 'courtvision-auth';

export interface CloudProfile { id: string; username: string | null; title: string; frame: string; icon?: string; color?: string; level: number; xp: number; stats: Record<string, unknown> }
export interface AccountState {
  status: 'off' | 'idle' | 'loading' | 'signedOut' | 'signedIn';
  userId: string | null; email: string | null; provider: string | null;
  /** When the account was made (Supabase's clock): the anniversaries count from it. */
  since?: string | null;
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
    client.auth.onAuthStateChange((_event, s) => { void applySession(client, s); });
    return client;
  });
  return clientPromise;
}

async function applySession(client: SupabaseClient, s: Session | null) {
  const before = session?.user.id;
  session = s;
  if (!s || before !== s.user.id) { setOwnerLuck(null); setOwnerSpinBonus(0); setDevBoosts([]); clearRewardSchedule(); }
  void import('./push').then(m => m.clearForeignPush(s?.user.id ?? null)).catch(() => {});
  // Passes belong to the account: signed out, this browser forgets them (they come back on sign-in).
  if (!s) { setAccount({ status: 'signedOut', userId: null, email: null, provider: null, since: null, profile: null }); if (before) noteOwnerAccess(false); return; }
  setAccount({ status: 'signedIn', userId: s.user.id, email: s.user.email ?? null, provider: (s.user.app_metadata?.provider as string | undefined) ?? null, since: s.user.created_at ?? null,
    ...(before !== s.user.id ? { profile: null } : {}) });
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
}

/** Why the last sign-in didn't finish (shown in the sign-in dialog), or null. */
let authError: string | null = null;
const errorSubs = new Set<() => void>();
export const getAuthError = () => authError;
export function setAuthError(e: string | null) { authError = e; errorSubs.forEach(f => f()); }
export const useAuthError = () => useSyncExternalStore(cb => { errorSubs.add(cb); return () => errorSubs.delete(cb); }, getAuthError, getAuthError);

/** A sign-in error in words a player can act on. */
export function explainAuthError(raw: string): string {
  const m = raw.toLowerCase();
  if (/code verifier|flow state|pkce|both auth code and code verifier/.test(m))
    return 'This sign-in attempt expired or its browser verification data is missing. Start sign-in again and finish in the same browser on the same site address.';
  if (/otp_expired|invalid or has expired|token has expired/.test(m))
    return 'This sign-in link has expired or has already been used. Request a fresh link from CourtVision.';
  if (/rate.limit|too many requests|after \d+ seconds/.test(m))
    return 'Too many sign-in attempts. Wait a moment and try again.';
  if (/access_denied|cancel/.test(m)) return 'Sign-in was cancelled. Try again whenever you like.';
  if (/disallowed_useragent|webview/.test(m)) return 'Google does not allow signing in from inside this app. Open the site in Chrome, Safari or Edge and sign in there.';
  if (/fetch|network|failed to fetch|load failed/.test(m)) return 'The connection dropped while signing in. Check your internet and try again.';
  return `Sign-in didn't finish: ${raw}. Please try again.`;
}

/** On start: restore a stored session, or finish a sign-in that just came back. Loads nothing otherwise. */
let accountStartup: Promise<void> | null = null;
export function startAccounts(): Promise<void> {
  return accountStartup ??= initializeAccounts();
}

async function initializeAccounts(): Promise<void> {
  if (!cloudEnabled) return;
  let stored = false;
  try { stored = !!localStorage.getItem(AUTH_STORAGE_KEY); } catch { /* storage blocked */ }
  const { code, flowId, failed, cleanUrl } = readAuthCallback(location.href);
  if (!stored && !code && !failed) { setAccount({ status: 'signedOut' }); return; }
  setAccount({ status: 'loading' });
  // Drop ?code=… from the address straight away, so a reload never tries to use it twice.
  if (code || failed) history.replaceState(history.state, '', cleanUrl);
  try {
    const client = await supa();
    if (failed) setAuthError(explainAuthError(failed));
    else if (code) {
      const problem = await exchangeAuthCallback(client, code, flowId);
      if (problem) setAuthError(explainAuthError(problem));
    }
    const { data } = await client.auth.getSession();
    await applySession(client, data.session);
    if (data.session) setAuthError(null);
  } catch (e) {
    setAccount({ status: 'signedOut' });
    if (code || failed) setAuthError(explainAuthError(e instanceof Error ? e.message : String(e)));
  }
  // A sign-in that didn't finish opens the dialog again, with what went wrong.
  if (getAuthError()) { const { openSignIn } = await import('./signIn'); openSignIn(); }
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

export async function signInWithEmail(email: string): Promise<void> {
  setAuthError(null);
  const client = await supa();
  const { error } = await client.auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: redirectTo(), shouldCreateUser: true },
  });
  if (error) throw error;
}

/** Signs out, after one last sync so nothing done on this device is left behind. */
export async function signOut(opts: { sync?: boolean } = {}): Promise<void> {
  const client = await supa();
  if (opts.sync !== false) try { const { syncNow } = await import('./sync'); await syncNow(); } catch { /* sign out anyway */ }
  await client.auth.signOut();
}

/** Username, title, frame, icon and name colour: the only profile fields a player writes directly (the database allows no others). */
export async function updateProfile(patch: Partial<Pick<CloudProfile, 'username' | 'title' | 'frame' | 'icon' | 'color'>>): Promise<string | null> {
  const userId = session?.user.id;
  if (!userId) return 'Sign in first.';
  const client = await supa();
  if (session?.user.id !== userId) return 'Sign in first.';
  let { error } = await client.from('profiles').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', userId);
  // A database not yet updated for icons and colours (schema.sql run before them): save the rest.
  if (error && /icon|color/.test(error.message) && ('icon' in patch || 'color' in patch)) {
    const { icon: _i, color: _c, ...rest } = patch;
    ({ error } = await client.from('profiles').update({ ...rest, updated_at: new Date().toISOString() }).eq('id', userId));
  }
  if (error) return nameChangeError(error.message) ?? (error.code === '23505' ? 'That name is taken.' : (error.code === '23514' || error.code === '23502') ? 'Use 1-18 letters, numbers or underscores.' : error.message);
  if (session?.user.id !== userId) return 'Sign in first.';
  const saved = await refreshProfile(client);
  if (patch.username !== undefined && saved?.username !== patch.username) return 'We could not confirm your saved name. Try again.';
  return null;
}

/** Deletes the account and everything stored with it (progress on this device stays). */
export async function deleteAccount(): Promise<string | null> {
  const token = accessToken();
  if (!token) return 'Sign in first.';
  const res = await fetch('/api/sync', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) return ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? 'Could not delete the account.';
  await import('./cloudCopy').then(m => m.forgetCloudCopy()).catch(() => {});
  await signOut({ sync: false }).catch(() => {});
  return null;
}
