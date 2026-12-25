import { displayRating } from '../../simulation/engine/overall';
import { useState } from 'react';
import { BUILD_NOTE_MAX, cleanBuildNote, duplicateBuild, loadBuildLibrary, readSharedBuild, saveBuildLibrary, sortBuilds, type BuildSort, type SavedBuild } from '../../career/buildLibrary';
import { compareBuilds } from '../../career/buildCompare';
import { primeFromSandbox, primeOverall, suggestPosition, type SandboxBuild } from '../../career/create';

export function BuildLibrary({ build, locks, onLoad }: { build: SandboxBuild; locks: ReadonlySet<string>; onLoad: (entry: SavedBuild) => void }) {
  const [entries, setEntries] = useState(loadBuildLibrary);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState<BuildSort>('newest');
  const [compare, setCompare] = useState<[string, string]>(['', '']);
  const current = (): SavedBuild => ({ name: name.trim() || 'My build', build, locks: [...locks] });
  const overallOf = (entry: SavedBuild) => {
    const prime = primeFromSandbox(entry.build);
    return primeOverall(prime, 'exact', suggestPosition(prime));
  };
  const update = (entry: SavedBuild, patch: Partial<SavedBuild>) => entries.map(saved => saved.name === entry.name ? { ...saved, ...patch } : saved);
  const save = (next: SavedBuild[]) => {
    try { saveBuildLibrary(next); setEntries(next); setStatus('Build library updated.'); }
    catch { setStatus('Could not save the build on this device.'); }
  };
  const load = (entry: SavedBuild) => { onLoad(entry); setName(entry.name); setStatus(`Loaded ${entry.name}.`); };
  return <details className="career-options">
    <summary>Build library</summary>
    <div className="career-options-body">
      <label>Build name <input maxLength={60} value={name} onChange={e => setName(e.target.value)} /></label>
      <div className="career-actions">
        <button type="button" disabled={!name.trim()} onClick={() => {
          const entry = current();
          const previous = entries.find(saved => saved.name === entry.name);
          save([{ ...entry, savedAt: Date.now(), ...(previous?.favorite ? { favorite: true } : {}), ...(previous?.note ? { note: previous.note } : {}) },
            ...entries.filter(saved => saved.name !== entry.name)].slice(0, 50));
        }}>Save build</button>
        <button type="button" onClick={() => {
          const text = JSON.stringify({ version: 1, ...current() });
          setCode(text);
          void Promise.resolve().then(() => navigator.clipboard.writeText(text)).then(() => setStatus('Build copied.'), () => setStatus('Select the build code to copy it.'));
        }}>Copy build code</button>
      </div>
      {entries.length > 1 && <label>Sort builds <select value={sort} onChange={e => setSort(e.target.value as BuildSort)}>
        <option value="newest">Newest first</option><option value="overall">Highest Overall</option><option value="name">Name</option>
      </select></label>}
      {entries.length > 0 && <ul className="career-build-list">{sortBuilds(entries, sort, overallOf).map(entry => {
        const overall = overallOf(entry);
        return <li key={entry.name}><b>{entry.favorite ? '★ ' : ''}{entry.name}</b> · {displayRating(overall)} starting OVR · {displayRating(overall)} prime OVR · {entry.locks.length} locks
          {entry.savedAt && <small> · Saved {new Date(entry.savedAt).toLocaleDateString()}</small>}
          <button type="button" onClick={() => load(entry)}>Load</button>
          <button type="button" aria-pressed={!!entry.favorite} aria-label={`${entry.favorite ? 'Unfavorite' : 'Favorite'} ${entry.name}`}
            onClick={() => save(update(entry, { favorite: !entry.favorite }))}>{entry.favorite ? 'Unfavorite' : 'Favorite'}</button>
          <button type="button" disabled={entries.length >= 50} aria-label={`Duplicate ${entry.name}`}
            onClick={() => { const copy = duplicateBuild(entries, entry); save([copy, ...entries]); setStatus(`Saved ${copy.name}.`); }}>Duplicate</button>
          <button type="button" aria-label={`Remove ${entry.name}`} onClick={() => save(entries.filter(saved => saved.name !== entry.name))}>Remove</button>
          {entry.note && <p className="career-build-note">{entry.note}</p>}
          <BuildNote key={`${entry.name}:${entry.note ?? ''}`} entry={entry} onSave={note => save(update(entry, { note: cleanBuildNote(note) }))} /></li>;
      })}</ul>}
      {entries.length > 1 && <BuildCompare entries={entries} picked={compare} onPick={setCompare} />}
      <label>Build code <textarea rows={2} value={code} onChange={e => setCode(e.target.value)} /></label>
      <button type="button" disabled={!code.trim()} onClick={() => {
        const entry = readSharedBuild(code);
        if (entry) load(entry);
        else setStatus('That build code could not be read.');
      }}>Load build code</button>
      {status && <p role="status">{status}</p>}
    </div>
  </details>;
}

function BuildNote({ entry, onSave }: { entry: SavedBuild; onSave: (note: string) => void }) {
  const [note, setNote] = useState(entry.note ?? '');
  return <details className="career-build-note-edit">
    <summary>{entry.note ? 'Edit note' : 'Add a note'}</summary>
    <label>Note for {entry.name} <textarea rows={2} maxLength={BUILD_NOTE_MAX} value={note} placeholder="What this build is for, what to try next"
      onChange={e => setNote(e.target.value)} /></label>
    <button type="button" onClick={() => onSave(note)}>Save note</button>
  </details>;
}

function BuildCompare({ entries, picked, onPick }: { entries: SavedBuild[]; picked: [string, string]; onPick: (next: [string, string]) => void }) {
  const a = entries.find(entry => entry.name === picked[0]) ?? entries[0];
  const b = entries.find(entry => entry.name === picked[1] && entry.name !== a.name) ?? entries.find(entry => entry.name !== a.name)!;
  const rows = compareBuilds(a, b);
  const pick = (side: 0 | 1, name: string) => onPick(side === 0 ? [name, b.name === name ? a.name : b.name] : [a.name, name]);
  return <details className="build-compare">
    <summary>Compare two builds</summary>
    <div className="career-actions">
      <label>Build A <select value={a.name} onChange={e => pick(0, e.target.value)}>{entries.map(entry => <option key={entry.name}>{entry.name}</option>)}</select></label>
      <label>Build B <select value={b.name} onChange={e => pick(1, e.target.value)}>{entries.filter(entry => entry.name !== a.name).map(entry => <option key={entry.name}>{entry.name}</option>)}</select></label>
    </div>
    <table className="compare-table">
      <thead><tr><th scope="col">At their prime</th><th scope="col">{a.name}</th><th scope="col">{b.name}</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.label}>
        <th scope="row">{row.label}</th>
        <td className={row.gap > 0 ? 'build-compare-better' : undefined}>{row.a}</td>
        <td className={row.gap < 0 ? 'build-compare-better' : undefined}>{row.b}</td>
      </tr>)}</tbody>
    </table>
  </details>;
}
