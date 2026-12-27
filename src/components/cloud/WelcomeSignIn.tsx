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

/** The first visit: sign in to keep your progress everywhere, or carry on without an account. */
export function WelcomeSignIn({ onDone }: { onDone: () => void }) {
  const a = useAccount();
  const [open, setOpen] = useState(true);
  if (!open || !needsSignInWelcome(a.status, a.waiting)) return null;
  const close = () => { remember(); setOpen(false); onDone(); };
  const go = (login: boolean) => { remember(); setOpen(false); openSignIn({ login }); onDone(); };
  return <Modal label="Welcome to Court Vision" onClose={close} className="welcome-signin">
    <div className="welcome-signin-head"><MyFramedAvatar frame="founding" size={88} title="You with the Founding GM frame" /><div>
      <span className="pixel-eyebrow">WELCOME, GM</span>
      <h2>What a free account gives you</h2>
      <p className="hint-text">Register with Google or your email, now or later. What you play before that moves to your account.</p>
    </div></div>
    <RegisterPerks />
    <div className="contest-actions">
      <button className="primary" onClick={() => go(false)}>Create a free account</button>
      <button onClick={() => go(true)}>Log in</button>
      <button onClick={close}>Play without an account</button>
    </div>
    <p className="hint-text">You can register any time from the header.</p>
  </Modal>;
}
