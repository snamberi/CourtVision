import { useEffect, useState } from 'react';
import { loadFeedbackReplies, sendFeedbackReply, type Feedback, type FeedbackReply } from '../cloud/playerVoice';

export function FeedbackConversation({ item, developer = false }: { item: Feedback; developer?: boolean }) {
  const [open, setOpen] = useState(false);
  const [replies, setReplies] = useState<FeedbackReply[] | null>(null);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [revision, setRevision] = useState(0);
  const [template, setTemplate] = useState(() => {
    try { return developer ? localStorage.getItem('cv-dev-reply-template') ?? '' : ''; } catch { return ''; }
  });
  useEffect(() => {
    if (!open) return;
    let live = true;
    void loadFeedbackReplies(item.id).then(rows => { if (live) setReplies(rows); }, () => { if (live) setFailure('Could not load replies.'); });
    return () => { live = false; };
  }, [open, item.id, revision]);
  const send = async () => {
    if (busy || !body.trim()) return;
    setBusy(true); setFailure('');
    try { await sendFeedbackReply(item.id, body); setBody(''); setRevision(count => count + 1); }
    catch { setFailure('Could not send your reply. The message may be resolved.'); }
    finally { setBusy(false); }
  };
  return <details onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Conversation</summary>
    {open && <>
      {failure && <p role="alert">{failure}</p>}
      {!replies && !failure && <p role="status">Loading replies…</p>}
      {replies?.length === 0 && <p>No replies yet.</p>}
      {replies?.length ? <ol>{replies.map(reply => <li key={reply.id}>
        <b>{reply.from_developer ? 'Developer' : 'Player'}</b> · <time dateTime={reply.created_at}>{new Date(reply.created_at).toLocaleString()}</time>
        <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{reply.body}</p>
      </li>)}</ol> : null}
      {item.status === 'New' && <form onSubmit={event => { event.preventDefault(); void send(); }}>
        <label>Reply<textarea value={body} onChange={event => setBody(event.target.value)} maxLength={2000} rows={2} required /></label>
        {developer && <div className="cvd-formrow">
          <button type="button" onClick={() => setBody(template)} disabled={!template}>Use saved reply</button>
          <button type="button" disabled={!body.trim()} onClick={() => {
            try { localStorage.setItem('cv-dev-reply-template', body); setTemplate(body); }
            catch { setFailure('Browser storage is unavailable.'); }
          }}>Save reply as template</button>
        </div>}
        <button type="submit" disabled={busy || !body.trim()}>Send reply</button>
      </form>}
    </>}
  </details>;
}
