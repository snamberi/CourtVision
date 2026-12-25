import { useEffect, useState } from 'react';
import { callClutch, type ClutchRound } from '../cloud/rankedChallenges';
import { CLUTCH_TIERS, type ClutchTier } from '../retention/clutchTiers';
import { openSignIn } from '../cloud/signIn';
import { addReviewCall, type ClutchReviewCall } from '../retention/clutchReview';
import { clutchAccuracy, readClutchRecord, recordClutchResult, saveClutchRecord } from '../retention/clutchRecord';
import { readClutchStreak, recordClutchRound, saveClutchStreak } from '../retention/clutchStreak';
import { PixelIcon } from './PixelIcon';

function RoundReview({ calls }: { calls: ClutchReviewCall[] }) {
  return <details className="ranked-call-review" open>
    <summary>Round review · {calls.filter(call => call.correct).length} of {calls.length} correct</summary>
    <ol>{calls.map((call, index) => <li key={index}>
      <p><strong>{call.correct ? 'Correct' : 'Missed'}</strong> · {call.situation}</p>
      {!call.correct && call.picked && <p>You picked: {call.picked}</p>}
      <p>Best call: {call.answer}. {call.explanation}</p>
    </li>)}</ol>
  </details>;
}

const errorText = (failure: unknown) => failure instanceof Error ? failure.message : 'Could not connect to Ranked. Try again.';

export function ClutchCalls({ accountId, enabled, onScored }: { accountId: string | null; enabled: boolean; onScored: () => void }) {
  const [round, setRound] = useState<ClutchRound | null>(null);
  const [loading, setLoading] = useState(!!accountId);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<ClutchRound['last']>(null);
  const [error, setError] = useState('');
  // The calls made this round, kept on screen so a finished round can be reviewed.
  const [review, setReview] = useState<{ round: string; calls: ClutchReviewCall[] }>({ round: '', calls: [] });
  const [streak, setStreak] = useState(() => accountId ? readClutchStreak(accountId) : { current: 0, best: 0 });
  const [record, setRecord] = useState(() => accountId ? readClutchRecord(accountId) : { rounds: 0, wins: 0, calls: 0, correct: 0 });
  useEffect(() => {
    if (!accountId) return;
    let active = true;
    void callClutch('status').then(value => { if (active) setRound(value); }, failure => { if (active) setError(errorText(failure)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [accountId]);

  const [tier, setTier] = useState<ClutchTier>('normal');
  const play = async (action: 'status' | 'start' | 'answer', pick?: number) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const next = await callClutch(action, round?.question && pick != null ? { round: round.id, step: round.step, pick } : undefined, tier);
      setRound(next);
      setFeedback(action === 'answer' ? next?.last ?? null : null);
      if (action === 'start') setReview({ round: next?.id ?? '', calls: [] });
      if (action === 'answer' && round?.question && pick != null && next?.last) {
        const call = { situation: round.question.situation, picked: round.question.choices[pick] ?? '', ...next.last };
        setReview(current => addReviewCall(current, round.id, call));
      }
      if (action === 'answer' && accountId && next && !next.question) {
        const updated = recordClutchRound(streak, next.id, next.points > 0);
        if (updated !== streak) { setStreak(updated); saveClutchStreak(accountId, updated); }
        const tally = recordClutchResult(record, next.id, next.step, next.correct, next.points > 0);
        if (tally !== record) { setRecord(tally); saveClutchRecord(accountId, tally); }
      }
      if (action === 'answer' && next?.points && !round?.points) {
        onScored();
        void import('../cloud/sync').then(module => module.syncSoon(1_000, true));
      }
    } catch (failure) { setError(errorText(failure)); }
    finally { setBusy(false); }
  };

  return <section className="arena-panel ranked-clutch" aria-labelledby="clutch-calls-heading">
    <div className="ranked-heading"><h2 id="clutch-calls-heading"><PixelIcon name="clock" size={20} /> Clutch Calls</h2><strong>+5 Ranked points per win</strong></div>
    <p>Make the right call in at least four of five late-game situations. Play as many rounds as you want.</p>
    {!enabled ? <p>Online play is unavailable in this build.</p> : !accountId
      ? <button className="arena-gold" type="button" onClick={openSignIn}>Sign in to play</button>
      : loading ? <p role="status">Checking your round…</p>
      : <>
        {error && <p role="alert">{error} <button className="arena-secondary" type="button" disabled={busy} onClick={() => void play('status')}>Refresh round</button></p>}
        <p className="ranked-streak" aria-label="Clutch Calls streak"><span>Win streak <strong>{streak.current}</strong></span>
          <span>Best <strong>{streak.best}</strong></span></p>
        {record.rounds > 0 && <p className="ranked-record" aria-label="Clutch Calls record"><span>Rounds <strong>{record.rounds.toLocaleString()}</strong></span>
          <span>Won <strong>{record.wins.toLocaleString()}</strong></span><span>Calls right <strong>{clutchAccuracy(record)}%</strong></span></p>}
        {round && <p className="ranked-call-progress">{round.step} / 5 calls answered · {round.correct} correct</p>}
        {feedback && <div className="ranked-call-feedback" role="status"><strong>{feedback.correct ? 'Correct call' : 'Best call'}</strong>
          <p>{feedback.answer}. {feedback.explanation}</p></div>}
        {round?.question ? feedback
          ? <button type="button" className="arena-gold" onClick={() => setFeedback(null)}>Next call</button>
          : <fieldset disabled={busy} className="ranked-call-options">
            <legend>{round.question.situation}</legend>
            {round.question.choices.map((choice, index) =>
              <button type="button" className="arena-row" key={choice} onClick={() => void play('answer', index)}>{choice}</button>)}
          </fieldset>
          : <>
            {round && <p role="status"><strong>{round.points ? `+${round.points} Ranked points confirmed` : 'Round complete'}</strong>{round.points ? ' · +25 Ranked Pass XP' : ` · ${round.need === 5 ? 'Pro rounds need all five calls right.' : 'Four correct calls earn points.'}`}</p>}
            <div className="ranked-clutch-tier" role="group" aria-label="Difficulty">{(Object.keys(CLUTCH_TIERS) as ClutchTier[]).map(t =>
              <button key={t} type="button" className="arena-secondary" aria-pressed={tier === t} onClick={() => setTier(t)}>
                {CLUTCH_TIERS[t].label} · {CLUTCH_TIERS[t].need}/5 right for {CLUTCH_TIERS[t].points} points</button>)}</div>
            {round && review.round === round.id && review.calls.length > 0 && <RoundReview calls={review.calls} />}
            <button type="button" className="arena-gold" disabled={busy || !!error} onClick={() => void play('start')}>
              {busy ? 'Starting…' : round ? 'Play again' : 'Start round'}
            </button>
          </>}
      </>}
  </section>;
}
