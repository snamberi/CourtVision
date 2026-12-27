import { useEffect, useState } from 'react';
import { insideToken, waitingEmailLink } from '../../cloud/authCallback';
import { closeSignIn, openSignIn, useAccountWindow } from '../../cloud/signIn';
import { MAX_ACCOUNTS, pageSlot, readRegistry } from '../../cloud/accountSlots';
import { finishEmailLink, nameOf, refuseEmailLink, roomForMore, showNote, takeNote } from '../../cloud/accountSwitch';
import { AccountBusy, AccountNote, AccountsDialog, howTheySignIn } from './Accounts';
import { Modal } from '../Modal';
import { LINK_USED, cloudEnabled, explainAuthError, inAppBrowser, restoreSession, setAuthError, signInWith, signInWithEmail, updateProfile, useAccount, useAuthError, type Provider } from '../../cloud/account';
import { usernameProblem } from '../../lib/names';
import { track } from '../../analytics/track';
import { RegisterPerks } from './RegisterPerks';

/* Sign-in and first-time username dialogs, mounted once at the root so any screen can ask for them. */

/** Accounts are for ages 13 and up (Terms of Use, Privacy Policy section 11): the box is ticked once per browser. */
export const AGE_OK_KEY = 'cv-age-13-ok';
const readAgeOk = () => { try { return localStorage.getItem(AGE_OK_KEY) === '1'; } catch { return false; } };
const writeAgeOk = (ok: boolean) => { try { if (ok) localStorage.setItem(AGE_OK_KEY, '1'); else localStorage.removeItem(AGE_OK_KEY); } catch { /* storage blocked: the box still works this time */ } };
// The profile trigger assigns this format to new players. Keeping it skips the prompt on this browser.
const generatedName = /^player[1-9][0-9]{6}$/;
const namePromptKey = (userId: string) => `courtvision:gm-name-prompt:${userId}`;
const namePromptDone = (userId: string) => { try { return localStorage.getItem(namePromptKey(userId)) === '1'; } catch { return false; } };

/** `add`: one more account is signing in, next to the one in use. */
function SignInDialog({ add = false }: { add?: boolean }) {
  const acct = useAccount(), known = readRegistry().slots[pageSlot], back = !add && known && !known.gone ? known : null;
  const [busy, setBusy] = useState<Provider | 'email' | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [ageOk, setAgeOk] = useState(readAgeOk);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const lastError = useAuthError();
  const inApp = inAppBrowser();
  // Coming back with the browser's Back button (or a cancelled sign-in) restores this page as it was: free the buttons.
  useEffect(() => {
    const reset = () => setBusy(current => current === 'email' ? current : null);
    window.addEventListener('pageshow', reset);
    const t = busy && busy !== 'email' ? window.setTimeout(reset, 15_000) : undefined;
    return () => { window.removeEventListener('pageshow', reset); window.clearTimeout(t); };
  }, [busy]);
  const go = async (p: Provider) => {
    if (!ageOk || busy) return;
    setBusy(p); setMsg(null);
    track('account', { action: 'sign_in', method: p });
    try { await signInWith(p); } catch (e) { setMsg(explainAuthError(e instanceof Error ? e.message : String(e))); setBusy(null); }
  };
  const sendLink = async () => {
    const address = email.trim();
    if (!ageOk || busy || !address) return;
    setBusy('email'); setMsg(null); setSent(null);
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
  // A link that didn't work: that comes first, with the box for a new one right under it.
  const used = lastError === LINK_USED;
  const problem = msg ?? (used ? null : lastError);
  const title = used ? 'Get a new sign-in link' : add ? 'Add an account' : back ? 'Sign in again' : 'Sign in';
  const others = <div className="signin-options">
    <button className="signin-discord" disabled={!!busy || !ageOk} onClick={() => void go('discord')}><DiscordMark /> {busy === 'discord' ? 'Opening Discord…' : 'Continue with Discord'}</button>
    <button className="signin-google" disabled={!!busy || !ageOk} onClick={() => void go('google')}><GoogleMark /> {busy === 'google' ? 'Opening Google…' : 'Continue with Google'}</button>
  </div>;
  return <Modal label={title} onClose={closeSignIn} className="account-modal">
    <h2>{title}</h2>
    <AccountNote inWindow />
    {used && <p className="backup-msg err" role="alert">{LINK_USED}</p>}
    {add ? <><p className="hint-text">Sign in with your other account. {nameOf({ name: acct.profile?.username ?? known?.name ?? null })} stays saved on this device with its own progress, and you can switch back any time.</p>
      <p className="hint-text">If Discord shows the account you already use, press "Not you?" there first. Google lets you pick.</p></>
      : back ? <p className="hint-text">{back.name ? <><b>{nameOf(back)}</b> was signed in here{howTheySignIn(back) ? ` with ${howTheySignIn(back)}` : ''}. Its</> : 'The'} progress on this device is still here, and joins your account when you sign in. {roomForMore() ? 'A different account gets a place of its own, without this one\'s leagues and careers.' : `This device keeps ${MAX_ACCOUNTS} accounts already: remove one from the list to use a different one.`}</p>
        : !used && <><p className="hint-text">New here? Signing in makes your free account. It gives you:</p>
          <RegisterPerks compact /></>}
    {inApp && <p className="backup-msg err" role="alert">Google sign-in needs a regular browser. Use Discord here, or open CourtVision in your regular browser to sign in with Google or email.</p>}
    <label className="signin-age"><input type="checkbox" checked={ageOk} onChange={e => { setAgeOk(e.target.checked); writeAgeOk(e.target.checked); }} /> <span>I am 13 or older, and I agree to the <a href="/terms.html" target="_blank" rel="noopener">Terms of Use</a> and <a href="/privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</span></label>
    {!used && others}
    <form className="signin-email" onSubmit={e => { e.preventDefault(); void sendLink(); }}>
      <label htmlFor="signin-email-address">Sign in with email</label>
      <div>
        <input id="signin-email-address" className="year-input" type="email" autoComplete="email" placeholder="you@gmail.com" required
          value={email} disabled={!!busy} onChange={e => { setEmail(e.target.value); setSent(null); setMsg(null); }} />
        <button className="primary" type="submit" disabled={!ageOk || !!busy || !email.trim()}>
          {busy === 'email' ? 'Sending…' : sent ? 'Send another link' : used ? 'Send a new link' : 'Send sign-in link'}
        </button>
      </div>
    </form>
    {sent && <p className="hint-text" role="status">Check <strong>{sent}</strong> for a sign-in link. It works once, in any browser: open it on the device you want to play on.</p>}
    {used && others}
    {problem && <p className="backup-msg err" role="alert">{problem}</p>}
    <p className="hint-text signin-fine">{add ? `The leagues and careers already on this device stay with ${nameOf({ name: acct.profile?.username ?? known?.name ?? null })}. The new account starts with its own.`
      : 'Franchise leagues and unfinished Career Mode players stay on this device. Use Backup everything to move them. You can keep playing without an account.'}</p>
    <div className="dialog-actions"><button onClick={() => { setAuthError(null); closeSignIn(); }}>Not now</button></div>
  </Modal>;
}

/** Finishes a sign-in link from an email. The player presses the button, so a mail scanner that opens the page signs nobody in. */
function EmailLinkDialog() {
  const acct = useAccount();
  const [link] = useState(waitingEmailLink);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const email = link?.kind === 'session' ? insideToken(link.access).email : null;
  const here = acct.status === 'signedIn' || acct.waiting ? readRegistry().slots[pageSlot] : null;
  const finish = async () => {
    if (busy) return;
    setBusy(true); setMsg(null);
    try {
      const done = await finishEmailLink();
      if (done.moving) return;
      if (done.again) setMsg(done.problem ?? null);
      else if (done.problem) { setAuthError(done.problem); openSignIn({ add: acct.status === 'signedIn' }); }
      else { await restoreSession(); closeSignIn(); }
    } catch (e) { setMsg(explainAuthError(e instanceof Error ? e.message : String(e))); }
    setBusy(false);
  };
  const refuse = () => { if (busy) return; void refuseEmailLink(); closeSignIn(); };
  return <Modal label="Finish signing in" onClose={refuse} dismissOnBackdrop={false} className="account-modal">
    <h2>Finish signing in</h2>
    <p className="hint-text">{email ? <>Your link works. Sign in as <b>{email}</b> in this browser?</> : 'Press Sign in to use your link in this browser.'}</p>
    {here && <p className="hint-text">You're playing as {nameOf(here)}. A different account gets a place of its own here, and {nameOf(here)} stays saved with its own progress.</p>}
    {msg && <p className="backup-msg err" role="alert">{msg}</p>}
    <div className="dialog-actions">
      <button type="button" disabled={busy} onClick={refuse}>Not now</button>
      <button type="button" className="primary" data-dialog-focus disabled={busy} onClick={() => void finish()}>{busy ? 'Signing in…' : msg ? 'Try again' : 'Sign in'}</button>
    </div>
  </Modal>;
}

function UsernameDialog({ username, onDone }: { username: string | null; onDone: () => void }) {
  const [name, setName] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (busy) return;
    const p = usernameProblem(name);
    if (p) { setErr(p); return; }
    setBusy(true);
    setErr(null);
    try {
      const problem = await updateProfile({ username: name.trim() });
      if (problem) { setErr(problem); return; }
      track('account', { action: 'username' });
      onDone();
    } catch {
      setErr('Your name could not be saved. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  return <Modal label="Choose your GM name" className="account-modal">
    <h2>Choose your GM name</h2>
    <p className="hint-text">It's how you appear on the leaderboards and your profile. 1-18 letters, numbers or underscores.</p>
    <form className="signin-email" onSubmit={e => { e.preventDefault(); void save(); }}>
      <label htmlFor="account-gm-name">GM name</label>
      <div><input data-dialog-focus id="account-gm-name" className="year-input" value={name} maxLength={18} onChange={e => { setName(e.target.value); setErr(null); }} placeholder="e.g. PixelGM_23" autoComplete="nickname" disabled={busy} />
        <button className="primary" type="submit" disabled={busy || !name.trim()}>{busy ? 'Saving…' : 'Save name'}</button></div>
    </form>
    {err && <p className="backup-msg err" role="alert">{err}</p>}
    {username && <div className="dialog-actions"><button disabled={busy} onClick={onDone}>Keep @{username}</button></div>}
  </Modal>;
}

/** Shown until the site's accounts service is connected (see docs/ACCOUNTS_SETUP.md). */
function NotReadyDialog() {
  return <Modal label="Sign in" onClose={closeSignIn}>
    <span className="pixel-eyebrow">COURT VISION ACCOUNT</span>
    <h2>Accounts are almost here</h2>
    <p className="hint-text">Your progress is safe in this browser and will move to your account the first time you sign in.</p>
    <div className="contest-actions"><button className="primary" onClick={closeSignIn}>OK</button></div>
  </Modal>;
}

/** What the change of account that led to this page has to say, and the sign-in it may still need. */
function useArrival(status: string, waiting?: boolean, expired?: boolean) {
  const [note] = useState(takeNote);
  useEffect(() => { if (note) showNote(note); }, [note]);
  const again = status === 'signedOut' && !waiting && !waitingEmailLink() && (expired || note?.open === 'signin');
  useEffect(() => {
    if (!again) return;
    if (expired && !note) showNote({ text: `Your sign-in for ${nameOf(readRegistry().slots[pageSlot])} on this device has ended. Your progress is still here. Sign in again to sync it.`, ok: false });
    openSignIn();
  }, [again, expired, note]);
}

export function CloudRoot() {
  const acct = useAccount();
  useArrival(acct.status, acct.waiting, acct.expired);
  const covered = !!useAccountWindow();
  return <><AccountWindows />{!covered && <AccountNote />}<AccountBusy /></>;
}

function AccountWindows() {
  const which = useAccountWindow(), isOpen = which === 'signin' || which === 'add';
  const acct = useAccount();
  const [acknowledged, setAcknowledged] = useState<string | null>(null);
  useEffect(() => { if (acct.status === 'signedIn' && which === 'signin') closeSignIn(); }, [acct.status, which]);
  if (!cloudEnabled) return which ? <NotReadyDialog /> : null;
  if (which === 'link') return <EmailLinkDialog />;
  const profile = acct.profile;
  if (acct.status === 'signedIn' && profile && profile.id === acct.userId) {
    const { id, username } = profile;
    if (!username || (generatedName.test(username) && acknowledged !== id && !namePromptDone(id))) {
      return <UsernameDialog key={id} username={username} onDone={() => {
        setAcknowledged(id);
        try { localStorage.setItem(namePromptKey(id), '1'); } catch { /* reuse the in-memory choice */ }
      }} />;
    }
  }
  if (which === 'accounts') return <AccountsDialog />;
  if (which === 'add') return <SignInDialog add />;
  return isOpen && acct.status !== 'signedIn' ? <SignInDialog /> : null;
}

const DiscordMark = () => <svg width="18" height="14" viewBox="0 0 71 55" aria-hidden="true"><path fill="currentColor" d="M60.1 4.9A58.5 58.5 0 0 0 45.6.4a.2.2 0 0 0-.2.1 40.8 40.8 0 0 0-1.8 3.7 54 54 0 0 0-16.2 0A37.4 37.4 0 0 0 25.5.5a.2.2 0 0 0-.2-.1A58.4 58.4 0 0 0 10.8 4.9a.2.2 0 0 0-.1.1C1.5 18.7-1 32.1.3 45.3v.1a58.8 58.8 0 0 0 17.7 9 .2.2 0 0 0 .3-.1 42 42 0 0 0 3.6-5.9.2.2 0 0 0-.1-.3 38.8 38.8 0 0 1-5.5-2.6.2.2 0 0 1 0-.4l1.1-.9a.2.2 0 0 1 .2 0 42 42 0 0 0 35.6 0 .2.2 0 0 1 .2 0l1.1.9a.2.2 0 0 1 0 .4 36.4 36.4 0 0 1-5.5 2.6.2.2 0 0 0-.1.3 47.2 47.2 0 0 0 3.6 5.9.2.2 0 0 0 .3.1 58.6 58.6 0 0 0 17.7-9v-.1c1.5-15.3-2.5-28.6-10.5-40.3a.2.2 0 0 0-.1-.1ZM23.7 37.3c-3.5 0-6.4-3.2-6.4-7.1s2.8-7.1 6.4-7.1 6.5 3.2 6.4 7.1c0 3.9-2.8 7.1-6.4 7.1Zm23.6 0c-3.5 0-6.4-3.2-6.4-7.1s2.8-7.1 6.4-7.1 6.5 3.2 6.4 7.1c0 3.9-2.8 7.1-6.4 7.1Z"/></svg>;
const GoogleMark = () => <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>;
