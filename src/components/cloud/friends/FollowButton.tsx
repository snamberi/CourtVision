import { useEffect, useState } from 'react';
import { cloudEnabled, useAccount } from '../../../cloud/account';
import { openSignIn } from '../../../cloud/signIn';
import { follow, idOf, relationTo, useFollows, type Relation } from '../../../cloud/friends';
import { PixelIcon } from '../../PixelIcon';
import './friends.css';

const LABEL: Record<Relation, string> = { self: '', none: 'Follow', follower: 'Follow back', following: 'Following', friends: 'Friends' };
const says = (relation: Relation, username: string) => relation === 'none' ? `Follow @${username}` : relation === 'follower' ? `Follow @${username} back`
  : relation === 'friends' ? `You and @${username} are friends. Unfollow` : `You follow @${username}. Unfollow`;

/**
 * Follow, Follow back, Following or Friends: one button for every place a GM's name shows. Unfollowing asks once more,
 * so a stray tap never costs a friend. `compact` is the small icon beside a name on the boards and in chat; it only
 * follows, and turns into a mark once you do. Leave `id` out where only the name is known.
 */
export function FollowButton({ id, username, compact = false }: { id?: string; username: string; compact?: boolean }) {
  const { status, profile } = useAccount();
  const follows = useFollows();
  const [found, setFound] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 5000); return () => clearTimeout(t); }, [sure]);
  const target = id ?? found;
  const relation: Relation = !id && profile?.username?.toLowerCase() === username.toLowerCase() ? 'self' : target ? relationTo(follows, target) : 'none';
  if (!cloudEnabled || !username || relation === 'self') return null;
  if (status !== 'signedIn') return compact ? null : <button type="button" onClick={openSignIn} aria-label={says('none', username)}>Follow</button>;
  if (compact && !follows.loaded) return null;
  const out = relation === 'friends' || relation === 'following';
  const press = async () => {
    if (out && !sure) { setSure(true); return; }
    setBusy(true); setError('');
    try {
      const to = target ?? await idOf(username);
      if (!to) throw new Error(`No GM called @${username}.`);
      if (!id) setFound(to);
      await follow(to, !out);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    setBusy(false); setSure(false);
  };
  if (compact) {
    if (out) return <span className="follow-mark" role="img" aria-label={relation === 'friends' ? 'Your friend' : 'You follow them'} title={relation === 'friends' ? 'Your friend' : 'You follow them'}><PixelIcon name={relation === 'friends' ? 'heart' : 'check'} size={12} /></span>;
    return <><button type="button" className="follow-mini" disabled={busy} onClick={() => void press()} aria-label={says(relation, username)} title={LABEL[relation]}>{busy ? '…' : '+'}</button>
      {error && <small className="follow-error" role="alert">{error}</small>}</>;
  }
  return <span className="follow-full">
    <button type="button" className={out ? (sure ? 'follow-sure' : '') : 'primary'} disabled={busy || !follows.loaded} onClick={() => void press()} aria-label={sure ? `Unfollow @${username}?` : says(relation, username)}>
      {out && !sure && <PixelIcon name={relation === 'friends' ? 'heart' : 'check'} size={13} />}{busy ? 'Saving…' : sure ? 'Unfollow?' : LABEL[relation]}</button>
    {error && <small className="follow-error" role="alert">{error}</small>}
  </span>;
}
