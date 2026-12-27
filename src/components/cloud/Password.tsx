import { useEffect, useState } from 'react';
import { useAccount } from '../../cloud/account';
import { nameOf, showNote } from '../../cloud/accountSwitch';
import { PASSWORD_MIN, askIsDue, askLater, dropForgot, forgot, justProved, passwordProblem, savePassword } from '../../cloud/password';
import { closeSignIn, openPassword } from '../../cloud/signIn';
import { track } from '../../analytics/track';
import { AccountModal, ForgotPassword, PasswordField } from './SignIn';

/* Creating, changing and replacing the password of the account in use, and asking players who have none yet. */

/** `setup`: the second step of a new account, right after its name. */
export function PasswordDialog({ setup = false }: { setup?: boolean }) {
  const acct = useAccount(), has = !!acct.hasPassword, name = acct.profile?.username ?? null;
  // Someone who has just come in with Google or an email link doesn't need the old one: that is how a forgotten one is replaced.
  const [needsOld] = useState(() => has && !justProved());
  const [old, setOld] = useState(''), [next, setNext] = useState('');
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);
  const [prove, setProve] = useState<'old' | 'forgot' | null>(null);
  useEffect(() => dropForgot(), []);
  const close = () => { if (busy) return; if (!has) askLater(); closeSignIn(); };
  const save = async () => {
    if (busy) return;
    const p = passwordProblem(next, { name, email: acct.email });
    if (p) { setMsg(p); return; }
    setBusy(true); setMsg(null);
    const done = await savePassword(next, needsOld ? old : undefined);
    setBusy(false);
    if (done.prove) { setProve('old'); return; }
    if (done.problem) { setMsg(done.problem); return; }
    track('account', { action: has ? 'password_change' : 'password_add' });
    showNote({ text: `Password saved. Next time you can log in with ${name ? `${nameOf({ name })} or your email` : 'your email'}.`, ok: true });
    closeSignIn();
  };
  if (prove) return <ForgotPassword onClose={close} onBack={() => setProve(null)} {...(prove === 'old' ? { title: 'First, show it\'s you', why: 'It has been a while since you logged in this way. Do it once more, then you choose your password.' } : {})} />;
  const long = [...next].length >= PASSWORD_MIN;
  return <AccountModal title={!has ? 'Create a password' : needsOld ? 'Change your password' : 'Choose a new password'} step={setup && !has ? 'Step 2 of 2' : undefined} onClose={close} closable={false}>
    {!has && <p className="signin-lead">Then you can log in on any phone or computer with {name && <><b>{nameOf({ name })}</b> or </>}<b>{acct.email}</b> and your password. The way you log in now keeps working too.</p>}
    <form className="signin-login" onSubmit={e => { e.preventDefault(); void save(); }}>
      {/* For password managers: which account this password belongs to. */}
      <input style={{ display: 'none' }} type="text" name="username" autoComplete="username" value={acct.email ?? ''} readOnly tabIndex={-1} aria-hidden="true" />
      {needsOld && <><PasswordField label="Current password" value={old} disabled={busy} focus onChange={v => { setOld(v); setMsg(null); }} />
        <button type="button" className="link-button" onClick={() => setProve('forgot')}>Forgot your current password?</button></>}
      <PasswordField label={has ? 'New password' : 'Password'} fresh value={next} disabled={busy} focus={!needsOld} onChange={v => { setNext(v); setMsg(null); }}
        hint={<><span className={long ? 'signin-ok' : ''}>{long ? '✓ ' : ''}At least {PASSWORD_MIN} characters.</span> Make up a new one for Court Vision, and don't use your Gmail password.</>} />
      {msg && <p className="signin-msg err" role="alert">{msg}</p>}
      <p className="hint-text">If you're logged in on another phone or computer, it will ask you to log in again.</p>
      <div className="dialog-actions"><button type="button" disabled={busy} onClick={close}>{setup ? 'Skip for now' : 'Not now'}</button>
        <button type="submit" className="primary" disabled={busy || !next || (needsOld && !old)}>{busy ? 'Saving…' : 'Save password'}</button></div>
    </form>
  </AccountModal>;
}

const onMainMenu = () => /^(#\/?|#\/menu.*)?$/.test(location.hash);
/**
 * Opens the window by itself: at once for someone who came in to replace a forgotten password, and on the main menu, once
 * nothing else is open, for a player without one.
 */
export function useAskForPassword(ready: boolean): void {
  const { userId, hasPassword } = useAccount();
  useEffect(() => {
    if (!ready || !userId) return;
    const wanted = () => forgot(userId);
    if (!wanted() && (hasPassword || !askIsDue())) return;
    const look = () => {
      if (document.hidden || document.querySelector('dialog, [role="dialog"], [role="alertdialog"]') || (!wanted() && !onMainMenu())) return;
      window.clearInterval(t); openPassword();
    };
    const t = window.setInterval(look, 1_200);
    return () => window.clearInterval(t);
  }, [ready, userId, hasPassword]);
}
