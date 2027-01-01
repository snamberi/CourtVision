import { useState, type ReactNode } from 'react';
import type { InjuryRecord, LeagueTeam } from '../simulation/league';
import { getRotationOrder, primaryPosition, reorderRoster } from '../simulation/teamStatus';
import { displayOverall } from '../simulation/engine/overall';
import { perGameAverages } from '../simulation/careerStats';
import { resolveTeamIdentity } from '../simulation/teamIdentity';
import { CourtLineup } from '../components/CourtLineup';
import { assignToSpots, FIVE_SPOTS } from '../components/lineupSpots';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { stat1 } from '../components/statFormat';

const lastName = (id: string) => id.split(' ').slice(1).join(' ') || id;

/** The rotation on a phone: the five on the floor, the bench beside or under them. Tap two players and they swap. */
export function PhoneRotation({ team, injuries, onSelectPlayer, onTeam, more, facts }: { team: LeagueTeam; injuries?: Record<string, InjuryRecord>; onSelectPlayer: (id: string) => void; onTeam?: (team: LeagueTeam) => void; more?: ReactNode; /** One line over the bench, on a computer. */ facts?: ReactNode }) {
  const [picked, setPicked] = useState<string | null>(null);
  const kit = resolveTeamIdentity(team), order = getRotationOrder(team), byId = new Map(team.seasons.map(p => [p.playerId, p]));
  const out = (id: string) => injuries?.[id]?.gamesRemaining ?? 0;
  const tap = (id: string) => {
    if (!onTeam || !picked || picked === id) { setPicked(now => now === id ? null : id); return; }
    const next = [...order], a = next.indexOf(picked), b = next.indexOf(id);
    [next[a], next[b]] = [next[b], next[a]];
    onTeam(reorderRoster(team, next));
    setPicked(null);
  };
  const five = order.slice(0, 5).flatMap(id => { const p = byId.get(id); return p ? [{ id, name: lastName(id), avatarId: id, teamId: team.teamId, pos: primaryPosition(p), colors: [kit.primary, kit.secondary] as [string, string], sub: out(id) ? 'Out' : String(displayOverall(p)) }] : []; });
  const player = picked ? byId.get(picked) : undefined;
  return <div className={`ph-rotation ph-panes ${facts ? 'is-wide' : ''}`}>
    <div className="ph-pane" data-tour="rotation">
      <CourtLineup players={assignToSpots(five, FIVE_SPOTS)} paint={kit.courtPaint} selected={picked ?? undefined} highlighted={picked ? new Set([picked]) : undefined} onSelect={tap} />
      <div className="ph-swap" role="status">{player ? <><span><strong>{player.playerId}</strong><small>{onTeam ? `${facts ? 'Click' : 'Tap'} who to swap with` : `${primaryPosition(player)} · ${displayOverall(player)} overall`}</small></span>
        <button type="button" className="ph-side" onClick={() => onSelectPlayer(player.playerId)}>Profile</button><button type="button" className="ph-x" aria-label="Cancel" onClick={() => setPicked(null)}>×</button></>
        : <span><small>{onTeam ? `${facts ? 'Click' : 'Tap'} a player, then who to swap with.` : `${facts ? 'Click' : 'Tap'} a player to see more.`}</small></span>}</div>
    </div>
    <div className="ph-pane">
      <h2 className="ph-h"><span>Bench</span>{facts && <small>{facts}</small>}</h2>
      <ul className="ph-rows">{order.slice(5).map((id, i) => {
        const p = byId.get(id); if (!p) return null;
        const a = perGameAverages(p.seasonStats), hurt = out(id);
        return <li key={id}><button type="button" aria-pressed={picked === id} onClick={() => tap(id)}>
          <PlayerAvatar playerId={id} teamId={team.teamId} jerseyNumber={p.jerseyNumber} mode="portrait" size={38} />
          <span><strong>{id}</strong><small>{i === 0 ? 'Sixth man · ' : ''}{primaryPosition(p)}{hurt ? <em> · out {hurt} game{hurt === 1 ? '' : 's'}</em> : a.gamesPlayed ? ` · ${stat1(a.mpg)} min · ${stat1(a.ppg)} pts` : ''}</small></span>
          <b>{displayOverall(p)}</b></button></li>;
      })}</ul>
      {!facts && more}
    </div>
    {facts && <div className="ph-wide-more">{more}</div>}
  </div>;
}
