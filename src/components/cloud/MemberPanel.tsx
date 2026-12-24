import { useEffect, useState } from 'react';
import { useAccount } from '../../cloud/account';
import { listProgressBackups, type ProgressBackups } from '../../cloud/progressBackups';
import { restoreProgressBackup } from '../../cloud/sync';
import type { BackupSlot } from '../../cloud/backupPack';
import { nextAnniversary, rewardText } from '../../profile/memberPerks';
import { useConfirmation } from '../useConfirmation';
import './registerPerks.css';

const day = (d: string | Date) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
const when = (d: string) => new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** On your profile once signed in: how long you've been registered, the next anniversary, and your automatic backups. */
export function MemberPanel() {
  const a = useAccount();
  const userId = a.status === 'signedIn' ? a.userId : null;
  const [backups, setBackups] = useState<ProgressBackups | null>(null);
  const [busy, setBusy] = useState<BackupSlot | null>(null);
  const [message, setMessage] = useState('');
  const { ask, confirmation } = useConfirmation();
  useEffect(() => {
    if (!userId) return;
    let live = true;
    void listProgressBackups().then(b => { if (live) setBackups(b); }, () => { /* shown again next time */ });
    return () => { live = false; };
  }, [userId, a.sync.publishedAt]);
  if (!userId) return null;
  const next = a.since ? nextAnniversary(a.since) : null;
  const bringBack = async (slot: BackupSlot) => {
    setBusy(slot); setMessage('');
    try { await restoreProgressBackup(slot); setMessage('Done. Anything that was missing is back, and nothing newer was changed.'); }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Could not load that backup. Your progress is unchanged.'); }
    finally { setBusy(null); }
  };
  const row = (slot: BackupSlot, at: string | null, what: string) => at && <li key={slot}><span>{when(at)}<small className="hint-text">{what}</small></span>
    <button disabled={!!busy} onClick={() => ask({ title: 'Bring back this backup?', description: 'Records, cards, relics and unlocks missing from your progress come back. Anything newer stays as it is.', confirmLabel: 'Bring it back', onConfirm: () => void bringBack(slot) })}>{busy === slot ? 'Bringing it back…' : 'Bring back'}</button></li>;
  return <section className="member-panel" aria-label="Your account">
    <h3 className="hunt-subhead">Your account</h3>
    {a.since && <p>Registered since {day(a.since)}.{next ? ` Next reward: ${next.name}, on ${day(next.at)} (${rewardText(next.reward)}).` : ''}</p>}
    {backups && <><p className="hint-text">Your progress saves to your account by itself. Two older copies are kept as well. Finished careers are always in your account, so they aren’t in these.</p>
      {backups.day || backups.week ? <ul className="member-backups">{row('day', backups.day, 'Latest backup, taken at most once a day')}{row('week', backups.week, 'Older backup')}</ul>
        : <p className="hint-text">Your first backup is taken the next time you play.</p>}</>}
    {message && <p role="status">{message}</p>}
    {confirmation}
  </section>;
}
