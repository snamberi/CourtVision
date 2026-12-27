import { useEffect, useState, type ReactNode } from 'react';
import { cloudEnabled, useAccount } from '../../cloud/account';
import { openSignIn } from '../../cloud/signIn';
import { EVENT_BOARDS, eventReceiptId, type EventBoard } from '../../cloud/communityEvents';
import { loadLiveEvents, type LiveEvent } from '../../cloud/eventsClient';
import { weekEndsAt } from '../../retention/week';
import { loadRelics } from '../../relics/relics';
import { PixelIcon } from '../PixelIcon';
import { ProgressBar, RewardTiles } from './RewardTiles';
import './registerPerks.css';

/** One event the way players see it. The Dev panel shows the same card while the owner fills it in. */
export function EventCard({ event: e, players, note, children }: LiveEvent & { note: string; children?: ReactNode }) {
  const reached = players >= e.goal;
  return <section className={`save-nudge event-card${reached ? ' event-reached' : ''}`} aria-label={`Community event: ${e.title}`}>
    <header><PixelIcon name="team" size={24} />
      <span><span className="pixel-eyebrow">COMMUNITY EVENT</span><b>{e.title}</b>
      <span>{reached ? `Goal reached! Post a score in ${EVENT_BOARDS[e.board]} this week and the reward is yours too.` : `Post a score in ${EVENT_BOARDS[e.board]} this week. When ${e.goal.toLocaleString()} players have, everyone who did gets the reward.`}</span>
      <ProgressBar value={players} max={e.goal} label={`${players} of ${e.goal} players`} />
      <small>{players.toLocaleString()} of {e.goal.toLocaleString()} players · {note}</small></span></header>
    <RewardTiles reward={e} size="small" />
    {children}
  </section>;
}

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
  return <>{events.map(({ event: e, players }) => <EventCard key={e.id} event={e} players={players}
    note={Object.hasOwn(paid, eventReceiptId(e)) ? 'You have this reward' : `${days} day${days === 1 ? '' : 's'} left${a.status === 'signedOut' ? ' · for players with an account' : ''}`}>
    {a.status === 'signedOut' ? <button className="primary" onClick={openSignIn}>Create an account to join</button> : <button className="primary" onClick={() => onPlay(e.board)}>Play</button>}
  </EventCard>)}</>;
}
