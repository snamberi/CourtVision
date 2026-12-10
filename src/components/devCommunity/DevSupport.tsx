import { useState } from 'react';
import { CASE_STATUSES, PRIORITIES, deskDate, type CaseReply, type SavedReply, type SupportCase } from '../../cloud/communityDesk';
import { DeskStatus } from './DeskStatus';
import { useDeskAction, useDeskQuery } from './useDesk';

interface Inbox { cases: SupportCase[]; replies: SavedReply[] }

export function DevSupport({ refresh, changed }: { refresh: number; changed: () => void }) {
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(0);
  const [selection, setSelection] = useState<string | null>(null);
  const query = useDeskQuery<Inbox>('cases', { q: search, status: filter, page }, refresh);
  const cases = query.value?.cases.slice(0, 25) ?? [];
  const selected = cases.find(item => item.id === selection);
  return <div className="cvd-desk-stack">
    <section className="cvd-panel">
      <h2>Support inbox</h2>
      <form className="cvd-formrow" onSubmit={e => { e.preventDefault(); setSearch(input.trim()); setPage(0); setSelection(null); }}>
        <input value={input} onChange={e => setInput(e.target.value)} maxLength={100} aria-label="Search support cases" placeholder="Search cases and replies" />
        <button>Search</button>
      </form>
      <label>Status<select value={filter} onChange={e => { setFilter(e.target.value); setPage(0); setSelection(null); }}>
        <option value="">All statuses</option>{CASE_STATUSES.map(status => <option key={status}>{status}</option>)}
      </select></label>
      <DeskStatus error={query.error} loading={!query.value} retry={query.reload} />
      {query.value && !cases.length && <p>No matching support cases.</p>}
      <ul className="cvd-desk-list">{cases.map(item => <li key={item.id}>
        <button type="button" aria-pressed={selection === item.id} onClick={() => setSelection(item.id)}>
          <strong>{item.subject}</strong><small>{item.username ? `@${item.username} · ` : ''}{item.status} · {item.priority}{item.duplicate_of ? ' · Duplicate' : ''}</small>
        </button>
      </li>)}</ul>
      {query.value && <div className="cvd-formrow">
        <button disabled={page === 0} onClick={() => { setPage(n => n - 1); setSelection(null); }}>Previous</button>
        <span>Page {page + 1}</span>
        <button disabled={query.value.cases.length < 26} onClick={() => { setPage(n => n + 1); setSelection(null); }}>Next</button>
      </div>}
    </section>
    {selected && query.value && <SupportEditor key={selected.id} item={selected} cases={cases} saved={query.value.replies} reload={() => { query.reload(); changed(); }} />}
    <ReplyTemplates replies={query.value?.replies ?? []} reload={query.reload} />
  </div>;
}

function SupportEditor({ item, cases, saved, reload }: { item: SupportCase; cases: SupportCase[]; saved: SavedReply[]; reload: () => void }) {
  const [status, setStatus] = useState(item.status);
  const [priority, setPriority] = useState(item.priority);
  const [tags, setTags] = useState(item.tags);
  const [duplicate, setDuplicate] = useState(item.duplicate_of ?? '');
  const [duplicateLabel, setDuplicateLabel] = useState('Previously linked case');
  const [reply, setReply] = useState('');
  const [candidate, setCandidate] = useState('');
  const [candidateQuery, setCandidateQuery] = useState('');
  const thread = useDeskQuery<CaseReply[]>('case_thread', { id: item.id });
  const action = useDeskAction(() => { reload(); thread.reload(); });
  return <section className="cvd-panel">
    <h2>{item.subject}</h2>
    <p><strong>{item.username ? `@${item.username}` : 'Former player'}</strong> · {item.category} · {deskDate(item.created_at)}</p>
    <p className="cvd-desk-copy">{item.message}</p>
    <form onSubmit={e => {
      e.preventDefault();
      void action.run('case_update', { id: item.id, status, priority, tags, duplicate_of: duplicate || null }, 'Case saved.');
    }}>
      <fieldset disabled={action.busy}>
        <legend>Case details</legend>
        <div className="cvd-fields">
          <label>Status<select value={status} onChange={e => setStatus(e.target.value as SupportCase['status'])}>{CASE_STATUSES.map(s => <option key={s}>{s}</option>)}</select></label>
          <label>Priority<select value={priority} onChange={e => setPriority(e.target.value as SupportCase['priority'])}>{PRIORITIES.map(p => <option key={p}>{p}</option>)}</select></label>
        </div>
        <label>Tags<input value={tags} maxLength={120} placeholder="e.g. sync, career, mobile" onChange={e => setTags(e.target.value)} /></label>
        <label>Duplicate of<select value={duplicate} onChange={e => setDuplicate(e.target.value)}>
          <option value="">Primary case</option>
          {duplicate && !cases.some(c => c.id === duplicate) && <option value={duplicate}>{duplicateLabel}</option>}
          {cases.filter(c => c.id !== item.id && !c.duplicate_of).map(c => <option key={c.id} value={c.id}>{c.subject}</option>)}
        </select></label>
        <details>
          <summary>Find another primary case</summary>
          <div className="cvd-formrow">
            <input aria-label="Find primary case" maxLength={100} value={candidate} onChange={e => setCandidate(e.target.value)} />
            <button type="button" disabled={!candidate.trim()} onClick={() => setCandidateQuery(candidate.trim())}>Find case</button>
          </div>
          {candidateQuery && <DuplicateCandidates search={candidateQuery} exclude={item.id} pick={target => {
            setDuplicate(target.id);
            setDuplicateLabel(target.subject);
            setCandidateQuery('');
          }} />}
        </details>
        <button>Save case</button>
      </fieldset>
    </form>
    <h3>Conversation</h3>
    <DeskStatus error={thread.error} loading={!thread.value} retry={thread.reload} />
    {thread.value?.length === 0 && <p>No replies yet.</p>}
    <ol className="cvd-desk-thread">{thread.value?.map(message => <li key={message.id}>
      <small>{message.staff ? 'Support' : 'Player'}{message.username ? ` · @${message.username}` : ''} · {deskDate(message.created_at)}</small>
      <p className="cvd-desk-copy">{message.body}</p>
    </li>)}</ol>
    <form onSubmit={async e => {
      e.preventDefault();
      if (await action.run('case_reply', { id: item.id, body: reply }, 'Reply sent privately.')) setReply('');
    }}>
      <fieldset disabled={action.busy}>
        <legend>Reply to player</legend>
        {saved.length > 0 && <label>Use a saved reply<select value="" onChange={e => setReply(saved.find(r => r.id === e.target.value)?.body ?? reply)}>
          <option value="">Choose a template</option>{saved.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select></label>}
        <label>Message<textarea required maxLength={2000} value={reply} onChange={e => setReply(e.target.value)} /></label>
        <button className="cvd-primary" disabled={!reply.trim()}>Send reply</button>
      </fieldset>
    </form>
    <DeskStatus error={action.error} status={action.status} />
  </section>;
}

function DuplicateCandidates({ search, exclude, pick }: { search: string; exclude: string; pick: (item: SupportCase) => void }) {
  const query = useDeskQuery<Inbox>('cases', { q: search, page: 0 });
  const matches = query.value?.cases.filter(c => c.id !== exclude && !c.duplicate_of);
  return <>
    <DeskStatus error={query.error} loading={!query.value} retry={query.reload} />
    {matches?.length === 0 && <p>No matching primary cases.</p>}
    <ul className="cvd-desk-list">{matches?.map(item => <li key={item.id}>
      <button type="button" onClick={() => pick(item)}>{item.subject}{item.username ? ` · @${item.username}` : ''}</button>
    </li>)}</ul>
  </>;
}

function ReplyTemplates({ replies, reload }: { replies: SavedReply[]; reload: () => void }) {
  const [label, setLabel] = useState('');
  const [id, setId] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const action = useDeskAction(reload);
  return <details className="cvd-panel">
    <summary>Saved replies</summary>
    <form onSubmit={async e => {
      e.preventDefault();
      if (await action.run('reply_save', { id, label, body }, 'Template saved.')) { setId(null); setLabel(''); setBody(''); }
    }}>
      <fieldset disabled={action.busy}>
        <legend>Reply template</legend>
        <label>Name<input value={label} maxLength={60} required onChange={e => setLabel(e.target.value)} /></label>
        <label>Message<textarea value={body} maxLength={2000} required onChange={e => setBody(e.target.value)} /></label>
        <button disabled={!label.trim() || !body.trim()}>Save template</button>
      </fieldset>
    </form>
    <ul className="cvd-desk-thread">{replies.map(reply => <li key={reply.id}>
      <div className="cvd-formrow"><strong>{reply.label}</strong><button onClick={() => { setId(reply.id); setLabel(reply.label); setBody(reply.body); }}>Edit</button>
        <button disabled={action.busy} onClick={() => { if (window.confirm(`Remove “${reply.label}”?`)) void action.run('reply_delete', { id: reply.id }, 'Template removed.'); }}>Remove</button></div>
    </li>)}</ul>
    <DeskStatus error={action.error} status={action.status} />
  </details>;
}
