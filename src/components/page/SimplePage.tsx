import { useState, type ReactNode } from 'react';
import { menuArt } from '../../menu/art';
import { readMenuDesign } from '../../menu/design';
import { PixelIcon } from '../PixelIcon';
import { PageBanner as Banner } from './PageBanner';
import { RowArt } from './Fold';
import './simplePage.css';

/*
 * The simple page: a picture on top, one main thing to do, and everything else folded away in rows.
 * How to use it on another page: docs/SIMPLE_PAGES.md.
 */

/** A pixel picture in the menu design the player chose. Decoration only: the words beside it carry the meaning. */
export function PageArt({ name, className = 'pg-icon' }: { name: string; className?: string }) {
  return <img className={className} src={menuArt(name, readMenuDesign())} alt="" draggable={false} />;
}

/** The top of a page: its name, one short line and the way back, on a pixel scene (scripts/menu-art/scenes.mjs). */
export function PageBanner({ art, title, line, onBack, backLabel = 'Main Menu' }: { art: string; title: string; line?: ReactNode; onBack: () => void; backLabel?: string }) {
  return <Banner scene={art} title={title} note={line} className="menu-banner"
    corner={<button className="arena-secondary" type="button" onClick={onBack}><PixelIcon name="exit" size={16} /> {backLabel}</button>} />;
}

/** What you have, in one row of small chips. */
export function Wallet({ label, items }: { label: string; items: { art: string; name: string; value: ReactNode }[] }) {
  return <ul className="pg-wallet" aria-label={label}>{items.map(i => <li key={i.name}><PageArt name={i.art} /><span><b>{i.value}</b> <small>{i.name}</small></span></li>)}</ul>;
}

/** A titled part of the page. */
export function Section({ title, note, action, children, className = '' }: { title: ReactNode; note?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`pg-section ${className}`}>
    <div className="pg-section-head"><h2>{title}</h2>{note && <small>{note}</small>}{action}</div>
    {children}
  </section>;
}

/** Rows that open in place. Two to a line on a wide screen; an open one takes the full width. */
export function Folds({ children, label }: { children: ReactNode; label: string }) {
  return <section className="page-folds" aria-label={label}>{children}</section>;
}
/** One row: a picture, a name, what's in it now. What's inside is only built once it's opened. */
export function Fold({ art, title, note, ready, open, onOpen, children }: { art: string; title: string; note?: ReactNode; /** Something to do in here right now. */ ready?: string; open?: boolean; onOpen?: (open: boolean) => void; children: ReactNode }) {
  const [own, setOwn] = useState(false);
  const shown = open ?? own;
  return <details className="page-fold" open={shown}>
    <summary onClick={e => { e.preventDefault(); setOwn(!shown); onOpen?.(!shown); }}>
      <RowArt name={art} /><span><strong>{title}</strong>{note && <small>{note}</small>}</span>
      {ready && <em className="pg-ready">{ready}</em>}
    </summary>
    {shown && <div className="page-fold-body">{children}</div>}
  </details>;
}
