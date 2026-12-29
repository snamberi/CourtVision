import { Tip } from '../../page/Tip';
import { useEffect, useState } from 'react';
import { useAccount } from '../../../cloud/account';
import { block, loadCards, loadPeople, markFollowersSeen, newFollowerCount, followersSeenAt, recentFollowers, squadOf, useFollows, type FriendCard, type Person } from '../../../cloud/friends';
import { claimGifts, loadGifts, loadVisitors, sendGift, sendGifts, type GiftStatus, type WaitingGift } from '../../../cloud/social';
import { lastSeenLabel } from '../../../cloud/lastSeen';
import { H2H_LABEL, loadHeadToHead, readWeeklyRival, setWeeklyRival } from '../../../cloud/rivals';
import { friendActivity, type ActivityItem } from '../../../cloud/boards';
import { CodeAvatar } from '../../AvatarFrame';
import { NameTag } from '../../ProfileIcon';
import { PixelIcon } from '../../PixelIcon';
import { FriendlyMatch } from '../FriendlyMatch';
import { FollowButton } from './FollowButton';
import { ManageGm } from './ManageGm';

type View = 'friends' | 'following' | 'followers';
const problem = (e: unknown) => (e instanceof Error ? e.message : String(e));
const seenText = (c: FriendCard) => { const seen = lastSeenLabel(c.lastSeen); return seen === 'Online now' ? 'online now' : seen ? `seen ${seen}` : ''; };
const online = (c: FriendCard) => lastSeenLabel(c.lastSeen) === 'Online now';

export function giftContents(gift: Pick<WaitingGift, 'coins' | 'lucky' | 'spins' | 'gems' | 'items' | 'cosmetics'>) {
  const amounts = [
    [gift.coins, 'coin'], [gift.spins, 'spin'], [gift.lucky, 'Lucky Spin'], [gift.gems, 'gem'],
    [gift.items?.length, 'relic'], [gift.cosmetics?.length, 'cosmetic'],
  ] as const;
  return amounts.flatMap(([count, label]) => count ? [`${count.toLocaleString()} ${label}${count === 1 ? '' : 's'}`] : []).join(' · ');
}

/** The Friends tab: gifts waiting, new followers, and everyone on your lists with their gift and their own panel. */
export function FriendsTab({ onUser, onFind, onInvite }: { onUser: (username: string) => void; onFind: () => void; onInvite: () => void }) {
  const { userId } = useAccount();
  const follows = useFollows(true);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  const [gifts, setGifts] = useState<GiftStatus | null>(null);
  const [visitors, setVisitors] = useState<{ today: number; week: number } | null>(null);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [picked, setPicked] = useState<View | null>(null);
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (!follows.loaded) return;
    let live = true;
    loadPeople(follows).then(p => { if (live) { setPeople(p); setFailed(false); } }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [follows, again]);
  useEffect(() => {
    let live = true;
    loadGifts().then(g => { if (live) setGifts(g); }, e => { if (live) setNote({ text: problem(e), ok: false }); });
    loadVisitors().then(v => { if (live) setVisitors(v); }, () => {});
    return () => { live = false; };
  }, [userId]);

  const sentTo = new Set(gifts?.sentTo);
  const count = { friends: people?.filter(p => p.relation === 'friends').length ?? 0, following: people?.filter(p => p.relation === 'friends' || p.relation === 'following').length ?? 0, followers: people?.filter(p => p.relation === 'friends' || p.relation === 'follower').length ?? 0 };
  const view: View = picked ?? (count.friends ? 'friends' : count.following ? 'following' : count.followers ? 'followers' : 'friends');
  const inView = (people ?? []).filter(p => p.relation === 'friends' || (view === 'following' && p.relation === 'following') || (view === 'followers' && p.relation === 'follower'));
  const shown = inView.filter(p => p.username.toLowerCase().includes(filter.trim().toLowerCase()));
  // Friends first, then the others you follow; the most recently seen first in each.
  const canGift = (people ?? []).filter(p => (p.relation === 'friends' || p.relation === 'following') && !sentTo.has(p.id)).sort((a, b) => Number(b.relation === 'friends') - Number(a.relation === 'friends')).slice(0, gifts?.left ?? 0);

  const gift = async (to: { id: string; username: string }) => {
    setBusy(to.id); setNote(null);
    try {
      const out = await sendGift(to.id);
      setGifts(g => g && { ...g, sentTo: [...g.sentTo, to.id], left: out.left });
      setNote({ text: `Sent! @${to.username} gets 150 coins and a Lucky Spin. It cost you nothing.`, ok: true });
    } catch (e) { setNote({ text: problem(e), ok: false }); }
    setBusy(null);
  };
  const giftAll = async () => {
    setBusy('all'); setNote(null);
    try {
      const out = await sendGifts(canGift.map(p => p.id));
      setGifts(g => g && { ...g, sentTo: [...g.sentTo, ...out.sent], left: out.left });
      setNote({ text: `Sent ${out.sent.length} gift${out.sent.length === 1 ? '' : 's'}: 150 coins and a Lucky Spin each. It cost you nothing.`, ok: true });
    } catch (e) { setNote({ text: problem(e), ok: false }); }
    setBusy(null);
  };
  const collect = async () => {
    setBusy('claim'); setNote(null);
    try {
      const got = await claimGifts();
      setGifts(g => g && { ...g, waiting: [] });
      setNote({ text: got.from.length ? `Collected ${giftContents(got)}. Your rewards are in the Relic Vault.` : 'Nothing to collect right now.', ok: true });
    } catch (e) { setNote({ text: problem(e), ok: false }); }
    setBusy(null);
  };
  const giftButton = (p: { id: string; username: string }, back = false) => {
    const sent = sentTo.has(p.id);
    return <button type="button" className={sent ? '' : 'primary'} onClick={() => void gift(p)} disabled={sent || !!busy || !gifts || gifts.left <= 0} title={sent ? 'Already sent today' : 'Free: 150 coins and a Lucky Spin for them'}>
      <PixelIcon name={sent ? 'check' : 'gift'} size={14} /> {sent ? <span>Sent <span className="wide-word">today</span></span> : busy === p.id ? 'Sending…' : back ? 'Send one back' : <span><span className="wide-word">Send</span> gift</span>}</button>;
  };
  const waiting = gifts?.waiting ?? [];

  return <>
    {waiting.length > 0 && <section className="locker-bay gift-inbox" aria-label="Gifts for you">
      <h2><PixelIcon name="gift" size={18} /> {waiting.length} gift{waiting.length === 1 ? '' : 's'} for you</h2>
      <ul className="gift-list">{waiting.map(g => <li key={g.id}>
        <span><strong>{g.giveaway ? 'CourtVision giveaway' : <NameTag name={`@${g.from}`} accountId={g.fromId} accountUsername={g.from} icon={null} />}</strong>
          <small>{g.message ? `${g.message} · ` : ''}{giftContents(g)}</small></span>
        {g.fromId && (follows.following.has(g.fromId) ? !sentTo.has(g.fromId) && giftButton({ id: g.fromId, username: g.from }, true) : !g.giveaway && <FollowButton id={g.fromId} username={g.from} />)}
      </li>)}</ul>
      <button type="button" className="primary" onClick={() => void collect()} disabled={!!busy}>{busy === 'claim' ? 'Collecting…' : 'Collect all'}</button>
    </section>}
    <NewFollowers onUser={onUser} />

    <section className="locker-bay">
      <div className="friend-list-head">
        <h2>Your GMs</h2>
        {gifts && <span className="hint-text">Gifts left today: <b>{gifts.left}/{gifts.perDay}</b></span>}
        {visitors && visitors.week > 0 && <span className="hint-text">{visitors.today} GM{visitors.today === 1 ? '' : 's'} visited your profile today · {visitors.week} this week</span>}
      </div>
      <div className="friend-views" role="group" aria-label="Which GMs to show">
        {(['friends', 'following', 'followers'] as const).map(v => <button key={v} type="button" aria-pressed={view === v} onClick={() => { setPicked(v); setOpen(null); }}>{v[0].toUpperCase()}{v.slice(1)} <b>{people ? count[v] : '…'}</b></button>)}
        {canGift.length > 1 && <button type="button" className="friend-gift-all" disabled={!!busy} onClick={() => void giftAll()}><PixelIcon name="gift" size={14} /> {busy === 'all' ? 'Sending…' : `Gift ${canGift.length} GMs`}</button>}
      </div>
      {note && <p className={`backup-msg ${note.ok ? 'ok' : 'err'}`} role="status">{note.text}</p>}
      {inView.length > 6 && <label className="friend-find">Find in this list <input className="year-input" value={filter} onChange={e => setFilter(e.target.value)} /></label>}
      {failed ? <p className="empty-state">Couldn't load your friends. <button type="button" className="link-button" onClick={() => setAgain(n => n + 1)}>Try again</button></p>
        : !people ? <p className="hint-text" role="status">Loading your friends…</p>
        : !inView.length ? <div className="friend-empty">
          <p>{view === 'friends' ? 'You\'re friends when you both follow each other. Follow a GM and they get a notice to follow you back, or send a friend your invite link.'
            : view === 'following' ? 'You don\'t follow anyone yet. Follow GMs to see their results, send them gifts and pick a weekly rival.' : 'Nobody follows you yet. Your invite link is the quickest way to change that.'}</p>
          <button type="button" className="primary" onClick={onFind}>Find GMs</button><button type="button" onClick={onInvite}>Invite a friend</button>
        </div>
        : !shown.length ? <p>No GM by that name on this list.</p>
        : <ul className="friend-list">{shown.map(p => <li key={p.id} className={`friend-row ${open === p.id ? 'is-open' : ''}`}>
          <button type="button" className="friend-main" aria-expanded={open === p.id} onClick={() => setOpen(o => (o === p.id ? null : p.id))}>
            <span className={`friend-avatar ${online(p) ? 'is-online' : ''}`}><CodeAvatar code={p.avatar} size={40} /></span>
            <span className="friend-name"><NameTag name={p.username} accountId={p.id} icon={p.icon} color={p.color} title={p.title} />
              <small>Level {p.level}{seenText(p) && ` · ${seenText(p)}`}{view !== 'friends' && p.relation === 'friends' ? ' · friends' : ''}</small></span>
            <PixelIcon name={open === p.id ? 'up' : 'down'} size={12} />
          </button>
          {p.relation === 'follower' ? <FollowButton id={p.id} username={p.username} /> : giftButton(p)}
          {open === p.id && <FriendPanel person={p} onUser={onUser} />}
        </li>)}</ul>}
      <Tip>Tap a GM for this week's head to head, a 1v1 and more. A gift is free for you: they get 150 coins and a Lucky Spin. Up to 10 GMs a day, once each; new gifts at midnight UTC.</Tip>
      {follows.blocked != null && follows.blocked.size > 0 && <BlockedGms ids={[...follows.blocked]} />}
    </section>
  </>;
}

/** GMs who followed you since you last looked, with Follow back. Looking marks them seen; they stay until you leave. */
function NewFollowers({ onUser }: { onUser: (username: string) => void }) {
  const follows = useFollows();
  const [since] = useState(() => (follows.me ? followersSeenAt(follows.me) : 0));
  const [cards, setCards] = useState<FriendCard[]>([]);
  const fresh = recentFollowers(follows).filter(f => Date.parse(f.at) > since);
  const ids = fresh.slice(0, 20).map(f => f.id).join(',');
  useEffect(() => {
    if (!ids) return;
    let live = true;
    void loadCards(ids.split(',')).then(c => { if (live) setCards(c); }, () => {});
    return () => { live = false; };
  }, [ids]);
  useEffect(() => { if (follows.me && follows.loaded && newFollowerCount(follows)) markFollowersSeen(follows.me); }, [follows]);
  if (!cards.length || !fresh.length) return null;
  return <section className="locker-bay new-followers" aria-label="New followers">
    <h2><PixelIcon name="heart" size={18} /> {fresh.length} new follower{fresh.length === 1 ? '' : 's'}</h2>
    <ul className="gm-cards">{cards.filter(c => follows.followers.has(c.id)).map(c => <GmCard key={c.id} gm={c} note={`Level ${c.level}`} onUser={onUser} />)}</ul>
    {fresh.length > cards.length && <p className="hint-text">The rest are on your Followers list below.</p>}
  </section>;
}

/** A GM in a grid: who they are, why they're here, and Follow. */
export function GmCard({ gm, note, onUser }: { gm: FriendCard; note: string; onUser: (username: string) => void }) {
  return <li className="gm-card">
    <span className={`friend-avatar ${online(gm) ? 'is-online' : ''}`}><CodeAvatar code={gm.avatar} size={40} /></span>
    <button type="button" className="link-button friend-name" onClick={() => onUser(gm.username)}><NameTag name={gm.username} accountId={gm.id} icon={gm.icon} color={gm.color} title={gm.title} /><small>{note}</small></button>
    <FollowButton id={gm.id} username={gm.username} />
  </li>;
}

/** One friend, opened: this week against you, their latest results, a 1v1, and how to part ways. */
function FriendPanel({ person, onUser }: { person: Person; onUser: (username: string) => void }) {
  const [rival, setRival] = useState(readWeeklyRival);
  const [week, setWeek] = useState<Awaited<ReturnType<typeof loadHeadToHead>>>(null);
  const [latest, setLatest] = useState<ActivityItem[] | null>(null);
  const [squad, setSquad] = useState<unknown>();
  const { id, username } = person, isRival = rival?.userId === id, follows = person.relation !== 'follower';
  useEffect(() => {
    let live = true;
    void loadHeadToHead({ userId: id, username }).then(x => { if (live) setWeek(x); }, () => {});
    if (follows) void friendActivity(30).then(x => { if (live) setLatest(x.filter(a => a.username === username).slice(0, 2)); }, () => {});
    return () => { live = false; };
  }, [id, username, follows]);
  const played = week?.boards.filter(b => b.mine != null || b.theirs != null) ?? [];
  const challenge = async () => {
    setSquad(await squadOf(id).catch(() => null) ?? null);
  };
  return <div className="friend-panel">
    <div><h3>This week against you</h3>
      {!week ? <p className="hint-text" role="status">Checking the boards…</p> : !played.length ? <p className="hint-text">Neither of you is on a weekly board yet.</p> : <>
        <p className="rival-score"><b>You {week.wins}</b> – <b>{week.losses} @{username}</b></p>
        <ul className="friend-boards">{played.map(b => <li key={b.board} className={(b.mine ?? -1) > (b.theirs ?? -1) ? 'won' : (b.theirs ?? -1) > (b.mine ?? -1) ? 'lost' : ''}><span>{H2H_LABEL[b.board]}</span><b>{b.mine?.toLocaleString() ?? '—'}</b><b>{b.theirs?.toLocaleString() ?? '—'}</b></li>)}</ul></>}
    </div>
    {latest && latest.length > 0 && <div><h3>Lately</h3><ul className="friend-lately">{latest.map((a, i) => <li key={i}>{a.text}</li>)}</ul></div>}
    {squad !== undefined && (squad ? <FriendlyMatch theirs={squad} username={username} /> : <p className="hint-text">@{username} hasn't finished a League Hunt yet, so there's no squad to play.</p>)}
    <div className="contest-actions">
      <button type="button" onClick={() => onUser(username)}>View profile</button>
      {squad === undefined && <button type="button" onClick={() => void challenge()}>Play a 1v1</button>}
      {follows && <button type="button" aria-pressed={isRival} onClick={() => { const next = isRival ? null : { userId: id, username }; setWeeklyRival(next); setRival(next); }}>{isRival ? 'Weekly rival ✓' : 'Make weekly rival'}</button>}
      {follows && <FollowButton id={id} username={username} />}
    </div>
    <ManageGm id={id} username={username} />
  </div>;
}

function BlockedGms({ ids }: { ids: string[] }) {
  const [open, setOpen] = useState(false);
  const [cards, setCards] = useState<FriendCard[] | null>(null);
  const [error, setError] = useState('');
  const key = ids.join(',');
  useEffect(() => { if (!open) return; let live = true; void loadCards(key.split(',')).then(c => { if (live) setCards(c); }, () => {}); return () => { live = false; }; }, [open, key]);
  return <details className="blocked-gms" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>Blocked GMs ({ids.length})</summary>
    {!cards ? <p className="hint-text" role="status">Loading…</p> : <ul>{cards.filter(c => ids.includes(c.id)).map(c => <li key={c.id}><span>@{c.username}</span><button type="button" onClick={() => { setError(''); void block(c.id, false).catch(e => setError(problem(e))); }}>Unblock</button></li>)}</ul>}
    {error && <p className="follow-error" role="alert">{error}</p>}
  </details>;
}
