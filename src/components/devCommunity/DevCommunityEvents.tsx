import { useEffect, useState } from 'react';
import { EVENT_BOARDS, type EventBoard } from '../../cloud/communityEvents';
import { listEvents, removeEvent, startEvent, type LiveEvent } from '../../cloud/eventsClient';
import { rewardText } from '../../profile/memberPerks';
import { weekKey, weekStart } from '../../retention/week';
import { useConfirmation } from '../useConfirmation';
import { EventCard } from '../cloud/CommunityEventCard';

const nextWeek = () => weekKey(new Date(Date.now() + 7 * 86_400_000));
const starts = (week: string) => weekStart(week)?.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) ?? week;

/** Starts a community event: one weekly board, one week, a number of players to reach, and what everyone who took part gets. */
export function DevCommunityEvents({ refresh }: { refresh: number }) {
  const [events, setEvents] = useState<LiveEvent[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState('');
  const [board, setBoard] = useState<EventBoard>('hunt');
  const [week, setWeek] = useState(weekKey);
  const [goal, setGoal] = useState('25');
  const [pay, setPay] = useState({ coins: '500', spins: '2', lucky: '0', gems: '5' });
  const { ask, confirmation } = useConfirmation();
  useEffect(() => {
    let live = true;
    void listEvents().then(list => { if (live) { setEvents(list); setError(''); } }, e => { if (live) { setEvents([]); setError(e instanceof Error ? e.message : 'Could not load events.'); } });
    return () => { live = false; };
  }, [refresh, revision]);
  const reward = { coins: Number(pay.coins) || 0, spins: Number(pay.spins) || 0, lucky: Number(pay.lucky) || 0, gems: Number(pay.gems) || 0 };
  const run = async (task: () => Promise<void>, done: string) => {
    setBusy(true); setError(''); setNotice('');
    try { await task(); setNotice(done); setRevision(n => n + 1); } catch (e) { setError(e instanceof Error ? e.message : 'That did not work. Try again.'); } finally { setBusy(false); }
  };
  return <section className="cvd-panel">
    <h2>Community events</h2>
    <p>Pick a weekly board and how many players should post a score on it that week. When they do, every registered player who took part gets the reward at their next sync. Weeks run Monday to Sunday, UTC.</p>
    <form onSubmit={e => { e.preventDefault(); const text = rewardText(reward);
      ask({ title: 'Start this event?', description: `${title.trim()}: ${Number(goal).toLocaleString()} players on ${EVENT_BOARDS[board]}, week of ${starts(week)}. Everyone who takes part gets ${text}. Players see it on the main menu.`, confirmLabel: 'Start event',
        onConfirm: () => run(async () => { await startEvent({ title, board, week, goal: Number(goal), ...reward }); setTitle(''); }, 'Event saved.') }); }}>
      <div className="cvd-formrow">
        <label>Name <input required minLength={3} maxLength={60} value={title} onChange={e => setTitle(e.target.value)} placeholder="Hunt Week" /></label>
        <label>Board <select value={board} onChange={e => setBoard(e.target.value as EventBoard)}>{(Object.keys(EVENT_BOARDS) as EventBoard[]).map(b => <option key={b} value={b}>{EVENT_BOARDS[b]}</option>)}</select></label>
        <label>Week <select value={week} onChange={e => setWeek(e.target.value)}>{[weekKey(), nextWeek()].map((w, i) => <option key={w} value={w}>{i ? 'Next' : 'This'} week, from {starts(w)}</option>)}</select></label>
        <label>Players to reach <input required type="number" min={1} max={1_000_000} value={goal} onChange={e => setGoal(e.target.value)} /></label>
      </div>
      <div className="cvd-formrow">{([['coins', 'Coins', 100_000], ['spins', 'Relic Spins', 100], ['lucky', 'Lucky Spins', 100], ['gems', 'Gems', 1000]] as const).map(([k, label, max]) =>
        <label key={k}>{label} <input type="number" min={0} max={max} value={pay[k]} onChange={e => setPay(p => ({ ...p, [k]: e.target.value }))} /></label>)}
        <button className="cvd-primary" disabled={busy || title.trim().length < 3 || !(Number(goal) >= 1) || !rewardText(reward)}>Start event</button></div>
      <p>What players will see, before anyone has played:</p>
      <EventCard event={{ id: 0, title: title.trim() || 'Your event', board, week, goal: Math.max(1, Number(goal) || 1), ...reward }} players={0} note="7 days left" />
    </form>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {!events && <p role="status">Loading events…</p>}
    {events?.length === 0 && !error && <p>No events yet.</p>}
    {!!events?.length && <div className="cvd-tablewrap"><table><thead><tr><th>Event</th><th>Week of</th><th>Players</th><th>Reward</th><th>Actions</th></tr></thead><tbody>{events.map(({ event: e, players }) => <tr key={e.id}>
      <td><b>{e.title}</b><small className="cvd-desk-block">{EVENT_BOARDS[e.board]}</small></td><td>{starts(e.week)}</td><td>{players.toLocaleString()} of {e.goal.toLocaleString()}{players >= e.goal ? ' · reached' : ''}</td><td>{rewardText(e)}</td>
      <td><button disabled={busy} onClick={() => ask({ title: `Remove ${e.title}?`, description: 'It disappears from the menu and stops paying. Players who already have the reward keep it.', confirmLabel: 'Remove event', destructive: true, onConfirm: () => run(() => removeEvent(e.id), 'Event removed.') })}>Remove</button></td></tr>)}</tbody></table></div>}
    {confirmation}
  </section>;
}
