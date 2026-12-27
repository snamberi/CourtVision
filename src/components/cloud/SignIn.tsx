import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { closeSignIn } from '../../cloud/signIn';
import { MAX_ACCOUNTS, pageSlot, readRegistry } from '../../cloud/accountSlots';
import { logIn, nameOf, roomForMore, sayLoggedIn, useAccountNote } from '../../cloud/accountSwitch';
import { checkSignInWays, dropForgot, rememberForgot, useDiscordWorks } from '../../cloud/password';
import { LINK_USED, explainAuthError, inAppBrowser, restoreSession, setAuthError, signInWith, signInWithEmail, useAccount, useAuthError, type Provider } from '../../cloud/account';
import { track } from '../../analytics/track';
import { AccountNote, SavedPic, howTheySignIn } from './Accounts';
import { RegisterPerks } from './RegisterPerks';
import { Modal } from '../Modal';
import './accounts.css';

/*
 * Logging in and creating an account. One order everywhere: what happened (if anything), what to fill in or press, the
 * small print. The three ways in (Google, Discord, a link by email) are the same buttons in every window; the email has a
 * step of its own. They also prove who somebody is when they forgot their password.
 */

/** Every account window: its name and a way out on top, like the game's other windows. `step` counts the steps of a new account. */
export function AccountModal({ title, step, onClose, closable = true, className = '', children }: { title: string; step?: string; onClose: () => void; /** False: the window's own buttons are the only way out. */ closable?: boolean; className?: string; children: ReactNode }) {
  return <Modal label={title} onClose={onClose} dismissOnBackdrop={closable} className={`account-modal ${className}`}>
    <div className="dialog-heading arena-dialog-head account-head"><div>{step && <small>{step}</small>}<h2>{title}</h2></div>
      {closable && <button type="button" onClick={onClose}>Close</button>}</div>
    {children}
  </Modal>;
}

/** Accounts are for ages 13 and up (Terms of Use, Privacy Policy section 11): the box is ticked once per browser. */
export const AGE_OK_KEY = 'cv-age-13-ok';
let tickedHere = false; // where storage is blocked, the tick lasts for this visit
const readAgeOk = () => { try { return localStorage.getItem(AGE_OK_KEY) === '1'; } catch { return tickedHere; } };
const writeAgeOk = (ok: boolean) => { try { if (ok) localStorage.setItem(AGE_OK_KEY, '1'); else localStorage.removeItem(AGE_OK_KEY); } catch { tickedHere = ok; } };
/** Nothing that can make an account goes on without the tick: `missing` says so at the box, and the button can be pressed again. */
function useAge(shown: boolean) {
  const [ok, setOk] = useState(readAgeOk), [asked, setAsked] = useState(false), [box] = useState(() => shown || !readAgeOk());
  return { ok, asked, box: box && (shown || asked), missing: () => { if (!ok) setAsked(true); return !ok; }, set: (v: boolean) => { setOk(v); writeAgeOk(v); } };
}
function AgeBox({ age }: { age: ReturnType<typeof useAge> }) {
  const input = useRef<HTMLInputElement>(null), missing = age.asked && !age.ok;
  useEffect(() => { if (missing) input.current?.focus(); }, [missing]);
  return <div className={`signin-age-box${missing ? ' missing' : ''}`}>
    <label className="signin-age"><input ref={input} type="checkbox" checked={age.ok} onChange={e => age.set(e.target.checked)} /> <span>I am 13 or older, and I agree to the <a href="/terms.html" target="_blank" rel="noopener">Terms of Use</a> and <a href="/privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</span></label>
    {missing && <p role="alert">Tick this box first, then press the button again.</p>}
  </div>;
}

/** A password box with a button to see what was typed. */
export function PasswordField({ label, value, onChange, fresh = false, disabled, focus, hint }: { label: string; value: string; onChange: (v: string) => void; /** A new password, not one that exists. */ fresh?: boolean; disabled?: boolean; focus?: boolean; hint?: ReactNode }) {
  const [shown, setShown] = useState(false), id = useId();
  return <div className="signin-field">
    <label htmlFor={id}>{label}</label>
    <div><input id={id} className="year-input" type={shown ? 'text' : 'password'} autoComplete={fresh ? 'new-password' : 'current-password'} autoCapitalize="none" autoCorrect="off" spellCheck={false}
      {...(focus ? { 'data-dialog-focus': true } : {})} {...(hint ? { 'aria-describedby': `${id}-hint` } : {})} value={value} disabled={disabled} onChange={e => onChange(e.target.value)} />
      <button type="button" className="signin-show" aria-pressed={shown} aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)}>{shown ? 'Hide' : 'Show'}</button></div>
    {hint && <small id={`${id}-hint`}>{hint}</small>}
  </div>;
}

type Why = 'login' | 'create' | 'forgot';
/** Google, Discord and a link by email. `first`: what to do when one of them is pressed, before the page may be left. */
function WaysIn({ why, last, first, onEmail }: { why: Why; /** The way this account came in last time. */ last?: string | null; first?: () => void; onEmail: () => void }) {
  const [busy, setBusy] = useState<Provider | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const age = useAge(why === 'create'), discord = useDiscordWorks();
  useEffect(checkSignInWays, []);
  // Coming back with the browser's Back button (or a cancelled sign-in) restores this page as it was: free the buttons.
  useEffect(() => {
    const reset = () => setBusy(null);
    window.addEventListener('pageshow', reset);
    const t = busy ? window.setTimeout(reset, 15_000) : undefined;
    return () => { window.removeEventListener('pageshow', reset); window.clearTimeout(t); };
  }, [busy]);
  const go = async (p: Provider) => {
    if (busy || age.missing()) return;
    setBusy(p); setMsg(null); first?.();
    track('account', { action: 'sign_in', method: p });
    try { await signInWith(p); } catch (e) { setMsg(explainAuthError(e instanceof Error ? e.message : String(e))); setBusy(null); }
  };
  const tag = (way: string) => last === way && <small className="signin-last">Last used</small>;
  return <>
    {age.box && <AgeBox age={age} />}
    <div className="signin-options">
      <button type="button" className="signin-google" disabled={!!busy} onClick={() => void go('google')}><GoogleMark /> {busy === 'google' ? 'Opening Google…' : 'Continue with Google'}{tag('google')}</button>
      {discord && <button type="button" className="signin-discord" disabled={!!busy} onClick={() => void go('discord')}><DiscordMark /> {busy === 'discord' ? 'Opening Discord…' : 'Continue with Discord'}{tag('discord')}</button>}
      <button type="button" className="signin-mail" disabled={!!busy} onClick={() => { if (!age.missing()) onEmail(); }}><MailMark /> Continue with email{tag('email')}</button>
    </div>
    {msg && <p className="signin-msg err" role="alert">{msg}</p>}
  </>;
}

/** How long Supabase waits before it sends the same address another link. */
const RESEND_S = 60;
/** A link by email: the address, then what to do with the link. */
function EmailStep({ why, title, start = '', trouble, first, onBack }: { why: Why; title: string; /** What was typed before. */ start?: string; /** Why they are here: a link that didn't work. */ trouble?: string; first?: () => void; onBack: (text: string) => void }) {
  const [email, setEmail] = useState(start), [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null), [wait, setWait] = useState(0);
  const age = useAge(!readAgeOk()), id = useId();
  useEffect(() => { if (!wait) return; const t = window.setTimeout(() => setWait(wait - 1), 1_000); return () => window.clearTimeout(t); }, [wait]);
  const send = async (address: string) => {
    if (!address || busy || age.missing()) return;
    setBusy(true); setMsg(null); first?.();
    track('account', { action: 'sign_in', method: 'email' });
    try { await signInWithEmail(address); setSent(address); setWait(RESEND_S); }
    catch (error) { setMsg(explainAuthError(error instanceof Error ? error.message : String(error))); }
    setBusy(false);
  };
  const problem = msg && <p className="signin-msg err" role="alert">{msg}</p>;
  if (sent) return <AccountModal title="Check your email" onClose={closeSignIn}>
    <p className="signin-lead" role="status">We sent a link to <b>{sent}</b>. It works once, in any browser.</p>
    <ol className="signin-steps">
      <li>Open the email. It may say it's from "Supabase Auth", the service that keeps our accounts.</li>
      <li>Press the link on the device you want to play on.</li>
      {why === 'forgot' ? <li>Choose your new password.</li> : why === 'create' && <li>Pick your GM name and a password.</li>}
    </ol>
    <p className="hint-text">Nothing after a few minutes? Look in your spam folder too.</p>
    {problem}
    <div className="dialog-actions"><button type="button" disabled={busy} onClick={() => { setEmail(sent); setSent(null); setMsg(null); }}>Use a different email</button>
      <button type="button" disabled={busy || wait > 0} onClick={() => void send(sent)}>{busy ? 'Sending…' : wait ? `Send another link in ${wait} s` : 'Send another link'}</button></div>
  </AccountModal>;
  return <AccountModal title={title} onClose={closeSignIn}>
    {trouble ? <p className="signin-msg err" role="alert">{trouble}</p>
      : <p className="signin-lead">We send you a link. Press it and you're in{why === 'forgot' ? ', and then you choose a new password' : ''}.{why === 'create' ? '' : ' Use the email your account has.'}</p>}
    <form className="signin-login" onSubmit={e => { e.preventDefault(); void send(email.trim()); }}>
      {age.box && <AgeBox age={age} />}
      <div className="signin-field"><label htmlFor={id}>Your email</label>
        <div><input id={id} className="year-input" type="email" autoComplete="email" placeholder="you@gmail.com" required data-dialog-focus value={email} disabled={busy} onChange={e => { setEmail(e.target.value); setMsg(null); }} /></div></div>
      {problem}
      <button className="primary signin-main" type="submit" disabled={busy || !email.trim()}>{busy ? 'Sending…' : trouble ? 'Send a new link' : 'Send the link'}</button>
    </form>
    <button type="button" className="link-button" onClick={() => onBack(email.trim())}>{trouble ? 'Log in another way' : 'Back'}</button>
  </AccountModal>;
}

/** What somebody who forgot their password sees: come in another way, then choose a new one. */
export function ForgotPassword({ onBack, onClose = closeSignIn, title = 'Forgot your password?', why, start }: { onBack: () => void; onClose?: () => void; title?: string; why?: string; start?: string }) {
  const [mail, setMail] = useState(false);
  if (mail) return <EmailStep why="forgot" title={title} start={start} first={rememberForgot} onBack={() => setMail(false)} />;
  return <AccountModal title={title} onClose={onClose}>
    <p className="signin-lead">{why ?? 'First show us it\'s you, then you choose a new password.'} Use the Google account or email your Court Vision account has.</p>
    <WaysIn why="forgot" first={rememberForgot} onEmail={() => setMail(true)} />
    <button type="button" className="link-button" onClick={() => { dropForgot(); setAuthError(null); onBack(); }}>Back</button>
  </AccountModal>;
}

function LogInForm({ who, setWho, onForgot }: { who: string; setWho: (v: string) => void; onForgot: () => void }) {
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
      try { await restoreSession(); closeSignIn(); sayLoggedIn(); return; } catch (e) { setMsg(explainAuthError(e instanceof Error ? e.message : String(e))); }
    }
    setBusy(false);
  };
  return <form className="signin-login" onSubmit={e => { e.preventDefault(); void go(); }}>
    <div className="signin-field"><label htmlFor={id}>GM name or email</label>
      <div><input id={id} className="year-input" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="PixelGM_23 or you@gmail.com" value={who} disabled={busy}
        onChange={e => { setWho(e.target.value); setMsg(null); }} /></div></div>
    <PasswordField label="Password" value={password} disabled={busy} onChange={v => { setPassword(v); setMsg(null); }} />
    {msg && <p className="signin-msg err" role="alert">{msg}</p>}
    <button className="primary signin-main" type="submit" disabled={busy || !who.trim() || !password}>{busy ? 'Logging in…' : 'Log in'}</button>
    <button type="button" className="link-button" onClick={onForgot}>Forgot your password?</button>
  </form>;
}

/** `add`: one more account logs in, next to the one in use. `part`: what to start with. `said`: the page before told them what an account gives. */
export function SignInDialog({ add = false, part = 'login', said = false }: { add?: boolean; part?: 'login' | 'create'; said?: boolean }) {
  const acct = useAccount(), known = readRegistry().slots[pageSlot], back = !add && known && !known.gone ? known : null;
  const lastError = useAuthError(), note = useAccountNote(), discord = useDiscordWorks(), inApp = inAppBrowser();
  // A link that didn't work: the box for a new one comes first.
  const [view, setView] = useState<'login' | 'create' | 'email' | 'forgot'>(lastError === LINK_USED ? 'email' : part);
  const [from, setFrom] = useState<'login' | 'create'>(part);
  const [who, setWho] = useState(back?.name ?? '');
  const mail = who.includes('@') ? who.trim() : '';
  const close = () => { setAuthError(null); closeSignIn(); };
  const goTo = (p: 'login' | 'create') => { setFrom(p); setView(p); };
  if (view === 'email') return <EmailStep why={from} title={lastError === LINK_USED ? 'Get a new link' : 'Continue with email'} start={mail} trouble={lastError === LINK_USED ? LINK_USED : undefined}
    onBack={typed => { setAuthError(null); if (typed) setWho(typed); goTo(from); }} />;
  if (view === 'forgot') return <ForgotPassword start={mail} onBack={() => setView('login')} />;
  const how = howTheySignIn(back), mine = nameOf({ name: acct.profile?.username ?? known?.name ?? null });
  return <AccountModal title={add ? 'Add an account' : view === 'login' ? 'Welcome back' : 'Join Court Vision'} onClose={close}>
    <AccountNote inWindow />
    {lastError && <p className="signin-msg err" role="alert">{lastError}</p>}
    {add && <p className="signin-lead">{mine} stays saved on this device with its own progress. You can switch back any time.</p>}
    {back && <div className="signin-known"><SavedPic account={back} /><p><b>{nameOf(back)}</b><small>{how ? `Last time you used ${how}.` : 'Played on this device before.'}{note ? '' : ' Its progress is still here.'}</small></p></div>}
    <div className="signin-parts" role="group" aria-label="Log in or create an account">
      {([['login', 'Log in'], ['create', 'Create account']] as const).map(([p, text]) => <button key={p} type="button" aria-pressed={view === p} onClick={() => goTo(p)}>{text}</button>)}
    </div>
    {inApp && <p className="signin-msg">Google needs a regular browser. {view === 'login' ? 'Use your password here, or open' : 'To create an account, open'} Court Vision in Chrome, Safari or Edge.</p>}
    {view === 'login' ? <><LogInForm who={who} setWho={setWho} onForgot={() => { setAuthError(null); setView('forgot'); }} /><p className="signin-or"><span>No password yet?</span></p></>
      : !add && !back && !said && <RegisterPerks compact />}
    <WaysIn key={view} why={view} last={back?.provider} onEmail={() => { setAuthError(null); setView('email'); }} />
    {view === 'create' && <p className="signin-next">Next you pick your GM name and a password.</p>}
    <p className="hint-text signin-fine">{add ? `The leagues and careers already on this device stay with ${mine}. The other account has its own.${discord ? ' If Discord shows the account you already use, press "Not you?" there first.' : ''}`
      : back ? (roomForMore() ? `Not ${back.name ? nameOf(back) : 'you'}? Another account gets a place of its own here, without these leagues and careers.` : `This device already keeps ${MAX_ACCOUNTS} accounts. To use another one, remove one from your account list first.`)
        : view === 'login' ? 'GM leagues and unfinished careers stay on the device you played them on. Backup everything, in Settings, moves them.'
          : 'It\'s free, and you can keep playing without one. Franchise leagues and unfinished Career Mode players stay on this device.'}</p>
  </AccountModal>;
}

const MailMark = () => <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" d="M1 1h16v12H1zM1 1.6l8 6.4 8-6.4" /></svg>;
const DiscordMark = () => <svg width="18" height="14" viewBox="0 0 71 55" aria-hidden="true"><path fill="currentColor" d="M60.1 4.9A58.5 58.5 0 0 0 45.6.4a.2.2 0 0 0-.2.1 40.8 40.8 0 0 0-1.8 3.7 54 54 0 0 0-16.2 0A37.4 37.4 0 0 0 25.5.5a.2.2 0 0 0-.2-.1A58.4 58.4 0 0 0 10.8 4.9a.2.2 0 0 0-.1.1C1.5 18.7-1 32.1.3 45.3v.1a58.8 58.8 0 0 0 17.7 9 .2.2 0 0 0 .3-.1 42 42 0 0 0 3.6-5.9.2.2 0 0 0-.1-.3 38.8 38.8 0 0 1-5.5-2.6.2.2 0 0 1 0-.4l1.1-.9a.2.2 0 0 1 .2 0 42 42 0 0 0 35.6 0 .2.2 0 0 1 .2 0l1.1.9a.2.2 0 0 1 0 .4 36.4 36.4 0 0 1-5.5 2.6.2.2 0 0 0-.1.3 47.2 47.2 0 0 0 3.6 5.9.2.2 0 0 0 .3.1 58.6 58.6 0 0 0 17.7-9v-.1c1.5-15.3-2.5-28.6-10.5-40.3a.2.2 0 0 0-.1-.1ZM23.7 37.3c-3.5 0-6.4-3.2-6.4-7.1s2.8-7.1 6.4-7.1 6.5 3.2 6.4 7.1c0 3.9-2.8 7.1-6.4 7.1Zm23.6 0c-3.5 0-6.4-3.2-6.4-7.1s2.8-7.1 6.4-7.1 6.5 3.2 6.4 7.1c0 3.9-2.8 7.1-6.4 7.1Z"/></svg>;
const GoogleMark = () => <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>;
