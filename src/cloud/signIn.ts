import { useSyncExternalStore } from 'react';
import { IS_DESKTOP_BUILD } from '../appMode';

/* Which account window is open (any screen can ask for one; CloudRoot shows it). `login` is `signin` with the log in part first;
   `add` signs in one more account; `link` finishes a sign-in link from an email; `password` creates or changes the password. */
export type AccountWindow = 'signin' | 'login' | 'add' | 'accounts' | 'link' | 'password' | null;
let open: AccountWindow = null;
const subs = new Set<() => void>();
const show = (w: AccountWindow) => { open = w; subs.forEach(s => s()); };
/** Opens sign-in (on the web; before accounts are switched on it explains that instead). */
export function openSignIn(opts?: { add?: boolean; login?: boolean } | object) {
  const how = opts as { add?: unknown; login?: unknown } | undefined;
  if (!IS_DESKTOP_BUILD) show(how?.add === true ? 'add' : how?.login === true ? 'login' : 'signin');
}
/** Opens the window to create or change the password of the account in use. */
export function openPassword() { if (!IS_DESKTOP_BUILD) show('password'); }
/** Opens the list of accounts saved on this device. */
export function openAccounts() { if (!IS_DESKTOP_BUILD) show('accounts'); }
/** Opens the window that finishes an email link (it is kept in authCallback.ts). */
export function openEmailLink() { if (!IS_DESKTOP_BUILD) show('link'); }
export function closeSignIn() { show(null); }
export const useAccountWindow = () => useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb); }, () => open, () => null);
