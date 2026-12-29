import { PageBanner } from './page/PageBanner';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { organizeSave, type SaveSummary } from '../storage/saves';
import { formatSeasonYear } from '../simulation/calendar';
import { ScenarioCodeImport } from './ScenarioChallenge';
import { PixelIcon } from './PixelIcon';
import { menuArt } from '../menu/art';
import { readMenuDesign } from '../menu/design';
import './franchiseDesk.css';

interface Props {
  saves: SaveSummary[];
  onContinue: (id: string, decision?: boolean) => void | Promise<void>;
  onDeleteSave: (id: string) => void | Promise<void>;
  onRenameSave: (id: string, name: string) => void | Promise<void>;
  onBack: () => void;
  onCreate: () => void;
  onOrganize?: () => void;
  recovery?: ReactNode;
  onOpenScenario?: (code: string) => void | Promise<void>;
}

export function ContinueFranchise({ saves, onContinue, onDeleteSave, onRenameSave, onBack, onCreate, onOrganize, recovery, onOpenScenario }: Props) {
  const [search, setSearch] = useState('');
  const [shelf, setShelf] = useState<'active' | 'archive'>('active');
  const [folder, setFolder] = useState('');
  const [organizing, setOrganizing] = useState('');
  const [draft, setDraft] = useState({ folder: '', notes: '' });
  const [sort, setSort] = useState('last');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<'selected' | 'all' | null>(null);
  const lastPlayed = saves.filter(save => !!save.archived === (shelf === 'archive')).reduce<SaveSummary | undefined>((last, save) => !last || save.updatedAt > last.updatedAt ? save : last, undefined)?.id;
  const sorted = [...saves].sort((a, b) => {
    if (sort === 'name') return a.name.localeCompare(b.name) || b.updatedAt - a.updatedAt;
    if (sort === 'season') return (b.season ?? '').localeCompare(a.season ?? '', undefined, { numeric: true }) || b.updatedAt - a.updatedAt;
    return b.updatedAt - a.updatedAt;
  });
  const folders = [...new Set(saves.map(save => save.folder).filter((name): name is string => !!name))].sort();
  const visible = sorted.filter(save => !!save.archived === (shelf === 'archive') && (!folder || folder === save.folder)
    && `${save.name} ${save.controlledTeamName ?? ''} ${save.notes ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()));
  const act = async (id: string, action: () => void | Promise<void>) => {
    if (pending) return;
    setPending(id); setError('');
    try { await action(); setRenaming(null); setDeleting(null); } catch { setError('That change could not be saved. Please try again.'); }
    finally { setPending(null); }
  };
  const toggle = (id: string) => setPicked(p => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const stopSelecting = () => { setSelecting(false); setPicked(new Set()); setBulk(null); };
  // Deletes one at a time so a failure part-way still leaves the rest of the shelf intact.
  const deleteMany = (ids: string[]) => act('bulk', async () => { for (const id of ids) await onDeleteSave(id); stopSelecting(); });
  const bulkIds = bulk === 'all' ? saves.map(s => s.id) : [...picked];
  return <main className="continue-franchise create-page franchise-desk" data-environment="franchise">
    <PageBanner scene="hall" title="Saved leagues" note="Pick up where you left off." className="menu-banner"
      corner={<button className="page-side" onClick={onBack}><PixelIcon name="exit" size={16} /> Main Menu</button>}>
      {saves.length > 0 && <div className="page-banner-actions"><button className="page-side" onClick={onCreate}>New franchise</button></div>}
    </PageBanner>
    {recovery && <details className="franchise-disclosure"><summary>Backups &amp; recovery</summary>{recovery}</details>}
    {saves.length > 0 && <div className="continue-heading">
      <div role="group" aria-label="Save library"><button aria-pressed={shelf === 'active'} onClick={() => { setShelf('active'); stopSelecting(); }}>Active</button>
      <button aria-pressed={shelf === 'archive'} onClick={() => { setShelf('archive'); stopSelecting(); }}>Archived</button></div>
      <label>Folder <select value={folders.includes(folder) ? folder : ''} onChange={event => { setFolder(event.target.value); stopSelecting(); }}><option value="">All folders</option>{folders.map(name => <option key={name}>{name}</option>)}</select></label>
    </div>}
    {onOpenScenario && <ScenarioCodeImport onOpen={onOpenScenario} />}
    {saves.length > 0 && <div className="continue-heading"><label className="continue-search">Find a league<input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="League or team name" /></label>
      <label>Sort by <select value={sort} onChange={event => setSort(event.target.value)}><option value="last">Last played</option><option value="name">League name</option><option value="season">Newest season</option></select></label>
    </div>}
    {saves.length > 1 && <div className="continue-bulk" role="toolbar" aria-label="Manage several leagues">
      {selecting ? <>
        <span>{picked.size} selected</span>
        <button disabled={!!pending} onClick={() => setPicked(picked.size === visible.length ? new Set() : new Set(visible.map(s => s.id)))}>{picked.size === visible.length && visible.length > 0 ? 'Clear selection' : 'Select all shown'}</button>
        <button className="danger" disabled={!picked.size || !!pending} onClick={() => setBulk('selected')}>Delete selected</button>
        <button className="danger" disabled={!!pending} onClick={() => setBulk('all')}>Delete all</button>
        <button disabled={!!pending} onClick={stopSelecting}>Done</button>
      </> : <button onClick={() => { setSelecting(true); setRenaming(null); setDeleting(null); }}>Select leagues</button>}
    </div>}
    {bulk && <div className="continue-delete continue-bulk-confirm" role="alertdialog" aria-label="Confirm deleting leagues">
      <p>{bulk === 'all' ? `Delete all ${saves.length} saved leagues? This can't be undone.` : `Delete ${bulkIds.length} selected league${bulkIds.length === 1 ? '' : 's'}? This can't be undone.`}</p>
      <ul>{saves.filter(save => bulkIds.includes(save.id)).map(save => <li key={save.id}>{save.name}</li>)}</ul>
      <button className="danger" disabled={!!pending || !bulkIds.length} onClick={() => void deleteMany(bulkIds)}>{pending === 'bulk' ? 'Deleting…' : 'Yes, delete'}</button>
      <button disabled={!!pending} onClick={() => setBulk(null)}>Cancel</button>
    </div>}
    {error && <p role="alert" className="backup-msg err">{error}</p>}
    {saves.length === 0 ? <section className="continue-empty"><img className="desk-archive-art" src={menuArt('collection', readMenuDesign())} alt="" /><h2>No saved leagues yet</h2><button className="primary" onClick={onCreate}>New franchise</button></section>
      : <section className="continue-saves" aria-label="Saved leagues">
        {visible.map(s => <article key={s.id} className={`continue-save ${picked.has(s.id) ? 'is-picked' : ''}`}>
          {selecting ? <label className="continue-pick"><input type="checkbox" checked={picked.has(s.id)} onChange={() => toggle(s.id)} aria-label={`Select ${s.name}`} /></label>
            : <div className="continue-save-icon" aria-hidden="true"><PixelIcon name="trophy" size={32} /></div>}
          <div className="continue-save-info">
            <span className="pixel-eyebrow">{s.id === lastPlayed ? 'LAST PLAYED' : 'FRANCHISE'} · {s.season ? formatSeasonYear(s.season) : 'PRESEASON'}</span>
            {renaming === s.id ? <form onSubmit={e => { e.preventDefault(); if (name.trim()) void act(s.id, () => onRenameSave(s.id, name.trim())); }}><label>League name<input autoFocus value={name} maxLength={100} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setRenaming(null); }} /></label><button className="primary" disabled={!name.trim() || !!pending}>Save name</button><button type="button" onClick={() => setRenaming(null)}>Cancel</button></form>
              : <h3>{s.name}</h3>}
            <p>{s.controlledTeamName || 'League commissioner'} · {s.teamCount} teams</p>
            <small>Saved {new Date(s.updatedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</small>
          </div>
          {!selecting && <div className="continue-save-actions">
            {s.decision && <button disabled={!!pending} onClick={() => void act(s.id, () => onContinue(s.id, true))}>Resume · {s.decision.label}</button>}<button className="primary" disabled={!!pending} onClick={() => void act(s.id, () => onContinue(s.id))}><PixelIcon name="play" size={14} /> {pending === s.id ? 'Please wait…' : 'Continue'}</button>
            <button disabled={!!pending} onClick={() => { setRenaming(s.id); setName(s.name); setDeleting(null); }}>Rename</button>
            <button disabled={!!pending} onClick={() => { setOrganizing(s.id); setDraft({ folder: s.folder ?? '', notes: s.notes ?? '' }); }}>Folder &amp; notes</button>
            <button disabled={!!pending} onClick={() => void act(s.id, async () => { await organizeSave(s.id, { archived: !s.archived }); onOrganize?.(); })}>{s.archived ? 'Move to active' : 'Archive'}</button><button disabled={!!pending} onClick={() => { setDeleting(s.id); setRenaming(null); }}>Delete</button></div>}
          {s.notes && organizing !== s.id && <p>{s.notes}</p>}
          {organizing === s.id && <form onSubmit={event => { event.preventDefault(); void act(s.id, async () => { await organizeSave(s.id, draft); setOrganizing(''); onOrganize?.(); }); }}>
            <label>Folder <input value={draft.folder} maxLength={48} onChange={e => setDraft({ ...draft, folder: e.target.value })} /></label>
            <label>Save notes <textarea value={draft.notes} maxLength={2000} onChange={e => setDraft({ ...draft, notes: e.target.value })} /></label>
            <button disabled={!!pending}>Save details</button><button type="button" onClick={() => setOrganizing('')}>Cancel</button>
          </form>}
          {deleting === s.id && <div className="continue-delete" role="group" aria-label={`Delete ${s.name}`}><p>Delete “{s.name}”?</p><button className="danger" disabled={!!pending} onClick={() => void act(s.id, () => onDeleteSave(s.id))}>Confirm delete</button><button onClick={() => setDeleting(null)}>Cancel</button></div>}
        </article>)}
        {visible.length === 0 && <p className="empty-state">No leagues match these filters. <button onClick={() => setSearch('')}>Clear search</button></p>}
      </section>}
  </main>;
}
