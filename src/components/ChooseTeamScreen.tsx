import { PageBanner } from './page/PageBanner';
import { lazy, Suspense, useState } from 'react';
import type { League } from '../simulation/league';
import type { GMLeagueExtras } from '../simulation/gm';
import { displayOverall } from '../simulation/engine/overall';
import { PlayerNameTag } from './PlayerAvatar';
import { PixelIcon } from './PixelIcon';
import { changeFranchiseRole, FRANCHISE_ROLES, type FranchiseRole } from '../simulation/coachOnly';
import { defaultTeam } from '../profile/favorites';

const ExpansionDraftBoard = lazy(() => import('./ExpansionDraftBoard').then(m => ({ default: m.ExpansionDraftBoard })));

interface Props {
  league: League;
  extras: GMLeagueExtras;
  onBack: () => void;
  onConfirm: (league: League, extras: GMLeagueExtras, controlledTeamId: string, asOwner?: boolean) => void;
}

export function ChooseTeamScreen({ league, extras, onConfirm, onBack }: Props) {
  const [role, setRole] = useState<FranchiseRole>('combined');
  const [mode, setMode] = useState<'pick' | 'create' | 'own'>('pick');
  // Your favourite team (Profile) is picked for you when it is in this league; any team can still be chosen.
  const [pickedTeamId, setPickedTeamId] = useState(() => defaultTeam(league.teams.map(t => t.teamId)));

  const avgOverall = (teamId: string) => {
    const t = league.teams.find((x) => x.teamId === teamId);
    if (!t || t.seasons.length === 0) return 0;
    return Math.round(t.seasons.reduce((s, p) => s + displayOverall(p), 0) / t.seasons.length);
  };

  const confirmPick = () => onConfirm(changeFranchiseRole(league, role), extras, pickedTeamId);
  const pickedTeam = league.teams.find(team => team.teamId === pickedTeamId);
  const previewPlayers = [...(pickedTeam?.seasons ?? [])]
    .sort((a, b) => displayOverall(b) - displayOverall(a)).slice(0, 5);

  return (
    <main className="franchise-team-entry">
      <PageBanner scene="lockers" title="Choose your team" note="Take over a team, or start your own." className="menu-banner"
        corner={<button type="button" className="page-side" onClick={onBack}>Back to setup</button>} />
      <div className="franchise-segments" role="group" aria-label="Franchise role">
        <button type="button" aria-pressed={mode === 'pick'} onClick={() => setMode('pick')}>Manage a team</button>
        <button type="button" aria-pressed={mode === 'create'} onClick={() => setMode('create')}>Expansion team</button>
        <button type="button" aria-pressed={mode === 'own'} onClick={() => setMode('own')}>Own a team</button>
      </div>

      {(mode === 'pick' || mode === 'own') && (
        <section className="franchise-home-card franchise-team-picker">
          {mode === 'pick' && <label>What do you want to control?<select value={role} onChange={e => setRole(e.target.value as FranchiseRole)}>
            {FRANCHISE_ROLES.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select><small>{FRANCHISE_ROLES.find(item => item.id === role)?.detail}</small></label>}
          {mode === 'own' && <p>Hire a GM to run the roster while you handle the budget, arena, and league votes.</p>}
          <label>Team<select aria-label={mode === 'own' ? 'Team to own' : 'Team to manage'} className="year-input" value={pickedTeamId} onChange={(e) => setPickedTeamId(e.target.value)}>
            {league.teams.map((t) => (
              <option key={t.teamId} value={t.teamId}>{t.name} (avg OVR {avgOverall(t.teamId)})</option>
            ))}
          </select></label>
          {pickedTeam?.coachIdentity && <p className="franchise-team-coach"><PixelIcon name="whistle" size={14} /> Head coach: <b>{pickedTeam.coachIdentity.coachId}</b>
            {pickedTeam.coachIdentity.careerWins + pickedTeam.coachIdentity.careerLosses > 0 && <small>{pickedTeam.coachIdentity.careerWins}–{pickedTeam.coachIdentity.careerLosses} career</small>}</p>}
          {previewPlayers.length > 0 && <div className="franchise-team-preview">
            <h2>Top players</h2>
            <ul>{previewPlayers.map(player => <li key={player.playerId}>
              <PlayerNameTag playerId={player.playerId} teamId={player.teamId} jerseyNumber={player.jerseyNumber} size={26} />
              <span>{displayOverall(player)} OVR</span>
            </li>)}</ul>
          </div>}
          {mode === 'own'
            ? <button className="primary franchise-home-action" disabled={!pickedTeam} onClick={() => onConfirm(league, extras, pickedTeamId, true)}>Buy the {pickedTeam?.name}</button>
            : <button className="primary franchise-home-action" disabled={!pickedTeam} onClick={confirmPick}><PixelIcon name="team" size={16} /> Take over {pickedTeam?.name}</button>}
        </section>
      )}

      {mode === 'create' && <Suspense fallback={<p className="empty-state" role="status">Loading…</p>}><ExpansionDraftBoard league={league} extras={extras} onDone={onConfirm} /></Suspense>}
    </main>
  );
}
