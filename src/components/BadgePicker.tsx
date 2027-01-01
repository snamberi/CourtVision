import { EXPERIMENTAL_BADGES, NORMAL_BADGES } from '../simulation/badges';

/** Every badge, to tick. The experimental ones need Sandbox Mode. */
export function BadgePicker({ badges, disabled = false, onChange }: { badges: string[]; disabled?: boolean; onChange: (badges: string[]) => void }) {
  const chip = (b: { id: string; name: string; description: string }, extra = '') => <label key={b.id} className={`badge-chip${extra}`} title={b.description}>
    <input type="checkbox" disabled={disabled} checked={badges.includes(b.id)} onChange={e => !disabled && onChange(e.target.checked ? [...new Set([...badges, b.id])] : badges.filter(x => x !== b.id))} />
    {b.name}
  </label>;
  return <>
    <h5>Normal</h5>
    <div className="badge-grid">{NORMAL_BADGES.map(b => chip(b))}</div>
    <h5>Experimental {disabled && <span className="hint-text">(sandbox mode only)</span>}</h5>
    <div className="badge-grid">{EXPERIMENTAL_BADGES.map(b => chip(b, ' experimental'))}</div>
  </>;
}
