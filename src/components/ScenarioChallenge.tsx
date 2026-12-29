import { Tip } from './page/Tip';
import { useState } from 'react';
import { canShareScenario, makeScenarioCode, scenarioProgress, SCENARIO_GOALS, type ScenarioGoal } from '../retention/scenarioCode';
import type { GMLeagueExtras } from '../simulation/gm';
import type { League } from '../simulation/league';

export function ScenarioCodeCreator({ league, extras, teamId }: { league: League; extras: GMLeagueExtras; teamId: string | null }) {
  const [name, setName] = useState('');
  const [goal, setGoal] = useState<ScenarioGoal>('playoffs');
  const [seasons, setSeasons] = useState(2);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  if (!teamId || league.scenarioChallenge) return null;
  return <details className="franchise-gm-career">
    <summary>Share a Scenario Challenge</summary>
    {!canShareScenario(league, teamId) ? <p className="hint-text">Create a challenge from a solo Franchise before the first game of the season.</p> : <>
      <Tip>Friends start with your roster and league rules. They can paste the code in Saved leagues. Scenario results are private and unranked.</Tip>
      <form className="coach-row" onSubmit={e => {
        e.preventDefault();
        setMessage('');
        setCode('');
        try { setCode(makeScenarioCode(league, extras, teamId, { name, goal, seasons })); }
        catch (error) { setMessage(error instanceof Error ? error.message : 'Could not create the challenge.'); }
      }}>
        <label>Scenario name <input value={name} required maxLength={70} onChange={e => { setName(e.target.value); setCode(''); setMessage(''); }} /></label>
        <label>Goal <select aria-label="Goal" value={goal} onChange={e => { setGoal(e.target.value as ScenarioGoal); setCode(''); setMessage(''); }}>
          <option value="playoffs">{SCENARIO_GOALS.playoffs}</option><option value="title">{SCENARIO_GOALS.title}</option>
        </select></label>
        <label>Season limit <select aria-label="Season limit" value={seasons} onChange={e => { setSeasons(Number(e.target.value)); setCode(''); setMessage(''); }}>
          {[1, 2, 3, 4, 5].map(n => <option key={n}>{n}</option>)}
        </select></label>
        <button disabled={!name.trim()}>Create scenario code</button>
      </form>
      {code && <div className="coach-row">
        <label>Scenario code <textarea aria-label="Scenario code" rows={3} readOnly value={code} onFocus={e => e.target.select()} /></label>
        <button type="button" onClick={async () => {
          try { await navigator.clipboard.writeText(code); setMessage('Scenario code copied.'); }
          catch { setMessage('Select the scenario code and copy it manually.'); }
        }}>Copy code</button>
      </div>}
      {message && <p role="status">{message}</p>}
    </>}
  </details>;
}

export function ScenarioCodeImport({ onOpen }: { onOpen: (code: string) => void | Promise<void> }) {
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  return <details className="continue-heading">
    <summary>Join a Scenario Challenge</summary>
    <form className="coach-row" onSubmit={async e => {
      e.preventDefault();
      setError('');
      setPending(true);
      try { await onOpen(code); }
      catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not open the challenge.'); }
      finally { setPending(false); }
    }}>
      <label>Paste a scenario code <textarea aria-label="Paste a scenario code" rows={3} required value={code} onChange={e => setCode(e.target.value)} /></label>
      <button className="primary" disabled={pending || !code.trim()}>Start challenge</button>
    </form>
    {error && <p role="alert">{error}</p>}
  </details>;
}

export function ScenarioChallengeProgress({ league }: { league: League }) {
  const progress = scenarioProgress(league);
  if (!progress) return null;
  const { challenge, completed, status } = progress;
  const team = league.teams.find(t => t.teamId === challenge.teamId);
  return <aside className="tm-banner" aria-label="Scenario Challenge">
    <div><strong>{challenge.name}</strong> · {team?.name ?? challenge.teamId} · {SCENARIO_GOALS[challenge.goal]}</div>
    <small>{status === 'won' ? 'Goal achieved' : status === 'lost' ? 'Season limit reached' : 'In progress'} · {completed}/{challenge.seasons} seasons completed · Private challenge</small>
  </aside>;
}
