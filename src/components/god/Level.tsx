import { useState } from 'react';
import { LEVEL } from '../../simulation/playerMaker';
import '../godTools.css';
import './god.css';

/** A number you can drag or type. */
export function Level({ label, value, min = LEVEL.min, max = LEVEL.max, note, onChange }: { label: string; value: number; min?: number; max?: number; note?: string; onChange: (n: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const set = (text: string) => { const n = Math.round(Number(text)); setTyped(text); if (text.trim() && Number.isFinite(n) && n >= min && n <= max) onChange(n); };
  return <div className="god-level"><label><span>{label}</span>{note && <small>{note}</small>}
    <input type="number" inputMode="numeric" aria-label={label} min={min} max={max} value={typed ?? Math.round(value)} onChange={e => set(e.target.value)} onBlur={() => setTyped(null)} /></label>
    <input type="range" min={min} max={max} value={Math.round(value)} aria-label={`${label}, slider`} onChange={e => { setTyped(null); onChange(Number(e.target.value)); }} /></div>;
}
