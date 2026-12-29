import type { CSSProperties, ReactNode } from 'react';
import { menuArt } from '../../menu/art';
import { readMenuDesign } from '../../menu/design';
import './page.css';

/**
 * The top of a page: one pixel scene, the page's name, one line and the one button that matters. The words sit on the
 * left over the plain surface; the scene fades in behind them, so they read the same in every look.
 */
export function PageBanner({ scene, title, kicker, note, headingLevel = 1, figure, tint, corner, slim, className = '', children }: {
  /** A drawing from scripts/menu-art/pageScenes.mjs, or any other picture of the menu art by its full name. */
  scene: string;
  title: ReactNode;
  kicker?: ReactNode;
  note?: ReactNode;
  headingLevel?: 1 | 2;
  /** Stands on the scene's floor, such as the player whose career this is. */
  figure?: ReactNode;
  /** A team's color for the edge. */
  tint?: string;
  /** The way back and small actions, in the top right corner. */
  corner?: ReactNode;
  /** Less tall, for the middle of a game. */
  slim?: boolean;
  className?: string;
  /** The main button first, then anything small. */
  children?: ReactNode;
}) {
  const Heading = `h${headingLevel}` as const;
  return <section className={`page-banner ${slim ? 'page-banner-slim' : ''} ${corner ? 'has-corner' : ''} ${className}`} style={tint ? { '--page-tint': tint } as CSSProperties : undefined}>
    <img className="page-banner-art" src={menuArt(`scene-${scene}`, readMenuDesign()) ?? menuArt(scene, readMenuDesign())} alt="" />
    {figure && <div className="page-banner-figure" aria-hidden="true">{figure}</div>}
    {corner && <div className="page-banner-corner">{corner}</div>}
    <div className="page-banner-copy">
      {kicker && <p className="page-banner-kicker">{kicker}</p>}
      <Heading>{title}</Heading>
      {note && <p className="page-banner-note">{note}</p>}
      {children}
    </div>
  </section>;
}
