import { useEffect, useState } from 'react';
import { closePoll, FEEDBACK_CATEGORIES, loadPollResults, loadPolls, PAGE_SIZE, pollClosed, publishPoll, reviewFeedback, type FeedbackCategory, type FeedbackStatus, type Poll } from '../cloud/playerVoice';
import { PollBallot } from './PollBallot';
import { useConfirmation } from './useConfirmation';
import { loadInboxDesk, updateInboxItem, loadPollInsights, type InboxItem, type PollInsight, type Priority } from '../cloud/devExpansion';
import { FeedbackConversation } from './FeedbackConversation';

function Pages({ page, count, busy, onPage }: { page: number; count: number; busy: boolean; onPage: (page: number) => void }) {
  return <div className="cvd-formrow">
    <button disabled={busy || page === 0} onClick={() => onPage(page - 1)}>Previous</button>
    <span>Page {page + 1} of {Math.max(1, Math.ceil(count / PAGE_SIZE))}</span>
    <button disabled={busy || (page + 1) * PAGE_SIZE >= count} onClick={() => onPage(page + 1)}>Next</button>
  </div>;
}

const date = (value: string) => new Date(value).toLocaleString('en-GB', { timeZone: 'Asia/Tbilisi' });

function MessageTriage({ item, changed }: { item: InboxItem; changed: () => void }) {
  const [priority, setPriority] = useState<Priority>(item.priority);
  const [tags, setTags] = useState(item.tags.join(', '));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  return <form className="cvd-formrow" onSubmit={async e => {
    e.preventDefault(); setSaving(true);
    try {
      await updateInboxItem(item.id, priority, tags.split(',').map(tag => tag.trim()).filter(Boolean));
      setMessage('Saved.');
      changed();
    } catch { setMessage('Could not save inbox settings.'); }
    finally { setSaving(false); }
  }}>
    <label>Priority <select value={priority} onChange={e => setPriority(e.target.value as Priority)}>
      {['low', 'normal', 'high', 'urgent'].map(level => <option key={level}>{level}</option>)}
    </select></label>
    <label>Tags <input placeholder="Separate with commas" maxLength={155} value={tags} onChange={e => setTags(e.target.value)} /></label>
    <button disabled={saving}>Save triage</button>
    {message && <small role="status">{message}</small>}
  </form>;
}

export function DevFeedback({ refresh }: { refresh: number }) {
  const [result, setResult] = useState<{ rows: InboxItem[]; count: number } | null>(null);
  const [page, setPage] = useState(0);
  const [unread, setUnread] = useState(false);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<FeedbackCategory | ''>('');
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    void loadInboxDesk(page, unread, search, category).then(data => {
      if (!live) return;
      setError('');
      setResult(data);
      if (!data.rows.length && page > 0) setPage(page - 1);
    }, () => { if (live) setError('Could not load player feedback. Check the database setup or refresh.'); });
    return () => { live = false; };
  }, [page, unread, revision, refresh, category, search]);

  async function mark(id: string, status: FeedbackStatus) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await reviewFeedback(id, status);
      setRevision(value => value + 1);
    } catch {
      setError('Could not update this message.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="cvd-panel">
    <h2>Player inbox</h2>
    <form className="cvd-formrow" onSubmit={e => { e.preventDefault(); setPage(0); setSearch(query.trim()); }}>
      <label>Search conversations <input type="search" maxLength={100} value={query} onChange={e => setQuery(e.target.value)} /></label><button>Search</button>
    </form>
    <div className="cvd-formrow"><label><input type="checkbox" checked={unread} onChange={e => { setUnread(e.target.checked); setPage(0); setResult(null); }} /> New messages only</label>
      <label>Category <select value={category} onChange={event => { setCategory(event.target.value as FeedbackCategory | ''); setPage(0); setResult(null); }}>
        <option value="">All categories</option>{FEEDBACK_CATEGORIES.map(value => <option key={value}>{value}</option>)}
      </select></label>
      {result && <span>{result.count} {result.count === 1 ? 'message' : 'messages'}</span>}</div>
    {error && <p role="alert">{error}</p>}
    {!result && !error && <p role="status">Loading messages…</p>}
    {result?.rows.length === 0 && <p>No matching messages.</p>}
    {result?.rows.map(item => <article key={item.id} className="cvd-panel">
      <h3>{item.subject}</h3>
      <p>{item.category} · {item.status} · {item.player?.username ? `@${item.player.username}` : 'Former player'} · <time dateTime={item.created_at}>{date(item.created_at)}</time></p>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{item.message}</p>
      <MessageTriage item={item} changed={() => setRevision(value => value + 1)} />
      <FeedbackConversation item={item} developer />
      <button disabled={busy} onClick={() => void mark(item.id, item.status === 'New' ? 'Resolved' : 'New')}>{item.status === 'New' ? 'Mark resolved' : 'Reopen'}</button>
    </article>)}
    {result && <Pages page={page} count={result.count} busy={busy} onPage={next => { setResult(null); setPage(next); }} />}
  </section>;
}

export function DevPolls({ refresh, changed }: { refresh: number; changed?: () => void }) {
  const [result, setResult] = useState<{ rows: Poll[]; count: number } | null>(null);
  const [insights, setInsights] = useState<Record<string, PollInsight>>({});
  const [tallies, setTallies] = useState<Record<string, Record<number, number>>>({});
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [closeAt, setCloseAt] = useState('');
  const [showResults, setShowResults] = useState(false);
  const [preview, setPreview] = useState(false);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const { ask, confirmation } = useConfirmation();

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const data = await loadPolls(page);
        const ids = data.rows.map(poll => poll.id);
        const [counts, series] = await Promise.all([loadPollResults(ids), loadPollInsights(ids).catch(() => ({}))]);
        if (live) { setResult(data); setTallies(counts); setInsights(series); setError(''); }
      } catch {
        if (live) setError('Could not load polls and results. Check the database setup or refresh.');
      }
    })();
    return () => { live = false; };
  }, [page, refresh, revision]);

  const cleaned = options.map(option => option.trim());
  const valid = question.trim().length >= 5 && cleaned.every(Boolean) && new Set(cleaned.map(option => option.toLowerCase())).size === cleaned.length
    && (!closeAt || Date.parse(closeAt) > Date.now());
  async function publish() {
    if (busy || !valid) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await publishPoll(question.trim(), cleaned, closeAt ? new Date(closeAt).toISOString() : null, showResults);
      setQuestion('');
      setOptions(['', '']);
      setCloseAt(''); setShowResults(false); setPreview(false);
      setPage(0);
      setRevision(value => value + 1);
      setNotice('Poll published to the main menu.');
      changed?.();
    } catch {
      setError('Could not publish this poll.');
    } finally {
      setBusy(false);
    }
  }

  return <>
    <section className="cvd-panel">
      <h2>Publish a poll</h2>
      <form onSubmit={e => { e.preventDefault(); void publish(); }}>
        <fieldset disabled={busy}>
          <label>Question<input required minLength={5} maxLength={160} value={question} onChange={e => setQuestion(e.target.value)} /></label>
          {options.map((option, index) => <label key={index}>Option {index + 1}<input required maxLength={60} value={option}
            onChange={e => setOptions(values => values.map((value, at) => at === index ? e.target.value : value))} /></label>)}
          <label>Close voting at (local time)<input type="datetime-local" value={closeAt} onChange={event => setCloseAt(event.target.value)} /></label>
          <label><input type="checkbox" checked={showResults} onChange={event => setShowResults(event.target.checked)} /> Publish totals when voting closes</label>
          <div className="cvd-formrow">
            <button type="button" disabled={options.length >= 6} onClick={() => setOptions(values => [...values, ''])}>Add option</button>
            {options.length > 2 && <button type="button" onClick={() => setOptions(values => values.slice(0, -1))}>Remove last option</button>}
            <button className="cvd-primary" disabled={!valid}>Publish poll</button>
            <button type="button" disabled={!valid} onClick={() => setPreview(open => !open)}>{preview ? 'Hide preview' : 'Preview ballot'}</button>
          </div>
        </fieldset>
      </form>
      {preview && valid && <>
        <PollBallot poll={{ id: 'ballot-preview', question, options: cleaned, scheduled_close_at: closeAt || null }} disabled onVote={() => {}} />
        <p>{showResults ? 'Players can see final results after voting closes.' : 'Final results are visible in the Dev Panel.'}</p>
      </>}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
    <section className="cvd-panel">
      <h2>Poll results{result ? ` (${result.count})` : ''}</h2>
      {!result && !error && <p role="status">Loading polls…</p>}
      {result?.rows.length === 0 && <p>No polls yet.</p>}
      {result?.rows.map(poll => {
        const counts = poll.options.map((_, index) => tallies[poll.id]?.[index + 1] ?? 0);
        const total = counts.reduce((sum, count) => sum + count, 0);
        return <article className="cvd-panel" key={poll.id}>
          <h3>{poll.question}</h3>
          <p>{total ? `${total} ${total === 1 ? 'vote' : 'votes'}` : 'No votes yet'} · {pollClosed(poll) ? 'Closed' : 'Open'} · Published {date(poll.created_at)}</p>
          {insights[poll.id] && <details><summary>Turnout and votes over time</summary>
            <p>{insights[poll.id].eligible ? `${(100 * total / insights[poll.id].eligible).toFixed(1)}% of eligible accounts` : 'No eligible accounts'} · {insights[poll.id].eligible.toLocaleString()} accounts</p>
                      {!insights[poll.id].days.length && <p>Vote dates will appear here when a ballot is cast. Earlier votes may only appear in the total.</p>}
            <ul>{insights[poll.id].days.map(day => <li key={day.day}>{day.day} · {day.votes} {day.votes === 1 ? 'vote' : 'votes'}</li>)}</ul>
          </details>}
          {poll.scheduled_close_at && <p>Scheduled close {new Date(poll.scheduled_close_at).toLocaleString()}</p>}
          {total > 0 && <ul>{poll.options.map((option, index) => <li key={index}>{option} · <strong>{counts[index]}</strong> ({Math.round(counts[index] / total * 100)}%)</li>)}</ul>}
          {!pollClosed(poll) && <button type="button" onClick={() => ask({
            title: 'Close this poll?', description: 'Players will stop seeing this poll on the main menu. The results stay here.',
            confirmLabel: 'Close poll', onConfirm: async () => { await closePoll(poll.id); setRevision(value => value + 1); changed?.(); },
          })}>Close poll</button>}
        </article>;
      })}
      {result && <Pages page={page} count={result.count} busy={busy} onPage={next => { setResult(null); setPage(next); }} />}
    </section>
    {confirmation}
  </>;
}
