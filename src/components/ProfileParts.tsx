import type { ReactNode } from 'react';
import { REAL_FRANCHISES } from '../profile/favorites';
import { ERAS, GM_STYLES, FAVORITE_MODES, nameOf } from '../profile/publicProfile';
import { PixelIcon } from './PixelIcon';
import { PlayerAvatar } from './PlayerAvatar';
import { TeamLogo } from './TeamLogo';
import './profileEditor.css';
import './profileLayout.css';

/*
 * The parts your own profile and the public profile share, so both read in the same order: who the GM is, About, the
 * record, the showcase, then what they've been doing. Each number has one place on a page (docs/PROFILES.md).
 */

export interface RecordRow { label: string; value: ReactNode; /** Nothing won or played yet: shown quietly. */ none?: boolean; color?: string }
export interface RecordGroup { title: string; icon: string; rows: RecordRow[] }

/** A count row: a zero stays on the list, but quiet. */
export const countRow = (label: string, n: number): RecordRow => ({ label, value: n.toLocaleString(), none: !n });
/** "Won 3" once a hunt is won, else how far the best one got. */
export const huntRow = (wins: number, best: number): RecordRow => wins > 0 ? { label: 'League Hunts won', value: wins.toLocaleString() }
  : { label: 'Best League Hunt', value: best > 0 ? `Series ${best + 1} of 10` : '—', none: best <= 0 };

/** The record, one small list per part of the game. */
export function ProfileRecord({ groups, title = 'Record' }: { groups: RecordGroup[]; title?: string }) {
  return <section className="locker-bay profile-record">
    <h2><PixelIcon name="chart" size={18} /> {title}</h2>
    <div className="profile-record-groups">{groups.map(g => <div key={g.title}>
      <h3><PixelIcon name={g.icon} size={14} /> {g.title}</h3>
      <dl>{g.rows.map(r => <div key={r.label} className={r.none ? 'none' : undefined}><dt>{r.label}</dt><dd style={r.color ? { color: r.color } : undefined}>{r.value}</dd></div>)}</dl>
    </div>)}</div>
  </section>;
}

/** The short tags under a bio: the era, the GM style and the mode someone picked. */
export const aboutTags = (era: unknown, style: unknown, mode: unknown): string[] => {
  const [e, s, m] = [typeof era === 'string' && nameOf(ERAS, era), typeof style === 'string' && nameOf(GM_STYLES, style), typeof mode === 'string' && nameOf(FAVORITE_MODES, mode)];
  return [e && `${e} fan`, s, m && `Plays ${m} most`].filter((t): t is string => !!t);
};

/** Tags, favourite team and favourite players (the first is the top pick). `city` is a franchise's city. */
export function AboutDetails({ tags, city, players, extra }: { tags: string[]; city: string | undefined; players: { name: string; team?: string }[]; extra?: ReactNode }) {
  const team = city ? REAL_FRANCHISES.find(t => t.city === city) : undefined;
  return <>
    {tags.length > 0 && <ul className="profile-about-tags">{tags.map(t => <li key={t}>{t}</li>)}</ul>}
    {(city || extra) && <div className="profile-about-grid">
      {city && <div className="profile-about-fact"><small>FAVOURITE TEAM</small><span>{team && <TeamLogo team={{ teamId: team.id, name: team.city }} size={22} />}<b>{city}</b></span></div>}
      {extra}
    </div>}
    {players.length > 0 && <div className="profile-about-players"><small>{players.length === 1 ? 'FAVOURITE PLAYER' : 'FAVOURITE PLAYERS'}</small>
      <ol>{players.map((p, i) => <li key={p.name} className={i === 0 ? 'top' : undefined}><PlayerAvatar playerId={p.name} teamId={p.team} mode="portrait" size={34} title={p.name} /><b>{p.name}</b>{i === 0 && players.length > 1 && <em>Top pick</em>}</li>)}</ol></div>}
  </>;
}
