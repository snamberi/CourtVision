import { Tip } from '../page/Tip';
import { PushSettings } from './PushSettings';
import { createPortal } from 'react-dom';
import { useCallback, useEffect, useRef, useState } from 'react';
import { cloudEnabled, useAccount } from '../../cloud/account';
import { INBOX_EVENT, inboxDeveloperItems, loadInbox, markInboxRead, readInboxIds, type InboxSnapshot } from '../../cloud/notifications';
import { openSignIn } from '../../cloud/signIn';
import { currentDevRewards, DEV_REWARDS_EVENT } from '../../cloud/devRewards';
import { Modal } from '../Modal';
import { PixelIcon } from '../PixelIcon';
import { FollowButton } from './friends/FollowButton';

export function NotificationApp({ onFriends, onFriendList }: { onFriends?: () => void; onFriendList?: () => void }) {
  const account = useAccount();
  // Remount on identity changes to discard pending requests and other accounts' content.
  return <AccountInbox key={account.userId ?? 'signed-out'} userId={account.status === 'signedIn' ? account.userId : null} onFriends={onFriends} onFriendList={onFriendList} />;
}
function AccountInbox({ userId, onFriends, onFriendList }: { userId: string | null; onFriends?: () => void; onFriendList?: () => void }) {
  const [open, setOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<InboxSnapshot>({ items: [], errors: [] });
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [storageError, setStorageError] = useState('');
  const [read, setRead] = useState(() => readInboxIds(userId ?? ''));
  const previous = useRef(snapshot.items), pending = useRef(false), live = useRef(false);
  const refresh = useCallback(async () => {
    if (!userId || !cloudEnabled || pending.current) return;
    pending.current = true; setBusy(true);
    try {
      const next = await loadInbox(previous.current);
      if (live.current) { previous.current = next.items; setSnapshot(next); setLoaded(true); }
    } finally { pending.current = false; if (live.current) setBusy(false); }
  }, [userId]);
  useEffect(() => {
    live.current = true;
    void refresh();
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 60_000);
    const visible = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', visible);
    return () => { live.current = false; clearInterval(timer); document.removeEventListener('visibilitychange', visible); };
  }, [refresh]);
  useEffect(() => {
    if (!userId) return;
    const syncDeveloper = () => {
      const rewards = currentDevRewards(userId);
      if (!rewards) return;
      const additions = inboxDeveloperItems(rewards.updates);
      const ids = new Set(additions.map(item => item.id));
      const items = [...previous.current.filter(item => !item.developer && !ids.has(item.id)), ...additions]
        .sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 100);
      previous.current = items;
      setSnapshot(current => ({ ...current, items }));
    };
    syncDeveloper();
    window.addEventListener(DEV_REWARDS_EVENT, syncDeveloper);
    return () => window.removeEventListener(DEV_REWARDS_EVENT, syncDeveloper);
  }, [userId]);
  useEffect(() => {
    const sync = () => setRead(readInboxIds(userId ?? ''));
    window.addEventListener(INBOX_EVENT, sync); window.addEventListener('storage', sync);
    return () => { window.removeEventListener(INBOX_EVENT, sync); window.removeEventListener('storage', sync); };
  }, [userId]);
  const mark = (ids: string[]) => {
    if (userId && !markInboxRead(userId, ids)) setStorageError('Could not save read status on this device.');
    else setStorageError('');
  };
  const unread = snapshot.items.filter(i => !read.has(i.id)).length;
  return <>
    <button className="menu-phone-app" aria-haspopup="dialog" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} onClick={() => { setOpen(true); void refresh(); }}>
      <span className="app-tile news"><PixelIcon name="list" size={20} />{unread > 0 && <em className="app-badge">{unread > 9 ? '9+' : unread}</em>}</span><small>Notifications</small>
    </button>
    {open && createPortal(<Modal label="Notifications" className="notification-centre" onClose={() => setOpen(false)}>
      <header><h2>Notifications</h2><button onClick={() => setOpen(false)} aria-label="Close notifications">Close</button></header>
      {!cloudEnabled ? <p>Account notifications are unavailable in this build.</p> : !userId ? <><p>Log in to see new followers, friend activity and gifts.</p><button onClick={openSignIn}>Log in</button></> : <>
        <PushSettings />
        <div className="notification-actions"><button disabled={busy} onClick={() => void refresh()}>{busy ? 'Refreshing…' : 'Refresh'}</button><button disabled={!unread} onClick={() => mark(snapshot.items.map(i => i.id))}>Mark all read</button></div>
        <Tip>Updates while the menu is open. Read status is saved on this device. Enable push below to receive alerts while the game is closed.</Tip>
        {snapshot.errors.map(error => <p role="alert" key={error}>{error} Try Refresh.</p>)}
        {storageError && <p role="alert">{storageError}</p>}
        {!loaded && busy ? <p role="status">Loading notifications…</p> : !snapshot.items.length && !snapshot.errors.length ? <p>No notifications yet. New followers, gifts, developer updates, and friend activity appear here.</p> : null}
        <ul className="notification-list">{snapshot.items.map(item => {
          const destination = item.kind === 'gift' ? onFriendList : item.kind === 'activity' || item.kind === 'follow' ? onFriends : undefined;
          return <li key={item.id} className={read.has(item.id) ? 'read' : 'unread'}>
            <strong>{!read.has(item.id) && <span className="notification-unread">Unread · </span>}{item.title}</strong>
            <p>{item.body}</p>{Number.isFinite(Date.parse(item.at)) && <time dateTime={item.at}>{new Date(item.at).toLocaleString()}</time>}
            <div>{item.gm && <FollowButton id={item.gm.id} username={item.gm.username} />}{destination && <button onClick={() => { mark([item.id]); setOpen(false); destination(); }}>{item.kind === 'gift' ? 'Open gifts' : item.kind === 'follow' ? 'Open Friends' : 'View activity'}</button>}
            {!read.has(item.id) && <button onClick={() => mark([item.id])}>Mark read</button>}</div>
          </li>;
        })}</ul>
      </>}
    </Modal>, document.body)}
  </>;
}
