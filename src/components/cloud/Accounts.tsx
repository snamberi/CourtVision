import { useEffect, useState, useSyncExternalStore } from 'react';
import { cloudEnabled, setAuthError, signOut, useAccount } from '../../cloud/account';
import { MAX_ACCOUNTS, onRegistry, pageSlot, readRegistry, registryVersion, type SavedAccount } from '../../cloud/accountSlots';
import { nameOf, readyToAdd, removeAccount, roomForMore, savedAccounts, showNote, switchAccount, useAccountBusy, useAccountNote, describeHere, UNSYNCED } from '../../cloud/accountSwitch';
import { closeSignIn, openAccounts, openPassword, openSignIn } from '../../cloud/signIn';
import { toastDurationMs } from '../ToastStack';
import { CodeAvatar, MyFramedAvatar } from '../AvatarFrame';
import { Modal } from '../Modal';
import { AccountDetails } from './AccountDetails';
import { AccountModal } from './SignIn';
import { PixelIcon } from '../PixelIcon';
import { ProfileIcon } from '../ProfileIcon';
import './accounts.css';

/* The accounts saved on this device: who is logged in, changing to another one, logging out, adding and removing. */

export const useSavedAccounts = () => { useSyncExternalStore(onRegistry, registryVersion, registryVersion); useAccount(); return savedAccounts(); };
const PROVIDERS: Record<string, string> = { discord: 'Discord', google: 'Google', email: 'email', password: 'a password' };
export const howTheySignIn = (a?: Pick<SavedAccount, 'provider'> | null) => (a?.provider && PROVIDERS[a.provider]) || null;
const some = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Logs out of the account in use and says what happened to its progress. */
export function useSignOut() {
  const acct = useAccount();
  const [leaving, setLeaving] = useState(false);
  const run = async () => {
    if (leaving) return;
    setLeaving(true);
    const name = nameOf({ name: acct.profile?.username ?? null });
    try {
      const synced = await signOut();
      showNote(synced ? { text: `Logged out of ${name} on this device. Its progress is synced.`, ok: true }
        : { text: `Logged out of ${name}. Its latest progress couldn't sync, so it stays on this device and goes up when you log in again here.`, ok: false });
    } catch (e) { showNote({ text: `Couldn't log out: ${e instanceof Error ? e.message : String(e)}`, ok: false }); }
    setLeaving(false);
  };
  return { leaving, run };
}

/** The face of a saved account. */
export const SavedPic = ({ account: a }: { account: SavedAccount }) => <span className="account-pic">{a.avatar ? <CodeAvatar code={a.avatar} size={44} title="" /> : <ProfileIcon id={a.icon ?? 'ball'} size={32} title="" />}</span>;

/** One line with who is logged in, and the two things to do about it: at the top of the Profile and of Settings. */
export function AccountBar() {
  const acct = useAccount(), saved = useSavedAccounts(), { leaving, run } = useSignOut();
  if (!cloudEnabled || acct.status === 'loading') return null;
  const mine = readRegistry().slots[pageSlot], others = saved.filter(s => !s.current).length, how = howTheySignIn(mine);
  const account = <button type="button" onClick={() => openAccounts()}><PixelIcon name="team" size={15} /> Account</button>;
  if (acct.status !== 'signedIn') return <div className="account-bar" role="group" aria-label="Your account">
    <p>{acct.waiting ? <><b>{nameOf(mine)}</b><small>Logs in again when you're back online</small></>
      : mine && !mine.gone ? <><b>Logged out</b><small>{nameOf(mine)}'s progress is still on this device</small></>
        : <><b>Playing as a guest</b><small>Your progress is on this device only</small></>}</p>
    <span>{!!saved.length && account}{!acct.waiting && <button type="button" className="primary" onClick={() => openSignIn({ login: true })}>Log in</button>}{!acct.waiting && !saved.length && <button type="button" onClick={() => openSignIn({ create: true })}>Create account</button>}</span>
  </div>;
  return <div className="account-bar" role="group" aria-label="Your account">
    <p><b>{nameOf({ name: acct.profile?.username ?? mine?.name ?? null })}</b><small>{leaving ? 'Syncing before you log out…' : `Logged in${how ? ` with ${how}` : ''}${others ? ` · ${others} more saved here` : ''}`}</small></p>
    <span>{!acct.hasPassword && <button type="button" className="primary" disabled={leaving} onClick={() => openPassword()}><PixelIcon name="lock" size={15} /> Create password</button>}{account}<button type="button" disabled={leaving} onClick={() => void run()}><PixelIcon name="exit" size={15} /> {leaving ? 'Logging out…' : 'Log out'}</button></span>
  </div>;
}

function status(a: ReturnType<typeof savedAccounts>[number], acct: ReturnType<typeof useAccount>): string {
  if (a.account.gone) return 'Deleted account. Only the copy on this device is left';
  if (a.current) return acct.status === 'signedIn' ? 'Playing now' : acct.waiting ? 'Playing now, offline' : 'Playing now, logged out';
  if (!a.signedIn) { const how = howTheySignIn(a.account); return `Log in again to use it${how ? ` (you used ${how})` : ''}`; }
  return a.account.unsynced ? 'Ready. Has progress that still has to sync' : 'Ready, no log in needed';
}

/** What is lost when an account comes off this device. */
export function removeWarning(a: SavedAccount): { lost: string | null; unsynced: boolean } {
  const parts = [a.leagues ? some(a.leagues, 'GM league', 'GM leagues') : null, a.careers ? some(a.careers, 'unfinished career', 'unfinished careers') : null].filter(Boolean);
  return { lost: parts.length ? parts.join(' and ') : null, unsynced: !!a.unsynced || !!a.gone };
}

function RemovePanel({ row, onDone, onCancel }: { row: ReturnType<typeof savedAccounts>[number]; onDone: (problem: string | null) => void; onCancel: () => void }) {
  const [about, setAbout] = useState<SavedAccount | null>(row.current ? null : row.account);
  const [working, setWorking] = useState(false), [stuck, setStuck] = useState(false);
  const here = useAccount(), signedOut = row.current ? here.status !== 'signedIn' : !row.signedIn;
  const remove = async () => { setWorking(true); const p = await removeAccount(row.slot, stuck); if (p === UNSYNCED) { setStuck(true); setWorking(false); } else onDone(p); };
  // The one in use may have started a league since it was last counted.
  useEffect(() => { let live = true; if (row.current) void describeHere().then(d => { if (live) setAbout({ ...row.account, ...d, unsynced: row.account.unsynced }); }, () => { if (live) setAbout(row.account); }); return () => { live = false; }; }, [row]);
  if (!about) return <p className="hint-text">Checking what is on this device…</p>;
  const { lost, unsynced } = removeWarning(about), name = nameOf(about);
  return <div className="account-remove" role="group" aria-label={`Remove ${name}`}>
    <p><b>Take {name} off this device?</b> {about.gone ? 'The account is already deleted, so this copy of its progress is the last one.' : 'The account itself stays, with everything that has synced. You can add it again any time.'}</p>
    {lost && <p className="backup-msg err">{lost} {about.leagues === 1 && !about.careers || about.careers === 1 && !about.leagues ? 'is' : 'are'} only on this device and will be deleted. {row.current ? 'Use' : 'Switch to it and use'} Backup everything in Settings first to keep {about.leagues === 1 && !about.careers || about.careers === 1 && !about.leagues ? 'it' : 'them'}.</p>}
    {stuck ? <p className="backup-msg err" role="alert">{name}'s latest progress couldn't sync just now, so nothing was removed. Check your connection and try again, or remove it and lose what hasn't synced.</p>
      : signedOut && !about.gone ? <p className="backup-msg err">It's logged out: anything played here since then hasn't synced and will be lost. Log in first to keep it.</p> : unsynced && !about.gone && <p className="backup-msg err">Its latest progress hasn't synced yet and will be lost. {row.current ? 'Check your connection first.' : 'Switch to it first to let it sync.'}</p>}
    <div className="dialog-actions"><button type="button" onClick={onCancel} disabled={working}>Keep it</button>
      <button type="button" className="danger" disabled={working} onClick={() => void remove()}>{working ? 'Removing…' : stuck ? 'Remove and lose it' : 'Remove from this device'}</button></div>
  </div>;
}

/** The account window: the account in use with everything about it, then the others saved on this device. */
export function AccountsDialog() {
  const acct = useAccount(), rows = useSavedAccounts(), { leaving, run } = useSignOut();
  const [removing, setRemoving] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const add = async () => {
    setAdding(true); setMsg(null);
    const problem = await readyToAdd();
    setAdding(false);
    if (problem) setMsg(problem); else { setAuthError(null); openSignIn({ add: true }); }
  };
  const line = (row: (typeof rows)[number]) => {
    const a = row.account, name = a.name ? `@${a.name}` : 'Earlier account';
    return <li key={row.slot} className={row.current ? 'current' : ''}>
      <div className="account-row">
        {row.current ? <span className="account-pic"><MyFramedAvatar size={44} title="" /></span> : <SavedPic account={a} />}
        <span className="account-who"><b>{name}</b><small>{a.level ? `Level ${a.level} · ` : ''}{status(row, acct)}</small></span>
        <span className="account-acts">
          {!row.current && <button type="button" className="primary" onClick={() => { setMsg(null); void switchAccount(row.slot).then(p => { if (p) setMsg(p); }); }} aria-label={`Switch to ${name}`}>Switch</button>}
          {row.current && acct.status === 'signedIn' && <button type="button" disabled={leaving} onClick={() => void run()} aria-label={`Log out of ${name}`}>{leaving ? 'Logging out…' : 'Log out'}</button>}
          {row.current && acct.status === 'signedOut' && !acct.waiting && !a.gone && <button type="button" className="primary" onClick={() => openSignIn({ login: true })}>Log in</button>}
          <button type="button" className="account-x" aria-expanded={removing === row.slot} aria-label={`Remove ${name} from this device`} title="Remove from this device" onClick={() => setRemoving(removing === row.slot ? null : row.slot)}><PixelIcon name="cross" size={14} /></button>
        </span>
      </div>
      {removing === row.slot && <RemovePanel row={row} onCancel={() => setRemoving(null)} onDone={p => { setRemoving(null); setMsg(p); }} />}
      {row.current && <AccountDetails />}
    </li>;
  };
  const here = rows.filter(r => r.current), others = rows.filter(r => !r.current);
  return <AccountModal title="Your account" onClose={closeSignIn} className="accounts-dialog">
    <AccountNote inWindow />
    {msg && <p className="signin-msg err" role="alert">{msg}</p>}
    {here.length ? <ul className="account-list">{here.map(line)}</ul> : <>
      <p className="signin-lead"><b>You're playing as a guest.</b> Your progress is on this device only. An account keeps it safe, on every device.</p>
      <div className="dialog-actions account-guest"><button type="button" onClick={() => openSignIn({ login: true })}>Log in</button><button type="button" className="primary" onClick={() => openSignIn()}>Create account</button></div>
    </>}
    {!!rows.length && <>
      <h3 className="account-others">Other accounts on this device <small>{rows.length} of {MAX_ACCOUNTS} saved</small></h3>
      {!!others.length && <ul className="account-list">{others.map(line)}</ul>}
      <button type="button" className="account-add" disabled={adding || !roomForMore()} onClick={() => void add()}>{adding ? 'Syncing first…' : 'Add an account'}</button>
      <p className="hint-text">{roomForMore() ? 'Switch between them without logging in again. Each one has its own progress, leagues and careers.' : 'Remove one to add another.'}</p>
    </>}
  </AccountModal>;
}

/** Covers the game while an account is put away: nothing should be played into it any more. */
export function AccountBusy() {
  const what = useAccountBusy();
  return what ? <Modal label={what} dismissOnBackdrop={false} className="account-busy"><p role="status"><PixelIcon name="trade" size={20} /> {what}…</p><p className="hint-text">Saving and syncing first. This takes a few seconds.</p></Modal> : null;
}

export function AccountNote({ inWindow = false }: { /** Inside an open window, which would cover it. */ inWindow?: boolean }) {
  const note = useAccountNote();
  useEffect(() => { if (!note || inWindow) return; const t = window.setTimeout(() => showNote(null), toastDurationMs(note.text, note.ok ? 'info' : 'error')); return () => window.clearTimeout(t); }, [note, inWindow]);
  if (note && inWindow) return <p className={`signin-msg${note.ok ? '' : ' err'}`} role="status">{note.text}</p>;
  return note ? <div className={`account-note${note.ok ? '' : ' warn'}`} role="status"><p>{note.text}</p><button type="button" onClick={() => showNote(null)} aria-label="Dismiss"><PixelIcon name="cross" size={14} /></button></div> : null;
}
