import { useEffect, useState } from 'react';
import { useAccount } from '../../cloud/account';
import { GM_AWARD_ICON, GM_AWARD_NAME, gmAwardKey, gmAwardPeriod, gmAwardsOf, loadGmAwards, markGmAwardsSeen, readSeenGmAwards, unseenGmAwards, type GmAward } from '../../cloud/gmAwards';
import { Modal } from '../Modal';
import { NameTag } from '../ProfileIcon';
import { PixelIcon } from '../PixelIcon';
import './gmAwards.css';

function useGmAwards(): GmAward[] | null {
  const [awards, setAwards] = useState<GmAward[] | null>(null);
  useEffect(() => {
    let live = true;
    loadGmAwards().then(a => { if (live) setAwards(a); }, () => { if (live) setAwards([]); });
    return () => { live = false; };
  }, []);
  return awards;
}

/** Every GM award a player has won. Shown on their profile for good. */
export function GmAwardBadges({ userId }: { userId: string | null | undefined }) {
  const awards = useGmAwards();
  const shelf = gmAwardsOf(awards ?? [], userId);
  if (!shelf.length) return null;
  return <ul className="gm-award-badges" aria-label="GM awards">
    {shelf.map(s => <li key={s.kind} className={`gm-award-badge gm-award-${s.kind}`} title={s.periods.map(p => gmAwardPeriod(s.kind, p)).join(', ')}>
      <PixelIcon name={GM_AWARD_ICON[s.kind]} size={18} />
      <span><b>{GM_AWARD_NAME[s.kind]}</b><small>{gmAwardPeriod(s.kind, s.latest.period)}</small></span>
      {s.count > 1 && <em aria-label={`won ${s.count} times`}>×{s.count}</em>}
    </li>)}
  </ul>;
}

/** Announces new GM award winners once on each device, when the game opens or a new award is given. */
export function GmAwardsAnnouncement() {
  const { userId } = useAccount();
  const awards = useGmAwards();
  const [seen, setSeen] = useState(readSeenGmAwards);
  const [clear, setClear] = useState(false);
  const fresh = unseenGmAwards(awards ?? [], seen);
  const pending = fresh.map(gmAwardKey).join('|');

  useEffect(() => {
    if (!pending) return;
    // Waits for any other window (a name picker, a developer gift) to close first.
    const check = () => setClear(!document.hidden && !document.querySelector('dialog[open]:not(.gm-award-modal)'));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
    document.addEventListener('visibilitychange', check);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', check); };
  }, [pending]);

  if (!fresh.length || !clear) return null;
  const close = () => { markGmAwardsSeen(fresh); setSeen(readSeenGmAwards()); };
  const mine = fresh.find(a => a.userId === userId);
  const heading = mine ? `You are ${GM_AWARD_NAME[mine.kind]}!` : fresh.length === 1 ? `${GM_AWARD_NAME[fresh[0].kind]}` : 'The GM awards';
  return <Modal className="gm-award-modal" panelClassName="gm-award-panel" label={heading} onClose={close} dismissOnBackdrop={false}>
    <div className="gm-award-emblem"><PixelIcon name={GM_AWARD_ICON[(mine ?? fresh[0]).kind]} size={58} /></div>
    <p className="gm-award-source">GM awards</p>
    <h2>{heading}</h2>
    <ul className="gm-award-winners">
      {fresh.map(a => <li key={gmAwardKey(a)} className={`gm-award-${a.kind}`}>
        <small>{GM_AWARD_NAME[a.kind].toUpperCase()} · {gmAwardPeriod(a.kind, a.period)}</small>
        <NameTag name={`@${a.username}`} icon={a.icon} color={a.color} title={a.title} accountId={a.userId} />
        <span>+{a.xpGained.toLocaleString()} XP that {a.kind}</span>
        <button type="button" onClick={() => { close(); window.location.hash = `#/u/${encodeURIComponent(a.username)}`; }}>View profile</button>
      </li>)}
    </ul>
    <p className="gm-award-how">The GM who gains the most profile XP wins. GM of the Week is given every Monday, GM of the Month on the 1st and GM of the Year on 30 December. Winners keep the award on their profile.</p>
    <div className="dialog-actions"><button className="primary" data-dialog-focus onClick={close}>Nice</button></div>
  </Modal>;
}
