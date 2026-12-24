import { useEffect, useState } from 'react';
import { useAccount } from '../../cloud/account';
import { listProgressBackups, type ProgressBackups } from '../../cloud/progressBackups';
import { restoreProgressBackup } from '../../cloud/sync';
import type { BackupSlot } from '../../cloud/backupPack';
import { addMonths, anniversaries } from '../../profile/memberPerks';
import { PixelIcon } from '../PixelIcon';
import { ProgressBar, RewardTiles } from './RewardTiles';
import { useConfirmation } from '../useConfirmation';
import './registerPerks.css';

const day = (d: string | Date) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
const when = (d: string) => new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Where your account is between its last anniversary and the next one, with what comes after. */
export function AnniversaryTrack({ since, now = new Date() }: { since: string; now?: Date }) {
  const created = new Date(since), firstYear = addMonths(created, 11);
  // The welcome pack, 1 month, 6 months and 1 year to begin with; later, the last two anniversaries and the next.
  const all = anniversaries(created, now > firstYear ? now : firstYear), next = all.find(x => x.at > now);
  if (!next) return null;
  const steps = [{ id: 'welcome', name: 'Welcome pack', at: created }, ...all].slice(-4);
  const last = [created, ...all.filter(x => x.at <= now).map(x => x.at)].at(-1)!;
  const days = Math.max(1, Math.ceil((next.at.getTime() - now.getTime()) / 86_400_000));
  const part = Math.min(1, Math.max(0, (now.getTime() - last.getTime()) / (next.at.getTime() - last.getTime())));
  return <div className="member-track">
    <ol aria-label="Account anniversaries">{steps.map(s => <li key={s.id} className={s.at <= now ? 'done' : s.id === next.id ? 'next' : undefined}>
      <PixelIcon name={s.at <= now ? 'check' : 'gift'} size={16} /><span><b>{s.name}</b><small>{s.at <= now ? 'Yours' : day(s.at)}</small></span></li>)}</ol>
    <div className="member-track-next"><span><b>Next: {next.name}</b><small>In {days.toLocaleString()} day{days === 1 ? '' : 's'}</small></span>
      <ProgressBar value={Math.round(part * 100)} max={100} label={`Percent of the way to ${next.name}`} />
      <RewardTiles reward={next.reward} size="small" /></div>
  </div>;
}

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
    {a.since && <><p>Registered since {day(a.since)}.</p><AnniversaryTrack since={a.since} /></>}
    {backups && <><p className="hint-text">Your progress saves to your account by itself. Two older copies are kept as well. Finished careers are always in your account, so they aren’t in these.</p>
      {backups.day || backups.week ? <ul className="member-backups">{row('day', backups.day, 'Latest backup, taken at most once a day')}{row('week', backups.week, 'Older backup')}</ul>
        : <p className="hint-text">Your first backup is taken the next time you play.</p>}</>}
    {message && <p role="status">{message}</p>}
    {confirmation}
  </section>;
}
