import { useEffect, useState, useRef } from 'react';
import { cloudEnabled, useAccount } from '../cloud/account';
import { chatSnapshot, chatSend, type ChatMessage } from '../cloud/courtChat';
import { openSignIn } from '../cloud/signIn';
import { NameTag } from './ProfileIcon';
import { ReportCommunityButton } from './cloud/ReportCommunityButton';
import { FollowButton } from './cloud/friends/FollowButton';
import { loadCards, useFollows } from '../cloud/friends';
export function CourtChat({ onClose }: { onClose: () => void }) {
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => { back.current?.focus(); }, []);
  const account = useAccount();
  const [messages, setMessages] = useState<ChatMessage[]>([]), [online, setOnline] = useState<number | null>(null);
  // Messages carry names, not accounts: look up the GMs you follow (to mark them) and the ones you blocked (to leave
  // their messages out).
  const { following, blocked } = useFollows(true);
  const [ids, setIds] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    let live = true;
    void loadCards([...following.keys(), ...blocked ?? []]).then(c => { if (live) setIds(new Map(c.map(x => [x.username, x.id]))); }, () => {});
    return () => { live = false; };
  }, [following, blocked]);
  const shown = messages.filter(m => !blocked?.has(ids.get(m.username) ?? ''));
  const [body, setBody] = useState(''), [error, setError] = useState(''), [sending, setSending] = useState(false);
  useEffect(() => {
    if (account.status !== 'signedIn') return;
    let live = true, busy = false;
    const refresh = async () => { if (busy || document.hidden) return; busy = true; try { const snapshot = await chatSnapshot(); if (live) { setMessages(snapshot.messages); setOnline(snapshot.online); setError(''); } } catch (e) { if (live) setError(e instanceof Error ? e.message : 'Chat unavailable.'); } finally { busy = false; } };
    void refresh(); const timer = setInterval(() => void refresh(), 15000);
    return () => { live = false; clearInterval(timer); };
  }, [account.status]);
  return <section className="courtchat" aria-label="CourtChat" onKeyDown={e => { if (e.key === 'Escape' && !(e.target instanceof Element && e.target.closest('.community-report-modal'))) { e.stopPropagation(); onClose(); } }}><header><button ref={back} onClick={onClose} aria-label="Back to phone apps">‹ Back</button><strong>CourtChat</strong></header><small>{online === null ? 'Global chat' : `${online} online in CourtChat`}</small>
    {!cloudEnabled ? <p>Chat is unavailable in this build.</p> : account.status !== 'signedIn' ? <button onClick={openSignIn}>Sign in to chat</button> : <>
      <div className="courtchat-messages" role="log" aria-label="Messages">{shown.map(m => <div className="courtchat-message" key={m.id}><b><NameTag name={`@${m.username}`} accountUsername={m.username} icon={null} /></b><FollowButton id={ids.get(m.username)} username={m.username} compact /> <time dateTime={m.created_at}>{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>{m.username !== account.profile?.username && <> <ReportCommunityButton kind="chat" object={m.id} label={`Report message from @${m.username}`} /></>}<br />{m.body}</div>)}{!shown.length && <p>No recent messages.</p>}</div>
      <form onSubmit={async e => { e.preventDefault(); if (sending || !body.trim()) return; setSending(true); try { await chatSend(body.trim()); setBody(''); const snapshot = await chatSnapshot(); setMessages(snapshot.messages); setOnline(snapshot.online); setError(''); } catch (e) { setError(e instanceof Error ? e.message : 'Message failed.'); } finally { setSending(false); } }}><label htmlFor="courtchat-message">Message</label><textarea id="courtchat-message" maxLength={400} value={body} onChange={e => setBody(e.target.value)} /><button disabled={sending || !body.trim()}>{sending ? 'Sending…' : 'Send'}</button></form>
    </>}<p role="status">{error}</p><small>Public messages. Keep personal information private.</small></section>;
}
