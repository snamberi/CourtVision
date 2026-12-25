import { useMemo, useState } from 'react';
import { Modal } from './Modal';
import { PixelIcon } from './PixelIcon';
import { NAV_ICONS } from '../navigation/menu';
import { matchJump, SHORTCUTS, type JumpItem } from '../navigation/quickJump';
const RECENT = 'courtvision:recentDestinations';
const identity = (item: JumpItem) => JSON.stringify([item.tab, item.sub, item.kind, item.id]);
const readRecent = (): string[] => {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(RECENT) ?? '[]');
    return Array.isArray(value) ? value.filter((key): key is string => typeof key === 'string').slice(0, 8) : [];
  } catch { return []; }
};

/** Ctrl+K (or /): type part of a page's name and press Enter to go there. Arrow keys move the highlight. */
export function QuickJump({ items, onPick, onClose }: { items: JumpItem[]; onPick: (item: JumpItem) => void; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const [recent] = useState(readRecent);
  const found = useMemo(() => {
    if (query.trim()) return matchJump(items, query).slice(0, 12);
    const byKey = new Map(items.map(item => [identity(item), item]));
    const latest = recent.flatMap(key => byKey.has(key) ? [byKey.get(key)!] : []);
    return [...latest, ...matchJump(items, '').filter(item => !recent.includes(identity(item)))].slice(0, 12);
  }, [items, query, recent]);
  const pick = (item?: JumpItem) => {
    if (!item) return;
    const key = identity(item);
    try { sessionStorage.setItem(RECENT, JSON.stringify([key, ...recent.filter(id => id !== key)].slice(0, 8))); } catch { /* storage blocked */ }
    onPick(item); onClose();
  };
  return <Modal label="Go to a page" onClose={onClose} className="quick-jump">
    <label className="quick-jump-search"><PixelIcon name="search" size={16} />
      <input data-dialog-focus value={query} placeholder="Go to… (roster, trade, standings)" aria-label="Page name" aria-controls="quick-jump-list"
        aria-activedescendant={found[at] ? `qj-${at}` : undefined}
        onChange={e => { setQuery(e.target.value); setAt(0); }}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setAt(i => Math.max(0, Math.min(found.length - 1, i + 1))); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(i => Math.max(0, i - 1)); }
          else if (e.key === 'Enter') { e.preventDefault(); pick(found[at]); }
        }} />
    </label>
    <ul id="quick-jump-list" className="quick-jump-list" role="listbox" aria-label="Pages">
      {found.map((item, i) => <li key={`${item.group}-${item.label}`} id={`qj-${i}`} role="option" aria-selected={i === at}>
        <button className={i === at ? 'on' : ''} onMouseEnter={() => setAt(i)} onClick={() => pick(item)}>
          <PixelIcon name={NAV_ICONS[item.tab] ?? 'list'} size={14} /> <b>{item.label}</b> <small>{item.group}</small>
        </button>
      </li>)}
      {!found.length && <li className="hint-text">No page called “{query}”.</li>}
    </ul>
    <p className="hint-text quick-jump-foot">↑ ↓ to move · Enter to open · Esc to close · ? for every shortcut</p>
  </Modal>;
}

/** The "?" list of keyboard shortcuts. */
export function ShortcutHelp({ onClose }: { onClose: () => void }) {
  return <Modal label="Keyboard shortcuts" onClose={onClose} className="shortcut-help">
    <h2><PixelIcon name="list" size={16} /> Keyboard shortcuts</h2>
    <table className="db-table"><tbody>{SHORTCUTS.map(([k, what]) => <tr key={k}><td><kbd>{k}</kbd></td><td>{what}</td></tr>)}</tbody></table>
    <p className="hint-text">Letter shortcuts work when you're not typing in a box.</p>
    <button onClick={onClose}>Close</button>
  </Modal>;
}
