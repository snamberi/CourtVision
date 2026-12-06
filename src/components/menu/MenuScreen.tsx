import type { ReactNode } from 'react';
import { PixelIcon } from '../PixelIcon';
import './menuScreen.css';

export function MenuScreen({ children }: { children: ReactNode }) {
  return <div className="cv-arena menu-screen">{children}</div>;
}

export function MenuHeading({ title, onBack, backLabel = 'Main Menu', actions, status }: {
  title: string;
  onBack: () => void;
  backLabel?: string;
  actions?: ReactNode;
  status?: ReactNode;
}) {
  return <header className="arena-heading menu-screen-heading">
    <div><h1>{title}</h1>{status && <div className="menu-screen-status">{status}</div>}</div>
    <div className="menu-screen-actions">
      {actions}
      <button className="arena-secondary" type="button" onClick={onBack}><PixelIcon name="exit" size={16} /> {backLabel}</button>
    </div>
  </header>;
}
