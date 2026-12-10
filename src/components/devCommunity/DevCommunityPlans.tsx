import { useState } from 'react';
import { deskDate, ROADMAP_STATUSES, type RoadmapStatus } from '../../cloud/communityDesk';
import { describeAbilityBoost, type BoostKind } from '../../profile/devBoosts';
import { combinedRewardMultiplier, MULTIPLIER_LABELS, multiplierIsActive, type MultiplierKind, type RewardMultiplier } from '../../profile/rewardMultipliers';
import { eventNameForKey, holidayRun, HOLIDAYS } from '../../retention/holiday';
import { DevPolls } from '../DevPlayerVoice';
import { DeskStatus } from './DeskStatus';
import { useDeskAction, useDeskQuery } from './useDesk';

interface RoadmapPoll {
  id: string; question: string; options: string[]; closed_at: string | null;
  status: RoadmapStatus | null; option_number: number | null; note: string | null; release: string | null; votes: Record<number, number> | null;
}

export function DevRoadmap({ refresh }: { refresh: number }) {
  const [showPolls, setShowPolls] = useState(false);
  const [selected, setSelected] = useState('');
  const query = useDeskQuery<RoadmapPoll[]>('roadmap_list', {}, refresh);
  const poll = query.value?.find(p => p.id === selected);
  return <>
    <section className="cvd-panel">
      <h2>Poll follow-ups</h2>
      <p>Publish a response to a poll on the public Community board. Players can follow it through to the update notes.</p>
      <label>Poll<select value={selected} onChange={e => setSelected(e.target.value)}>
        <option value="">Choose a poll</option>
        {query.value?.map(p => <option key={p.id} value={p.id}>{p.question}{p.status ? ` · ${p.status}` : ''}</option>)}
      </select></label>
      <DeskStatus error={query.error} loading={!query.value} retry={query.reload} />
      {query.value?.length === 0 && <p>Publish a poll to create your first follow-up.</p>}
      {poll && <RoadmapEditor key={poll.id} poll={poll} refresh={query.reload} />}
    </section>
    <details className="cvd-panel" onToggle={e => setShowPolls(e.currentTarget.open)}>
      <summary>Publish and manage polls</summary>
      {showPolls && <DevPolls refresh={refresh} changed={query.reload} />}
    </details>
  </>;
}

function RoadmapEditor({ poll, refresh }: { poll: RoadmapPoll; refresh: () => void }) {
  const first = poll.options.reduce((best, _, i) => (poll.votes?.[i + 1] ?? 0) > (poll.votes?.[best] ?? 0) ? i + 1 : best, 1);
  const [choice, setChoice] = useState(poll.option_number ?? first);
  const [status, setStatus] = useState<RoadmapStatus>(poll.status ?? 'Under review');
  const [note, setNote] = useState(poll.note ?? '');
  const [release, setRelease] = useState(poll.release ?? '');
  const action = useDeskAction(refresh);
  return <form onSubmit={e => {
    e.preventDefault();
    void action.run('roadmap_save', { id: poll.id, option_number: choice, status, note, release }, 'Public follow-up saved.');
  }}>
    <fieldset disabled={action.busy}>
      <legend>{poll.closed_at ? 'Closed poll' : 'Open poll'}</legend>
      <label>Poll option<select value={choice} onChange={e => setChoice(Number(e.target.value))}>
        {poll.options.map((option, i) => <option key={i} value={i + 1}>{option} · {poll.votes?.[i + 1] ?? 0} votes</option>)}
      </select></label>
      <label>Status<select value={status} onChange={e => setStatus(e.target.value as RoadmapStatus)}>{ROADMAP_STATUSES.map(s => <option key={s}>{s}</option>)}</select></label>
      <label>Public note<textarea maxLength={600} value={note} onChange={e => setNote(e.target.value)} /></label>
      <label>Update number (optional)<input placeholder="50.1" maxLength={6} pattern="[0-9]{1,3}([.][0-9]{1,2})?" value={release} onChange={e => setRelease(e.target.value)} /></label>
      <div className="cvd-formrow"><button className="cvd-primary">Publish follow-up</button>
        {poll.status && <button type="button" onClick={() => { if (window.confirm('Hide this public follow-up?')) void action.run('roadmap_hide', { id: poll.id }, 'Follow-up hidden.'); }}>Hide follow-up</button>}
      </div>
    </fieldset>
    <DeskStatus error={action.error} status={action.status} />
  </form>;
}

type PlanKind = 'Giveaway' | 'Poll' | 'Announcement';
type CalendarTool = 'Gifts' | 'Luck override' | 'Polls';
interface CalendarEntry {
  id: string; kind: string; title: string; starts_at: string; expires_at: string | null; target: string | null;
  username: string | null; factor: number | null; event_key: string | null; state: 'Live schedule' | 'Published' | 'Draft' | 'Event';
}
const dInput = (date: Date) => new Date(+date - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
function entryTitle(item: CalendarEntry): string {
  if (item.kind === 'Multiplier') return `${item.factor}× ${MULTIPLIER_LABELS[item.title as MultiplierKind]}`;
  if (item.kind === 'Ability') return describeAbilityBoost({ kind: item.title as BoostKind, amount: item.factor ?? 1 });
  return item.title;
}
function plannedTool(kind: string): CalendarTool {
  if (kind === 'Giveaway') return 'Gifts';
  return kind === 'Poll' ? 'Polls' : 'Luck override';
}

export function DevCommunityCalendar({ refresh, openTool }: { refresh: number; openTool: (tool: CalendarTool) => void }) {
  const [showPast, setShowPast] = useState(false);
  const [kind, setKind] = useState<PlanKind>('Giveaway');
  const [title, setTitle] = useState('');
  const [start, setStart] = useState('');
  const [plan, setPlan] = useState<string | null>(null);
  const [previewAt, setPreviewAt] = useState(() => dInput(new Date()));
  const [audience, setAudience] = useState('');
  const [proposedKind, setProposedKind] = useState<MultiplierKind>('luck');
  const [proposedFactor, setProposedFactor] = useState('');
  const query = useDeskQuery<CalendarEntry[]>('calendar', {}, refresh);
  const action = useDeskAction(query.reload);
  const now = Date.now(), year = new Date(now).getUTCFullYear();
  const horizon = now + 90 * 86_400_000;
  const builtIn: CalendarEntry[] = [year - 1, year, year + 1].flatMap(y => HOLIDAYS.map(h => holidayRun(h.id, y)))
    .filter(run => +run.end >= now - 14 * 86_400_000 && +run.start < horizon)
    .map(run => ({ id: run.key, kind: 'Event', title: run.holiday.name, starts_at: run.start.toISOString(),
      expires_at: run.end.toISOString(), target: null, username: null, factor: null, event_key: run.key, state: 'Event' }));
  const entries = [...(query.value ?? []), ...builtIn].filter(item => showPast || (
    item.state !== 'Published' && (item.expires_at === null || Date.parse(item.expires_at) > now)
  )).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const multipliers = (query.value ?? []).filter(row => row.kind === 'Multiplier');
  const timed = (query.value ?? []).filter(row => row.kind === 'Multiplier' || row.kind === 'Ability');
  const players = [...new Map(timed.filter(r => r.target).map(r => [r.target, r.username])).entries()];
  const at = Date.parse(previewAt);
  const pool = multipliers
    .filter(row => row.target === null || row.target === audience)
    .map(row => ({ id: row.id, kind: row.title as MultiplierKind, factor: row.factor ?? 1,
      starts_at: row.starts_at, expires_at: row.expires_at, event_key: row.event_key } satisfies RewardMultiplier))
    .filter(boost => multiplierIsActive(boost, at));
  const factor = Number(proposedFactor);
  if (Number.isFinite(at) && factor >= 1.01 && factor <= 100) {
    pool.push({ id: 'preview', kind: proposedKind, factor, starts_at: new Date(at).toISOString(), expires_at: null, event_key: null });
  }
  const types = [...new Set(pool.map(r => r.kind))];
  const currentAbilities = new Map<BoostKind, number>();
  for (const row of timed) {
    if (row.kind !== 'Ability' || (row.target && row.target !== audience) || !(Date.parse(row.starts_at) <= at)
      || (row.expires_at && Date.parse(row.expires_at) <= at)) continue;
    const type = row.title as BoostKind;
    currentAbilities.set(type, Math.max(currentAbilities.get(type) ?? 0, row.factor ?? 1));
  }
  function resetPlan() { setPlan(null); setTitle(''); setStart(''); }

  return <>
    <section className="cvd-panel">
      <h2>Community calendar</h2>
      <div className="cvd-formrow"><label><input type="checkbox" checked={showPast} onChange={e => setShowPast(e.target.checked)} /> Show recent published items</label></div>
      <DeskStatus error={query.error} loading={!query.value} retry={query.reload} />
      <div className="cvd-tablewrap"><table><thead><tr><th>Item</th><th>Start</th><th>End</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{entries.map(row => <tr key={`${row.kind}:${row.id}`}>
          <td><b>{entryTitle(row)}</b><small className="cvd-desk-block">{row.kind}{row.username ? ` · @${row.username}` : ''}{row.event_key && row.kind !== 'Event' ? ` · ${eventNameForKey(row.event_key)}` : ''}</small></td>
          <td>{deskDate(row.starts_at)}</td><td>{row.expires_at ? deskDate(row.expires_at) : row.state === 'Live schedule' ? 'Permanent' : '—'}</td>
          <td>{row.state === 'Live schedule' || row.state === 'Event'
            ? Date.parse(row.starts_at) > now ? 'Scheduled' : row.expires_at && Date.parse(row.expires_at) <= now ? 'Ended' : 'Active' : row.state}</td>
          <td>{row.state === 'Draft' && <div className="cvd-formrow">
            <button onClick={() => { setPlan(row.id); setKind(row.kind as PlanKind); setTitle(row.title); setStart(dInput(new Date(row.starts_at))); }}>Edit</button>
            <button onClick={() => openTool(plannedTool(row.kind))}>Open tool</button>
            <button onClick={() => { if (window.confirm(`Remove the “${row.title}” draft?`)) void action.run('plan_delete', { id: row.id }, 'Draft removed.'); }}>Remove</button>
          </div>}</td>
        </tr>)}</tbody></table></div>
    </section>
    <section className="cvd-panel">
      <h2>Preview overlapping multipliers</h2>
      <div className="cvd-fields">
        <label>Date and time<input type="datetime-local" value={previewAt} onChange={e => setPreviewAt(e.target.value)} /></label>
        <label>Audience<select value={audience} onChange={e => setAudience(e.target.value)}>
          <option value="">Whole community</option>
          {players.map(([id, name]) => <option key={id} value={id ?? ''}>@{name ?? 'player'}</option>)}
        </select></label>
      </div>
      <div className="cvd-fields">
        <label>Proposed boost type<select value={proposedKind} onChange={e => setProposedKind(e.target.value as MultiplierKind)}>
          {Object.entries(MULTIPLIER_LABELS).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </select></label>
        <label>Proposed multiplier (optional)<input type="number" min={1.01} max={100} step=".01" value={proposedFactor} onChange={e => setProposedFactor(e.target.value)} /></label>
      </div>
      {!types.length ? <p>No multipliers apply at this time.</p> : <ul>{types.map(type => <li key={type}>
        <b>{combinedRewardMultiplier(pool, type, at)}× {MULTIPLIER_LABELS[type]}</b> from {pool.filter(b => b.kind === type) .map(b => `${b.factor}×${b.id === 'preview' ? ' proposed' : ''}`).join(' × ')}
      </li>)}</ul>}
      {currentAbilities.size > 0 && <ul aria-label="Strongest active ability boosts">{[...currentAbilities].map(([kind, amount]) => <li key={kind}>{describeAbilityBoost({ kind, amount })}</li>)}</ul>}
    </section>
    <section className="cvd-panel">
      <h2>{plan ? 'Edit calendar draft' : 'Add calendar draft'}</h2>
      <p>Drafts stay on this calendar. Use the publishing tool when you’re ready to send them.</p>
      <form onSubmit={async e => {
        e.preventDefault();
        if (!Number.isFinite(Date.parse(start))) return;
        if (await action.run('plan_save', { id: plan, kind, title, starts_at: new Date(start).toISOString() }, 'Draft saved.')) resetPlan();
      }}>
        <fieldset disabled={action.busy}>
          <legend>Calendar entry</legend>
          <label>Type<select value={kind} onChange={e => setKind(e.target.value as PlanKind)}><option>Giveaway</option><option>Poll</option><option>Announcement</option></select></label>
          <label>Title<input required minLength={2} maxLength={120} value={title} onChange={e => setTitle(e.target.value)} /></label>
          <label>Planned time<input required type="datetime-local" value={start} onChange={e => setStart(e.target.value)} /></label>
          <div className="cvd-formrow"><button>Save draft</button>{plan && <button type="button" onClick={resetPlan}>Cancel edit</button>}</div>
        </fieldset>
      </form>
      <DeskStatus error={action.error} status={action.status} />
    </section>
  </>;
}
