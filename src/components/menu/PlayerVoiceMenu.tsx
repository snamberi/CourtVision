import { useEffect, useState } from 'react';
import { cloudEnabled, useAccount } from '../../cloud/account';
import { openSignIn } from '../../cloud/signIn';
import { castVote, FEEDBACK_CATEGORIES, loadBallots, loadPolls, PAGE_SIZE, submitFeedback, type FeedbackCategory, type Poll } from '../../cloud/playerVoice';
import { Modal } from '../Modal';
import { CommunityPanel, MySupportRequests, useCommunityFeed } from './CommunityPanel';
import { PixelIcon } from '../PixelIcon';
import './playerVoice.css';

export function PlayerVoiceMenu() {
  const [panel, setPanel] = useState<'feedback' | 'polls' | 'community' | null>(null);
  const [support, setSupport] = useState<'new' | 'mine'>('new');
  const community = useCommunityFeed(panel === 'community');
  const featured = community.feed?.spotlights[0];
  const { userId } = useAccount();
  const title = panel === 'feedback' ? 'Feedback & Support' : panel === 'polls' ? 'Community Polls' : 'Community';
  return <>
    <div className="arena-mode-grid player-voice-links">
      <button className="arena-row" type="button" aria-label="Feedback & Support" onClick={() => { setSupport('new'); setPanel('feedback'); }}>
        <span className="arena-mode-icon"><PixelIcon name="phone" size={19} /></span>
        <span className="arena-row-copy"><strong>Feedback & Support</strong><small>Send an idea, bug report, or support request.</small></span>
      </button>
      <button className="arena-row" type="button" aria-label="Community Polls" onClick={() => setPanel('polls')}>
        <span className="arena-mode-icon"><PixelIcon name="chart" size={19} /></span>
        <span className="arena-row-copy"><strong>Community Polls</strong><small>Vote on questions from the CourtVision team.</small></span>
      </button>
      <button className="arena-row" type="button" aria-label="Community" onClick={() => setPanel('community')}>
        <span className="arena-mode-icon"><PixelIcon name="trophy" size={19} /></span>
        <span className="arena-row-copy"><strong>{featured ? featured.title : 'Community'}</strong>
          <small>{featured ? `Community spotlight · @${featured.username}` : 'Poll follow-ups, spotlights, and moderation.'}</small></span>
      </button>
    </div>
    {panel && <Modal label={title} onClose={() => setPanel(null)} className="player-voice-modal">
      <div className="arena-dialog-head"><h2>{title}</h2><button type="button" onClick={() => setPanel(null)}>Close</button></div>
      {!cloudEnabled ? <p>Open CourtVision on the web with accounts enabled to use this feature.</p>
        : panel === 'feedback' ? userId ? <>
          <div className="community-view-buttons">
            <button aria-pressed={support === 'new'} className={support === 'new' ? 'primary' : undefined} onClick={() => setSupport('new')}>New request</button>
            <button aria-pressed={support === 'mine'} className={support === 'mine' ? 'primary' : undefined} onClick={() => setSupport('mine')}>My requests</button>
          </div>
          {support === 'new' ? <FeedbackForm key={userId} /> : <MySupportRequests key={userId} />}
        </> : <SignInNote text="Sign in to send a private message to the CourtVision developer." />
        : panel === 'polls' ? <Polls key={userId ?? 'guest'} userId={userId} />
        : <CommunityPanel key={userId ?? 'guest'} userId={userId} feed={community.feed} error={community.error} onRetry={community.retry} initialView={featured ? 'Spotlights' : 'Roadmap'} onClose={() => setPanel(null)} />}
    </Modal>}
  </>;
}

function SignInNote({ text }: { text: string }) {
  return <div className="player-voice-signin"><p>{text}</p><button className="primary" onClick={openSignIn}>Sign in</button></div>;
}

function FeedbackForm() {
  const [category, setCategory] = useState<FeedbackCategory>('Idea');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function send() {
    if (busy || subject.trim().length < 3 || message.trim().length < 10) return;
    setBusy(true);
    setError('');
    try {
      await submitFeedback(category, subject, message);
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send your message.');
    } finally {
      setBusy(false);
    }
  }

  if (sent) return <p role="status">Your message was sent to the CourtVision developer.</p>;
  return <form className="player-voice-form" onSubmit={e => { e.preventDefault(); void send(); }}>
    <p>Messages go privately to the developer.</p>
    <label>Category<select value={category} onChange={e => setCategory(e.target.value as FeedbackCategory)}>{FEEDBACK_CATEGORIES.map(value => <option key={value}>{value}</option>)}</select></label>
    <label>Subject<input value={subject} onChange={e => setSubject(e.target.value)} required minLength={3} maxLength={100} /></label>
    <label>Message<textarea value={message} onChange={e => setMessage(e.target.value)} required minLength={10} maxLength={2000} rows={5} /></label>
    {error && <p role="alert">{error}</p>}
    <div className="dialog-actions"><button className="primary" disabled={busy || subject.trim().length < 3 || message.trim().length < 10}>{busy ? 'Sending…' : 'Send message'}</button></div>
  </form>;
}

function Polls({ userId }: { userId: string | null }) {
  const [polls, setPolls] = useState<{ rows: Poll[]; count: number } | null>(null);
  const [votes, setVotes] = useState<Record<string, number>>({});
  const [choices, setChoices] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [problem, setProblem] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const result = await loadPolls(page, true);
        const ballots = userId ? await loadBallots(userId, result.rows.map(row => row.id)) : {};
        if (current) { setPolls(result); setVotes(ballots); }
      } catch {
        if (current) setProblem('Could not load community polls.');
      }
    })();
    return () => { current = false; };
  }, [userId, page, revision]);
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
    {polls?.rows.map(poll => <fieldset key={poll.id} className="player-voice-poll" disabled={!userId || !!votes[poll.id] || !!busy}>
      <legend>{poll.question}</legend>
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
