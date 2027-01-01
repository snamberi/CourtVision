import { TeamIdentityPanel } from './TeamIdentityPanel';
import { useState, type ReactNode } from 'react';
import { Fold } from './page/Fold';
import type { League } from '../simulation/league';
import { computeStandings } from '../simulation/league';
import {
  computeTeamStatus, teamLeader,
  getRotationOrder, moveInRotation, moveToPosition, primaryPosition,
} from '../simulation/teamStatus';
import { displayOverall, displayPotential } from '../simulation/engine/overall';
import { perGameAverages } from '../simulation/careerStats';
import type { PlayerSeason } from '../simulation/types';
import { StarIcon } from './Icons';
import { stat1 } from './statFormat';
import { usePhone } from '../phone/screen';
import { PhoneRotation } from '../phone/PhoneRotation';

interface Props {
  currentChampion?: string | null;
  league: League;
  controlledTeamId: string;
  onSelectPlayer: (playerId: string) => void;
  onChange?: (league: League) => void;
  /** What the market would pay for a player (pricing.ts). */
  value?: (p: PlayerSeason) => number;
  /** On a phone, what else belongs under the bench. */
  extra?: ReactNode;
}

export function YourTeamPage({ value, league, controlledTeamId, onSelectPlayer, onChange, currentChampion, extra }: Props) {
  const phone = usePhone();
  const team = league.teams.find((t) => t.teamId === controlledTeamId);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  if (!team) return <p className="empty-state">Your team could not be found.</p>;

  const standings = computeStandings(league);
  const row = standings.find((r) => r.teamId === controlledTeamId) ?? null;
  const status = computeTeamStatus(team, row);
  const overallSum = team.seasons.reduce((sum, player) => sum + displayOverall(player), 0);
  const overallAvg = overallSum / Math.max(1, team.seasons.length);
  const leader = teamLeader(team);

  const order = getRotationOrder(team);
  const seasonById = new Map(team.seasons.map((s) => [s.playerId, s]));
  const starters = order.slice(0, 5).map((id) => seasonById.get(id)).filter((s): s is PlayerSeason => !!s);
  const bench = order.slice(5).map((id) => seasonById.get(id)).filter((s): s is PlayerSeason => !!s);

  const applyTeamUpdate = (updatedTeam: typeof team) => {
    onChange?.({ ...league, teams: league.teams.map((t) => (t.teamId === team.teamId ? updatedTeam : t)) });
  };

  const move = (playerId: string, direction: 'up' | 'down') => {
    if (!onChange) return;
    applyTeamUpdate(moveInRotation(team, playerId, direction));
  };

  const handleDrop = (targetId: string) => {
    if (!onChange || !draggingId || draggingId === targetId) { setDraggingId(null); return; }
    applyTeamUpdate(moveToPosition(team, draggingId, targetId));
    setDraggingId(null);
  };

  const renderRow = (s: PlayerSeason, index: number, sectionSize: number) => {
    const injury = league.injuries?.[s.playerId];
    const isInjured = !!injury && injury.gamesRemaining > 0;
    const avg = perGameAverages(s.seasonStats);
    const isLeader = leader?.playerId === s.playerId;
    const isHighlighted = highlightedId === s.playerId;

    return (
      <tr
        key={s.playerId}
        className={`${isHighlighted ? 'row-highlighted' : ''} ${draggingId === s.playerId ? 'row-dragging' : ''}`}
        draggable={!!onChange}
        onDragStart={() => setDraggingId(s.playerId)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={() => handleDrop(s.playerId)}
        onDragEnd={() => setDraggingId(null)}
        onClick={() => setHighlightedId((cur) => (cur === s.playerId ? null : s.playerId))}
      >
        <td className="rotation-order-cell">
          {onChange && (
            <span className="rotation-arrows">
              <button disabled={index === 0} onClick={(e) => { e.stopPropagation(); move(s.playerId, 'up'); }} title="Move up">▲</button>
              <button disabled={index === sectionSize - 1} onClick={(e) => { e.stopPropagation(); move(s.playerId, 'down'); }} title="Move down">▼</button>
            </span>
          )}
        </td>
        <td onClick={(e) => { e.stopPropagation(); onSelectPlayer(s.playerId); }} style={{ cursor: 'pointer' }}>
          {isLeader && <StarIcon className="inline-star" />}
          {s.playerId}{isInjured && <span className="injury-plus">+</span>}
        </td>
        <td>{primaryPosition(s)}</td>
        <td>{s.age}</td>
        <td>{displayOverall(s)}</td>
        <td>{displayPotential(s)}</td>
        <td>{value ? Math.round(value(s)) : '—'}</td>
        <td>{avg.gamesPlayed > 0 ? stat1(avg.ppg) : '—'}</td>
        <td>{avg.gamesPlayed > 0 ? stat1(avg.rpg) : '—'}</td>
        <td>{avg.gamesPlayed > 0 ? stat1(avg.apg) : '—'}</td>
        <td>{avg.gamesPlayed > 0 ? stat1(avg.mpg) : '—'}</td>
        <td>{avg.gamesPlayed > 0 ? stat1(avg.efficiency) : '—'}</td>
        <td>{isInjured ? <span className="injury-out-tag">{injury!.gamesRemaining}d</span> : ''}</td>
      </tr>
    );
  };

  const headerRow = (
    <tr>
      <th></th><th>Player</th><th>Pos</th><th>Age</th><th>OVR</th><th>POT</th><th>Trade Value</th>
      <th>PPG</th><th>RPG</th><th>APG</th><th>MPG</th><th>EFF</th><th>Status</th>
    </tr>
  );

  const identity = (
      <Fold title="Team identity and banners" icon="jersey" note="Colors, court and what hangs in the rafters">
        <TeamIdentityPanel team={team} history={league.franchiseHistory} currentChampion={currentChampion} currentSeason={league.season} onChange={onChange ? identity => applyTeamUpdate({ ...team, identity }) : undefined} />
      </Fold>
  );
  const table = (players: PlayerSeason[]) => <table className="db-table roster-table"><thead>{headerRow}</thead><tbody>{players.map((s, i) => renderRow(s, i, players.length))}</tbody></table>;
  return <div className="your-team-page"><PhoneRotation team={team} injuries={league.injuries} onSelectPlayer={onSelectPlayer} onTeam={onChange ? applyTeamUpdate : undefined}
    facts={phone ? undefined : <><b>{overallAvg.toFixed(1)}</b> average overall <i className={`yt-status yt-status-${status.toLowerCase().replace(/\s+/g, '-')}`}>{status}</i></>}
    more={<>{extra}{!phone && <Fold title="Every number" icon="chart" note="Age, potential, trade value, stats, and arrows to move players">
      <div className="ph-all-stats"><h4>Starters</h4>{table(starters)}<h4>Bench</h4>{table(bench)}</div></Fold>}{identity}</>} /></div>;
}
