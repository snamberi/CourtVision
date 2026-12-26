import { useEffect, useState } from 'react';
import { useAccount } from '../../../cloud/account';
import { block, followedByFriends, relationTo, removeFollower, useFollows } from '../../../cloud/friends';
import { FollowButton } from './FollowButton';

/** Remove a follower and block, each after a second press. Left out until the site's database has them. */
export function ManageGm({ id, username, onDone }: { id: string; username: string; onDone?: () => void }) {
  const follows = useFollows(true);
  const [ask, setAsk] = useState<'remove' | 'block' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (follows.blocked == null || relationTo(follows, id) === 'self') return null;
  const blocked = follows.blocked.has(id);
  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await work(); setAsk(null); onDone?.(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  return <div className="manage-gm">
    {blocked ? <><span className="hint-text">You blocked @{username}.</span><button type="button" disabled={busy} onClick={() => void run(() => block(id, false))}>Unblock</button></>
      : ask === 'block' ? <><span>Block @{username}? You stop following each other, they can't follow you or send you gifts, and their CourtChat messages are hidden from you. They aren't told.</span>
        <button type="button" className="danger" disabled={busy} onClick={() => void run(() => block(id, true))}>Block</button><button type="button" disabled={busy} onClick={() => setAsk(null)}>Cancel</button></>
      : ask === 'remove' ? <><span>Remove @{username} from your followers? They aren't told, and they can follow you again.</span>
        <button type="button" className="danger" disabled={busy} onClick={() => void run(() => removeFollower(id))}>Remove</button><button type="button" disabled={busy} onClick={() => setAsk(null)}>Cancel</button></>
      : <>{follows.followers.has(id) && <button type="button" className="link-button" onClick={() => setAsk('remove')}>Remove follower</button>}
        <button type="button" className="link-button" onClick={() => setAsk('block')}>Block</button></>}
    {error && <small className="follow-error" role="alert">{error}</small>}
  </div>;
}

/** The follow part of a public profile: the button, how you know each other, and block. */
export function ProfileFollow({ id, username }: { id: string; username: string }) {
  const { status } = useAccount();
  const follows = useFollows(true);
  const [mutual, setMutual] = useState<string[]>([]);
  useEffect(() => {
    if (status !== 'signedIn') return;
    let live = true;
    void followedByFriends(id).then(x => { if (live) setMutual(x); }, () => {});
    return () => { live = false; };
  }, [id, status]);
  const relation = relationTo(follows, id);
  const known = [relation === 'friends' ? 'You follow each other' : relation === 'follower' ? 'Follows you' : '',
    mutual.length ? `Followed by ${mutual.slice(0, 2).map(n => `@${n}`).join(mutual.length === 2 ? ' and ' : ', ')}${mutual.length > 2 ? ` and ${mutual.length - 2} more you follow` : ''}` : ''].filter(Boolean).join(' · ');
  return <>
    {!follows.blocked?.has(id) && <FollowButton id={id} username={username} />}
    {known && <span className="hint-text">{known}</span>}
    <ManageGm id={id} username={username} />
  </>;
}
