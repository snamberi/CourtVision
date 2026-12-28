import { useMemo, useState } from 'react';
import { findPlayer, type CareerMeta, type Offer } from '../../career/career';
import { careerRecordChases, type CareerRecordTarget } from '../../career/insights';
import { CAREER_DEFENSE, CAREER_OFFENSE, type CareerPlaystyle } from '../../career/playstyle';
import { canStartCareerDuo, careerTeamFit, careerWorldInvitation, currentMentee, DUO_BUILDS, eligibleCareerMentees } from '../../career/seasonChoices';
import type { CareerWorld } from '../../career/storage';
import type { NbaHistory } from '../../history/nbaHistoryData';
import { formatSeasonYear } from '../../simulation/calendar';
import { displayOverall } from '../../simulation/engine/overall';
import type { PlayerSeason } from '../../simulation/types';

export type CareerChoice = { type: 'playstyle'; style: CareerPlaystyle } | { type: 'mentor'; playerId: string }
  | { type: 'international'; year: number; play: boolean }
  | { type: 'duo'; name: string; teamId: string; build: keyof typeof DUO_BUILDS }
  | { type: 'record'; target?: CareerRecordTarget };

export function CareerFitReport({ world, player, offers }: { world: CareerWorld; player: PlayerSeason; offers: Offer[] }) {
  return <details className="career-options"><summary>Compare team fit</summary>
    <div className="feature-table-scroll"><table className="db-table career-data-table">
      <caption>Estimated role and title chances from current rosters</caption>
      <thead><tr><th>Team</th><th>MPG</th><th>Shots/game</th><th>Title chance</th><th>Key teammates</th></tr></thead>
      <tbody>{offers.map(offer => {
        const fit = careerTeamFit(world, player, offer);
        return fit && <tr key={offer.teamId}><th scope="row">{offer.teamName}</th><td>{fit.minutes.toFixed(0)}</td>
          <td>{fit.shots.toFixed(1)}</td><td>{(100 * fit.chance).toFixed(1)}%</td><td>{fit.teammates.join(', ')}</td></tr>;
      })}</tbody>
    </table></div>
  </details>;
}

export function CareerRecordChase({ history, meta, world, busy, onChoice }: {
  history: NbaHistory; meta: CareerMeta; world: CareerWorld; busy: boolean; onChoice: (choice: CareerChoice) => void;
}) {
  const stats = world.phase === 'inSeason' ? findPlayer(world.league, world.extras, meta.playerId)?.player.seasonStats : undefined;
  const chases = useMemo(() => careerRecordChases(history, meta.years, stats), [history, meta.years, stats]);
  return <section>
    <h4>All-time record chase</h4>
    {chases.every(row => !row.total) && <p className="hint-text">Play regular-season games to see who is next on the all-time lists.</p>}
    <ul className="career-record-notes">{chases.filter(row => row.total).map(row => <li key={row.stat}>
      <strong>{row.stat} · #{row.rank?.toLocaleString()}</strong>
      {row.next && ` · ${row.remaining.toLocaleString()} to pass ${row.next.name}`}
      {row.games && ` (~${row.games.toLocaleString()} games at your recent pace)`}
      {row.passed && <span> · Passed {row.passed} last season</span>}
      {row.next && <button type="button" className="link-button" disabled={busy || meta.autopilot}
        onClick={() => onChoice({ type: 'record', target: { stat: row.stat, ...row.next! } })}>Track {row.stat.toLowerCase()}</button>}
    </li>)}</ul>
    {meta.recordTarget && <button type="button" className="link-button" disabled={busy || meta.autopilot}
      onClick={() => onChoice({ type: 'record' })}>Clear tracked record</button>}
  </section>;
}

export function CareerLegacyChoices({ meta, world }: { meta: CareerMeta; world?: CareerWorld | null }) {
  const mentee = world ? currentMentee(world, meta) : meta.mentee;
  const duo = meta.duo;
  const partner = world && duo && findPlayer(world.league, world.extras, duo.playerId);
  const rows = duo?.years ?? [];
  return <>
    {mentee && <section className="cv-panel career-plan-wide"><h3 className="hunt-subhead">Mentorship · {mentee.playerId}</h3>
      <p className="hint-text">Ratings since you began mentoring in {formatSeasonYear(mentee.season)}</p>
      <dl className="career-record-grid">{Object.entries(mentee.baseline).map(([skill, rating]) =>
        <div className="career-record" key={skill}><dt>{skill}</dt><dd>{Math.round(rating)} → {Math.round(mentee.latest[skill] ?? rating)}</dd></div>)}</dl>
    </section>}
    {!!meta.international?.length && <section className="cv-panel career-plan-wide"><h3 className="hunt-subhead">International career</h3>
      <ul className="career-record-notes">{meta.international.map(row => <li key={row.year}>
        <strong>{row.year} · {row.country}</strong> · {row.games} GP · {row.points} PTS{row.medal && ` · ${row.medal} medal`}
      </li>)}</ul>
    </section>}
    {duo && <section className="cv-panel career-plan-wide"><h3 className="hunt-subhead">Duo Career · {duo.playerId}</h3>
      {partner && <p>{world?.league.teams.find(team => team.teamId === partner.teamId)?.name ?? 'Free agent'} · {displayOverall(partner.player)} OVR</p>}
      {!rows.length && <p className="hint-text">Both rookies are in the same league. Season stats appear after simulation.</p>}
      {!!rows.length && <div className="feature-table-scroll"><table className="db-table career-data-table">
        <thead><tr><th>Season</th><th>Team</th><th>GP</th><th>PPG</th><th>RPG</th><th>APG</th><th>Awards</th></tr></thead>
        <tbody>{rows.map(({ season, stats, teamName, awards }) => <tr key={season}><th scope="row">{formatSeasonYear(season)}</th>
          <td>{teamName}</td><td>{stats.gamesPlayed}</td>{[stats.points, stats.oreb + stats.dreb, stats.ast].map((total, i) =>
            <td key={i}>{stats.gamesPlayed ? (total / stats.gamesPlayed).toFixed(1) : '—'}</td>)}<td>{awards.map(award => award.label).join(', ') || '—'}</td>
        </tr>)}</tbody>
      </table></div>}
    </section>}
  </>;
}

interface ChoiceProps { meta: CareerMeta; world: CareerWorld; busy: boolean; onChoice: (choice: CareerChoice) => void }

/** How he plays and who he guards. */
export function CareerPlaystyleChoice({ meta, busy, onChoice }: Omit<ChoiceProps, 'world'>) {
  if (meta.weekly) return null;
  const style = meta.playstyle ?? { offense: 'balanced', defense: 'position' };
  const disabled = busy || meta.autopilot;
  return <section><h4>Playstyle</h4>
    <div className="career-data-controls">
      <label>Offensive role <select disabled={disabled} value={style.offense} onChange={e => onChoice({ type: 'playstyle', style: { ...style, offense: e.target.value as CareerPlaystyle['offense'] } })}>
        {Object.entries(CAREER_OFFENSE).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
      <label>Defensive assignment <select disabled={disabled} value={style.defense} onChange={e => onChoice({ type: 'playstyle', style: { ...style, defense: e.target.value as CareerPlaystyle['defense'] } })}>
        {Object.entries(CAREER_DEFENSE).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
    </div>
  </section>;
}

/** A veteran can take a younger teammate under his wing. */
export function CareerMenteeChoice({ meta, world, busy, onChoice }: ChoiceProps) {
  const mentees = eligibleCareerMentees(world, meta);
  if (meta.weekly || !mentees.length) return null;
  return <section><h4>Mentor a younger teammate</h4>
    <label>Player to mentor <select disabled={busy || meta.autopilot} value={mentees.some(p => p.playerId === meta.mentee?.playerId) ? meta.mentee?.playerId : ''}
      onChange={e => e.target.value && onChoice({ type: 'mentor', playerId: e.target.value })}>
      <option value="" disabled>Choose a teammate</option>{mentees.map(player => <option key={player.playerId} value={player.playerId}>{player.playerId} · Age {player.age}</option>)}
    </select></label>
  </section>;
}

/** Only there in a summer his country calls, so it stays in the open. */
export function CareerInvitation({ meta, world, busy, onChoice }: ChoiceProps) {
  const invitation = useMemo(() => !meta.weekly ? careerWorldInvitation(world, meta) : undefined, [world, meta]);
  if (!invitation) return null;
  const disabled = busy || meta.autopilot;
  return <section className="cv-panel career-plan-wide career-decision"><h3 className="hunt-subhead">World Games invitation</h3>
    <p>{invitation.year} · {invitation.city} · {invitation.country}</p>
    <div className="career-actions">
      <button type="button" className="arena-secondary" disabled={disabled} aria-pressed={invitation.decision === true}
        onClick={() => onChoice({ type: 'international', year: invitation.year, play: true })}>Represent {invitation.country}</button>
      <button type="button" className="arena-secondary" disabled={disabled} aria-pressed={invitation.decision === false}
        onClick={() => onChoice({ type: 'international', year: invitation.year, play: false })}>Rest this summer</button>
    </div>
  </section>;
}

/** A separate save with a second rookie. */
export function CareerDuoStart({ meta, world, busy, onChoice }: ChoiceProps) {
  const [name, setName] = useState('');
  const [teamId, setTeamId] = useState('');
  const [build, setBuild] = useState<keyof typeof DUO_BUILDS>('creator');
  if (!canStartCareerDuo(meta, world)) return null;
  return <details className="career-options">
    <summary>Start a two-player Career</summary>
    <p className="hint-text">Create a separate save with a second rookie as a teammate or rival.</p>
    <div className="career-data-controls">
      <label>Second rookie name <input value={name} maxLength={40} onChange={e => setName(e.target.value)} /></label>
      <label>Build <select value={build} onChange={e => setBuild(e.target.value as typeof build)}>
        {Object.entries(DUO_BUILDS).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}</select></label>
      <label>Starting team <select value={teamId} onChange={e => setTeamId(e.target.value)}>
        <option value="">Choose a team</option>{world.league.teams.map(team => <option key={team.teamId} value={team.teamId}>{team.name}</option>)}</select></label>
    </div>
    <button type="button" className="arena-secondary" disabled={busy || meta.autopilot || !teamId || !name.trim()}
      onClick={() => onChoice({ type: 'duo', name, teamId, build })}>Create duo save</button>
  </details>;
}
