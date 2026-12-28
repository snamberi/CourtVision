import { useState } from 'react';
import { LOADOUT_KEY, LOADOUT_MODES, readLoadouts, loadoutState, compareLuck, type RelicLoadout } from '../../qol/relicLoadouts';
import { type RelicState } from '../../relics/relics';

/** Named loadouts of relics: save the slots you have now, put a saved one back with one press. Kept on this browser. */
export function RelicLoadouts({ state, commit }: { state: RelicState; commit: (fn: (s: RelicState) => RelicState | null) => void }) {
  const [items, setItems] = useState(readLoadouts), [name, setName] = useState(''), [mode, setMode] = useState<string>('General'), [error, setError] = useState('');
  const write = (next: RelicLoadout[]) => { try { localStorage.setItem(LOADOUT_KEY, JSON.stringify(next)); setItems(next); setError(''); } catch { setError('Could not save this loadout. Browser storage may be full.'); } };
  const label = name.trim(), same = (x: RelicLoadout) => x.mode === mode && x.name === label;
  const save = () => {
    if (items.some(same) && !confirm('Replace this saved loadout?')) return;
    write([...items.filter(x => !same(x)), { name: label, mode, equipped: [...state.equipped] }]); setName('');
  };
  return <>
    <p className="pg-text">Save the relics in your slots now, then swap back to them whenever you want. Loadouts stay on this browser. Secret relics always work.</p>
    <div className="relic-filter">
      <input maxLength={40} aria-label="Loadout name" placeholder="Name this loadout" value={name} onChange={e => setName(e.target.value)} />
      <select aria-label="For mode" value={mode} onChange={e => setMode(e.target.value)}>{LOADOUT_MODES.map(x => <option key={x} value={x}>{x === 'General' ? 'Any mode' : x}</option>)}</select>
      <button className="arena-secondary" type="button" disabled={!label || (items.length >= 30 && !items.some(same))} onClick={save}>Save slots</button>
    </div>
    {error && <p className="pg-text" role="status">{error}</p>}
    {!!items.length && <ul className="relic-rows">{items.map(x => {
      const luck = compareLuck(state, x.equipped);
      return <li key={`${x.mode}:${x.name}`}>
        <span><b>{x.name}</b><small>{x.mode === 'General' ? 'Any mode' : x.mode} · {loadoutState(state, x.equipped).equipped.length} relics · +{luck.proposed}% luck (now +{luck.current}%)</small></span>
        <button className="arena-secondary" type="button" onClick={() => commit(s => loadoutState(s, x.equipped))}>Use</button>
        <button className="arena-secondary" type="button" aria-label={`Delete ${x.name}`} onClick={() => write(items.filter(y => y !== x))}>Delete</button>
      </li>;
    })}</ul>}
  </>;
}
