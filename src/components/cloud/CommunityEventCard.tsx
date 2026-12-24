import { useEffect, useState } from 'react';
import { cloudEnabled, useAccount } from '../../cloud/account';
import { openSignIn } from '../../cloud/signIn';
import { EVENT_BOARDS, eventReceiptId, type EventBoard } from '../../cloud/communityEvents';
import { loadLiveEvents, type LiveEvent } from '../../cloud/eventsClient';
import { weekEndsAt } from '../../retention/week';
import { loadRelics } from '../../relics/relics';
import { rewardText } from '../../profile/memberPerks';
import { PixelIcon } from '../PixelIcon';
import './registerPerks.css';

/** This week's community events, on the main menu. Nothing shows when there are none. */
export function CommunityEvents({ onPlay }: { onPlay: (board: EventBoard) => void }) {
  const a = useAccount();
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const ready = cloudEnabled && (a.status === 'signedIn' || a.status === 'signedOut');
  useEffect(() => {
    if (!ready) return;
    let live = true;
    void loadLiveEvents().then(list => { if (live) setEvents(list); }, () => { /* the menu goes on without them */ });
    return () => { live = false; };
  }, [ready, a.sync.publishedAt]);
  if (!events.length) return null;
  const days = Math.max(1, Math.ceil((weekEndsAt() - Date.now()) / 86_400_000));
  const paid = loadRelics().deliveries ?? {};
  return <>{events.map(({ event: e, players }) => {
    const reached = players >= e.goal;
    return <section key={e.id} className="save-nudge event-card" aria-label={`Community event: ${e.title}`}>
      <PixelIcon name="team" size={20} />
      <span><b>{e.title}</b>
        <span>{reached ? 'Goal reached!' : `${players.toLocaleString()} of ${e.goal.toLocaleString()} players so far.`} Post a score in {EVENT_BOARDS[e.board]} this week to {reached ? 'get' : 'help and earn'} {rewardText(e)}.</span>
        <meter min={0} max={e.goal} value={Math.min(players, e.goal)} aria-label={`${players} of ${e.goal} players`} />
        <small>{Object.hasOwn(paid, eventReceiptId(e)) ? 'You have this reward.' : `${days} day${days === 1 ? '' : 's'} left${a.status === 'signedOut' ? ' · for registered players' : ''}`}</small></span>
      {a.status === 'signedOut' ? <button className="primary" onClick={openSignIn}>Register to join</button> : <button className="primary" onClick={() => onPlay(e.board)}>Play</button>}
    </section>;
  })}</>;
}
