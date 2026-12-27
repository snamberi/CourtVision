import { useEffect, useState, type ReactNode } from 'react';
import { deleteAccount, updateProfile, useAccount } from '../../cloud/account';
import { showNote } from '../../cloud/accountSwitch';
import { fetchNameChange } from '../../cloud/nameChange';
import { openPassword } from '../../cloud/signIn';
import { syncNow } from '../../cloud/sync';
import { nameChangeLine, nextNameChange, type NameChangeStatus } from '../../profile/nameRule';
import { usernameProblem } from '../../lib/names';

/* The account in use, one line for each thing about it, with its button next to it. The same list is in the account window
   (Settings, the Profile, More) and on Community's Account tab. */

const LABELS: Record<string, string> = { google: 'Google', discord: 'Discord' };
/** Every way this account can be logged in to: a link by email always works. */
export function waysToLogIn(ways: string[] | undefined, hasPassword?: boolean): string {
  const all = [...(ways ?? []).flatMap(w => LABELS[w] ?? []), 'a link by email', ...(hasPassword ? ['your password'] : [])];
  const text = all.length > 1 ? `${all.slice(0, -1).join(', ')} or ${all.at(-1)}` : all[0];
  return text[0].toUpperCase() + text.slice(1);
}

function Row({ label, children, act }: { label: string; children: ReactNode; act?: ReactNode }) {
  return <li><span><small>{label}</small><b>{children}</b></span>{act}</li>;
}

function NameForm({ name, onDone }: { name: string | null; onDone: () => void }) {
  const [next, setNext] = useState(''), [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);
  const [rule, setRule] = useState<NameChangeStatus | null>(null);
  useEffect(() => { let live = true; void fetchNameChange().then(s => { if (live) setRule(s); }, () => {}); return () => { live = false; }; }, []);
  const locked = !rule?.firstFree && !!nextNameChange(rule?.changedAt ?? null);
  const save = async () => {
    if (busy) return;
    const p = usernameProblem(next);
    if (p) { setMsg(p); return; }
    setBusy(true); setMsg(null);
    const problem = await updateProfile({ username: next.trim() }).catch(() => 'Your name could not be saved. Check your connection and try again.');
    setBusy(false);
    if (problem) { setMsg(problem); return; }
    showNote({ text: `You're @${next.trim()} now. Use the new name when you log in.`, ok: true }); onDone();
  };
  return <form className="account-form" onSubmit={e => { e.preventDefault(); void save(); }}>
    <div><input className="year-input" aria-label="New GM name" value={next} maxLength={18} placeholder={name ?? ''} autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={busy || locked} onChange={e => { setNext(e.target.value); setMsg(null); }} />
      <button type="submit" className="primary" disabled={busy || locked || !next.trim()}>{busy ? 'Saving…' : 'Save name'}</button></div>
    <small>{nameChangeLine(rule)}</small>
    {msg && <p className="signin-msg err" role="alert">{msg}</p>}
  </form>;
}

function DeleteForm({ onCancel }: { onCancel: () => void }) {
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);
  const run = async () => {
    setBusy(true); setMsg(null);
    const problem = await deleteAccount().catch(e => (e instanceof Error ? e.message : String(e)));
    if (problem) { setMsg(problem); setBusy(false); } else showNote({ text: 'Your account is deleted. The progress on this device stays.', ok: true });
  };
  return <div className="account-form">
    <p>This deletes your account, profile, cloud progress and every leaderboard entry, for good. Progress on this device stays.</p>
    {msg && <p className="signin-msg err" role="alert">{msg}</p>}
    <div><button type="button" disabled={busy} onClick={onCancel}>Keep my account</button><button type="button" className="danger" disabled={busy} onClick={() => void run()}>{busy ? 'Deleting…' : 'Delete my account and online data'}</button></div>
  </div>;
}

export function AccountDetails() {
  const acct = useAccount(), [open, setOpen] = useState<'name' | 'delete' | null>(null);
  if (acct.status !== 'signedIn') return null;
  const name = acct.profile?.username ?? null, { sync } = acct;
  const toggle = (what: 'name' | 'delete') => setOpen(open === what ? null : what);
  return <ul className="account-details" aria-label="Your account">
    <Row label="GM name" act={<button type="button" aria-expanded={open === 'name'} aria-label="Change GM name" onClick={() => toggle('name')}>Change</button>}>{name ? `@${name}` : 'Not picked yet'}</Row>
    {open === 'name' && <li><NameForm name={name} onDone={() => setOpen(null)} /></li>}
    {acct.email && <Row label="Email">{acct.email}</Row>}
    <Row label="Password" act={<button type="button" className={acct.hasPassword ? '' : 'primary'} aria-label={acct.hasPassword ? 'Change password' : 'Create password'} onClick={() => openPassword()}>{acct.hasPassword ? 'Change' : 'Create'}</button>}>{acct.hasPassword ? 'Saved' : 'None yet'}</Row>
    <Row label="You can log in with">{waysToLogIn(acct.ways, acct.hasPassword)}</Row>
    <Row label="Cloud save" act={<button type="button" disabled={sync.state === 'syncing'} onClick={() => void syncNow()}>{sync.state === 'syncing' ? 'Syncing…' : 'Sync now'}</button>}>{sync.state === 'error' ? `Didn't sync: ${sync.message}` : sync.at ? `Synced at ${new Date(sync.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Not synced yet this visit'}</Row>
    <Row label="Delete account" act={<button type="button" aria-expanded={open === 'delete'} aria-label="Delete account" onClick={() => toggle('delete')}>Delete…</button>}>Removes it everywhere</Row>
    {open === 'delete' && <li><DeleteForm onCancel={() => setOpen(null)} /></li>}
  </ul>;
}
