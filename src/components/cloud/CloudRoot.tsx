import { useEffect, useState } from 'react';
import { insideToken, waitingEmailLink } from '../../cloud/authCallback';
import { closeSignIn, openPassword, openSignIn, useAccountWindow } from '../../cloud/signIn';
import { pageSlot, readRegistry } from '../../cloud/accountSlots';
import { GENERATED_NAME, finishEmailLink, nameOf, refuseEmailLink, sayLoggedIn, showNote, takeNote } from '../../cloud/accountSwitch';
import { AccountBusy, AccountNote, AccountsDialog } from './Accounts';
import { PasswordDialog, useAskForPassword } from './Password';
import { AccountModal, SignInDialog } from './SignIn';
import { Modal } from '../Modal';
import { cloudEnabled, explainAuthError, restoreSession, setAuthError, updateProfile, useAccount } from '../../cloud/account';
import { askIsDue } from '../../cloud/password';
import { usernameProblem } from '../../lib/names';
import { track } from '../../analytics/track';
import { newPlayerStep } from '../../analytics/newPlayer';

/* The account windows (log in, email link, first GM name, password), mounted once at the root so any screen can ask for them. */

// Keeping a generated name skips the prompt on this browser.
const namePromptKey = (userId: string) => `courtvision:gm-name-prompt:${userId}`;
const namePromptDone = (userId: string) => { try { return localStorage.getItem(namePromptKey(userId)) === '1'; } catch { return false; } };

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
      else { await restoreSession(); closeSignIn(); sayLoggedIn(); }
    } catch (e) { setMsg(explainAuthError(e instanceof Error ? e.message : String(e))); }
    setBusy(false);
  };
  const refuse = () => { if (busy) return; void refuseEmailLink(); closeSignIn(); };
  return <AccountModal title="Finish logging in" onClose={refuse} closable={false}>
    <p className="signin-lead">{email ? <>Your link works. Log in as <b>{email}</b> in this browser?</> : 'Press Log in to use your link in this browser.'}</p>
    {here && <p className="hint-text">You're playing as {nameOf(here)}. A different account gets a place of its own here, and {nameOf(here)} stays saved with its own progress.</p>}
    {msg && <p className="signin-msg err" role="alert">{msg}</p>}
    <div className="dialog-actions">
      <button type="button" disabled={busy} onClick={refuse}>Not now</button>
      <button type="button" className="primary" data-dialog-focus disabled={busy} onClick={() => void finish()}>{busy ? 'Logging in…' : msg ? 'Try again' : 'Log in'}</button>
    </div>
  </AccountModal>;
}

/** The first step of a new account; choosing a password follows. */
function UsernameDialog({ username, step, onDone }: { username: string | null; step?: string; onDone: () => void }) {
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
      newPlayerStep('account');
      onDone();
    } catch {
      setErr('Your name could not be saved. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  return <AccountModal title="Choose your GM name" step={step} onClose={() => {}} closable={false}>
    <p className="signin-lead">It's your name on the leaderboards and your profile, and you can log in with it.</p>
    <form className="signin-login" onSubmit={e => { e.preventDefault(); void save(); }}>
      <div className="signin-field"><label htmlFor="account-gm-name">GM name</label>
        <div><input data-dialog-focus id="account-gm-name" className="year-input" value={name} maxLength={18} onChange={e => { setName(e.target.value); setErr(null); }} placeholder="PixelGM_23" autoComplete="nickname" autoCapitalize="none" spellCheck={false} disabled={busy} /></div>
        <small>1 to 18 letters, numbers or underscores.</small></div>
      {err && <p className="signin-msg err" role="alert">{err}</p>}
      <div className="dialog-actions">{username && <button type="button" disabled={busy} onClick={onDone}>Keep @{username}</button>}
        <button className="primary" type="submit" disabled={busy || !name.trim()}>{busy ? 'Saving…' : 'Save name'}</button></div>
    </form>
  </AccountModal>;
}

/** Shown until the site's accounts service is connected (see docs/ACCOUNTS_SETUP.md). */
function NotReadyDialog() {
  return <Modal label="Log in" onClose={closeSignIn}>
    <span className="pixel-eyebrow">COURT VISION ACCOUNT</span>
    <h2>Accounts are almost here</h2>
    <p className="hint-text">Your progress is safe in this browser and will move to your account the first time you log in.</p>
    <div className="contest-actions"><button className="primary" onClick={closeSignIn}>OK</button></div>
  </Modal>;
}

/** What the change of account that led to this page has to say, and the log in it may still need. */
function useArrival(status: string, waiting?: boolean, expired?: boolean) {
  const [note] = useState(takeNote);
  useEffect(() => { if (note) showNote(note); }, [note]);
  const again = status === 'signedOut' && !waiting && !waitingEmailLink() && (expired || note?.open === 'signin');
  useEffect(() => {
    if (!again) return;
    if (expired && !note) showNote({ text: `${nameOf(readRegistry().slots[pageSlot]).replace(/^this/, 'This')} was logged out on this device. Your progress is still here. Log in again to sync it.`, ok: false });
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
  const which = useAccountWindow(), signingIn = which === 'signin' || which === 'login' || which === 'create', choosing = which === 'password' || which === 'setup';
  const acct = useAccount();
  const [acknowledged, setAcknowledged] = useState<string | null>(null);
  // Done, or (for the password window) signed out from somewhere else while it was open.
  useEffect(() => { if (acct.status === 'signedIn' ? signingIn : choosing) closeSignIn(); }, [acct.status, signingIn, choosing]);
  const profile = acct.status === 'signedIn' && acct.profile?.id === acct.userId ? acct.profile : null;
  const unnamed = !!profile && (!profile.username || (GENERATED_NAME.test(profile.username) && acknowledged !== profile.id && !namePromptDone(profile.id)));
  useAskForPassword(cloudEnabled && !!profile && !unnamed && which === null);
  if (!cloudEnabled) return which ? <NotReadyDialog /> : null;
  if (which === 'link') return <EmailLinkDialog />;
  if (profile && unnamed) {
    const { id, username } = profile;
    return <UsernameDialog key={id} username={username} step={acct.hasPassword ? undefined : 'Step 1 of 2'} onDone={() => {
      setAcknowledged(id);
      try { localStorage.setItem(namePromptKey(id), '1'); } catch { /* reuse the in-memory choice */ }
      if (!acct.hasPassword && askIsDue()) openPassword({ setup: true });
    }} />;
  }
  if (which === 'accounts') return <AccountsDialog />;
  if (which === 'add') return <SignInDialog add />;
  if (choosing) return acct.status === 'signedIn' ? <PasswordDialog key={acct.userId} setup={which === 'setup'} /> : null;
  if (!signingIn || acct.status === 'signedIn') return null;
  // Somebody who had an account here logs in; a guest most often needs a new one.
  const part = which === 'login' || (which === 'signin' && Object.keys(readRegistry().slots).length > 0) ? 'login' : 'create';
  return <SignInDialog key={which} part={part} said={which === 'create'} />;
}
