import { useEffect, useState } from 'react';
import { useAccount } from '../../../cloud/account';
import { searchUsers } from '../../../cloud/boards';
import { followState, loadSuggestions, rankSuggestions, refreshFollows, useFollows, type FollowState, type FriendCard } from '../../../cloud/friends';
import { acceptInvite, createInvite, readInvite } from '../../../cloud/social';
import { heldInvite, holdInvite, INVITE_EVENT, inviteUrl } from '../../../cloud/friendInvite';
import { openSignIn } from '../../../cloud/signIn';
import { CodeAvatar } from '../../AvatarFrame';
import { NameTag } from '../../ProfileIcon';
import { PixelIcon } from '../../PixelIcon';
import { GmCard } from './FriendList';

/** Search GMs by name (shared with the Leaderboards' Friends tab). */
export function FindGm({ onUser }: { onUser: (username: string) => void }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Awaited<ReturnType<typeof searchUsers>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const search = async () => {
    if (q.trim().length < 2) return;
    setBusy(true);
    setFailed(false);
    // A dropped connection is not "no GM by that name": say which it was.
    setHits(await searchUsers(q.trim()).catch(() => { setFailed(true); return null; }));
    setBusy(false);
  };
  return <section className="locker-bay friends-find">
    <h2><PixelIcon name="search" size={18} /> Find a GM</h2>
    <form className="signin-email" onSubmit={e => { e.preventDefault(); void search(); }}>
      <label htmlFor="friends-search">GM name</label>
      <div><input id="friends-search" className="year-input" value={q} onChange={e => setQ(e.target.value)} placeholder="At least 2 letters" autoComplete="off" />
        <button type="submit" disabled={busy || q.trim().length < 2}>{busy ? 'Searching…' : 'Search'}</button></div>
    </form>
    {failed && <p className="empty-state">Couldn't reach the server. Check your connection and search again.</p>}
    {hits && (hits.length ? <ul className="gm-cards">{hits.map(h => <GmCard key={h.id} gm={h} note={`Level ${h.level}`} onUser={onUser} />)}</ul>
      : <p className="empty-state">No GM by that name.</p>)}
  </section>;
}

/** GMs worth following, worked out on the spot: your followers, your clan, friends of friends and active GMs near your level. */
export function Suggestions({ onUser }: { onUser: (username: string) => void }) {
  const { profile } = useAccount();
  const follows = useFollows(true);
  // Ranked against the list as it was when they loaded: a GM you just followed keeps their place, so the button under
  // your finger doesn't become someone else's.
  const [from, setFrom] = useState<(Awaited<ReturnType<typeof loadSuggestions>> & { state: FollowState }) | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { let live = true; void loadSuggestions().then(x => { if (live) setFrom({ ...x, state: followState() }); }, () => { if (live) setFailed(true); }); return () => { live = false; }; }, []);
  const list = from ? rankSuggestions({ ...from, state: { ...from.state, blocked: follows.blocked }, myLevel: profile?.level ?? 1 }) : null;
  return <section className="locker-bay friends-suggest">
    <h2><PixelIcon name="star" size={18} /> GMs to follow</h2>
    {failed ? <p className="hint-text">Couldn't load suggestions right now. Search for a GM by name above.</p>
      : !list ? <p className="hint-text" role="status">Looking for GMs…</p>
      : !list.length ? <p className="hint-text">You follow everyone we'd suggest. Check back as new GMs join.</p>
      : <ul className="gm-cards">{list.map(g => <GmCard key={g.id} gm={g} note={`Level ${g.level} · ${g.why}`} onUser={onUser} />)}</ul>}
  </section>;
}

/** Your invite link: whoever opens it and says yes becomes your friend at once. */
export function InviteFriend() {
  const { profile } = useAccount();
  const [link, setLink] = useState<{ url: string; days: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const make = async () => {
    setBusy(true); setNote(null);
    try { const made = await createInvite(); setLink({ url: inviteUrl(made.code), days: made.days }); }
    catch (e) { setNote({ text: e instanceof Error ? e.message : String(e), ok: false }); }
    setBusy(false);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link!.url); setNote({ text: 'Link copied. Send it to your friend.', ok: true }); }
    catch { setNote({ text: 'Your browser didn\'t allow copying. Press and hold the link to copy it.', ok: false }); }
  };
  const share = async () => {
    // Closing the share sheet isn't a problem to report.
    try { await navigator.share({ title: 'CourtVision', text: `Be my friend on CourtVision${profile?.username ? ` (@${profile.username})` : ''}`, url: link!.url }); } catch { /* closed */ }
  };
  return <section className="locker-bay friends-invite">
    <h2><PixelIcon name="heart" size={18} /> Invite a friend</h2>
    <p>Send a friend your link. When they open it and accept, you follow each other and you're friends straight away.</p>
    {!link ? <button type="button" className="primary" disabled={busy} onClick={() => void make()}>{busy ? 'Making your link…' : 'Get my invite link'}</button> : <>
      <input className="year-input" readOnly value={link.url} aria-label="Your invite link" onFocus={e => e.currentTarget.select()} />
      <div className="contest-actions"><button type="button" className="primary" onClick={() => void copy()}>Copy link</button>{canShare && <button type="button" onClick={() => void share()}>Share…</button>}</div>
      <p className="hint-text">Works for {link.days} days, for anyone you send it to. Share it only with people you want as friends.</p>
    </>}
    {note && <p className={`backup-msg ${note.ok ? 'ok' : 'err'}`} role="status">{note.text}</p>}
  </section>;
}

/** An invite link someone opened: who it's from, then yes or no. Waits here through signing in. */
export function InviteWaiting({ onDone }: { onDone?: () => void }) {
  const { status, userId } = useAccount();
  const [code, setCode] = useState(heldInvite);
  const [from, setFrom] = useState<FriendCard | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const drop = () => { holdInvite(null); setCode(null); };
  useEffect(() => {
    const opened = () => { setNote(null); setFrom(null); setCode(heldInvite()); };
    window.addEventListener(INVITE_EVENT, opened); return () => window.removeEventListener(INVITE_EVENT, opened);
  }, []);
  useEffect(() => {
    if (!code) return;
    let live = true;
    void readInvite(code).then(f => { if (live) setFrom(f); }, e => { if (live) { setNote({ text: e instanceof Error ? e.message : String(e), ok: false }); if (/ended/.test(String(e))) holdInvite(null); } });
    return () => { live = false; };
  }, [code]);
  if (!code) return note ? <p className={`backup-msg ${note.ok ? 'ok' : 'err'}`} role="status">{note.text}</p> : null;
  const mine = !!from && from.id === userId;
  const accept = async () => {
    setBusy(true); setNote(null);
    try {
      const made = await acceptInvite(code);
      setNote({ text: `You and @${made.username} are friends now.`, ok: true });
      drop();
      await refreshFollows().catch(() => {});
      onDone?.();
    } catch (e) { setNote({ text: e instanceof Error ? e.message : String(e), ok: false }); }
    setBusy(false);
  };
  return <section className="locker-bay invite-waiting" aria-label="Friend invite">
    {!from ? <p className="hint-text" role="status">{note ? note.text : 'Opening your invite…'}</p> : <>
      <div className="invite-from"><CodeAvatar code={from.avatar} size={56} /><div><h2><NameTag name={`@${from.username}`} accountId={from.id} icon={from.icon} color={from.color} /></h2>
        <p>{mine ? 'This is your own invite link. Send it to a friend.' : 'wants to be friends on CourtVision. If you accept, you follow each other.'}</p></div></div>
      {note && <p className={`backup-msg ${note.ok ? 'ok' : 'err'}`} role="status">{note.text}</p>}
    </>}
    <div className="contest-actions">
      {from && !mine && (status === 'signedIn' ? <button type="button" className="primary" disabled={busy} onClick={() => void accept()}>{busy ? 'Accepting…' : 'Accept'}</button>
        : <button type="button" className="primary" onClick={openSignIn}>Sign in to accept</button>)}
      <button type="button" onClick={() => { setNote(null); drop(); }}>{mine || !from ? 'Close' : 'Not now'}</button>
    </div>
  </section>;
}
