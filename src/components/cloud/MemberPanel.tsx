import { useAccount } from '../../cloud/account';
import { addMonths, anniversaries } from '../../profile/memberPerks';
import { PixelIcon } from '../PixelIcon';
import { ProgressBar, RewardTiles } from './RewardTiles';
import './registerPerks.css';

const day = (d: string | Date) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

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

/** On your profile once signed in: how long you've been registered, and the next anniversary. */
export function MemberPanel() {
  const a = useAccount();
  if (a.status !== 'signedIn' || !a.since) return null;
  return <section className="member-panel" aria-label="Your account">
    <h3 className="hunt-subhead">Your account</h3>
    <p>Registered since {day(a.since)}. Your progress saves to your account by itself.</p>
    <AnniversaryTrack since={a.since} />
  </section>;
}
