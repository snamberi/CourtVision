import { useEffect, useRef, useState } from 'react';
import { devScheduleCommand } from '../cloud/devRewards';
import { MULTIPLIER_LABELS, multiplierIsActive, type MultiplierKind, type RewardMultiplier } from '../profile/rewardMultipliers';
import { eventNameForKey, holidayRun, HOLIDAYS } from '../retention/holiday';

type ScheduledMultiplier = RewardMultiplier & { target: string | null; username: string | null };
const details: Record<MultiplierKind, string> = {
  luck: 'Applies to new solo runs and Career wheel rolls that use relic luck.',
  xp: 'Adds bonus Court Score when new XP syncs during the boost.',
  gems: 'Multiplies gems earned from daily chests.',
  coins: 'Multiplies newly earned vault coins from gameplay and the vault.',
};
const showDate = (value: string | Date) => new Date(value).toLocaleString();
const localInput = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const describe = (kind: MultiplierKind, factor: number) => `${factor}× ${MULTIPLIER_LABELS[kind]}`;
const issue = (error: unknown) => error instanceof Error ? error.message : 'The request failed. Try again.';

export function DevRewardSchedule({ target, recipient, changed }: { target: string | null | undefined; recipient: string; changed: () => void }) {
  const [kind, setKind] = useState<MultiplierKind>('luck');
  const [factor, setFactor] = useState('2');
  const [eventKey, setEventKey] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [boosts, setBoosts] = useState<ScheduledMultiplier[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const request = useRef<{ signature: string; id: string } | null>(null);
  const year = new Date().getUTCFullYear();
  const events = [year - 1, year, year + 1].flatMap(y => HOLIDAYS.map(holiday => holidayRun(holiday.id, y)))
    .filter(run => run.end.getTime() > Date.now()).sort((a, b) => +a.start - +b.start);
  const event = events.find(run => run.key === eventKey);

  async function refresh() {
    try { setBoosts(await devScheduleCommand<ScheduledMultiplier[]>('list')); }
    catch (error) { setBoosts(null); setStatus(issue(error)); }
  }
  useEffect(() => { void refresh(); }, []);

  async function save() {
    if (target === undefined || !recipient || busy) return;
    const amount = Number(factor);
    const startAt = start ? new Date(start) : event?.start;
    const endAt = end ? new Date(end) : event?.end;
    const now = Date.now();
    if (amount < 1.01 || amount > 100 || !Number.isFinite(amount)) return;
    if ((startAt && !Number.isFinite(+startAt)) || (endAt && (!Number.isFinite(+endAt) || +endAt <= Math.max(now, +(startAt ?? now))))) {
      setStatus('Choose an expiration after the start and current time.'); return;
    }
    if (event && (+(startAt ?? event.start) < +event.start || +(endAt ?? event.end) > +event.end)) {
      setStatus('Choose dates within the event window.'); return;
    }
    const grant = describe(kind, amount);
    if (!window.confirm(`Schedule ${grant} for ${recipient}${event ? ` during ${event.holiday.name}` : ''}?`)) return;
    const data = { target, kind, factor: amount, event_key: event?.key ?? null,
      starts_at: start ? startAt?.toISOString() : null,
      expires_at: end ? endAt?.toISOString() : null,
    };
    const signature = JSON.stringify(data);
    if (request.current?.signature !== signature) request.current = { signature, id: crypto.randomUUID() };
    setBusy(true);
    setStatus('');
    try {
      await devScheduleCommand('schedule', { ...data, id: request.current.id });
      request.current = null;
      setStatus(`${grant} scheduled for ${recipient}.`);
      await refresh();
      changed();
    } catch (error) { setStatus(issue(error)); }
    finally { setBusy(false); }
  }

  async function stop(boost: ScheduledMultiplier) {
    if (busy || !window.confirm(`End ${describe(boost.kind, boost.factor)}?`)) return;
    setBusy(true);
    setStatus('');
    try {
      await devScheduleCommand('end', { id: boost.id });
      setStatus('Multiplier ended.');
      await refresh();
      changed();
    } catch (error) { setStatus(issue(error)); }
    finally { setBusy(false); }
  }

  return <section className="cvd-reward-schedule">
    <form onSubmit={e => { e.preventDefault(); void save(); }}>
      <fieldset disabled={busy}>
        <legend>Schedule a reward multiplier</legend>
        <p>Multiple multipliers can run at once. Two matching boosts of 2× and 3× combine to 6×, up to 1,000×.</p>
        <div className="cvd-fields">
          <label>Reward<select value={kind} onChange={e => setKind(e.target.value as MultiplierKind)}>
            {Object.entries(MULTIPLIER_LABELS).map(([id, label]) => <option key={id} value={id}>{label} multiplier</option>)}
          </select></label>
          <label>Multiplier<input type="number" min="1.01" max="100" step="0.01" required value={factor} onChange={e => setFactor(e.target.value)} /></label>
        </div>
        <p>{details[kind]}</p>
        <label>Event<select value={eventKey} onChange={e => { setEventKey(e.target.value); setStart(''); setEnd(''); }}>
          <option value="">Independent boost</option>
          {events.map(run => <option key={run.key} value={run.key}>{run.holiday.name} {run.year}</option>)}
        </select></label>
        {event && <p>{showDate(event.start)} to {showDate(event.end)}. Leave dates empty for the full event.</p>}
        <div className="cvd-fields">
          <label>{event ? 'Start (optional)' : 'Start (blank for now)'}
            <input type="datetime-local" value={start} min={event && localInput(event.start)} max={event && localInput(event.end)} onChange={e => setStart(e.target.value)} />
          </label>
          <label>{event ? 'Expiration (optional)' : 'Expiration (blank for permanent)'}
            <input type="datetime-local" value={end} min={event && localInput(event.start)} max={event && localInput(event.end)} onChange={e => setEnd(e.target.value)} />
          </label>
        </div>
        <button className="cvd-primary" disabled={target === undefined}>Review &amp; schedule</button>
      </fieldset>
    </form>
    <div className="cvd-formrow"><h3>Active and scheduled multipliers</h3><button type="button" disabled={busy} onClick={() => void refresh()}>Refresh multipliers</button></div>
    <p role="status">{status}</p>
    {boosts?.length === 0 && <p>No active or scheduled multipliers.</p>}
    {boosts && boosts.length > 0 && <div className="cvd-tablewrap"><table>
      <thead><tr><th>Multiplier</th><th>Audience</th><th>Event</th><th>Start</th><th>Expiration</th><th>Status</th><th>Action</th></tr></thead>
      <tbody>{boosts.map(boost => <tr key={boost.id}>
        <td>{describe(boost.kind, boost.factor)}</td>
        <td>{boost.target ? boost.username ? `@${boost.username}` : 'One player' : 'Whole community'}</td>
        <td>{boost.event_key ? eventNameForKey(boost.event_key) : 'Independent'}</td>
        <td>{showDate(boost.starts_at)}</td><td>{boost.expires_at ? showDate(boost.expires_at) : 'Permanent'}</td>
        <td>{multiplierIsActive(boost) ? 'Active' : 'Scheduled'}</td>
        <td><button type="button" disabled={busy} onClick={() => void stop(boost)}>{multiplierIsActive(boost) ? 'End' : 'Cancel'}</button></td>
      </tr>)}</tbody>
    </table></div>}
  </section>;
}
