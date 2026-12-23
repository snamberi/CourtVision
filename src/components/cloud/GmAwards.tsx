import { useEffect, useState } from 'react';
import { useAccount } from '../../cloud/account';
import { GM_AWARD_ICON, GM_AWARD_KINDS, GM_AWARD_NAME, gmAwardFeat, gmAwardKey, gmAwardPeriod, gmAwardsOf, isTeamAward, loadGmAwards, markGmAwardsSeen, nextGmAwardTimes, recentGmAwards, readSeenGmAwards, unseenGmAwards, loadAwardRace, raceGap, type AwardRace, type GmAward, type GmAwardKind } from '../../cloud/gmAwards';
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
    {shelf.map(s => <li key={s.kind} className={`gm-award-badge gm-award-${s.kind}`} title={s.kind === 'legacy' ? gmAwardFeat(s.latest) : s.periods.map(p => gmAwardPeriod(s.kind, p)).join(', ')}>
      <PixelIcon name={GM_AWARD_ICON[s.kind]} size={18} />
      <span><b>{GM_AWARD_NAME[s.kind]}</b><small>{gmAwardPeriod(s.kind, s.latest.period)}</small></span>
      {s.count > 1 && <em aria-label={`won ${s.count} times`}>×{s.count}</em>}
    </li>)}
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
    <div className="dialog-actions"><button className="primary" data-dialog-focus onClick={close}>Nice</button></div>
  </Modal>;
}

const awardTime = (at: number) => new Date(at).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
function daysUntil(at: number, now: number) {
  const hours = Math.max(1, Math.ceil((at - now) / 3_600_000));
  return hours >= 48 ? `in ${Math.round(hours / 24)} days` : hours >= 24 ? 'in 1 day' : `in ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
}
/** Award names for one award time: the three All-GM Teams read as one. */
const kindsLabel = (kinds: GmAwardKind[]) => kinds.filter(kind => kind !== 'all-gm-2' && kind !== 'all-gm-3')
  .map(kind => kind === 'all-gm-1' ? 'the All-GM Teams' : GM_AWARD_NAME[kind]).join(', ');

/** Where you stand in this week's GM of the Week race, and what the leader has gained that you haven't. */
function AwardRacePanel() {
  const [race, setRace] = useState<AwardRace | null | undefined>(undefined);
  useEffect(() => { let live = true; void loadAwardRace().then(r => { if (live) setRace(r); }); return () => { live = false; }; }, []);
  if (race === undefined) return <p role="status">Loading this week's race…</p>;
  if (!race || !race.top.length) return <p className="hint-text">This week's race shows once the awards update is live and GMs have gained XP or trophies.</p>;
  const leader = race.top[0], me = race.me;
  const gap = me && me.place > 1 ? raceGap(me, leader) : null;
  return <div className="gm-award-race">
    <ol>{race.top.map(r => <li key={r.place}><b>@{r.username}</b> · score {r.score}</li>)}</ol>
    {me ? <p><strong>You're #{me.place} of {race.players}</strong> with a score of {me.score}.{me.place === 1 ? ' You lead the race.' : gap && ` To catch @${leader.username}, gain about ${gap.xp.toLocaleString()} more XP${gap.trophies ? ` and ${gap.trophies.toLocaleString()} trophies` : ''}${gap.ranked ? ` and ${gap.ranked} Ranked points` : ''} before Monday.`}</p>
      : <p className="hint-text">Gain XP or trophies this week to join the race.</p>}
  </div>;
}

/** When the next GM awards are given, and who won the recent ones. */
export function GmAwardsBoard() {
  const awards = useGmAwards();
  const [now] = useState(() => Date.now());
  const [all, setAll] = useState(false);
  const [kind, setKind] = useState<GmAward['kind'] | ''>('');
  const recent = recentGmAwards(awards ?? [], all ? Infinity : 4).filter(g => !all || !kind || g.kind === kind);
  const open = (a: GmAward) => { window.location.hash = `#/u/${encodeURIComponent(a.username)}`; };
  return <details className="gm-awards-board">
    <summary><PixelIcon name="trophy" size={16} /> GM awards · next and recent winners</summary>
    <h3>Your GM of the Week race</h3>
    <AwardRacePanel />
    <h3>Next awards</h3>
    <ul className="gm-awards-next">{nextGmAwardTimes(new Date(now)).map(next => <li key={next.at}>
      <strong>{kindsLabel(next.kinds)}</strong> <span>{awardTime(next.at)} · {daysUntil(next.at, now)}</span>
    </li>)}</ul>
    <h3>{all ? 'Past winners' : 'Recent winners'}</h3>
    {!!awards?.length && <div className="gm-awards-history-controls">
      <button type="button" aria-pressed={all} onClick={() => setAll(v => !v)}>{all ? 'Show recent only' : 'Show every past winner'}</button>
      {all && <label>Award <select value={kind} onChange={e => setKind(e.target.value as GmAward['kind'] | '')}>
        <option value="">All awards</option>
        {GM_AWARD_KINDS.map(k => <option key={k} value={k}>{GM_AWARD_NAME[k]}</option>)}
      </select></label>}
    </div>}
    {awards == null ? <p role="status">Loading winners…</p> : !recent.length ? <p>No GM awards have been given yet.</p>
      : <ul className="gm-award-winners">{recent.map(g => <li key={gmAwardKey(g)} className={`gm-award-${g.kind}${isTeamAward(g.kind) ? ' gm-award-team' : ''}`}>
        <small>{GM_AWARD_NAME[g.kind].toUpperCase()} · {gmAwardPeriod(g.kind, g.period)}</small>
        <ol>{g.winners.map(a => <li key={a.place}>
          <button type="button" className="gm-award-winner" onClick={() => open(a)} aria-label={`View @${a.username}'s profile`}>
            <NameTag name={`@${a.username}`} icon={a.icon} color={a.color} title={a.title} accountId={a.userId} />
          </button>
          <span>{gmAwardFeat(a)}</span>
        </li>)}</ol>
      </li>)}</ul>}
  </details>;
}
