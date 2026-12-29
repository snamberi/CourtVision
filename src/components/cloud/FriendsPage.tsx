import { MenuHeading } from '../menu/MenuScreen';
import { SectionLinks } from '../menu/SectionLinks';
import '../extrasRooms.css';
import { PageJumps } from '../PageJumps';
import { useCallback, useEffect, useState } from 'react';
import { cloudEnabled, useAccount } from '../../cloud/account';
import { friendActivity, type ActivityItem } from '../../cloud/boards';
import { loadRivalAlerts, dismissRival, RIVAL_BOARD_LABEL, RIVAL_PLAY, type RivalAlert } from '../../cloud/rivals';
import { openSignIn } from '../../cloud/signIn';
import { BoardTable } from './BoardTable';
import { NameTag } from '../ProfileIcon';
import { PixelIcon } from '../PixelIcon';
import '../hunt/hunt.css';
import { readWeeklyRival, setWeeklyRival, loadHeadToHead, loadFollowing, H2H_LABEL, type WeeklyRival } from '../../cloud/rivals';
import '../locker/locker.css';
import { OwnerGift } from './OwnerGift';
import { FriendsTab } from './friends/FriendList';
import { FindGm, InviteFriend, InviteWaiting, Suggestions } from './friends/FindGms';
import { ACTIVITY_SEEN_KEY } from '../../cloud/friends';
import './friends/friends.css';

/*
 * Friends (the menu phone's Friends app, #/friends and the older #/friend-list): one page for everyone you know here.
 *   Friends     gifts waiting, new followers, and your GMs: friends (you follow each other), Following and Followers
 *   This week   your weekly rival, who passed you, how you stack up and what they've been doing
 *   Find GMs    search, GMs to follow, your invite link
 *   Play        the ways to play together
 */

type Tab = 'friends' | 'week' | 'find' | 'play';
/** The tab to come back to after looking at someone's profile (a visit from the menu starts on Friends). */
let returnTo: Tab | null = null;

export function FriendsPage({ onExit, onUser, onCommunity, onClubs, onOnline }: { onExit: () => void; onUser: (username: string) => void; onCommunity: () => void; onClubs?: () => void; onOnline?: () => void }) {
  const acct = useAccount();
  const signedIn = acct.status === 'signedIn';
  const [tab, setTab] = useState<Tab>(() => returnTo ?? 'friends');
  useEffect(() => { returnTo = null; }, []);
  const openUser = useCallback((username: string) => { returnTo = tab; onUser(username); }, [tab, onUser]);
  const play = <PlayTogether onCommunity={onCommunity} onClubs={onClubs} onOnline={onOnline} />;
  return <div className="hunt extras-room locker friends-page">
    <MenuHeading art="street" line="Your people, and what they are up to." title="Friends" onBack={onExit} />
    {signedIn && cloudEnabled && <SectionLinks label="Friends sections" current={tab} onSelect={setTab}
      options={[{ id: 'friends', label: 'Friends' }, { id: 'week', label: 'This week' }, { id: 'find', label: 'Find GMs' }, { id: 'play', label: 'Play together' }]} />}
    <PageJumps />
    {!cloudEnabled ? <p className="empty-state">Accounts and friends are not switched on for this site yet.</p> : <>
      <InviteWaiting key={acct.userId ?? 'signed-out'} onDone={() => setTab('friends')} />
      {!signedIn ? <div className="friends-grid">
        <section className="locker-bay friends-signin">
          <h2><PixelIcon name="team" size={18} /> Play with your friends</h2>
          <p>Log in to follow GMs and be followed back. Friends send each other free gifts every day, race on the weekly boards and play 1v1s.</p>
          <button className="primary" disabled={acct.status === 'loading'} onClick={openSignIn}>{acct.status === 'loading' ? 'Logging in…' : 'Log in'}</button>
        </section>
        <FindGm onUser={openUser} />
        {play}
      </div>
        : tab === 'friends' ? <div className="friends-stack" key={acct.userId}><OwnerGift /><FriendsTab onUser={openUser} onFind={() => setTab('find')} onInvite={() => setTab('find')} /></div>
        : tab === 'week' ? <div className="friends-grid" key={acct.userId}>
          <WeeklyRivalCard onUser={openUser} />
          <RivalList />
          <section className="locker-bay friends-list">
            <h2><PixelIcon name="team" size={18} /> You and the GMs you follow</h2>
            <BoardTable spec={{ kind: 'friends' }} scoreLabel="Court Score" onUser={openUser} empty="You don't follow anyone yet. Find GMs to follow on the Find GMs tab." />
          </section>
          <ActivityFeed onUser={openUser} />
        </div>
        : tab === 'find' ? <div className="friends-grid" key={acct.userId}><FindGm onUser={openUser} /><InviteFriend /><Suggestions onUser={openUser} /></div>
        : <div className="friends-grid">{play}</div>}
    </>}
  </div>;
}

function PlayTogether({ onCommunity, onClubs, onOnline }: { onCommunity: () => void; onClubs?: () => void; onOnline?: () => void }) {
  return <>
    {onOnline && <section className="locker-bay friends-online">
      <h2><PixelIcon name="court" size={18} /> Online leagues</h2>
      <p>Run a GM league with 2-8 friends: everyone runs a team, the league moves when everyone is ready, and trades between friends need both of you to agree.</p>
      <button className="primary" onClick={onOnline}>Open online leagues</button>
    </section>}
    {onClubs && <section className="locker-bay friends-clubs">
      <h2><PixelIcon name="crown" size={18} /> Clans</h2>
      <p>Join a clan or found one with your friends (up to 20 GMs): a name, a tag and a flag you design, clan points from every weekly board, and one-week clashes against other clans.</p>
      <button className="primary" onClick={onClubs}>Open Clans</button>
    </section>}
    <section className="locker-bay friends-ways">
      <h2><PixelIcon name="trophy" size={18} /> Ways to play a friend</h2>
      <ul>
        <li><b>1v1 match</b><span>Tap a friend on your list and press <i>Play a 1v1</i>: your League Hunt squad against theirs.</span></li>
        <li><b>Same spins</b><span>Finish a League Hunt or 82-0 run and share the duel link: your friend gets the exact same spins.</span></li>
        <li><b>League code</b><span>Every GM league shows a code on its dashboard. Your friend starts the same league from the menu's <i>Have a league code?</i> box.</span></li>
        <li><b>Weekly boards</b><span>The Weekly Hunt, Rebuild and Career of the Week are the same for everyone.</span><button className="link-button" onClick={onCommunity}>Open the leaderboards</button></li>
      </ul>
    </section>
  </>;
}

/** Rivals Mode: pick one friend to take on all week, board by board. */
function WeeklyRivalCard({ onUser }: { onUser: (username: string) => void }) {
  const [rival, setRival] = useState(readWeeklyRival);
  const [friends, setFriends] = useState<WeeklyRival[] | null>(null);
  const [h2h, setH2h] = useState<Awaited<ReturnType<typeof loadHeadToHead>>>(null);
  useEffect(() => { let live = true; void loadFollowing().then(f => { if (live) setFriends(f); }, () => { if (live) setFriends([]); }); return () => { live = false; }; }, []);
  useEffect(() => { if (!rival) { setH2h(null); return; } let live = true; void loadHeadToHead(rival).then(x => { if (live) setH2h(x); }, () => {}); return () => { live = false; }; }, [rival]);
  const pick = (id: string) => { const f = friends?.find(x => x.userId === id) ?? null; setWeeklyRival(f); setRival(f); };
  return <section className="locker-bay friends-rival-week">
    <h2><PixelIcon name="flame" size={18} /> Weekly rival</h2>
    <p>Pick one friend and take them on all week: every weekly board is a round, and the most rounds wins the week.</p>
    <select className="year-input" value={rival?.userId ?? ''} onChange={e => pick(e.target.value)} aria-label="Your weekly rival">
      <option value="">{friends?.length === 0 ? 'Follow a GM first' : 'Choose a rival…'}</option>
      {(friends ?? []).map(f => <option key={f.userId} value={f.userId}>@{f.username}</option>)}
    </select>
    {rival && h2h && <>
      <p className="rival-score"><b>You {h2h.wins}</b> – <b>{h2h.losses} <button className="link-button" onClick={() => onUser(rival.username)}><NameTag name={`@${rival.username}`} accountId={rival.userId} icon={null} /></button></b> {h2h.wins > h2h.losses ? '· you lead the week' : h2h.wins < h2h.losses ? '· they lead the week' : '· all square'}</p>
      <table className="db-table rival-table"><thead><tr><th>Board</th><th>You</th><th>@{rival.username}</th></tr></thead>
        <tbody>{h2h.boards.map(b => <tr key={b.board} className={(b.mine ?? -1) > (b.theirs ?? -1) ? 'won' : (b.theirs ?? -1) > (b.mine ?? -1) ? 'lost' : ''}>
          <td>{H2H_LABEL[b.board]}</td><td>{b.mine?.toLocaleString() ?? '—'}</td><td>{b.theirs?.toLocaleString() ?? '—'}</td></tr>)}</tbody></table>
    </>}
  </section>;
}

/** Friends ahead of you this week (all of them, not just the three on the menu). */
function RivalList() {
  const a = useAccount();
  const [alerts, setAlerts] = useState<RivalAlert[] | null>(null);
  useEffect(() => {
    let live = true;
    void loadRivalAlerts().then(x => { if (live) setAlerts(x); }, () => { if (live) setAlerts([]); });
    return () => { live = false; };
  }, [a.sync.at]);
  return <section className="locker-bay friends-rivals">
    <h2><PixelIcon name="flame" size={18} /> Rivals this week</h2>
    {alerts == null ? <p className="hint-text">Checking the boards…</p>
      : !alerts.length ? <p className="hint-text">No friend is ahead of you on this week's boards. Keep it that way.</p>
      : <ul className="rival-list">{alerts.map(x => <li key={x.id}>
        <span><b>@{x.friend}</b> {x.mine == null ? 'is on' : 'passed you on'} the {RIVAL_BOARD_LABEL[x.board]}: <b>{x.theirs.toLocaleString()}</b>{x.mine == null ? '.' : ` vs your ${x.mine.toLocaleString()}.`}</span>
        <button className="primary" onClick={() => { dismissRival([x.id]); location.hash = RIVAL_PLAY[x.board]; }}>{x.mine == null ? 'Play it' : 'Win it back'}</button>
      </li>)}</ul>}
  </section>;
}

const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000)); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
/** The activity feed: what the GMs you follow have been doing lately. */
function ActivityFeed({ onUser }: { onUser: (username: string) => void }) {
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => { let live = true; void friendActivity(20, refresh ? String(refresh) : undefined).then(x => { if (live) { setItems(x); try { localStorage.setItem(ACTIVITY_SEEN_KEY, new Date().toISOString()); } catch { /* storage blocked */ } } }, () => { if (live) { setItems([]); setError('Could not load activity. Try again.'); } }); return () => { live = false; }; }, [refresh]);
  return <section className="locker-bay friends-activity">
    <h2><PixelIcon name="chart" size={18} /> Friend activity</h2>
    <button disabled={items == null} onClick={() => { setItems(null); setError(''); setRefresh(Date.now()); }}>Refresh activity</button>
    {error && <p role="alert">{error}</p>}
    {items == null ? <p className="hint-text">Loading…</p> : !items.length && !error ? <p className="hint-text">Nothing yet. Follow some GMs and their results show up here.</p>
      : <ul className="activity-feed">{items.map((a, i) => <li key={i}><button className="link-button" onClick={() => onUser(a.username)}><NameTag name={`@${a.username}`} accountUsername={a.username} icon={a.icon} color={a.color} /></button> <span>{a.text}</span><small>{ago(a.at)}</small></li>)}</ul>}
  </section>;
}
