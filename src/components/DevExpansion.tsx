import { useEffect, useState } from 'react';
import { loadGiveaways, loadModeMilestones, type Giveaways, type ModeMilestone } from '../cloud/devExpansion';

export function GiveawayDashboard({ revision }: { revision: number }) {
  const [data, setData] = useState<Giveaways | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    void loadGiveaways().then(value => {
      if (!alive) return;
      setData(value); setError(false);
    }, () => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [revision]);
  return <section className="cvd-panel">
    <h2>Account giveaways</h2>
    {error ? <p role="alert">Giveaway analytics are unavailable. Check the database migration.</p> : !data ? <p role="status">Loading giveaway analytics…</p> : <>
      <p><strong>{data.eligible.toLocaleString()}</strong> registered accounts eligible if published now.</p>
      <h3>Recent deliveries</h3>
      {data.campaigns.length ? <ul>{data.campaigns.map(c => <li key={c.created_at}><strong>{c.title}</strong> · {c.sent} delivered · {c.claimed} claimed · {Math.max(0, c.sent - c.claimed)} awaiting claim</li>)}</ul> : <p>No giveaways published.</p>}
      <h3>Reported claim failures · Last 30 days</h3>
      {data.failures.length ? <ul>{data.failures.map(row => <li key={row.attempted_at + row.username}>{row.username ?? 'Former player'} · {new Date(row.attempted_at).toLocaleString()}</li>)}</ul> : <p>No recorded claim failures.</p>}
    </>}
  </section>;
}

const MODE_LABELS: Record<string, string> = { franchise: 'Franchise', yourCareer: 'Your Career', career: 'Career', hunt: 'League Hunt', perfect: '82–0', worldgames: 'World Games' };

export function ModeProgressDashboard({ revision }: { revision: number }) {
  const [rows, setRows] = useState<ModeMilestone[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    void loadModeMilestones().then(value => {
      if (alive) { setRows(value); setError(false); }
    }, () => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [revision]);
  const modes = new Map<string, Partial<Record<ModeMilestone['step'], number>>>();
  for (const row of rows ?? []) modes.set(row.mode, { ...modes.get(row.mode), [row.step]: row.hits });
  return <section className="cvd-panel">
    <h2>Mode progress · Last 30 days</h2>
    {error ? <p role="alert">Mode progress is unavailable. Check the database migration.</p> : !rows ? <p role="status">Loading progress…</p> : modes.size === 0 ? <p>No milestones recorded yet.</p> :
      <div className="cvd-tablewrap"><table><thead><tr><th>Mode</th><th>Starts</th><th>First result</th><th>Finishes</th></tr></thead>
        <tbody>{[...modes].map(([mode, counts]) => <tr key={mode}><th scope="row">{MODE_LABELS[mode] ?? mode}</th>
          <td>{counts.start ?? 0}</td><td>{['franchise', 'career'].includes(mode) ? counts.first_result ?? 0 : '—'}</td><td>{counts.finish ?? 0}</td></tr>)}</tbody>
      </table></div>}
    <p className="cvd-note">Counts signed-in milestone events. A finish can come from a run started earlier. Franchise finishes represent completed regular seasons.</p>
  </section>;
}

interface ReleaseDraft { version: string; title: string; notes: string; build: boolean; migration: boolean; preview: boolean }
const KEY = 'cv-dev-release-draft';
const INITIAL: ReleaseDraft = { version: '51', title: 'Universe Generations', notes: '', build: false, migration: false, preview: false };

export function ReleaseWorkspace() {
  const [draft, setDraft] = useState<ReleaseDraft>(() => {
    try { return { ...INITIAL, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return INITIAL; }
  });
  const [status, setStatus] = useState('');
  const update = (patch: Partial<ReleaseDraft>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); setStatus('Draft saved on this device.'); }
    catch { setStatus('Browser storage is unavailable. Copy the draft before leaving.'); }
  };
  return <section className="cvd-panel">
    <h2>Release workspace</h2>
    <div className="cvd-formrow">
      <label>Version <input value={draft.version} maxLength={16} onChange={e => update({ version: e.target.value })} /></label>
      <label>Announcement title <input value={draft.title} maxLength={100} onChange={e => update({ title: e.target.value })} /></label>
    </div>
    <label>Update notes <textarea value={draft.notes} rows={8} maxLength={12000} onChange={e => update({ notes: e.target.value })} /></label>
    <fieldset><legend>Release checks</legend>
      {([['build','Production build passed'],['migration','Required migrations applied'],['preview','Preview reviewed']] as const).map(([field, label]) =>
        <label key={field}><input type="checkbox" checked={draft[field]} onChange={e => update({ [field]: e.target.checked })} /> {label}</label>)}
    </fieldset>
    <details className="cvd-panel"><summary>Announcement preview</summary><p>Update {draft.version}</p><h3>{draft.title}</h3><div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{draft.notes || 'Your notes will appear here.'}</div></details>
    <button type="button" onClick={async () => {
      try { await navigator.clipboard.writeText(`# CourtVision Update ${draft.version} — ${draft.title}\n\n${draft.notes}`); setStatus('Announcement copied.'); }
      catch { setStatus('Clipboard unavailable. Select the notes to copy them.'); }
    }}>Copy announcement</button>
    {status && <p role="status">{status}</p>}
  </section>;
}
