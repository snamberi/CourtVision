import { useMemo, useState } from 'react';
import type { League, LeagueTeam } from '../../simulation/league';
import { isRetired, type WornJersey, type woreTheJersey } from '../../simulation/jerseys';
import { resolveTeamIdentity } from '../../simulation/teamIdentity';
import { teamTheme } from '../../simulation/teamColors';
import { formatSeason, formatSeasonYear } from '../../simulation/calendar';
import { JERSEY_H, JERSEY_W, jerseyPaths } from '../../visuals/jerseyArt';
import './jerseys.css';

/** A jersey in pixels: today's look for a team in the league, the old colours for a name it no longer uses. */
export function PixelJersey({ team, teamId, label, number, retired, size = 96 }: { team?: LeagueTeam; teamId: string; label?: string; number: number; retired?: boolean; size?: number }) {
  const kit = team && !label ? resolveTeamIdentity(team) : null;
  const old = kit ? null : teamTheme(label ?? teamId, label);
  const primary = kit?.primary ?? old!.primary, secondary = kit?.secondary ?? old!.secondary, letters = kit?.abbreviation ?? label ?? teamId, style = kit?.jerseyStyle;
  const paths = useMemo(() => jerseyPaths({ primary, secondary, style, number, letters, retired }), [primary, secondary, style, number, letters, retired]);
  return <svg className="pixel-jersey" viewBox={`0 0 ${JERSEY_W} ${JERSEY_H}`} width={size} height={Math.round(size * JERSEY_H / JERSEY_W)} shapeRendering="crispEdges" aria-hidden="true">{paths.map(p => <path key={p.fill} fill={p.fill} d={p.d} />)}</svg>;
}

/** "2003-04 to 2009-10, 2014-15": the seasons in this jersey, runs joined up. */
export function seasonRuns(seasons: string[]): string {
  const years = [...new Set(seasons.map(s => Number(formatSeasonYear(s))))].filter(Number.isFinite).sort((a, b) => a - b);
  const runs: [number, number][] = [];
  for (const y of years) { const last = runs.at(-1); if (last && last[1] === y - 1) last[1] = y; else runs.push([y, y]); }
  const name = (y: number) => formatSeason(String(y - 1));
  return runs.map(([a, b]) => a === b ? name(a) : `${name(a)} to ${name(b)}`).join(', ');
}

interface ShelfProps {
  jerseys: WornJersey[]; league: Pick<League, 'teams'>; playerId: string;
  /** Whose rafters you decide about: your team, or any in god mode. */
  canRetire?: (teamId: string) => boolean;
  onToggle?: (teamId: string, number: number, playerId: string, raise: boolean) => void;
}

/** One pixel jersey for each team and number. A tap raises yours to the rafters, and another takes it down. */
export function JerseyShelf({ jerseys, league, playerId, canRetire, onToggle }: ShelfProps) {
  const [last, setLast] = useState<{ key: string; raise: boolean; text: string } | null>(null);
  if (!jerseys.length) return null;
  const yours = jerseys.some(j => canRetire?.(j.teamId) && league.teams.some(t => t.teamId === j.teamId));
  return <div className="jersey-shelf" data-ph-part="Jerseys">
    <ul>{jerseys.map(j => {
      const team = league.teams.find(t => t.teamId === j.teamId), retired = isRetired(team, j.number, playerId), key = `${j.teamId}|${j.label ?? ''}|${j.number}`;
      const name = j.label ?? team?.name ?? j.teamId, tap = !!team && !!onToggle && !!canRetire?.(j.teamId);
      const body = <><PixelJersey team={team} teamId={j.teamId} label={j.label} number={j.number} retired={retired} />
        <b>{name}</b><small>{seasonRuns(j.seasons)}</small><small>{j.games ? `${j.games.toLocaleString('en-US')} game${j.games === 1 ? '' : 's'}` : j.current ? 'Wears it now' : ''}</small>
        {retired ? <span className="jersey-tag gold">Retired</span> : tap ? <span className="jersey-tag">Retire</span> : null}</>;
      return <li key={key} className={`${retired ? 'retired' : ''}${last?.key === key && last.raise ? ' raised' : ''}`}>
        {tap ? <button type="button" aria-pressed={retired} aria-label={`${retired ? 'Take down' : 'Retire'} ${name} number ${j.number}, ${playerId}`}
          onClick={() => { setLast({ key, raise: !retired, text: retired ? `Number ${j.number} came down.` : `Number ${j.number} is in the ${name} rafters.` }); onToggle!(j.teamId, j.number, playerId, !retired); }}>{body}</button>
          : <div role="group" aria-label={`${name} number ${j.number}${retired ? ', retired' : ''}`}>{body}</div>}
      </li>;
    })}</ul>
    <p className="jersey-note" role="status">{last?.text ?? (yours ? 'Tap a jersey to retire it. Tap again to take it down.' : '')}</p>
    {jerseys.some(j => j.guess) && <p className="jersey-note">Some of the real numbers aren't on record, so the game picked them.</p>}
  </div>;
}

type Wearer = ReturnType<typeof woreTheJersey>[number];
const STATUS = { here: 'On the team', away: 'Left the team', retired: 'Retired' };

/** The team page's way in: find anyone who wore the jersey, then tap it. */
export function RetireAJersey({ people, league, teamId, onToggle }: { people: () => Wearer[]; league: Pick<League, 'teams'>; teamId: string; onToggle: NonNullable<ShelfProps['onToggle']> }) {
  const [open, setOpen] = useState(false), [find, setFind] = useState(''), [pick, setPick] = useState<string | null>(null);
  const all = useMemo(() => open ? people() : [], [open, people]);
  const hits = all.filter(w => w.player.playerId.toLowerCase().includes(find.trim().toLowerCase())).slice(0, 8), chosen = all.find(w => w.player.playerId === pick);
  if (!open) return <button type="button" className="page-side" onClick={() => setOpen(true)}>Retire a jersey</button>;
  return <div className="jersey-picker">
    <label>Player<input type="search" value={find} placeholder="Search anyone who played here" onChange={e => { setFind(e.target.value); setPick(null); }} /></label>
    {chosen ? <><p className="jersey-note"><b>{chosen.player.playerId}</b> <button type="button" className="link-button" onClick={() => setPick(null)}>Pick someone else</button></p>
      <JerseyShelf key={pick} jerseys={chosen.jerseys} league={league} playerId={chosen.player.playerId} canRetire={id => id === teamId} onToggle={onToggle} /></>
      : hits.length ? <ul className="jersey-people">{hits.map(w => <li key={w.player.playerId}><button type="button" onClick={() => setPick(w.player.playerId)}><b>{w.player.playerId}</b><small>{STATUS[w.status]} · {w.jerseys.map(j => `#${j.number}`).join(', ')}</small></button></li>)}</ul>
        : <p className="jersey-note">Nobody by that name has played here.</p>}
  </div>;
}
