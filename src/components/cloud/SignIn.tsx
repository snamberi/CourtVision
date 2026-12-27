import { useEffect, useId, useState } from 'react';
import { closeSignIn } from '../../cloud/signIn';
import { MAX_ACCOUNTS, pageSlot, readRegistry } from '../../cloud/accountSlots';
import { logIn, nameOf, roomForMore } from '../../cloud/accountSwitch';
import { checkSignInWays, dropForgot, rememberForgot, useDiscordWorks } from '../../cloud/password';
import { LINK_USED, explainAuthError, inAppBrowser, restoreSession, setAuthError, signInWith, signInWithEmail, useAccount, useAuthError, type Provider } from '../../cloud/account';
import { track } from '../../analytics/track';
import { AccountNote, howTheySignIn } from './Accounts';
import { RegisterPerks } from './RegisterPerks';
import { Modal } from '../Modal';

/* The sign-in window: log in with a password, or come in with Google, Discord or a link by email (which also makes a new
   account). The same ways in prove who somebody is when they forgot their password. */

/** Accounts are for ages 13 and up (Terms of Use, Privacy Policy section 11): the box is ticked once per browser. */
export const AGE_OK_KEY = 'cv-age-13-ok';
const readAgeOk = () => { try { return localStorage.getItem(AGE_OK_KEY) === '1'; } catch { return false; } };
const writeAgeOk = (ok: boolean) => { try { if (ok) localStorage.setItem(AGE_OK_KEY, '1'); else localStorage.removeItem(AGE_OK_KEY); } catch { /* storage blocked: the box still works this time */ } };

/** A password box with a button to see what was typed. */
export function PasswordField({ label, value, onChange, fresh = false, disabled, focus, hint }: { label: string; value: string; onChange: (v: string) => void; /** A new password, not one that exists. */ fresh?: boolean; disabled?: boolean; focus?: boolean; hint?: string }) {
  const [shown, setShown] = useState(false), id = useId();
  return <div className="signin-field">
    <label htmlFor={id}>{label}</label>
    <div><input id={id} className="year-input" type={shown ? 'text' : 'password'} autoComplete={fresh ? 'new-password' : 'current-password'} autoCapitalize="none" autoCorrect="off" spellCheck={false}
      {...(focus ? { 'data-dialog-focus': true } : {})} {...(hint ? { 'aria-describedby': `${id}-hint` } : {})} value={value} disabled={disabled} onChange={e => onChange(e.target.value)} />
      <button type="button" className="signin-show" aria-pressed={shown} aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)}>{shown ? 'Hide' : 'Show'}</button></div>
    {hint && <small id={`${id}-hint`}>{hint}</small>}
  </div>;
}

/** Google, Discord and a link by email. `first`: what to do when one of them is pressed, before the page may be left. */
export function WaysIn({ linkFirst = false, again = false, first }: { /** The email box on top: a link has just failed. */ linkFirst?: boolean; /** To prove who they are, not to sign up. */ again?: boolean; first?: () => void }) {
  const [busy, setBusy] = useState<Provider | 'email' | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [ageOk, setAgeOk] = useState(readAgeOk);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const lastError = useAuthError(), problem = msg ?? (lastError === LINK_USED ? null : lastError);
  const discord = useDiscordWorks();
  useEffect(checkSignInWays, []);
  // Coming back with the browser's Back button (or a cancelled sign-in) restores this page as it was: free the buttons.
  useEffect(() => {
    const reset = () => setBusy(current => current === 'email' ? current : null);
    window.addEventListener('pageshow', reset);
    const t = busy && busy !== 'email' ? window.setTimeout(reset, 15_000) : undefined;
    return () => { window.removeEventListener('pageshow', reset); window.clearTimeout(t); };
  }, [busy]);
  const go = async (p: Provider) => {
    if (!ageOk || busy) return;
    setBusy(p); setMsg(null); first?.();
    track('account', { action: 'sign_in', method: p });
    try { await signInWith(p); } catch (e) { setMsg(explainAuthError(e instanceof Error ? e.message : String(e))); setBusy(null); }
  };
  const sendLink = async () => {
    const address = email.trim();
    if (!ageOk || busy || !address) return;
    setBusy('email'); setMsg(null); setSent(null); first?.();
    track('account', { action: 'sign_in', method: 'email' });
    try {
      await signInWithEmail(address);
      setSent(address);
    } catch (error) {
      setMsg(explainAuthError(error instanceof Error ? error.message : String(error)));
    } finally {
      setBusy(null);
    }
  };
  const others = <div className="signin-options">
    <button type="button" className="signin-google" disabled={!!busy || !ageOk} onClick={() => void go('google')}><GoogleMark /> {busy === 'google' ? 'Opening Google…' : 'Continue with Google'}</button>
    {discord && <button type="button" className="signin-discord" disabled={!!busy || !ageOk} onClick={() => void go('discord')}><DiscordMark /> {busy === 'discord' ? 'Opening Discord…' : 'Continue with Discord'}</button>}
  </div>;
  return <>
    <label className="signin-age"><input type="checkbox" checked={ageOk} onChange={e => { setAgeOk(e.target.checked); writeAgeOk(e.target.checked); }} /> <span>I am 13 or older, and I agree to the <a href="/terms.html" target="_blank" rel="noopener">Terms of Use</a> and <a href="/privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</span></label>
    {!linkFirst && others}
    <form className="signin-email" onSubmit={e => { e.preventDefault(); void sendLink(); }}>
      <label htmlFor="signin-email-address">{again ? 'Or get a link by email' : 'Sign in with email'}</label>
      <div>
        <input id="signin-email-address" className="year-input" type="email" autoComplete="email" placeholder="you@gmail.com" required
          value={email} disabled={!!busy} onChange={e => { setEmail(e.target.value); setSent(null); setMsg(null); }} />
        <button className="primary" type="submit" disabled={!ageOk || !!busy || !email.trim()}>
          {busy === 'email' ? 'Sending…' : sent ? 'Send another link' : linkFirst ? 'Send a new link' : 'Send sign-in link'}
        </button>
      </div>
    </form>
    {sent && <p className="hint-text" role="status">Check <strong>{sent}</strong> for a sign-in link. It works once, in any browser: open it on the device you want to play on.{again ? ' Then choose your new password.' : ''}</p>}
    {linkFirst && others}
    {problem && <p className="backup-msg err" role="alert">{problem}</p>}
  </>;
}

/** What somebody who forgot their password sees: come in another way, then choose a new one. */
export function ForgotPassword({ onBack, why }: { onBack: () => void; why?: string }) {
  return <>
    <p className="hint-text">{why ?? 'Come in with Google or a link to your email, so we know it\'s you. Then you choose a new password.'} Use the address your account has.</p>
    <WaysIn again first={rememberForgot} />
    <div className="dialog-actions"><button type="button" onClick={() => { dropForgot(); setAuthError(null); onBack(); }}>Back</button></div>
  </>;
}

function LogInForm({ onForgot }: { onForgot: () => void }) {
  const known = readRegistry().slots[pageSlot];
  const [who, setWho] = useState(known && !known.gone && known.name ? known.name : '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const id = useId();
  const go = async () => {
    if (busy || !who.trim() || !password) return;
    setBusy(true); setMsg(null); setAuthError(null);
    track('account', { action: 'sign_in', method: 'password' });
    const done = await logIn(who, password);
    if (done.moving) return; // the page is about to open as that account
    if (done.problem) setMsg(done.problem);
    else {
      try { await restoreSession(); closeSignIn(); return; } catch (e) { setMsg(explainAuthError(e instanceof Error ? e.message : String(e))); }
    }
    setBusy(false);
  };
  return <form className="signin-login" onSubmit={e => { e.preventDefault(); void go(); }}>
    <div className="signin-field"><label htmlFor={id}>GM name or email</label>
      <div><input id={id} className="year-input" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="PixelGM_23 or you@gmail.com" value={who} disabled={busy}
        onChange={e => { setWho(e.target.value); setMsg(null); }} /></div></div>
    <PasswordField label="Password" value={password} disabled={busy} onChange={v => { setPassword(v); setMsg(null); }} />
    {msg && <p className="backup-msg err" role="alert">{msg}</p>}
    <div className="signin-go"><button type="button" className="link-button" onClick={onForgot}>Forgot your password?</button>
      <button className="primary" type="submit" disabled={busy || !who.trim() || !password}>{busy ? 'Logging in…' : 'Log in'}</button></div>
  </form>;
}

/** `add`: one more account is signing in, next to the one in use. `login`: the log in part first, for someone who has an account. */
export function SignInDialog({ add = false, login = false }: { add?: boolean; login?: boolean }) {
  const acct = useAccount(), known = readRegistry().slots[pageSlot], back = !add && known && !known.gone ? known : null;
  const [part, setPart] = useState<'login' | 'create'>(login || add || back ? 'login' : 'create');
  const [forgotIt, setForgotIt] = useState(false);
  const lastError = useAuthError(), discord = useDiscordWorks(), inApp = inAppBrowser();
  // A link that didn't work: that comes first, with the box for a new one right under it.
  const used = lastError === LINK_USED;
  const title = used ? 'Get a new sign-in link' : forgotIt ? 'Forgot your password?' : add ? 'Add an account' : back ? 'Sign in again' : part === 'login' ? 'Log in' : 'Create your account';
  const mine = nameOf({ name: acct.profile?.username ?? known?.name ?? null });
  if (forgotIt && !used) return <Modal label={title} onClose={closeSignIn} className="account-modal"><h2>{title}</h2><ForgotPassword onBack={() => setForgotIt(false)} /></Modal>;
  const parts = !used && <div className="signin-parts" role="group" aria-label="Log in or create an account">
    {([['login', 'Log in'], ['create', 'Create account']] as const).map(([p, text]) => <button key={p} type="button" aria-pressed={part === p} onClick={() => setPart(p)}>{text}</button>)}
  </div>;
  return <Modal label={title} onClose={closeSignIn} className="account-modal">
    <h2>{title}</h2>
    <AccountNote inWindow />
    {used && <p className="backup-msg err" role="alert">{LINK_USED}</p>}
    {add ? <><p className="hint-text">Sign in with your other account. {mine} stays saved on this device with its own progress, and you can switch back any time.</p>
      {discord && <p className="hint-text">If Discord shows the account you already use, press "Not you?" there first. Google lets you pick.</p>}</>
      : back && <p className="hint-text">{back.name ? <><b>{nameOf(back)}</b> was signed in here{howTheySignIn(back) ? ` with ${howTheySignIn(back)}` : ''}. Its</> : 'The'} progress on this device is still here, and joins your account when you sign in. {roomForMore() ? 'A different account gets a place of its own, without this one\'s leagues and careers.' : `This device keeps ${MAX_ACCOUNTS} accounts already: remove one from the list to use a different one.`}</p>}
    {parts}
    {!used && (part === 'login'
      ? <><LogInForm onForgot={() => { setAuthError(null); setForgotIt(true); }} /><p className="signin-or"><span>No password yet? Come in the way you did before</span></p></>
      : <>{!add && !back && <><p className="hint-text">Your account is free. It gives you:</p><RegisterPerks compact /></>}
        <p className="signin-or"><span>Start with Google or your email, then choose your name and password</span></p></>)}
    {inApp && <p className="backup-msg err" role="alert">Google sign-in needs a regular browser. {part === 'login' && !used ? 'Log in with your password here, or open' : 'Open'} CourtVision in your regular browser to use Google or email.</p>}
    <WaysIn linkFirst={used} />
    <p className="hint-text signin-fine">{add ? `The leagues and careers already on this device stay with ${mine}. The new account starts with its own.`
      : 'Franchise leagues and unfinished Career Mode players stay on this device. Use Backup everything to move them. You can keep playing without an account.'}</p>
    <div className="dialog-actions"><button onClick={() => { setAuthError(null); closeSignIn(); }}>Not now</button></div>
  </Modal>;
}

const DiscordMark = () => <svg width="18" height="14" viewBox="0 0 71 55" aria-hidden="true"><path fill="currentColor" d="M60.1 4.9A58.5 58.5 0 0 0 45.6.4a.2.2 0 0 0-.2.1 40.8 40.8 0 0 0-1.8 3.7 54 54 0 0 0-16.2 0A37.4 37.4 0 0 0 25.5.5a.2.2 0 0 0-.2-.1A58.4 58.4 0 0 0 10.8 4.9a.2.2 0 0 0-.1.1C1.5 18.7-1 32.1.3 45.3v.1a58.8 58.8 0 0 0 17.7 9 .2.2 0 0 0 .3-.1 42 42 0 0 0 3.6-5.9.2.2 0 0 0-.1-.3 38.8 38.8 0 0 1-5.5-2.6.2.2 0 0 1 0-.4l1.1-.9a.2.2 0 0 1 .2 0 42 42 0 0 0 35.6 0 .2.2 0 0 1 .2 0l1.1.9a.2.2 0 0 1 0 .4 36.4 36.4 0 0 1-5.5 2.6.2.2 0 0 0-.1.3 47.2 47.2 0 0 0 3.6 5.9.2.2 0 0 0 .3.1 58.6 58.6 0 0 0 17.7-9v-.1c1.5-15.3-2.5-28.6-10.5-40.3a.2.2 0 0 0-.1-.1ZM23.7 37.3c-3.5 0-6.4-3.2-6.4-7.1s2.8-7.1 6.4-7.1 6.5 3.2 6.4 7.1c0 3.9-2.8 7.1-6.4 7.1Zm23.6 0c-3.5 0-6.4-3.2-6.4-7.1s2.8-7.1 6.4-7.1 6.5 3.2 6.4 7.1c0 3.9-2.8 7.1-6.4 7.1Z"/></svg>;
const GoogleMark = () => <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>;
