import { useSyncExternalStore } from 'react';
import { accessToken, cloudBuild, cloudPublicKey, explainAuthError, getAccount, supa } from './account';
import { insideToken } from './authCallback';

/*
 * The password a player chooses for the game (docs/PASSWORDS.md). It goes to Supabase Auth and nowhere else: never into
 * storage, a save, a log or analytics. An account gets one only after its address was proved (Google, Discord or a link in
 * an email), and a forgotten one is replaced the same way, so nothing here needs an email of its own.
 */

export const PASSWORD_MIN = 8;
/** Supabase can't tell passwords apart after this many bytes, so it takes no longer ones. */
const PASSWORD_MAX = 72;
const COMMON = new Set(['password', 'passwort', 'qwertyui', 'qwertyuiop', 'iloveyou', 'baseball', 'football', 'basketball', 'superman', 'princess', 'sunshine', 'whatever', 'trustno1', 'letmein', 'welcome', 'courtvision', 'abcdefgh', 'asdfghjkl', 'michaeljordan', 'lebronjames']);

/** Why this can't be a password, in words, or null. */
export function passwordProblem(password: string, about: { name?: string | null; email?: string | null } = {}): string | null {
  if ([...password].length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (new TextEncoder().encode(password).length > PASSWORD_MAX) return `Use ${PASSWORD_MAX} characters at most.`;
  const flat = password.toLowerCase(), core = flat.replace(/[^\p{L}]+$/u, '');
  const mine = [about.name, about.email, about.email?.split('@')[0]].flatMap(x => (x ? [x.toLowerCase()] : []));
  if (mine.some(x => flat === x || (x.length >= 4 && core === x))) return 'That is too close to your name or email. Pick something only you would know.';
  if (COMMON.has(flat) || COMMON.has(core) || /^(.)\1+$/u.test(flat) || '01234567890123456789'.includes(flat) || '98765432109876543210'.includes(flat)) return 'That one is easy to guess. Pick something only you would know.';
  return null;
}

/** How long after coming in with Google, Discord or an email link a new password can be chosen without the old one. */
const PROOF_MS = 15 * 60_000;
/** Whether the player has just shown the account is theirs. A sign-in with the password itself doesn't count. */
export function justProved(now = Date.now()): boolean {
  const ways = insideToken(accessToken() ?? '').amr ?? [];
  return ways.some(w => w.method !== 'password' && now - w.timestamp * 1000 < PROOF_MS);
}

export interface PasswordResult { problem?: string; /** Supabase wants the player to come in again first. */ prove?: true }
/** Saves a password for the account in use. `current` is the old one, for a player who hasn't just proved who they are. */
export async function savePassword(password: string, current?: string): Promise<PasswordResult> {
  const { userId, email } = getAccount();
  if (!userId || !email) return { problem: 'Sign in first.' };
  try {
    const client = await supa();
    if (current !== undefined) {
      // A client of its own checks it. The sign-in this opens ends with the change below, or right here.
      const { createClient } = await import('@supabase/supabase-js');
      const check = createClient(cloudBuild.url!, cloudPublicKey!, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'courtvision-auth-check' } });
      const { error } = await check.auth.signInWithPassword({ email, password: current });
      if (error) return { problem: error.code === 'invalid_credentials' ? 'That isn\'t your current password.' : explainAuthError(error.message) };
      if (getAccount().userId !== userId) return { problem: 'Sign in first.' };
      const done = await write();
      if (done.problem || done.prove) await check.auth.signOut({ scope: 'local' }).catch(() => {});
      return done;
    }
    return await write();

    async function write(): Promise<PasswordResult> {
      const { error } = await client.auth.updateUser({ password, ...(current !== undefined ? { current_password: current } : {}), data: { has_password: true } });
      if (!error) return {};
      if (error.code === 'reauthentication_needed') return { prove: true };
      if (error.code === 'same_password') return { problem: 'That is the password you already have. Pick a different one.' };
      if (error.code === 'weak_password') return { problem: 'That password is too easy to guess. Make it longer, or mix in numbers and other characters.' };
      return { problem: explainAuthError(error.message) };
    }
  } catch (e) { return { problem: explainAuthError(e instanceof Error ? e.message : String(e)) }; }
}

/* "I forgot my password": the player comes in another way first, which can leave this page, and is then asked for a new one. */
const FORGOT_KEY = 'courtvision-new-password';
const FORGOT_MS = 60 * 60_000;
export function rememberForgot(): void { try { localStorage.setItem(FORGOT_KEY, JSON.stringify({ at: Date.now(), user: getAccount().userId })); } catch { /* storage blocked: Settings has the button too */ } }
export function dropForgot(): void { try { localStorage.removeItem(FORGOT_KEY); } catch { /* storage blocked */ } }
/** Whether this player asked for a new password within the last hour (`user` undefined: whoever comes in). */
export function forgot(user?: string | null): boolean {
  try {
    const x = JSON.parse(localStorage.getItem(FORGOT_KEY) ?? 'null') as { at?: number; user?: string | null } | null;
    return !!x && Date.now() - Number(x.at) < FORGOT_MS && (!x.user || !user || x.user === user);
  } catch { return false; }
}

/* Players without a password are asked now and then. Closing the window is fine: it comes back later, less often each time. */
const ASK_KEY = 'cv-password-ask';
const WAIT_DAYS = [3, 7, 14, 30];
const readAsk = (): { n: number; until: number } => { try { const x = JSON.parse(localStorage.getItem(ASK_KEY) ?? 'null') as { n?: number; until?: number } | null; return { n: Number(x?.n) || 0, until: Number(x?.until) || 0 }; } catch { return { n: 0, until: Infinity }; } };
export const askIsDue = (now = Date.now()) => readAsk().until <= now;
export function askLater(now = Date.now()): void {
  const { n } = readAsk();
  try { localStorage.setItem(ASK_KEY, JSON.stringify({ n: n + 1, until: now + WAIT_DAYS[Math.min(n, WAIT_DAYS.length - 1)] * 86_400_000 })); } catch { /* storage blocked */ }
}

/* Discord's button shows once Discord sign-in is known to work (/api/login), or for whoever tests it with ?discord in the address. */
let discord = typeof location !== 'undefined' && new URLSearchParams(location.search).has('discord');
let asked: Promise<void> | null = null;
const subs = new Set<() => void>();
export function checkSignInWays(): void {
  asked ??= fetch('/api/login').then(async r => { if (r.ok && ((await r.json()) as { discord?: boolean }).discord === true) { discord = true; subs.forEach(f => f()); } }).catch(() => { asked = null; });
}
export const useDiscordWorks = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => discord, () => false);
