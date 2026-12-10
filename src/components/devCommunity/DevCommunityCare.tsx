import { useState } from 'react';
import { deskDate, type DeskReport, type ModerationAction, type Spotlight } from '../../cloud/communityDesk';
import { holidayRun, HOLIDAYS } from '../../retention/holiday';
import { DeskStatus } from './DeskStatus';
import { useDeskAction, useDeskQuery } from './useDesk';

interface PlayerSearch { rows: { id: string; username: string | null }[] }
interface History {
  profile: { username: string | null; title: string | null; created_at: string; banned: boolean } | null;
  entries: { at: string; kind: string; title: string; actor: string | null; detail: string }[];
}
export function DevPlayerHistory({ refresh }: { refresh: number }) {
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [player, setPlayer] = useState('');
  return <section className="cvd-panel">
    <h2>Player history</h2>
    <form className="cvd-formrow" onSubmit={e => { e.preventDefault(); setPlayer(''); setSearch(input.trim()); }}>
      <input aria-label="GM name" placeholder="Search by GM name" value={input} maxLength={40} onChange={e => setInput(e.target.value)} />
      <button disabled={!input.trim()}>Search</button>
    </form>
    {search && <PlayerSelect search={search} selected={player} choose={setPlayer} refresh={refresh} />}
    {player && <PlayerHistory id={player} refresh={refresh} />}
  </section>;
}
function PlayerSelect({ search, selected, choose, refresh }: { search: string; selected: string; choose: (id: string) => void; refresh: number }) {
  const query = useDeskQuery<PlayerSearch>('players', { q: search }, refresh);
  return <>
    <DeskStatus error={query.error} loading={!query.value} retry={query.reload} />
    {query.value?.rows.length === 0 && <p>No matching players.</p>}
    {!!query.value?.rows.length && <label>Player<select value={selected} onChange={e => choose(e.target.value)}>
      <option value="">Choose a player</option>{query.value.rows.map(p => <option key={p.id} value={p.id}>{p.username ?? 'Unnamed player'}</option>)}
    </select></label>}
  </>;
}
function PlayerHistory({ id, refresh }: { id: string; refresh: number }) {
  const query = useDeskQuery<History>('history', { id }, refresh);
  const player = query.value?.profile;
  return <>
    <DeskStatus error={query.error} loading={!query.value} retry={query.reload} />
    {player && <><h3>@{player.username ?? 'Unnamed player'}{player.banned ? ' · Banned' : ''}</h3>
      <p>Joined {deskDate(player.created_at)}{player.title && ` · ${player.title}`}</p>
      {query.value?.entries.length === 0 && <p>No recorded actions for this player.</p>}
      <ul className="cvd-desk-thread">{query.value?.entries.map((entry, i) => <li key={`${entry.at}-${i}`}>
        <strong>{entry.kind} · {entry.title}</strong><small className="cvd-desk-block">{entry.actor ? `@${entry.actor}` : 'CourtVision'} · {deskDate(entry.at)}</small>
        <span>{entry.detail}</span>
      </li>)}</ul></>}
  </>;
}

type Appeal = Pick<ModerationAction, 'id' | 'kind' | 'reason' | 'ends_at' | 'appeal'> & { username: string | null; appealed_at: string };
export function DevModeration({ refresh, changed }: { refresh: number; changed: () => void }) {
  const query = useDeskQuery<{ reports: DeskReport[]; appeals: Appeal[] }>('moderation', {}, refresh);
  const [selectedReport, selectReport] = useState('');
  const [selectedAppeal, selectAppeal] = useState('');
  const [lastAction, setLastAction] = useState('');
  const report = query.value?.reports.find(r => r.id === selectedReport);
  const appeal = query.value?.appeals.find(a => a.id === selectedAppeal);
  const done = (message: string) => { setLastAction(message); query.reload(); changed(); };
  return <>
    <section className="cvd-panel">
      <h2>Reported messages and clans</h2>
      <DeskStatus error={query.error} loading={!query.value} retry={query.reload} />
      {query.value?.reports.length === 0 && <p>No open reports.</p>}
      <ul className="cvd-desk-list">{query.value?.reports.map(item => <li key={item.id}>
        <button aria-pressed={item.id === selectedReport} onClick={() => selectReport(item.id)}>
          <strong>{item.kind === 'chat' ? 'CourtChat' : 'Clan'} · {item.context_title}</strong><small>{deskDate(item.created_at)}</small>
        </button>
      </li>)}</ul>
      {report && <ReportReview key={report.id} report={report} done={done} />}
      <DeskStatus status={lastAction} />
    </section>
    <section className="cvd-panel">
      <h2>Appeals</h2>
      {query.value?.appeals.length === 0 && <p>No appeals awaiting review.</p>}
      <ul className="cvd-desk-list">{query.value?.appeals.map(item => <li key={item.id}>
        <button aria-pressed={item.id === selectedAppeal} onClick={() => selectAppeal(item.id)}>
          <strong>@{item.username ?? 'player'} · {item.kind}</strong><small>{deskDate(item.appealed_at)}</small>
        </button>
      </li>)}</ul>
      {appeal && <AppealReview key={appeal.id} appeal={appeal} done={done} />}
    </section>
  </>;
}
function ReportReview({ report, done }: { report: DeskReport; done: (message: string) => void }) {
  const [kind, setKind] = useState<'Dismiss' | 'Warning' | 'Chat mute'>('Dismiss');
  const [reason, setReason] = useState('');
  const [minutes, setMinutes] = useState('60');
  const action = useDeskAction(() => {});
  return <article className="cvd-desk-thread">
    <h3>{report.context_title}</h3>
    <small>Reported by @{report.reporter ?? 'former player'}{report.subject_name ? ` · Account @${report.subject_name}` : ''}</small>
    <blockquote className="cvd-desk-copy">{report.context_body || 'No public description.'}</blockquote>
    <p className="cvd-desk-copy"><b>Report reason</b><br />{report.reason}</p>
    <form onSubmit={async e => {
      e.preventDefault();
      if (!window.confirm(`${kind} for this report?`)) return;
      if (await action.run('moderate', { id: report.id, action: kind, reason, minutes: Number(minutes) }, 'Report resolved.')) done('Report resolved.');
    }}>
      <fieldset disabled={action.busy}>
        <legend>Resolve report</legend>
        <label>Action<select value={kind} onChange={e => setKind(e.target.value as typeof kind)}>
          <option>Dismiss</option><option>Warning</option><option>Chat mute</option>
        </select></label>
        <label>Reason{kind === 'Dismiss' ? ' (optional)' : ''}<textarea value={reason} required={kind !== 'Dismiss'} minLength={kind === 'Dismiss' ? 0 : 3} maxLength={600} onChange={e => setReason(e.target.value)} /></label>
        {kind === 'Chat mute' && <label>Mute duration in minutes<input type="number" min={1} max={43200} step={1} required value={minutes} onChange={e => setMinutes(e.target.value)} /></label>}
        <button className="cvd-primary" disabled={kind !== 'Dismiss' && (!report.subject_user || reason.trim().length < 3)}>Review &amp; resolve</button>
      </fieldset>
    </form>
    <DeskStatus error={action.error} />
  </article>;
}
function AppealReview({ appeal, done }: { appeal: Appeal; done: (message: string) => void }) {
  const [status, setStatus] = useState<'Upheld' | 'Overturned'>('Upheld');
  const [note, setNote] = useState('');
  const action = useDeskAction(() => {});
  return <form onSubmit={async e => {
    e.preventDefault();
    if (!window.confirm(`${status === 'Upheld' ? 'Uphold' : 'Overturn'} this action?`)) return;
    if (await action.run('appeal_decision', { id: appeal.id, status, note }, 'Appeal reviewed.')) done('Appeal reviewed.');
  }}>
    <fieldset disabled={action.busy}>
      <legend>Appeal from @{appeal.username}</legend>
      <p className="cvd-desk-copy"><b>Moderation reason</b><br />{appeal.reason}</p>
      <p className="cvd-desk-copy"><b>Player’s appeal</b><br />{appeal.appeal}</p>
      <label>Decision<select value={status} onChange={e => setStatus(e.target.value as typeof status)}><option>Upheld</option><option>Overturned</option></select></label>
      <label>Reply to player<textarea maxLength={600} value={note} onChange={e => setNote(e.target.value)} /></label>
      <button className="cvd-primary">Review &amp; send decision</button>
    </fieldset>
    <DeskStatus error={action.error} />
  </form>;
}

interface GiveawayRun { title: string; created_at: string; eligible: number; delivered: number; claimed: number; failed: number }
interface EventStats { start: string; end: string; before: string; tracking_since: string; players: number; previous_players: number; returning: number; seconds: number; previous_seconds: number }
export function DevCommunityResults({ refresh, openGifts }: { refresh: number; openGifts: () => void }) {
  const query = useDeskQuery<{ eligible: number; runs: GiveawayRun[] }>('giveaways', {}, refresh);
  const [preview, setPreview] = useState(false);
  const [selectedFailure, setSelectedFailure] = useState<string | null>(null);
  return <>
    <section className="cvd-panel">
      <h2>Giveaway results</h2>
      <DeskStatus error={query.error} loading={!query.value} retry={query.reload} />
      {query.value && <p><b>{query.value.eligible.toLocaleString()}</b> registered accounts eligible for a new giveaway.</p>}
      <div className="cvd-formrow"><button aria-expanded={preview} onClick={() => setPreview(!preview)}>{preview ? 'Close preview' : 'Preview eligible accounts'}</button>
        <button onClick={openGifts}>Open Gifts</button></div>
      {preview && <EligibleAccounts />}
      {query.value?.runs.length === 0 && <p>No giveaways published yet.</p>}
      {!!query.value?.runs.length && <div className="cvd-tablewrap"><table><thead><tr><th>Giveaway</th><th>Eligible at launch</th><th>Delivered records</th><th>Claimed</th><th>Pending</th><th>Removed</th><th>Claim issues</th></tr></thead>
        <tbody>{query.value.runs.map(run => <tr key={run.created_at}>
          <td><b>{run.title}</b><small className="cvd-desk-block">{deskDate(run.created_at)}</small></td>
          <td>{run.eligible.toLocaleString()}</td><td>{run.delivered.toLocaleString()}</td><td>{run.claimed.toLocaleString()}</td><td>{(run.delivered - run.claimed).toLocaleString()}</td>
          <td>{Math.max(0, run.eligible - run.delivered).toLocaleString()}</td>
          <td>{run.failed ? <button onClick={() => setSelectedFailure(selectedFailure === run.created_at ? null : run.created_at)}>{run.failed} issues</button> : '0'}</td>
        </tr>)}</tbody>
      </table></div>}
      {selectedFailure && <ClaimIssues at={selectedFailure} refresh={refresh} />}
    </section>
    <EventActivity refresh={refresh} />
  </>;
}
function EligibleAccounts() {
  const [value, setValue] = useState('');
  const [q, setQ] = useState('');
  const query = useDeskQuery<{ username: string | null; created_at: string }[]>('eligible', { q });
  return <section aria-label="Eligible account preview">
    <form className="cvd-formrow" onSubmit={e => { e.preventDefault(); setQ(value.trim()); }}>
      <input aria-label="Search eligible accounts" value={value} onChange={e => setValue(e.target.value)} placeholder="GM name" />
      <button>Search</button>
    </form>
    <DeskStatus error={query.error} loading={!query.value} retry={query.reload} />
    {query.value && <><p>Up to 100 matching accounts.</p>{query.value.length ? <ul className="cvd-desk-chips">{query.value.map((item, i) =>
      <li key={i}>{item.username ? `@${item.username}` : 'Unnamed account'}</li>)}</ul> : <p>No matching accounts.</p>}</>}
  </section>;
}
function ClaimIssues({ at, refresh }: { at: string; refresh: number }) {
  const query = useDeskQuery<{ gift_id: string; username: string | null; stage: string; updated_at: string }[]>('claim_issues', { at }, refresh);
  return <section><h3>Unresolved claim issues</h3>
    <DeskStatus error={query.error} loading={!query.value} retry={query.reload} />
    {query.value?.length === 0 && <p>No unresolved issues for this giveaway.</p>}
    <ul>{query.value?.map(issue => <li key={issue.gift_id}>@{issue.username ?? 'player'} · {issue.stage} · {deskDate(issue.updated_at)}</li>)}</ul>
  </section>;
}
function EventActivity({ refresh }: { refresh: number }) {
  const year = new Date().getUTCFullYear();
  const events = [year - 1, year, year + 1].flatMap(y => HOLIDAYS.map(event => holidayRun(event.id, y)))
    .filter(run => +run.start <= Date.now()).sort((a, b) => +b.start - +a.start);
  const [event, setEvent] = useState(events[0]?.key ?? '');
  const run = events.find(item => item.key === event);
  return <section className="cvd-panel"><h2>Event activity</h2>
    <label>Event<select value={event} onChange={e => setEvent(e.target.value)}>
      {events.map(item => <option key={item.key} value={item.key}>{item.holiday.name} {item.year}</option>)}
    </select></label>
    {run && <EventComparison start={run.start.toISOString().slice(0, 10)} end={run.end.toISOString().slice(0, 10)} refresh={refresh} />}
  </section>;
}
function EventComparison({ start, end, refresh }: { start: string; end: string; refresh: number }) {
  const query = useDeskQuery<EventStats>('event_activity', { start, end }, refresh);
  const s = query.value;
  const hours = (n: number) => (n / 3600).toLocaleString(undefined, { maximumFractionDigits: 1 });
  return <>
    <DeskStatus error={query.error} loading={!s} retry={query.reload} />
    {s && <>
      <p>Play tracked from {deskDate(s.tracking_since)}. Full and partial UTC days are compared against the same number of days immediately before the event.</p>
      {s.before < s.tracking_since.slice(0, 10) && <p className="cvd-note">This comparison includes dates before tracking began.</p>}
      <div className="cvd-tablewrap"><table><thead><tr><th>Measure</th><th>During event</th><th>Before event</th></tr></thead><tbody>
        <tr><td>Players who logged play</td><td>{s.players}</td><td>{s.previous_players}</td></tr>
        <tr><td>Hours played</td><td>{hours(s.seconds)}</td><td>{hours(s.previous_seconds)}</td></tr>
      </tbody></table></div>
      <p><b>{s.returning}</b> players logged play in both periods.</p>
    </>}
  </>;
}

interface Nomination extends Spotlight { status: 'Pending' | 'Featured' | 'Archived'; sender: string | null; created_at: string }
export function DevSpotlights({ refresh, changed }: { refresh: number; changed: () => void }) {
  const query = useDeskQuery<Nomination[]>('nominations', {}, refresh);
  const [selected, setSelected] = useState('');
  const nomination = query.value?.find(row => row.id === selected);
  return <section className="cvd-panel">
    <h2>Spotlight nominations</h2>
    <DeskStatus error={query.error} loading={!query.value} retry={query.reload} />
    {query.value?.length === 0 && <p>No nominations yet. Players can nominate a GM from the main menu.</p>}
    <ul className="cvd-desk-list">{query.value?.map(row => <li key={row.id}>
      <button aria-pressed={row.id === selected} onClick={() => setSelected(row.id)}>
        <strong>{row.title}</strong><small>{row.category} · @{row.username} · {row.status}</small>
      </button>
    </li>)}</ul>
    {nomination && <SpotlightEditor key={nomination.id} item={nomination} refresh={() => { query.reload(); changed(); }} />}
  </section>;
}
function SpotlightEditor({ item, refresh }: { item: Nomination; refresh: () => void }) {
  const [title, setTitle] = useState('');
  const action = useDeskAction(refresh);
  return <article className="cvd-desk-thread">
    <h3>{item.title}</h3><small>Nominated by @{item.sender ?? 'former player'} · {deskDate(item.created_at)}</small>
    <p className="cvd-desk-copy">{item.story}</p>{item.link && <a href={`/${item.link}`} target="_blank" rel="noopener">Preview linked CourtVision screen</a>}
    <form onSubmit={e => {
      e.preventDefault();
      const description = title.trim() ? `Feature this nomination and set @${item.username}’s custom title to “${title.trim()}”?` : 'Feature this nomination on the main menu?';
      if (window.confirm(description)) void action.run('spotlight', { id: item.id, status: 'Featured', title_reward: title }, 'Spotlight published.');
    }}>
      <fieldset disabled={action.busy}>
        <legend>Publish spotlight</legend>
        <label>Custom title reward (optional)<input value={title} maxLength={120} onChange={e => setTitle(e.target.value)} /></label>
        <div className="cvd-formrow">
          <button className="cvd-primary">{item.status === 'Featured' ? 'Feature again' : 'Review & feature'}</button>
          {item.status !== 'Archived' && <button type="button" onClick={() => { if (window.confirm('Archive this nomination?')) void action.run('spotlight', { id: item.id, status: 'Archived' }, 'Nomination archived.'); }}>Archive</button>}
        </div>
      </fieldset>
    </form>
    <DeskStatus error={action.error} status={action.status} />
  </article>;
}
