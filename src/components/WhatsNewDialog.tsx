import { themeOf } from '../content/updates';
import type { CSSProperties } from 'react';
import './updatesHub.css';
import { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { unseenReleases, markReleasesSeen, RELEASES } from '../content/whatsNew';
import { IS_DESKTOP_BUILD } from '../appMode';
import { track } from '../analytics/track';

/** `**bold**` only; the items are ours. */
const rich = (t: string) => t.split(/(\*\*[^*]+\*\*)/).map((part, i) => part.startsWith('**') ? <b key={i}>{part.slice(2, -2)}</b> : part);

/** Once per update, returning players can scroll through the release notes on the main menu. */
export function WhatsNewDialog({ force = false, onClose }: { /** Opened on purpose (the phone's What's New app): the latest updates, read or not. */ force?: boolean; onClose?: () => void } = {}) {
  const [releases] = useState(() => (force ? RELEASES.slice(0, 2) : unseenReleases()));
  const [open, setOpen] = useState(releases.length > 0);
  const close = () => { markReleasesSeen(); setOpen(false); onClose?.(); };
  useEffect(() => {
    if (!open) return;
    track('whats_new', { release: releases[0].id });
  }, [open, releases]);
  if (!open) return null;
  return <Modal label="What's new" onClose={close} className="whats-new">
      <h2>What’s new</h2>
      {releases.slice(0, 2).map(r => <section key={r.id} style={{ '--upd-accent': themeOf(r).accent } as CSSProperties}>
        <h3>{r.title}</h3>
        <ul>{r.items.map(t => <li key={t}>{rich(t)}</li>)}</ul>
      </section>)}
      <div className="contest-actions whats-new-actions dialog-actions">
        <button data-dialog-focus className="primary" onClick={close}>Let’s play</button>
        <a className="link-button" href="#/updates" onClick={close}>Every update</a>
        {!IS_DESKTOP_BUILD && <a className="link-button" href="/changelog.html" onClick={() => markReleasesSeen()}>Full changelog</a>}
      </div>
  </Modal>;
}
