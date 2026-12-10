import { useEffect, useState } from 'react';
import { CASE_STATUSES, deskDate, deskPlayer, loadCommunityFeed, SPOTLIGHT_CATEGORIES, type CaseReply, type CommunityFeed, type ModerationAction, type SpotlightCategory, type SupportCase } from '../../cloud/communityDesk';
import { cloudEnabled } from '../../cloud/account';
import { openSignIn } from '../../cloud/signIn';

const errorText = (error: unknown) => error instanceof Error ? error.message : 'Try again in a moment.';

export function useCommunityFeed(refresh: boolean) {
  const [feed, setFeed] = useState<CommunityFeed | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!cloudEnabled) return;
    let active = true;
    void loadCommunityFeed().then(value => {
      if (active) { setFeed(value); setError(''); }
    }, problem => { if (active) setError(errorText(problem)); });
    return () => { active = false; };
  }, [refresh, revision]);
  return { feed, error, retry: () => setRevision(v => v + 1) };
}

export function CommunityPanel({ userId, feed, error, onRetry, onClose, initialView = 'Roadmap' }: {
  userId: string | null; feed: CommunityFeed | null; error: string; onRetry: () => void; onClose: () => void;
  initialView?: 'Roadmap' | 'Spotlights';
}) {
  const [view, setView] = useState<'Roadmap' | 'Spotlights' | 'Moderation'>(initialView);
  const tabs = ['Roadmap', 'Spotlights', 'Moderation'] as const;
  return <div className="player-voice-form community-panel">
    <nav aria-label="Community views" className="community-view-buttons">
      {tabs.map(tab => <button key={tab} type="button" aria-pressed={tab === view} className={tab === view ? 'primary' : undefined} onClick={() => setView(tab)}>{tab}</button>)}
    </nav>
    {view !== 'Moderation' && error && <p role="alert">{error} <button onClick={onRetry}>Retry</button></p>}
    {view !== 'Moderation' && !feed && !error && <p role="status">Loading community updates…</p>}
    {view === 'Roadmap' && <>
      <h3>You voted, we built it</h3>
      {feed?.roadmap.length === 0 && <p>Poll follow-ups will appear here.</p>}
      {feed?.roadmap.map(item => <article className="community-entry" key={item.poll_id}>
        <small>{item.status}</small><h4>{item.choice}</h4><p>{item.question}</p>
        {item.note && <p className="community-copy">{item.note}</p>}
        {item.release && <a href={`#/updates/${item.release}`} onClick={onClose}>Update {item.release} notes</a>}
      </article>)}
    </>}
    {view === 'Spotlights' && <>
      <h3>Community spotlights</h3>
      {feed?.spotlights.length === 0 && <p>Player spotlights will appear here.</p>}
      {feed?.spotlights.map(item => <article className="community-entry" key={item.id}>
        <small>{item.category} · @{item.username}</small><h4>{item.title}</h4><p className="community-copy">{item.story}</p>
        {item.link && <a href={item.link} onClick={onClose}>Open in CourtVision</a>}
      </article>)}
      {userId ? <NominationForm key={userId} /> : <button className="primary" onClick={openSignIn}>Sign in to nominate a player</button>}
    </>}
    {view === 'Moderation' && (userId ? <MyModeration key={userId} /> : <button className="primary" onClick={openSignIn}>Sign in to view your moderation history</button>)}
  </div>;
}

function NominationForm() {
  const [username, setUsername] = useState('');
  const [category, setCategory] = useState<SpotlightCategory>('Career');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  return <details className="community-entry">
    <summary>Nominate a GM</summary>
    <form className="player-voice-form" onSubmit={async e => {
      e.preventDefault();
      const internal = link.trim().replace(/^https:\/\/(www\.)?courtvisiongame\.com\//i, '');
      if (internal && !/^#\/[A-Za-z0-9/_?=&.%~+-]{1,700}$/.test(internal)) {
        setError('Use a CourtVision link. You can also leave it blank.');
        return;
      }
      setBusy(true); setError(''); setStatus('');
      try {
        await deskPlayer('nominate', { username, category, title, body, link: internal });
        setUsername(''); setTitle(''); setBody(''); setLink(''); setStatus('Nomination sent for review.');
      } catch (problem) { setError(errorText(problem)); }
      finally { setBusy(false); }
    }}>
      <label>GM name<input required maxLength={30} value={username} onChange={e => setUsername(e.target.value)} /></label>
      <label>Category<select value={category} onChange={e => setCategory(e.target.value as SpotlightCategory)}>{SPOTLIGHT_CATEGORIES.map(type => <option key={type}>{type}</option>)}</select></label>
      <label>Title<input required minLength={3} maxLength={100} value={title} onChange={e => setTitle(e.target.value)} /></label>
      <label>What should we feature?<textarea required minLength={10} maxLength={700} value={body} onChange={e => setBody(e.target.value)} /></label>
      <label>CourtVision link (optional)<input maxLength={735} value={link} onChange={e => setLink(e.target.value)} /></label>
      <button className="primary" disabled={busy}>Send nomination</button>
      {status && <p role="status">{status}</p>}{error && <p role="alert">{error}</p>}
    </form>
  </details>;
}

function MyModeration() {
  const [rows, setRows] = useState<ModerationAction[] | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    void deskPlayer<ModerationAction[]>('my_actions').then(value => { if (active) { setError(''); setRows(value); } },
      problem => { if (active) setError(errorText(problem)); });
    return () => { active = false; };
  }, [revision]);
  return <>
    <h3>Your moderation history</h3>
    {!rows && !error && <p role="status">Loading…</p>}
    {error && <p role="alert">{error} <button onClick={() => setRevision(v => v + 1)}>Retry</button></p>}
    {rows?.length === 0 && <p>You have no moderation actions.</p>}
    {rows?.map(item => <article className="community-entry" key={item.id}>
      <h4>{item.kind}{item.revoked_at ? ' · Overturned' : ''}</h4>
      <small>{deskDate(item.created_at)}{item.ends_at && !item.revoked_at ? ` · Ends ${deskDate(item.ends_at)}` : ''}</small>
      <p className="community-copy">{item.reason}</p>
      {item.appeal ? <><p><b>{item.decision ?? 'Appeal under review'}</b></p>{item.decision_note && <p className="community-copy">{item.decision_note}</p>}</>
        : <AppealForm id={item.id} onSent={() => setRevision(v => v + 1)} />}
    </article>)}
  </>;
}

function AppealForm({ id, onSent }: { id: string; onSent: () => void }) {
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return <details><summary>Appeal this action</summary>
    <form className="player-voice-form" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setError('');
      try { await deskPlayer('appeal', { id, body }); setBody(''); onSent(); }
      catch (problem) { setError(errorText(problem)); }
      finally { setBusy(false); }
    }}>
      <label>Why should this be reviewed?<textarea value={body} onChange={e => setBody(e.target.value)} required minLength={3} maxLength={1200} /></label>
      <button disabled={busy || body.trim().length < 3}>Submit appeal</button>
      {error && <p role="alert">{error}</p>}
    </form>
  </details>;
}

export function MySupportRequests() {
  const [rows, setRows] = useState<SupportCase[] | null>(null);
  const [selected, setSelected] = useState('');
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    void deskPlayer<SupportCase[]>('my_cases').then(data => { if (active) { setRows(data); setError(''); } },
      problem => { if (active) setError(errorText(problem)); });
    return () => { active = false; };
  }, [revision]);
  return <div className="player-voice-form">
    <h3>My support requests</h3>
    <label>Status<select value={filter} onChange={e => { setFilter(e.target.value); setSelected(''); }}>
      <option value="">All statuses</option>{CASE_STATUSES.map(s => <option key={s}>{s}</option>)}
    </select></label>
    {error && <p role="alert">{error} <button onClick={() => setRevision(v => v + 1)}>Retry</button></p>}
    {!rows && !error && <p role="status">Loading…</p>}
    {rows?.length === 0 && <p>You haven’t sent a support request yet.</p>}
    {rows?.filter(row => !filter || row.status === filter).map(row => <article className="community-entry" key={row.id}>
      <button aria-expanded={selected === row.id} onClick={() => setSelected(selected === row.id ? '' : row.id)}>{row.subject}</button>
      <small>{row.status} · {deskDate(row.created_at)}</small>
      {selected === row.id && <CaseConversation item={row} />}
    </article>)}
  </div>;
}

function CaseConversation({ item }: { item: SupportCase }) {
  const [thread, setThread] = useState<CaseReply[] | null>(null);
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    void deskPlayer<CaseReply[]>('case_thread', { id: item.id }).then(value => { if (active) { setError(''); setThread(value); } },
      problem => { if (active) setError(errorText(problem)); });
    return () => { active = false; };
  }, [item.id, revision]);
  return <>
    <p className="community-copy">{item.message}</p>
    {!thread && !error && <p role="status">Loading conversation…</p>}
    {thread?.map(reply => <div key={reply.id} className="community-thread-reply"><small>{reply.staff ? 'CourtVision support' : 'You'} · {deskDate(reply.created_at)}</small><p className="community-copy">{reply.body}</p></div>)}
    {item.status !== 'Resolved' && <form className="player-voice-form" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setError('');
      try { await deskPlayer('case_reply', { id: item.id, body }); setBody(''); setRevision(v => v + 1); }
      catch (problem) { setError(errorText(problem)); }
      finally { setBusy(false); }
    }}>
      <label>Reply<textarea value={body} onChange={e => setBody(e.target.value)} maxLength={2000} required /></label>
      <button disabled={busy || !body.trim()}>Send reply</button>
    </form>}
    {error && <p role="alert">{error}</p>}
  </>;
}
