import { useEffect, useRef, useState } from 'react';
import type { League } from '../../simulation/league';
import { retireJerseyNumber } from '../../simulation/league';
import { summerFarewells, type Farewell } from '../../simulation/farewell';
import { resolveTeamIdentity } from '../../simulation/teamIdentity';
import { formatSeason } from '../../simulation/calendar';
import { throughTheYears } from '../../visuals/agedLook';
import { useFranchiseOptions } from '../../lib/franchiseOptions';
import { audioCue } from '../../audio/gameAudio';
import { celebrate } from '../../fx/effects';
import { Modal } from '../Modal';
import { PixelJersey } from '../jerseys/JerseyShelf';
import { PlayerAvatar } from '../PlayerAvatar';
import './farewell.css';

/** One legend's last night: the lights go down, he waves, and his jersey goes up if it's staying. */
export function FarewellNight({ league, farewell: f, more, onRetire, onSelectPlayer, onNext }: { league: League; farewell: Farewell; more: number; onRetire?: (f: Farewell) => void; onSelectPlayer: (id: string) => void; onNext: () => void }) {
  const team = league.teams.find(t => t.teamId === f.teamId), kit = team ? resolveTeamIdentity(team) : undefined, [raised, setRaised] = useState(false), up = f.hangs || raised, name = f.player.playerId;
  const faces = throughTheYears(f.player), shown = faces.length > 5 ? [faces[0], ...faces.slice(1, -1).filter((_, i, a) => i % Math.ceil(a.length / 3) === 0).slice(0, 3), faces.at(-1)!] : faces;
  const cheer = () => { audioCue('reward'); if (kit) celebrate([kit.primary, kit.secondary, '#ffd166', '#f4f0e6']); };
  return <Modal label={`Farewell to ${name}`} onClose={onNext} className="farewell-modal" panelClassName="farewell">
    <div className={`farewell-stage${up ? ' up' : ''}`} style={{ ['--fw-team' as string]: kit?.primary, ['--fw-trim' as string]: kit?.secondary }}>
      <span className="farewell-beam" aria-hidden="true" />
      {f.number != null && <div className="farewell-jersey"><PixelJersey team={team} teamId={f.teamId} number={f.number} retired={up} size={104} /></div>}
      <button type="button" className="farewell-man" onClick={() => onSelectPlayer(name)} aria-label={name}><PlayerAvatar playerId={name} teamId={f.teamId} jerseyNumber={f.number} primaryColor={kit?.primary} secondaryColor={kit?.secondary} age={f.player.age} appearance={faces.at(-1)?.look} size={122} pose="raise" /></button>
      <span className="farewell-floor" aria-hidden="true" />
    </div>
    <div className="farewell-words"><small>{f.legend ? 'A legend says goodbye' : 'One of yours says goodbye'}</small><h2>{name}</h2>
      <p>{f.seasons} seasons, {f.games.toLocaleString('en-US')} games and {f.points.toLocaleString('en-US')} points. The last one was {formatSeason(f.record.finalSeason)}.</p>
      {f.honors.length > 0 && <p className="farewell-honors">{f.honors.join(' · ')}</p>}
      {shown.length > 1 && <ol className="farewell-years" aria-label="Through the years">{shown.map(y => <li key={y.season}><PlayerAvatar playerId={name} teamId={f.teamId} primaryColor={kit?.primary} secondaryColor={kit?.secondary} age={y.age} appearance={y.look} mode="portrait" size={46} /><small>Age {y.age}</small></li>)}</ol>}
      <ul className="farewell-shirts" aria-label="Every jersey he wore">{f.jerseys.slice(0, 7).map(j => <li key={`${j.teamId}${j.label ?? ''}${j.number}`}><PixelJersey team={league.teams.find(t => t.teamId === j.teamId)} teamId={j.teamId} number={j.number} retired={j.teamId === f.teamId && j.number === f.number && up} size={44} /></li>)}</ul>
      {f.hangs && !f.yours && <p>{team?.name} hang number {f.number} in the rafters tonight.</p>}
      <div className="farewell-actions">{f.yours && f.number != null && !up && onRetire && <button type="button" className="page-main" onClick={() => { setRaised(true); onRetire(f); cheer(); }}>Retire number {f.number}</button>}
        <button type="button" className={f.yours && !up && onRetire ? 'page-side' : 'page-main'} data-dialog-focus onClick={onNext}>{more ? `Next (${more} more)` : 'Goodbye, and thank you'}</button></div>
    </div>
  </Modal>;
}

/** Waits for a summer's retirements and holds the ceremonies, one after another. Off with the other moments after games. */
export function Farewells({ league, saveId, teamId, busy, onLeague, onSelectPlayer }: { league: League; saveId: string | null; teamId: string | null; busy: boolean; onLeague: (change: (l: League) => League) => void; onSelectPlayer: (id: string) => void }) {
  const { gameNights } = useFranchiseOptions(), seen = useRef<{ saveId: string | null; season?: string; count: number } | null>(null), [line, setLine] = useState<Farewell[]>([]);
  useEffect(() => {
    if (busy) return;
    const was = seen.current, all = league.retiredPlayers ?? [];
    seen.current = { saveId, season: league.season, count: all.length };
    if (!was || was.saveId !== saveId || was.season === league.season || all.length <= was.count || !gameNights || league.seasonPhase !== 'draft') return;
    const last = all.slice(was.count).filter(r => r.finalSeason === league.franchiseHistory?.at(-1)?.season);
    setLine(summerFarewells(league, teamId, last));
  }, [league, saveId, teamId, busy, gameNights]);
  if (!line.length) return null;
  return <FarewellNight key={line[0].player.playerId} league={league} farewell={line[0]} more={line.length - 1} onNext={() => setLine(l => l.slice(1))} onSelectPlayer={id => { setLine([]); onSelectPlayer(id); }}
    onRetire={f => onLeague(l => ({ ...l, teams: l.teams.map(t => t.teamId === f.teamId ? retireJerseyNumber(t, f.number!, f.player.playerId, f.record.finalSeason) : t) }))} />;
}
