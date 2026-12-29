import type { ReactNode } from 'react';
import { menuArt } from '../../menu/art';
import { readMenuDesign } from '../../menu/design';
import './page.css';

/** A small coloured picture for a row (scripts/menu-art/pageIcons.mjs and the menu's own sprites). */
export function RowArt({ name }: { name: string }) {
  const design = readMenuDesign();
  return <img className="page-row-art" src={menuArt(`icon-${name}`, design) ?? menuArt(name, design)} alt="" />;
}

/** Something the page can do without until you want it: a picture, a name and one live line. The rest opens under it. */
export function Fold({ title, icon, note, open, className = '', children }: {
  title: string; icon?: string; note?: ReactNode; open?: boolean; className?: string; children: ReactNode;
}) {
  return <details className={`page-fold ${className}`} open={open}>
    <summary>{icon && <RowArt name={icon} />}<span><strong role="heading" aria-level={3}>{title}</strong>{note && <small>{note}</small>}</span></summary>
    <div className="page-fold-body">{children}</div>
  </details>;
}

/** Folds that belong together: one card on a phone, two columns on a computer. */
export function FoldList({ label, children }: { label?: string; children: ReactNode }) {
  return <div className="page-folds" role={label ? 'group' : undefined} aria-label={label}>{children}</div>;
}
