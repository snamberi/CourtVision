import type { ReactNode } from 'react';
import { PixelIcon } from '../PixelIcon';
import { PageBanner } from '../page/PageBanner';
import './menuScreen.css';
import '../page/modeLook.css';

export function MenuScreen({ children }: { children: ReactNode }) {
  return <div className="cv-arena menu-screen">{children}</div>;
}

export function MenuHeading({ title, onBack, backLabel = 'Main Menu', actions, status, art, line, slim }: {
  title: string;
  /** A scene from scripts/menu-art/pageScenes.mjs: the heading becomes the simple page's banner. */
  art?: string;
  /** One line under the title. */
  line?: ReactNode;
  slim?: boolean;
  onBack: () => void;
  backLabel?: string;
  actions?: ReactNode;
  status?: ReactNode;
}) {
  const back = <button className="arena-secondary" type="button" onClick={onBack}><PixelIcon name="exit" size={16} /> {backLabel}</button>;
  if (art) return <PageBanner scene={art} title={title} note={line} slim={slim} corner={back} className="menu-banner">
    {status && <div className="menu-screen-status">{status}</div>}
    {actions && <div className="page-banner-actions">{actions}</div>}
  </PageBanner>;
  return <header className="arena-heading menu-screen-heading">
    <div><h1>{title}</h1>{status && <div className="menu-screen-status">{status}</div>}</div>
    <div className="menu-screen-actions">
      {actions}
      {back}
    </div>
  </header>;
}
