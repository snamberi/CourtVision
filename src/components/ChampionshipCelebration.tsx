import { useEffect, useMemo, useRef, useState } from 'react';
import type { League } from '../simulation/league';
import type { PlayerSeason } from '../simulation/types';
import { calculateOverall } from '../simulation/engine/overall';
import { formatSeason, formatSeasonYear } from '../simulation/calendar';
import { resolveTeamIdentity } from '../simulation/teamIdentity';
import { PlayerAvatar } from './PlayerAvatar';
import { PixelTrophy } from './PixelTrophy';
import { TeamLogo } from './TeamLogo';
import { celebrate, shake } from '../fx/effects';
import { audioCue } from '../audio/gameAudio';
import { TitleParade } from './parade/TitleParade';
import { paradeId } from '../relics/parades';

/* The title celebration: the whole championship roster around the trophy, the Finals MVP in the
 * middle holding his trophy overhead, confetti in team colors and camera flashes. */

export interface CelebrationInfo {
  teamId: string;
  season: string;
  fmvpId: string | null;
  /** Set when the Finals MVP played for the team that lost: he is named, and the champions' best player takes the middle. */
  fmvpOtherTeam?: { id: string | null; name: string };
  /** "31.2 PTS · 8.5 REB · 6.0 AST in 6 games" */
  fmvpLine?: string;
  /** "Won the Finals 4–2 over the Harbor City Gulls" */
  seriesLine?: string;
  /** Roster to show (defaults to the team's current roster). */
  playerIds?: string[];
}

export function ChampionshipCelebration({ league, info, onClose, onSelectPlayer, yours }: {
  league: League; info: CelebrationInfo; onClose: () => void; onSelectPlayer?: (id: string) => void; /** Your own team won it: you can hold a parade. */ yours?: boolean;
}) {
  const team = league.teams.find(t => t.teamId === info.teamId);
  const identity = team ? resolveTeamIdentity(team) : null;
  const dialog = useRef<HTMLDivElement>(null);
  // Your title: the trophy waits on its stand until you have your star lift it.
  const [lifted, setLifted] = useState(false);
  useEffect(() => { dialog.current?.focus(); }, []);
  // Confetti cannons in the champions' colors as the curtain rises (skipped for reduced motion).
  const primary = identity?.primary, secondary = identity?.secondary;
  useEffect(() => {
    if (!primary || !secondary) return;
    const t = window.setTimeout(() => celebrate([primary, secondary, '#ffd166', '#f4f0e6']), 450);
    return () => window.clearTimeout(t);
  }, [primary, secondary]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Stars nearest the middle: the Finals MVP in the center, then the rest by overall, alternating sides.
  const { center, front, back } = useMemo(() => {
    const byId = new Map<string, PlayerSeason>();
    for (const t of league.teams) for (const s of t.seasons) byId.set(s.playerId, s);
    for (const r of league.retiredPlayers ?? []) if (r.finalSeasonData && !byId.has(r.playerId)) byId.set(r.playerId, r.finalSeasonData);
    const ids = info.playerIds?.length ? info.playerIds : team?.seasons.map(s => s.playerId) ?? [];
    const ranked = ids.filter(id => id !== info.fmvpId || info.fmvpOtherTeam)
      .sort((a, b) => (byId.get(b) ? calculateOverall(byId.get(b)!) : 0) - (byId.get(a) ? calculateOverall(byId.get(a)!) : 0))
      .slice(0, info.fmvpOtherTeam ? 15 : 14);
    const others = info.fmvpOtherTeam ? ranked.slice(1) : ranked;
    const frontCount = Math.min(6, others.length);
    const frontIds = others.slice(0, frontCount);
    // Alternate left/right so the best players stand closest to the trophy.
    const left: string[] = [], right: string[] = [];
    frontIds.forEach((id, i) => (i % 2 === 0 ? left : right).push(id));
    return { center: info.fmvpOtherTeam ? ranked[0] ?? null : info.fmvpId, front: { left: left.reverse(), right }, back: others.slice(frontCount) };
  }, [league, info, team]);

  const fmvp = info.fmvpId;
  const confetti = useMemo(() => Array.from({ length: 56 }, (_, i) => ({
    left: (i * 53) % 100, delay: (i % 14) * 0.21, dur: 2.6 + (i % 5) * 0.35,
    color: [identity?.primary ?? '#f47b20', identity?.secondary ?? '#f4f0e6', '#ffd166', '#f4f0e6'][i % 4], size: 4 + (i % 3) * 2,
  })), [identity]);

  if (!team || !identity) return null;
  const jersey = (id: string) => league.teams.flatMap(t => t.seasons).find(s => s.playerId === id)?.jerseyNumber ?? null;
  const person = (id: string, size: number, i: number, raise: boolean) => (
    <button key={id} className="cc-player" style={{ animationDelay: `${(i % 7) * 0.13}s` }} onClick={() => onSelectPlayer?.(id)} title={id}>
      <PlayerAvatar playerId={id} teamId={team.teamId} jerseyNumber={jersey(id)} mode="full" size={size} pose={raise ? 'raise' : 'stand'} />
    </button>
  );

  return <div className="cc-backdrop" role="presentation">
    <div className="cc-dialog" role="dialog" aria-modal="true" aria-label={`${team.name} are the ${formatSeason(info.season)} champions`} tabIndex={-1} ref={dialog}
      style={{ ['--cc-primary' as string]: identity.primary, ['--cc-secondary' as string]: identity.secondary, ['--cc-court' as string]: identity.courtPaint }}>
      <div className="cc-stage">
        <div className="cc-lights" aria-hidden="true"><i /><i /><i /></div>
        <div className="cc-flashes" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} style={{ left: `${8 + i * 12}%`, animationDelay: `${i * 0.37}s` }} />)}</div>
        <div className="cc-banner">
          <TeamLogo team={team} size={44} />
          <div><span className="pixel-eyebrow">{formatSeason(info.season)} CHAMPIONS</span><h2>{team.name}</h2></div>
          <TeamLogo team={team} size={44} />
        </div>
        <div className="cc-group">
          {back.length > 0 && <div className="cc-row cc-back">{back.map((id, i) => person(id, 56, i, i % 2 === 1))}</div>}
          <div className="cc-row cc-front">
            <div className="cc-side">{front.left.map((id, i) => person(id, 70, i + 1, i % 2 === 0))}</div>
            {center && <div className="cc-fmvp">
              {lifted ? <span className="cc-fmvp-trophy cc-hoist"><PixelTrophy award="champion" size={64} title="Championship trophy" /></span>
                : !info.fmvpOtherTeam && <span className="cc-fmvp-trophy"><PixelTrophy award="fmvp" size={44} title="Finals MVP trophy" /></span>}
              {person(center, 90, 0, true)}
            </div>}
            <div className="cc-side">{front.right.map((id, i) => person(id, 70, i + 2, i % 2 === 1))}</div>
          </div>
          <div className="cc-trophy-stand">{lifted ? !info.fmvpOtherTeam && <PixelTrophy award="fmvp" size={44} title="Finals MVP trophy" /> : <PixelTrophy award="champion" size={64} title="Championship trophy" className="cc-cup" />}<span className="cc-riser" /></div>
        </div>
        <div className="cc-floor" aria-hidden="true" />
        <div className="cc-confetti" aria-hidden="true">{confetti.map((c, i) => <i key={i} style={{ left: `${c.left}%`, width: c.size, height: c.size, background: c.color, animationDelay: `${c.delay}s`, animationDuration: `${c.dur}s` }} />)}</div>
      </div>
      <div className="cc-caption">
        {info.seriesLine && <p>{info.seriesLine}</p>}
        {fmvp && <p className="cc-fmvp-line"><PixelTrophy award="fmvp" size={16} /> Finals MVP: <button className="link-button" onClick={() => onSelectPlayer?.(fmvp)}>{fmvp}</button>{info.fmvpOtherTeam ? ` of the ${info.fmvpOtherTeam.name}, in defeat` : ''}{info.fmvpLine ? ` · ${info.fmvpLine}` : ''}</p>}
        {yours && <TitleParade title={{ id: paradeId(league.origin?.seed, team.teamId, info.season), team: team.name, year: formatSeasonYear(info.season), primary: identity.primary, secondary: identity.secondary }} />}
        {yours && !lifted && <button className="primary" onClick={() => { setLifted(true); audioCue('reward'); shake(dialog.current, 'big'); celebrate([identity.primary, identity.secondary, '#ffd166', '#f4f0e6']); }}>Lift the trophy</button>}
        <button className={yours && !lifted ? '' : 'primary'} onClick={onClose}>Continue</button>
      </div>
    </div>
  </div>;
}
