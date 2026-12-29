import { Tip } from './page/Tip';
import { useEffect, useState } from 'react';
import { callDailyClutch, dailyClutchBoard, type DailyClutch, type DailyClutchRow } from '../cloud/dailyClutch';

/** Five calls, the same for everyone today, one try. The board ranks right calls, then the fastest finish. */
export function DailyClutchSet() {
  const [state, setState] = useState<DailyClutch | null>(null);
  const [board, setBoard] = useState<DailyClutchRow[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => { void dailyClutchBoard().then(setBoard, () => setBoard([])); };
  useEffect(() => { void callDailyClutch('status').then(setState, e => setError(e instanceof Error ? e.message : 'Could not load the Daily Clutch set.')); load(); }, []);
  const act = async (action: 'start' | 'answer', pick?: number) => {
    if (busy || !state) return;
    setBusy(true);
    try { const next = await callDailyClutch(action, state.step, pick); setState(next); if (next.step === 5) load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); }
    finally { setBusy(false); }
  };
  return <section className="arena-panel daily-clutch" aria-label="Daily Clutch set">
    <h3>Daily Clutch set</h3>
    <Tip>The same five calls for everyone today, in the same order. One try, no Ranked points, just the board.</Tip>
    {error ? <p role="alert">{error}</p> : !state ? <p role="status">Loading…</p>
      : !state.started ? <button type="button" className="arena-gold" disabled={busy} onClick={() => void act('start')}>Play today's set</button>
      : state.step < 5 && state.question ? <fieldset disabled={busy} className="ranked-call-options">
          <legend>Call {state.step + 1} of 5 · {state.question.situation}</legend>
          {state.last && <p className="hint-text">{state.last.correct ? 'Right call.' : `Best call: ${state.last.answer}.`}</p>}
          {state.question.choices.map((c, i) => <button key={c} type="button" className="arena-row" onClick={() => void act('answer', i)}>{c}</button>)}
        </fieldset>
      : <p role="status"><strong>{state.correct} of 5 right today.</strong> Come back tomorrow for a new set.</p>}
    {board && board.length > 0 && <ol className="daily-clutch-board">{board.map((r, i) => <li key={i}><b>{r.username}</b> · {r.correct}/5 · {r.seconds}s</li>)}</ol>}
    {board && !board.length && <p className="hint-text">Nobody has finished today's set yet.</p>}
  </section>;
}
