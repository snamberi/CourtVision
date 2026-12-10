import { useEffect, useState } from 'react';
import { callClutch, rankedPass, type ClutchRound, type RankedPassReward, type RankedPassState } from '../cloud/rankedChallenges';
import { openSignIn } from '../cloud/signIn';
import { seasonLabel } from '../cloud/ranked';
import { PixelIcon } from './PixelIcon';

const errorText = (failure: unknown) => failure instanceof Error ? failure.message : 'Could not connect to Ranked. Try again.';

export function ClutchCalls({ accountId, enabled, onScored }: { accountId: string | null; enabled: boolean; onScored: () => void }) {
  const [round, setRound] = useState<ClutchRound | null>(null);
  const [loading, setLoading] = useState(!!accountId);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<ClutchRound['last']>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!accountId) return;
    let active = true;
    void callClutch('status').then(value => { if (active) setRound(value); }, failure => { if (active) setError(errorText(failure)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [accountId]);

  const play = async (action: 'status' | 'start' | 'answer', pick?: number) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const next = await callClutch(action, round?.question && pick != null ? { round: round.id, step: round.step, pick } : undefined);
      setRound(next);
      setFeedback(action === 'answer' ? next?.last ?? null : null);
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
            {round && <p role="status"><strong>{round.points ? '+5 Ranked points confirmed' : 'Round complete'}</strong>{!round.points && ' · Four correct calls earn points.'}</p>}
            <button type="button" className="arena-gold" disabled={busy || !!error} onClick={() => void play('start')}>
              {busy ? 'Starting…' : round ? 'Play again' : 'Start round'}
            </button>
          </>}
      </>}
  </section>;
}

function describeReward(reward: RankedPassReward) {
  return [
    reward.coins ? `${reward.coins} coins` : '',
    reward.gems ? `${reward.gems} gems` : '',
    reward.spins ? `${reward.spins} spin${reward.spins === 1 ? '' : 's'}` : '',
    reward.lucky ? `${reward.lucky} Lucky Spin${reward.lucky === 1 ? '' : 's'}` : '',
  ].filter(Boolean).join(' + ');
}

export function RankedPass({ accountId, enabled, season, previous }: { accountId: string | null; enabled: boolean; season: string; previous: string }) {
  const [selected, setSelected] = useState(season);
  const [result, setResult] = useState<{ season: string; value: RankedPassState } | null>(null);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (!accountId) return;
    let active = true;
    void rankedPass(selected).then(value => { if (active) setResult({ season: selected, value }); },
      failure => { if (active) setError(errorText(failure)); });
    return () => { active = false; };
  }, [accountId, selected, revision]);

  const pass = result?.season === selected ? result.value : null;
  const ready = pass?.rewards.filter(reward => !reward.claimed && reward.points <= pass.points) ?? [];
  const next = pass?.rewards.find(reward => reward.points > pass.points);
  const claim = async () => {
    if (busy || !ready.length) return;
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const value = await rankedPass(selected, true);
      setResult({ season: selected, value });
      setMessage('Rewards collected in your vault.');
      void import('../cloud/sync').then(module => module.syncSoon(1_000));
    } catch (failure) { setError(errorText(failure)); }
    finally { setBusy(false); }
  };

  return <section className="arena-panel ranked-pass" aria-labelledby="ranked-pass-heading">
    <h2 id="ranked-pass-heading"><PixelIcon name="trophy" size={20} /> Ranked Pass</h2>
    <p>Confirmed Ranked points unlock free rewards each month. You can still claim last month’s rewards.</p>
    {!enabled ? <p>Online play is unavailable in this build.</p> : !accountId
      ? <button className="arena-gold" type="button" onClick={openSignIn}>Sign in to see your pass</button>
      : <>
        <label>Pass season <select value={selected} disabled={busy} onChange={event => { setSelected(event.target.value); setMessage(''); setError(''); }}>
          <option value={season}>{seasonLabel(season)}</option><option value={previous}>{seasonLabel(previous)}</option>
        </select></label>
        {error && <p role="alert">{error} <button className="arena-secondary" type="button" disabled={busy} onClick={() => { setError(''); setRevision(value => value + 1); }}>Try again</button></p>}
        {pass ? <>
          <p><strong>{pass.points.toLocaleString()} Ranked points</strong> · {next ? `${(next.points - pass.points).toLocaleString()} to your next reward` : 'All milestones unlocked'}</p>
          <ol className="ranked-pass-track">{pass.rewards.map(reward => <li key={reward.points} className={reward.claimed || pass.points >= reward.points ? 'is-unlocked' : ''}>
            <strong>{reward.points} pts</strong><span>{describeReward(reward)}</span>
            <small>{reward.claimed ? 'Claimed' : pass.points >= reward.points ? 'Ready to claim' : 'Locked'}</small>
          </li>)}</ol>
          <button className="arena-gold" type="button" disabled={busy || !ready.length} onClick={() => void claim()}>
            {busy ? 'Claiming…' : 'Claim available rewards'}
          </button>
        </> : !error && <p role="status">Loading Ranked Pass…</p>}
        {message && <p role="status">{message}</p>}
      </>}
  </section>;
}
