import type { CSSProperties, ReactNode } from 'react';
import { displayRating } from '../../simulation/engine/overall';
import { personOf } from '../../college/people';
import { programStars, school } from '../../college/schools';
import type { CollegePlayer, CollegeRun } from '../../college/types';
import { YEAR_SHORT } from '../../college/types';
import { perGame } from '../../college/game';
import { happiness, moodWord } from '../../college/offseason';
import { PlayerAvatar } from '../PlayerAvatar';
import { PixelIcon } from '../PixelIcon';

/* Small pieces every College Coach page uses. */

export const rating = (o: number) => displayRating(o / 10);
export const one = (v: number) => v.toFixed(1);
export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
/** What his potential means, in words: the number itself stays with the scouts. */
export const upside = (p: number) => (p >= 84 ? 'Pro star' : p >= 74 ? 'Pro starter' : p >= 65 ? 'Pro bench' : p >= 57 ? 'Overseas pro' : 'College player');
const light = (hex: string) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) > 150; };

/** A school's two colors and the ink that reads on the first. */
export const schoolColors = (at: number) => { const s = school(at); return { '--clg-a': s.primary, '--clg-b': s.secondary, '--clg-ink': light(s.primary) ? '#10141b' : '#ffffff' } as CSSProperties; };
/** A school's colors and letters. No logos. */
export function SchoolBadge({ at, size = 34 }: { at: number; size?: number }) {
  const s = school(at);
  return <span className="clg-badge" aria-hidden="true" style={{ ...schoolColors(at), width: size, height: size, fontSize: Math.round(size * (s.abbr.length > 3 ? 0.27 : 0.34)) } as CSSProperties}>{s.abbr}</span>;
}
export function Stars({ n, of = 'star recruit' }: { n: number; of?: string }) {
  return <span className="clg-stars" role="img" aria-label={`${n}-${of}`}>{Array.from({ length: n }, (_, i) => <PixelIcon key={i} name="star" size={12} />)}</span>;
}
export const ProgramStars = ({ prestige }: { prestige: number }) => <Stars n={programStars(prestige / 10)} of="star program" />;

/** A player's face, in his school's colors (gray until he has one). */
export function Face({ s, at, size = 44, full }: { s: number; at?: number; size?: number; full?: boolean }) {
  const who = personOf(s), c = at != null && at >= 0 ? school(at) : undefined;
  return <PlayerAvatar playerId={who.name} title="" primaryColor={c?.primary ?? '#4a5568'} secondaryColor={c?.secondary ?? '#a0aec0'} jerseyNumber={full ? who.number : undefined} heightInches={full ? who.height : undefined} mode={full ? 'full' : 'portrait'} size={size} />;
}
export function Bar({ value, mark, label, tone = '' }: { value: number; mark?: number; label: string; tone?: string }) {
  return <span className={`clg-bar ${tone}`} role="img" aria-label={label}><i style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />{mark != null && <b style={{ left: `${Math.max(0, Math.min(100, mark))}%` }} />}</span>;
}
/** A cap on the table on signing day. */
export function Cap({ at, on }: { at: number; on?: boolean }) {
  const s = school(at);
  return <span className={`clg-cap ${on ? 'on' : ''}`}>
    <svg viewBox="0 0 22 13" width={88} height={52} shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#0b1018" d="M6 0H14V1H16V2H17V4H18V8H22V11H20V12H12V11H3V10H1V6H2V3H3V2H4V1H6Z" />
      <path fill={s.primary} d="M6 1H14V2H16V4H17V9H2V6H3V3H4V2H6Z" />
      <path fill={s.secondary} d="M9 0H11V1H9ZM11 9H21V10H19V11H12V10H11Z" />
      <path fill="#ffffff" opacity=".28" d="M5 3H8V4H5ZM4 4H5V7H4Z" />
    </svg>
    <span>{s.short}</span>
  </span>;
}
export const height = (inches: number) => `${Math.floor(inches / 12)}'${inches % 12}"`;
/** "Kai Boyd, SG" */
export const tag = (s: number) => { const p = personOf(s); return `${p.name}, ${p.pos}`; };
export const lineText = (p: Pick<CollegePlayer, 'l'>) => { const g = perGame(p.l); return g.gp ? `${one(g.pts)} pts, ${one(g.reb)} reb, ${one(g.ast)} ast` : 'No games yet'; };

/** One of your players in a list. */
export function PlayerRow({ run, p, on, onClick, side, note }: { run: CollegeRun; p: CollegePlayer; on?: boolean; onClick?: () => void; side?: ReactNode; note?: ReactNode }) {
  const who = personOf(p.s), mood = happiness(run, p), low = mood < 50;
  const body = <>
    <Face s={p.s} at={run.me} />
    <span className="clg-row-who"><strong>{who.name}</strong><small>{who.pos}, {YEAR_SHORT[p.y]}, {upside(p.p)}</small><small>{note ?? <>{lineText(p)}{p.l?.[0] ? `, ${one(perGame(p.l).min)} min` : ''}</>}</small></span>
    <span className="clg-row-side">{side ?? <><b className="clg-ovr">{rating(p.o)}</b><small className={low ? 'bad' : ''}>{moodWord(mood)}</small></>}</span>
  </>;
  return onClick ? <button type="button" className="clg-row" aria-pressed={!!on} onClick={onClick}>{body}</button> : <div className="clg-row">{body}</div>;
}
export function Chips({ items, label }: { label: string; items: [value: ReactNode, name: string][] }) {
  return <dl className="page-chips" aria-label={label}>{items.map(([v, n]) => <div key={n}><dt>{n}</dt><dd>{v}</dd></div>)}</dl>;
}
/** A choice between a few ways: a card each, one is on. */
export function Choices<T extends string>({ label, options, value, onPick }: { label: string; value: T; onPick: (id: T) => void; options: { id: T; name: string; note: ReactNode; extra?: ReactNode }[] }) {
  return <div className="clg-choices" role="radiogroup" aria-label={label}>{options.map(o => <button key={o.id} type="button" role="radio" aria-checked={o.id === value} className="clg-choice" onClick={() => onPick(o.id)}><strong>{o.name}</strong><small>{o.note}</small>{o.extra}</button>)}</div>;
}
export function Card({ title, note, children, className = '' }: { title: string; note?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`clg-card ${className}`} aria-label={title}><header><h2>{title}</h2>{note && <small>{note}</small>}</header>{children}</section>;
}
