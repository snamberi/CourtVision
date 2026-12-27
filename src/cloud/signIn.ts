import { useSyncExternalStore } from 'react';
import { IS_DESKTOP_BUILD } from '../appMode';

/*
 * Which account window is open (any screen can ask for one; CloudRoot shows it).
 *   signin    log in or create an account, whichever fits this device     login     the log in part first
 *   create    a new account, after a page that already said what it gives     add       one more account
 *   link      finishes a sign-in link from an email     accounts  who is logged in, their account, the others saved here
 *   password  creates or changes the password     setup     the same, as the second step of a new account
 */
export type AccountWindow = 'signin' | 'login' | 'create' | 'add' | 'accounts' | 'link' | 'password' | 'setup' | null;
let open: AccountWindow = null;
const subs = new Set<() => void>();
const show = (w: AccountWindow) => { open = w; subs.forEach(s => s()); };
/** Opens the window to log in or create an account (on the web; before accounts are switched on it explains that instead). */
export function openSignIn(opts?: { add?: boolean; login?: boolean; create?: boolean } | object) {
  const how = opts as { add?: unknown; login?: unknown; create?: unknown } | undefined;
  if (!IS_DESKTOP_BUILD) show(how?.add === true ? 'add' : how?.login === true ? 'login' : how?.create === true ? 'create' : 'signin');
}
/** Opens the window to create or change the password of the account in use. */
export function openPassword(opts?: { setup?: boolean } | object) { if (!IS_DESKTOP_BUILD) show((opts as { setup?: unknown } | undefined)?.setup === true ? 'setup' : 'password'); }
/** Opens the account window: the account in use, and the others saved on this device. */
export function openAccounts() { if (!IS_DESKTOP_BUILD) show('accounts'); }
/** Opens the window that finishes an email link (it is kept in authCallback.ts). */
export function openEmailLink() { if (!IS_DESKTOP_BUILD) show('link'); }
export function closeSignIn() { show(null); }
export const useAccountWindow = () => useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb); }, () => open, () => null);
