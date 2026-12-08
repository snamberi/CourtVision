import { useEffect, useState } from 'react';
import { cloudEnabled, useAccount } from '../../cloud/account';
import { openSignIn } from '../../cloud/signIn';
import { castVote, FEEDBACK_CATEGORIES, loadBallots, loadFeedback, loadPollResults, loadPolls, PAGE_SIZE, pollClosed, submitFeedback, type Feedback, type FeedbackCategory, type Poll } from '../../cloud/playerVoice';
import { Modal } from '../Modal';
import { PixelIcon } from '../PixelIcon';
import { FeedbackConversation } from '../FeedbackConversation';
import './playerVoice.css';

export function PlayerVoiceMenu() {
  const [panel, setPanel] = useState<'feedback' | 'polls' | null>(null);
  const { userId } = useAccount();
  const title = panel === 'feedback' ? 'Feedback & Support' : 'Community Polls';
  return <>
    <div className="arena-mode-grid player-voice-links">
      <button className="arena-row" type="button" aria-label="Feedback & Support" onClick={() => setPanel('feedback')}>
        <span className="arena-mode-icon"><PixelIcon name="phone" size={19} /></span>
        <span className="arena-row-copy"><strong>Feedback & Support</strong><small>Send an idea, bug report, or support request.</small></span>
      </button>
      <button className="arena-row" type="button" aria-label="Community Polls" onClick={() => setPanel('polls')}>
        <span className="arena-mode-icon"><PixelIcon name="chart" size={19} /></span>
        <span className="arena-row-copy"><strong>Community Polls</strong><small>Vote on questions from the CourtVision team.</small></span>
      </button>
    </div>
    {panel && <Modal label={title} onClose={() => setPanel(null)} className="player-voice-modal">
      <div className="arena-dialog-head"><h2>{title}</h2><button type="button" onClick={() => setPanel(null)}>Close</button></div>
      {!cloudEnabled ? <p>Open CourtVision on the web with accounts enabled to use this feature.</p>
        : panel === 'feedback' ? userId ? <FeedbackForm key={userId} userId={userId} /> : <SignInNote text="Sign in to send a private message to the CourtVision developer." />
        : <Polls key={userId ?? 'guest'} userId={userId} />}
    </Modal>}
  </>;
}

function SignInNote({ text }: { text: string }) {
  return <div className="player-voice-signin"><p>{text}</p><button className="primary" onClick={openSignIn}>Sign in</button></div>;
}

function FeedbackForm({ userId }: { userId: string }) {
  const draftKey = `courtvision:feedbackDraft:${userId}`;
  const [draft, setDraft] = useState<{ category: FeedbackCategory; subject: string; message: string }>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(draftKey) ?? '{}');
      return { category: FEEDBACK_CATEGORIES.includes(saved.category) ? saved.category : 'Idea',
        subject: typeof saved.subject === 'string' ? saved.subject.slice(0, 100) : '', message: typeof saved.message === 'string' ? saved.message.slice(0, 2000) : '' };
    } catch { return { category: 'Idea', subject: '', message: '' }; }
  });
  const { category, subject, message } = draft;
  const updateDraft = (next: typeof draft) => {
    setDraft(next);
    try { sessionStorage.setItem(draftKey, JSON.stringify(next)); } catch { /* storage blocked */ }
  };
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState<Feedback[]>([]);
  const [historyError, setHistoryError] = useState('');
  const [page, setPage] = useState(0);
  const [count, setCount] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  useEffect(() => {
    if (!showHistory) return;
    let live = true;
    void loadFeedback(page, false, { userId }).then(result => {
      if (live) { setMessages(result.rows); setCount(result.count); setHistoryError(''); }
    }, () => { if (live) setHistoryError('Could not load your messages.'); });
    return () => { live = false; };
  }, [userId, showHistory, page, sent]);

  async function send() {
    if (busy || subject.trim().length < 3 || message.trim().length < 10) return;
    setBusy(true);
    setError('');
    try {
      await submitFeedback(category, subject, message);
      updateDraft({ category: 'Idea', subject: '', message: '' });
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send your message.');
    } finally {
      setBusy(false);
    }
  }

  return <>{sent ? <p role="status">Your message was sent to the CourtVision developer.</p>
  : <form className="player-voice-form" onSubmit={e => { e.preventDefault(); void send(); }}>
    <p>Messages go privately to the developer.</p>
    <label>Category<select value={category} onChange={e => updateDraft({ ...draft, category: e.target.value as FeedbackCategory })}>{FEEDBACK_CATEGORIES.map(value => <option key={value}>{value}</option>)}</select></label>
    <label>Subject<input value={subject} onChange={e => updateDraft({ ...draft, subject: e.target.value })} required minLength={3} maxLength={100} /></label>
    <label>Message<textarea value={message} onChange={e => updateDraft({ ...draft, message: e.target.value })} required minLength={10} maxLength={2000} rows={5} /></label>
    {error && <p role="alert">{error}</p>}
    <div className="dialog-actions"><button className="primary" disabled={busy || subject.trim().length < 3 || message.trim().length < 10}>{busy ? 'Sending…' : 'Send message'}</button></div>
  </form>}
  <details onToggle={event => setShowHistory(event.currentTarget.open)}>
    <summary>My support messages</summary>
    {historyError && <p role="alert">{historyError}</p>}
    {messages.map(item => <article className="player-voice-poll" key={item.id}>
      <h3>{item.subject}</h3><p>{item.category} · {item.status}</p><p>{item.message}</p><FeedbackConversation item={item} />
    </article>)}
    {count > PAGE_SIZE && <div className="dialog-actions">
      <button disabled={page === 0} onClick={() => setPage(current => current - 1)}>Previous</button>
      <button disabled={(page + 1) * PAGE_SIZE >= count} onClick={() => setPage(current => current + 1)}>Next</button>
    </div>}
  </details></>;
}

function Polls({ userId }: { userId: string | null }) {
  const [polls, setPolls] = useState<{ rows: Poll[]; count: number } | null>(null);
  const [votes, setVotes] = useState<Record<string, number>>({});
  const [choices, setChoices] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [problem, setProblem] = useState('');
  const [revision, setRevision] = useState(0);
  const [totals, setTotals] = useState<Record<string, Record<number, number>>>({});
  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const result = await loadPolls(page, true);
        const [ballots, counts] = userId ? await Promise.all([
          loadBallots(userId, result.rows.map(row => row.id)),
          loadPollResults(result.rows.filter(poll => poll.publish_results && pollClosed(poll)).map(poll => poll.id)),
        ]) : [{}, {}];
        if (current) { setPolls(result); setVotes(ballots); setTotals(counts); }
      } catch {
        if (current) setProblem('Could not load community polls.');
      }
    })();
    return () => { current = false; };
  }, [userId, page, revision]);
  useEffect(() => {
    if (!polls) return;
    const now = Date.now();
    const deadline = Math.min(...polls.rows.flatMap(poll => !pollClosed(poll, now) && poll.scheduled_close_at ? [Date.parse(poll.scheduled_close_at)] : []));
    if (!Number.isFinite(deadline)) return;
    const timer = window.setTimeout(() => setRevision(value => value + 1), Math.min(deadline - now + 100, 2_147_000_000));
    return () => window.clearTimeout(timer);
  }, [polls]);
  const loadPage = (next: number) => { setPolls(null); setProblem(''); setPage(next); };
  const vote = async (id: string, option: number) => {
    if (busy) return;
    setBusy(id);
    setProblem('');
    try {
      await castVote(id, option);
      setVotes(previous => ({ ...previous, [id]: option }));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Could not save your vote.');
      setRevision(previous => previous + 1);
    } finally {
      setBusy(null);
    }
  };

  return <div className="player-voice-form">
    {problem && <p role="alert">{problem}</p>}
    {!polls && (problem ? <button onClick={() => { setProblem(''); setRevision(previous => previous + 1); }}>Retry</button> : <p role="status">Loading polls…</p>)}
    {polls && !polls.rows.length && <p>There are no open polls right now.</p>}
    {!userId && !!polls?.rows.length && <SignInNote text="Sign in to vote. Each player gets one vote per poll." />}
    {polls?.rows.map(poll => pollClosed(poll) ? poll.publish_results && <div key={poll.id} className="player-voice-poll">
      <h3>{poll.question}</h3><p>Voting closed.</p>
      {userId ? <ul>{poll.options.map((option, index) => <li key={index}>{option} · {totals[poll.id]?.[index + 1] ?? 0} votes</li>)}</ul> : <SignInNote text="Sign in to see the final results." />}
    </div> : <fieldset key={poll.id} className="player-voice-poll" disabled={!userId || !!votes[poll.id] || !!busy}>
      <legend>{poll.question}</legend>
      {poll.scheduled_close_at && <p>Voting closes <time dateTime={poll.scheduled_close_at}>{new Date(poll.scheduled_close_at).toLocaleString()}</time></p>}
      {poll.options.map((option, index) => <label key={index}>
        <input type="radio" name={poll.id} checked={(votes[poll.id] ?? choices[poll.id]) === index + 1}
          onChange={() => setChoices(previous => ({ ...previous, [poll.id]: index + 1 }))} />
        {option}
      </label>)}
      {votes[poll.id] ? <p role="status">Vote recorded.</p>
        : userId && <button className="primary" disabled={!choices[poll.id]} onClick={() => void vote(poll.id, choices[poll.id])}>{busy === poll.id ? 'Saving vote…' : 'Vote'}</button>}
    </fieldset>)}
    {polls && (page > 0 || polls.count > PAGE_SIZE) && <div className="dialog-actions">
      <button disabled={page === 0 || !!busy} onClick={() => loadPage(page - 1)}>Previous</button>
      <button disabled={(page + 1) * PAGE_SIZE >= polls.count || !!busy} onClick={() => loadPage(page + 1)}>Next</button>
    </div>}
  </div>;
}
