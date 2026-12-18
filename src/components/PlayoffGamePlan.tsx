import type { League } from '../simulation/league';
import { playoffPlanKey, suggestPlayoffPlan, type PlayoffMatchupPlan } from '../simulation/playoffPlans';

export function PlayoffGamePlan({ league, teamId, opponentId, onChange }: {
  league: League; teamId: string; opponentId: string; onChange: (league: League) => void;
}) {
  const team = league.teams.find(row => row.teamId === teamId);
  const opponent = league.teams.find(row => row.teamId === opponentId);
  if (!team || !opponent) return null;
  const key = playoffPlanKey(teamId, opponentId);
  const existing = league.playoffPlans?.[key];
  const plan: PlayoffMatchupPlan = existing?.season === (league.season ?? '') ? existing : {
    teamId, opponentId, season: league.season ?? '', starters: [], closing: [], scheme: team.coach?.defensiveScheme ?? 'man',
  };
  const update = (patch: Partial<PlayoffMatchupPlan>) => onChange({ ...league, playoffPlans: { ...league.playoffPlans, [key]: { ...plan, ...patch } } });
  const suggestion = suggestPlayoffPlan(league, team, opponent);
  return <details className="franchise-disclosure">
    <summary>Matchup plan vs. {opponent.name}</summary>
    <div className="playoff-plan-suggestion">
      <button type="button" onClick={() => update(suggestion.plan)}>{existing?.season === (league.season ?? '') ? 'Replace with suggested plan' : 'Use suggested plan'}</button>
      <ul className="hint-text">{suggestion.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
    </div>
    <div className="coach-row">
      <label>Defense <select value={plan.scheme} onChange={e => update({ scheme: e.target.value as PlayoffMatchupPlan['scheme'] })}>
        <option value="man">Man</option><option value="switch">Switch</option><option value="zone">Zone</option><option value="pressure">Pressure</option><option value="drop">Drop</option>
      </select></label>
      <label>Double-team <select value={plan.double ?? ''} onChange={e => update({ double: e.target.value || undefined })}>
        <option value="">No assigned double</option>{opponent.seasons.map(p => <option key={p.playerId}>{p.playerId}</option>)}
      </select></label>
    </div>
    {(['starters', 'closing'] as const).map(field => <fieldset key={field}>
      <legend>{field === 'starters' ? 'Starting five' : 'Closing group'}</legend>
      {team.seasons.filter(p => !p.twoWay).map(p => <label key={p.playerId}><input type="checkbox" checked={plan[field].includes(p.playerId)}
        disabled={plan[field].length >= 5 && !plan[field].includes(p.playerId)}
        onChange={e => update({ [field]: e.target.checked ? [...plan[field], p.playerId] : plan[field].filter(id => id !== p.playerId) })} /> {p.playerId}</label>)}
    </fieldset>)}
    <p className="hint-text">Saved for this opponent. The rotation adjusts for injuries and foul trouble.</p>
  </details>;
}
