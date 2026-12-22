import { useEffect, useState } from 'react';
import update51Draft from '../../docs/UPDATE_51_RELEASE.md?raw';
import { loadGiveawayReceipts, loadGiveaways, loadModeMilestones, loadOperationReport, type GiftReceipt, type Giveaways, type ModeMilestone, type OperationReport } from '../cloud/devExpansion';

import { deskOwner } from '../cloud/communityDesk';
import { UPDATE_URL } from '../lib/updateCheck';
import { cutoverStatus, runDbChecks, type DbCheck } from '../cloud/releaseChecks';
import { getSave, listSaves, type SaveSummary } from '../storage/saves';
import { defaultCoachTendencies, teamGameInput } from '../simulation/league';
import { simulateGame } from '../simulation/engine/game';

export function GiveawayDashboard({ revision }: { revision: number }) {
  const [data, setData] = useState<Giveaways | null>(null);
  const [campaign, setCampaign] = useState('');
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
      {data.campaigns.length ? <ul>{data.campaigns.map(c => <li key={c.created_at}><strong>{c.title}</strong> · {c.sent} delivered · {c.claimed} claimed · {Math.max(0, c.sent - c.claimed)} awaiting claim <button type="button" onClick={() => setCampaign(c.created_at)}>Inspect receipts</button></li>)}</ul> : <p>No giveaways published.</p>}
      {campaign && <GiftReceipts key={campaign} campaign={campaign} />}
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
      <div className="cvd-tablewrap"><table><thead><tr><th>Mode</th><th>Starts</th><th>First decision</th><th>First result</th><th>Finishes</th></tr></thead>
        <tbody>{[...modes].map(([mode, counts]) => <tr key={mode}><th scope="row">{MODE_LABELS[mode] ?? mode}</th>
          <td>{counts.start ?? 0}</td><td>{counts.first_decision ?? '—'}</td><td>{counts.first_result ?? '—'}</td><td>{counts.finish ?? 0}</td></tr>)}</tbody>
      </table></div>}
    <p className="cvd-note">Counts signed-in milestone events. A finish can come from a run started earlier. Franchise finishes represent completed regular seasons.</p>
  </section>;
}

function GiftReceipts({ campaign }: { campaign: string }) {
  const [rows, setRows] = useState<GiftReceipt[] | 'error' | null>(null);
  useEffect(() => {
    let live = true;
    void loadGiveawayReceipts(campaign).then(data => { if (live) setRows(data); }, () => { if (live) setRows('error'); });
    return () => { live = false; };
  }, [campaign]);
  return <section aria-label="Giveaway receipts"><h3>Delivery receipts</h3>
    {rows === 'error' ? <p role="alert">Could not read campaign receipts.</p> : !rows ? <p role="status">Loading receipts…</p>
      : rows.length ? <ul>{rows.map(row => <li key={row.id}>{row.username ?? 'Unnamed player'} · {row.claimed ? 'Claimed' : 'Pending'}
        {row.latest_gift_failure && ` · Account reported a gift error ${new Date(row.latest_gift_failure).toLocaleString()}`}</li>)}</ul>
        : <p>No receipts for this campaign.</p>}
    {Array.isArray(rows) && rows.length === 100 && <p>Showing the first 100 receipts.</p>}
  </section>;
}

export function OperationalDashboard({ revision }: { revision: number }) {
  const [data, setData] = useState<OperationReport | 'error' | null>(null);
  useEffect(() => {
    let live = true;
    void loadOperationReport().then(report => { if (live) setData(report); }, () => { if (live) setData('error'); });
    return () => { live = false; };
  }, [revision]);
  return <section className="cvd-panel">
    <h2>Player activity and simulation · Last 30 days</h2>
    {!data ? <p role="status">Loading operations…</p> : data === 'error' ? <p role="alert">Operation metrics are unavailable. Check the branch database migration.</p> : <>
      <h3>Returning by first mode</h3>
      {data.cohorts.length ? <ul>{data.cohorts.map(row => <li key={row.mode}>
        {MODE_LABELS[row.mode] ?? row.mode} · {row.players} new players · Day 1 {row.returned_1}/{row.eligible_1} · Day 7 {row.returned_7}/{row.eligible_7}
      </li>)}</ul> : <p>No player activity recorded yet.</p>}
      <h3>Mode stop points</h3>
      <ul>{data.funnels.map(row => <li key={row.mode}>{MODE_LABELS[row.mode] ?? row.mode} · {row.player_days} active player-days · {row.stopped_before_decision} before a first decision · {row.stopped_after_decision} after a first decision</li>)}</ul>
      <h3>Simulation performance</h3>
      {data.simulations.length ? <ul>{data.simulations.map(row => <li key={row.section + row.league_size}>{MODE_LABELS[row.section] ?? row.section}
        {' · '}{row.league_size} teams · {row.runs} runs · Median {(row.median_ms / 1000).toFixed(1)}s · 95th percentile {(row.p95_ms / 1000).toFixed(1)}s</li>)}</ul> : <p>No completed simulations recorded.</p>}
      <h3>Save recovery</h3>
      <p>{data.saves.failed ?? 0} failures · {data.saves.retry ?? 0} retries · {data.saves.recovered ?? 0} recovered</p>
    </>}
  </section>;
}

interface ReleaseDraft { version: string; title: string; notes: string; build: boolean; migration: boolean; preview: boolean }
const KEY = 'cv-dev-release-draft';
const INITIAL: ReleaseDraft = {
  version: '51', title: 'Universe Generations', build: false, migration: false, preview: false,
  notes: update51Draft.replace(/^# [^\r\n]+\r?\n/, '').trim(),
};


const DB_STATE_LABEL = { applied: 'Applied', missing: 'Not applied yet', unknown: 'Can’t tell' } as const;
/** Live checks that Update 51's backend updates are on the database, and where the 82–0 cutover stands. */
export function DatabaseChecks() {
  const [checks, setChecks] = useState<DbCheck[] | null>(null);
  const [busy, setBusy] = useState(false);
  const cut = cutoverStatus();
  const run = async () => { setBusy(true); try { setChecks(await runDbChecks()); } finally { setBusy(false); } };
  const missing = checks?.filter(c => c.state === 'missing') ?? [];
  return <fieldset className="cvd-db-checks"><legend>Database updates</legend>
    <p role={cut.passed ? 'alert' : undefined}>{cut.passed
      ? `The tougher 82–0 boards were set to start ${new Date(cut.at).toUTCString()}, which has passed. Move the start week in src/perfect/rules.ts and the migration before applying it.`
      : `The tougher 82–0 boards start ${new Date(cut.at).toUTCString()}, in ${cut.days} day${cut.days === 1 ? '' : 's'}. Apply the board migration before then.`}</p>
    <button type="button" disabled={busy} onClick={() => void run()}>{busy ? 'Checking…' : 'Check the database'}</button>
    {checks && <ul>{checks.map(c => <li key={c.id} data-state={c.state}><b>{c.label}</b>: {DB_STATE_LABEL[c.state]} <small>({c.file})</small>{c.note && <> · {c.note}</>}</li>)}</ul>}
    {missing.length > 0 && <p role="alert">{missing.length === 1 ? 'One backend update is' : `${missing.length} backend updates are`} not applied yet. Run {missing.map(c => c.file).join(', ')} in the Supabase SQL editor before the release.</p>}
  </fieldset>;
}

export function ReleaseWorkspace() {
  const [draft, setDraft] = useState<ReleaseDraft>(() => {
    try { return { ...INITIAL, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return INITIAL; }
  });
  const [status, setStatus] = useState('');
  const [live, setLive] = useState('');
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
    <div className="cvd-formrow">
      <a href="https://github.com/snamberi/CourtVision/commits/feat/update-51-universe/" target="_blank" rel="noreferrer">GitHub branch and commit checks</a>
      <button type="button" onClick={async () => {
        try {
          const response = await fetch(UPDATE_URL, { cache: 'no-store' });
          const info: { release?: string } = await response.json();
          setLive(response.ok && info.release ? `Live release ID ${info.release}` : 'Live release unavailable');
        } catch { setLive('Live release unavailable'); }
      }}>Check live version</button>
      {live && <span role="status">{live}</span>}
      <button type="button" onClick={async () => {
        try {
          const polls = await deskOwner<{ question: string; options: string[]; option_number: number | null; status: string | null; note: string | null; release: string | null }[]>('roadmap_list');
          const lines = polls.filter(p => p.status === 'Shipped' && p.release === draft.version).map(p =>
            `- ${p.options[(p.option_number ?? 0) - 1] ?? p.question}${p.note ? ` · ${p.note}` : ''}`).filter(line => !draft.notes.includes(line));
          if (!lines.length) { setStatus('No new shipped poll ideas are tagged with this update.'); return; }
          update({ notes: [draft.notes, 'Community picks\n' + lines.join('\n')].filter(Boolean).join('\n\n').slice(0, 12000) });
        } catch { setStatus('Could not load shipped poll ideas.'); }
      }}>Import shipped poll ideas</button>
    </div>
    <fieldset><legend>Release checks</legend>
      {([['build','Production build passed'],['migration','Required migrations applied'],['preview','Preview reviewed']] as const).map(([field, label]) =>
        <label key={field}><input type="checkbox" checked={draft[field]} onChange={e => update({ [field]: e.target.checked })} /> {label}</label>)}
    </fieldset>
    <DatabaseChecks />
    <details className="cvd-panel"><summary>Announcement preview</summary><p>Update {draft.version}</p><h3>{draft.title}</h3><div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{draft.notes || 'Your notes will appear here.'}</div></details>
    <button type="button" onClick={async () => {
      try { await navigator.clipboard.writeText(`# CourtVision Update ${draft.version} — ${draft.title}\n\n${draft.notes}`); setStatus('Announcement copied.'); }
      catch { setStatus('Clipboard unavailable. Select the notes to copy them.'); }
    }}>Copy announcement</button>
    {status && <p role="status">{status}</p>}
  </section>;
}

const BALANCE_KEY = 'cv-dev-rotation-balance-presets';
interface BalancePreset { name: string; pace: number; depth: number }
const BASE_PRESET: BalancePreset = { name: 'Default rotation', pace: 50, depth: 9 };

export function BalancePresets() {
  const [saves, setSaves] = useState<SaveSummary[]>([]);
  const [id, setId] = useState('');
  const [current, setCurrent] = useState(BASE_PRESET);
  const [presets, setPresets] = useState<BalancePreset[]>(() => {
    try { const saved = JSON.parse(localStorage.getItem(BALANCE_KEY) ?? '[]'); return Array.isArray(saved) ? saved : []; } catch { return []; }
  });
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);
  const test = async () => {
    if (!id || busy) return;
    setBusy(true);
    try {
      const snapshot = await getSave(id);
      if (!snapshot) throw new Error('Save unavailable.');
      const { league } = snapshot;
      const team = league.teams.find(value => value.teamId === snapshot.controlledTeamId) ?? league.teams[0];
      const opponent = league.teams.find(value => value.teamId !== team?.teamId && value.seasons.length >= 5);
      if (!team || team.seasons.length < 5 || !opponent) throw new Error('Select a league with two playable rosters.');
      const home = teamGameInput(league, team.teamId);
      const away = teamGameInput(league, opponent.teamId);
      const settings = { ...league.settings, seed: 51051, injuriesEnabled: false };
      const baseline = simulateGame({ home, away, settings, rules: league.rulesSettings });
      const proposed = simulateGame({ home: { ...home, coach: { ...(home.coach ?? defaultCoachTendencies()), paceTendency: current.pace, rotationDepth: current.depth } }, away, settings, rules: league.rulesSettings });
      setResult(`${team.name} vs ${opponent.name} · Saved settings ${baseline.homeScore}–${baseline.awayScore} · Preset ${proposed.homeScore}–${proposed.awayScore}.`);
    } catch (error) { setResult(error instanceof Error ? error.message : 'Trial failed.'); }
    finally { setBusy(false); }
  };
  return <details className="cvd-panel" onToggle={event => {
    if (event.currentTarget.open) void listSaves().then(setSaves, () => setResult('Could not read local saves.'));
  }}>
    <summary>Balance presets</summary>
    <p>Run a seeded game against a local save to compare tempo and rotation depth. The league stays at its saved checkpoint.</p>
    <label>Test save <select value={id} onChange={e => setId(e.target.value)}><option value="">Choose a saved league</option>{saves.map(save => <option value={save.id} key={save.id}>{save.name}</option>)}</select></label>
    <label>Preset name <input value={current.name} onChange={e => setCurrent({ ...current, name: e.target.value })} maxLength={48} /></label>
    <label>Pace <input type="range" min={0} max={100} value={current.pace} onChange={e => setCurrent({ ...current, pace: +e.target.value })} />{current.pace}</label>
    <label>Rotation depth <input type="range" min={5} max={12} value={current.depth} onChange={e => setCurrent({ ...current, depth: +e.target.value })} />{current.depth}</label>
    <div className="cvd-formrow">
      <button type="button" disabled={!id || busy} onClick={() => void test()}>Compare with save</button>
      <button type="button" disabled={!current.name.trim()} onClick={() => {
        const next = [{ ...current, name: current.name.trim() }, ...presets.filter(preset => preset.name !== current.name.trim())].slice(0, 10);
        try { localStorage.setItem(BALANCE_KEY, JSON.stringify(next)); setPresets(next); setResult('Preset saved.'); }
        catch { setResult('Preset could not be saved on this device.'); }
      }}>Save preset</button>
      <button type="button" onClick={() => setCurrent(BASE_PRESET)}>Restore defaults</button>
    </div>
    {presets.length > 0 && <ul>{presets.map(preset => <li key={preset.name}><button type="button" onClick={() => setCurrent(preset)}>Restore {preset.name}</button></li>)}</ul>}
    {result && <p role="status">{result}</p>}
  </details>;
}
