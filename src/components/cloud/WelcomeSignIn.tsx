import { useState } from 'react';
import { Modal } from '../Modal';
import { cloudEnabled, useAccount } from '../../cloud/account';
import { openSignIn } from '../../cloud/signIn';
import { IS_DESKTOP_BUILD } from '../../appMode';
import { MyFramedAvatar } from '../AvatarFrame';
import { RegisterPerks } from './RegisterPerks';

const ASKED_KEY = 'cv-signin-asked';
const asked = () => { try { return localStorage.getItem(ASKED_KEY) === '1'; } catch { return true; } };
const remember = () => { try { localStorage.setItem(ASKED_KEY, '1'); } catch { /* storage blocked */ } };

/** Whether the welcome sign-in card is still to be shown (first visit, accounts on, not signed in). */
export function needsSignInWelcome(status: string, waiting?: boolean): boolean {
  return !IS_DESKTOP_BUILD && cloudEnabled && status === 'signedOut' && !waiting && !asked();
}

/** The first visit: create an account or log in to keep your progress everywhere, or carry on without one. */
export function WelcomeSignIn({ onDone }: { onDone: () => void }) {
  const a = useAccount();
  const [open, setOpen] = useState(true);
  if (!open || !needsSignInWelcome(a.status, a.waiting)) return null;
  const close = () => { remember(); setOpen(false); onDone(); };
  const go = (login: boolean) => { remember(); setOpen(false); openSignIn(login ? { login } : { create: true }); onDone(); };
  return <Modal label="Welcome to Court Vision" onClose={close} className="welcome-signin">
    <div className="dialog-heading welcome-signin-head"><MyFramedAvatar frame="founding" size={88} title="You with the Founding GM frame" /><div>
      <span className="pixel-eyebrow">WELCOME, GM</span>
      <h2>What a free account gives you</h2>
      <p className="hint-text">What you play before you make one moves into it.</p>
    </div></div>
    <RegisterPerks />
    <div className="dialog-actions">
      <button onClick={close}>Play without an account</button>
      <button onClick={() => go(true)}>Log in</button>
      <button className="primary" onClick={() => go(false)}>Create account</button>
    </div>
    <p className="hint-text">You can also do this later: Log in is at the top of the main menu.</p>
  </Modal>;
}
