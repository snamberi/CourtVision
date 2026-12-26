import { useEffect, useState } from 'react';
import { useAccount } from '../../cloud/account';
import { GM_AWARD_ICON, GM_AWARD_NAME, gmAwardFeat, gmAwardKey, gmAwardPeriod, gmAwardsOf, isTeamAward, loadGmAwards, markGmAwardsSeen, readSeenGmAwards, unseenGmAwards, type GmAward } from '../../cloud/gmAwards';
import { loadAwardRaces, type Race } from '../../cloud/awardRaces';
import { Modal } from '../Modal';
import { NameTag } from '../ProfileIcon';
import { PixelIcon } from '../PixelIcon';
import './gmAwards.css';

export function useGmAwards(): GmAward[] | null {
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
    {shelf.map(s => <li key={s.kind} className={`gm-award-badge gm-award-${s.kind}`} title={s.kind === 'legacy' ? gmAwardFeat(s.latest) : s.periods.map(p => gmAwardPeriod(s.kind, p)).join(', ')}>
      <PixelIcon name={GM_AWARD_ICON[s.kind]} size={18} />
      <span><b>{GM_AWARD_NAME[s.kind]}</b><small>{gmAwardPeriod(s.kind, s.latest.period)}</small></span>
      {s.count > 1 && <em aria-label={`won ${s.count} times`}>×{s.count}</em>}
    </li>)}
    <li className="gm-award-all"><a href={`#/awards/gm/${encodeURIComponent(shelf[0].latest.username)}`}>Every award</a></li>
  </ul>;
}

/** Announces new award winners once on each device, when the game opens or a new award is given. */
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
  const open = (a: GmAward) => { close(); window.location.hash = `#/u/${encodeURIComponent(a.username)}`; };
  const mine = fresh.find(g => g.winners.some(a => a.userId === userId));
  const heading = mine ? `You made ${GM_AWARD_NAME[mine.kind]}!` : fresh.length === 1 ? GM_AWARD_NAME[fresh[0].kind] : 'The GM awards';
  return <Modal className="gm-award-modal" panelClassName="gm-award-panel" label={heading} onClose={close} dismissOnBackdrop={false}>
    <div className="gm-award-emblem"><PixelIcon name={GM_AWARD_ICON[(mine ?? fresh[0]).kind]} size={58} /></div>
    <p className="gm-award-source">GM awards</p>
    <h2>{heading}</h2>
    <ul className="gm-award-winners">
      {fresh.map(g => <li key={gmAwardKey(g)} className={`gm-award-${g.kind}${isTeamAward(g.kind) ? ' gm-award-team' : ''}`}>
        <small>{GM_AWARD_NAME[g.kind].toUpperCase()} · {gmAwardPeriod(g.kind, g.period)}</small>
        <ol>{g.winners.map(a => <li key={a.place}>
          <button type="button" className="gm-award-winner" onClick={() => open(a)} aria-label={`View @${a.username}'s profile`}>
            <NameTag name={`@${a.username}`} icon={a.icon} color={a.color} title={a.title} accountId={a.userId} />
          </button>
          <span>{gmAwardFeat(a)}</span>
        </li>)}</ol>
      </li>)}
    </ul>
    <p className="gm-award-how">GM awards go by award score: 45% XP gained, 45% trophies gained, 8% Ranked points and 2% weekly board wins, each against the period's best. GM of the Week is given every Monday, GM of the Month on the 1st, and GM of the Year with the All-GM First, Second and Third Teams on 30 December. Legacy Maker goes each month to the retired Career player with the highest Legacy. Winners keep their awards on their profile.</p>
    <div className="dialog-actions"><button className="primary" data-dialog-focus onClick={close}>Nice</button><button onClick={() => { close(); window.location.hash = '#/awards/history'; }}>Award History</button></div>
  </Modal>;
}

/** On your own profile: where you stand this week, and the way to the award pages. */
export function GmAwardsBoard() {
  const { userId, profile } = useAccount();
  const awards = useGmAwards();
  const [race, setRace] = useState<Race | null>(null);
  useEffect(() => { let live = true; loadAwardRaces().then(r => { if (live) setRace(r.races.week); }, () => {}); return () => { live = false; }; }, []);
  const mine = race?.rows.find(r => r.gm.id === userId), leader = race?.rows[0];
  const won = !!profile?.username && gmAwardsOf(awards ?? [], userId).length > 0;
  return <section className="gm-awards-board" aria-label="GM awards">
    <h3><PixelIcon name="trophy" size={16} /> GM awards</h3>
    {race && <p>{mine ? <><strong>You're #{mine.place} of {race.players}</strong> in this week's race, with a score of {mine.score.toFixed(1)}.{leader && mine.place > 1 ? ` @${leader.gm.username} leads by ${(leader.score - mine.score).toFixed(1)}.` : ' You lead it.'}</>
      : leader ? <>@{leader.gm.username} leads this week's race with a score of {leader.score.toFixed(1)}.</> : 'This week\'s race is wide open.'}</p>}
    <p className="gm-awards-links"><a href="#/awards">Award Races</a><a href="#/awards/history">Award History</a>{won && <a href={`#/awards/gm/${encodeURIComponent(profile!.username!)}`}>Your awards</a>}</p>
  </section>;
}
