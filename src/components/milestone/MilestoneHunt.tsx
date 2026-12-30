import { Tip } from '../page/Tip';
import { useEffect, useRef, useState } from 'react';
import { loadNbaHistory, type NbaHistory } from '../../history/nbaHistoryData';
import { CURRENT_HISTORICAL_ATTRIBUTES } from '../../history/datasetInfo';
import { attemptLimit, newHunt, rarity, rerunMissedConfig, runtimeLimit, type HuntState, type RecordedMatch } from '../../milestone/hunt';
import { checkMilestone, describeMilestone, formatHuntRuntime, HUNT_RECORD_STATS, METRICS, newMilestone, UNITS, type Counts, type HuntConfig } from '../../milestone/model';
import { inspectHuntGame, runHunt } from '../../milestone/runner';
import { deleteSavedHunt, markSavedHunt, readHuntRecords, readHunts, saveCheckpoint, writeHunts } from '../../milestone/storage';
import { HISTORY_LIMIT, LABEL_MAX, PIN_LIMIT, pinnedFirst } from '../../milestone/historyEdit';
import { huntDefaultStartYear } from '../../milestone/player';
import type { GameResult } from '../../simulation/boxscore';
import { formatSeason } from '../../simulation/calendar';
import { BoxScoreTable } from '../BoxScoreTable';
import { MenuHeading } from '../menu/MenuScreen';
import { Modal } from '../Modal';
import { encodeHuntChallenge } from '../../milestone/challenges';
import { MilestoneSetup } from './MilestoneSetup';
import './milestoneHunt.css';
import { readRememberedTab, writeRememberedTab } from '../../qol/rememberTab';
import { dailyHunt, isDailyHunt, markDailyPlayed } from '../../milestone/daily';
import { addBoardResult, makeResultCode, rankResults, readBoards, readResultCode, resultOf } from '../../milestone/resultBoard';
import { getAccount } from '../../cloud/account';
import { payXp } from '../../profile/xpPay';
import { noteWeekRun } from '../../retention/weekLog';
import { alertFirstSuccess, askNotificationPermission, firstSuccessArrived, readHuntAlerts, saveHuntAlerts } from '../../milestone/alert';

const n = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 2 });
const elapsed = (ms: number) => {
  const minutes = Math.floor(ms / 60_000);
  return `${minutes >= 60 ? `${Math.floor(minutes / 60)}h ` : ''}${minutes % 60}m ${Math.floor(ms / 1000) % 60}s`;
};
const percent = (value: number) => (100 * value).toLocaleString(undefined, { maximumFractionDigits: 3 }) + '%';
const initialConfig = (): HuntConfig => ({
  player: '', endYear: 0, seed: Math.floor(Math.random() * 1_000_000_000), mode: 'independent', sample: 'first',
  attempts: 1000, minutes: 15, continuous: false, resources: 2, injuries: true, pace: 'realistic', difficulty: 'normal', seasonGames: 0, simulationDetail: 'fast',
  milestones: [newMilestone(1)],
});
const huntPlayerName = (config: HuntConfig, data: NbaHistory | null) =>
  config.careerPlayer?.name ?? data?.byId.get(config.player)?.displayName ?? (config.player || 'Selected player');

function ResultBoard({ entry }: { entry: HuntState }) {
  const mine = resultOf(entry, getAccount().profile?.username ?? 'You');
  const [list, setList] = useState(() => rankResults([...(readBoards()[mine.key] ?? []).filter(r => r.name !== mine.name || r.day !== mine.day), mine]));
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');
  return <details className="milestone-result-board">
    <summary>Challenge board · {list.length} result{list.length === 1 ? '' : 's'}</summary>
    <Tip>Friends who ran this hunt's challenge code can send you their result code. Paste it here to compare.</Tip>
    <ol>{list.map(r => <li key={`${r.name}:${r.day}`}><b>{r.name}</b> · {r.completed}/{r.goals} goals · {r.first != null ? `first success on attempt ${r.first.toLocaleString()}` : 'no success'} · {r.attempts.toLocaleString()} attempts</li>)}</ol>
    <button type="button" className="arena-secondary" onClick={() => { void navigator.clipboard?.writeText(makeResultCode(mine)).then(() => setNote('Your result code is copied.'), () => setNote('This browser could not copy the code.')); }}>Copy my result code</button>
    <label>Friend's result code <input value={code} onChange={e => setCode(e.target.value)} /></label>
    <button type="button" className="arena-secondary" onClick={() => {
      try { const r = readResultCode(code); if (r.key !== mine.key) { setNote('That result is from a different challenge.'); return; } setList(rankResults([...addBoardResult(r).filter(x => x.name !== mine.name || x.day !== mine.day), mine])); setCode(''); setNote(`Added ${r.name}.`); }
      catch (e) { setNote(e instanceof Error ? e.message : 'Enter a valid code.'); }
    }}>Add result</button>
    {note && <p role="status" className="hint-text">{note}</p>}
  </details>;
}

function successCount(hunt: HuntState) {
  return Object.values(hunt.config.mode === 'combined' ? hunt.jointFirst ?? {} : hunt.milestones).filter(value =>
    'first' in value ? !!value.first : 'success' in value && value.success).length;
}

function ComparisonResult({ label, result, targets, onInspect }: {
  label: string; result: RecordedMatch; targets: string[]; onInspect: (match: RecordedMatch) => void;
}) {
  const stats = METRICS[result.observation.unit].filter(metric =>
    targets.includes(metric.id) && Number.isFinite(result.observation.stats[metric.id]));
  return <section className="milestone-comparison">
    <h4>{label}</h4>
    <p>Attempt {n(result.attempt)} · {formatSeason(result.observation.season)}</p>
    <dl>{stats.map(metric => <div key={metric.id}>
      <dt>{metric.label}</dt><dd>{n(result.observation.stats[metric.id])}</dd>
    </div>)}</dl>
    <button className="arena-secondary" type="button" onClick={() => onInspect(result)}>Inspect {label.toLowerCase()}</button>
  </section>;
}

function HuntResults({ hunt, running, data, onInspect, inFlight }: {
  hunt: HuntState; running: boolean; data: NbaHistory | null; onInspect: (match: RecordedMatch) => void; inFlight?: Counts;
}) {
  const complete = successCount(hunt);
  const maxAttempts = attemptLimit(hunt.config);
  const maxRuntime = runtimeLimit(hunt.config);
  const runtime = Number.isFinite(maxRuntime) ? `Runtime limit ${formatHuntRuntime(maxRuntime / 60_000)}` : formatHuntRuntime('unlimited');
  const { config } = hunt;
  const name = huntPlayerName(config, data);
  const start = config.careerStart?.seasonYear ?? (data ? huntDefaultStartYear(data, config)
    : config.careerPlayer ? undefined : config.endYear - 1);
  const status = running ? 'Running' : hunt.reason === 'achieved' ? 'Milestones met' : hunt.reason === 'sample' ? 'Attempt limit reached'
    : hunt.reason === 'time' ? 'Runtime limit reached' : hunt.reason === 'stopped' ? 'Stopped' : 'Paused';
  const fixed = hunt.config.sample === 'fixed' && hunt.reason === 'sample';
  const jointRate = fixed && hunt.config.mode === 'combined' ? rarity(hunt.jointSuccesses, hunt.attempts) : undefined;
  return <>
    <section className="arena-panel">
      <div className="milestone-heading"><h2>{name}{start !== undefined && ` · ${formatSeason(start)}`}</h2><span>{status}</span></div>
      <dl className="milestone-totals">
        <div><dt>Attempts</dt><dd>{n(hunt.attempts)}{Number.isFinite(maxAttempts) ? ` / ${n(maxAttempts)}` : ' · No limit'}</dd></div>
        <div><dt>Completed milestones</dt><dd>{complete} / {hunt.config.milestones.length}</dd></div>
        <div><dt>Simulated games</dt><dd>{n(hunt.counts.games)}</dd></div>
        <div><dt>Simulated seasons</dt><dd>{n(hunt.counts.seasons)}</dd></div>
        <div><dt>Completed careers</dt><dd>{n(hunt.counts.careers)}</dd></div>
        <div><dt>Attempts per second</dt><dd>{hunt.elapsed ? n(1000 * hunt.attempts / hunt.elapsed) : '—'}</dd></div>
        <div><dt>Elapsed</dt><dd>{elapsed(hunt.elapsed)}</dd></div>
      </dl>
      {!!inFlight?.games && running && <p>In-flight attempts · {n(inFlight.games)} games across {n(inFlight.seasons)} completed seasons</p>}
      {hunt.config.mode === 'combined' && <p>{hunt.jointFirst
        ? `All milestones were met together on attempt ${n(Object.values(hunt.jointFirst)[0].attempt)}.`
        : 'Individual hits count as previews until every milestone is met in one timeline.'}</p>}
      {jointRate && <p>Combined sample · {hunt.jointSuccesses} of {n(hunt.attempts)} timelines · {percent(jointRate.rate)} (95% interval {percent(jointRate.low)}–{percent(jointRate.high)})</p>}
      {hunt.jointPaired && <p>All goals met on the same timeline · Current setup {n(hunt.jointPaired.primary + hunt.jointPaired.both)} hits
        · Comparison {n(hunt.jointPaired.comparison + hunt.jointPaired.both)} hits · Both {n(hunt.jointPaired.both)} hits</p>}
      <p className="hint-text">{hunt.config.simulationDetail === 'fast' ? 'Fast league simulation' : 'Full league simulation'} · {runtime}. Browsers may suspend work in background tabs.</p>
    </section>
    <div className="milestone-results-grid">{hunt.config.milestones.map((m, index) => {
      const result = hunt.milestones[m.id];
      const won = hunt.config.mode === 'combined' ? hunt.jointFirst?.[m.id] : result.first;
      const best = won ?? result.best;
      const nextClosest = [result.best, result.nextClosest].find(candidate => candidate && candidate.attempt !== best?.attempt);
      const impossible = checkMilestone(m, hunt.config.seasonGames).impossible;
      const label = impossible ? 'Impossible' : won ? 'Completed' : running ? 'Active' : hunt.reason ? 'Incomplete' : 'Paused';
      const estimate = fixed ? rarity(result.successes, result.evaluated) : undefined;
      const targets = [...new Set(m.groups.flatMap(group => group.map(c => c.metric)))];
      return <article className="arena-panel milestone-result" key={m.id} data-status={label}>
        <div className="milestone-heading"><h3>{index + 1}. {UNITS[m.unit].label}</h3><strong>{label}</strong></div>
        <p>{describeMilestone(m)}</p>
        <p>Evaluated {n(result.evaluated)} attempts{result.eligible < result.evaluated && ` · ${n(result.eligible)} with eligible results`}</p>
        {result.paired && <p>Same-seed results across {n(result.paired.attempts)} pairs · Current setup {n(result.paired.primary + result.paired.both)} hits
          · Comparison {n(result.paired.comparison + result.paired.both)} hits · Both {n(result.paired.both)} hits</p>}
        {!!result.conditions && <details className="career-options"><summary>Miss breakdown</summary>
          <Tip>One closest eligible result per attempt. A sole miss means every other condition in that group passed.</Tip>
          <ul>{m.groups.flatMap((group, g) => group.map((condition, i) => {
            const row = result.conditions?.[g]?.[i];
            return row && <li key={`${g}-${i}`}>{m.groups.length > 1 && `Group ${g + 1} · `}{METRICS[m.unit].find(metric => metric.id === condition.metric)?.label}
              {' '}{condition.op} {condition.value} · {n(row.failed)}/{n(row.checked)} misses · {n(row.onlyMiss)} sole misses</li>;
          }))}</ul>
        </details>}
        {result.first && <p>First success on attempt {n(result.first.scopeAttempt ?? result.first.attempt)}
          {result.first.scopeAttempt != null && result.first.scopeAttempt !== result.first.attempt && ` for this scope · hunt attempt ${n(result.first.attempt)}`} · {elapsed(result.first.elapsed)}</p>}
        {won && hunt.config.mode === 'combined' && <p>Combined result on attempt {n(won.attempt)} · {elapsed(won.elapsed)}</p>}
        {best && <>
          <h4>{won ? 'Successful result' : best.success ? 'Best individual hit' : 'Closest result'}</h4>
          <p>Attempt {n(best.attempt)} · {best.observation.team} · {formatSeason(best.observation.season)} · {best.observation.detail}</p>
          {best.streak !== undefined && <p>Streak · {best.streak} of {m.streak} consecutive games</p>}
          <dl className="milestone-totals">
            {METRICS[m.unit].filter(metric => targets.includes(metric.id) && Number.isFinite(best.observation.stats[metric.id])).map(metric =>
              <div key={metric.id}><dt>{metric.label}</dt><dd>{n(best.observation.stats[metric.id])}</dd></div>)}
          </dl>
          <button className="arena-secondary" type="button" onClick={() => onInspect(best)}>Inspect result</button>
        </>}
        {(result.latest || nextClosest) && <div className="milestone-comparisons">
          {result.latest && <ComparisonResult label="Latest eligible result" result={result.latest} targets={targets} onInspect={onInspect} />}
          {nextClosest && <ComparisonResult label="Next closest attempt" result={nextClosest} targets={targets} onInspect={onInspect} />}
        </div>}
        {estimate && <p>{n(result.successes)} success{result.successes === 1 ? '' : 'es'} in {n(result.evaluated)} fixed-sample attempts · {percent(estimate.rate)}
          {(` (95% interval ${percent(estimate.low)}–${percent(estimate.high)})`)}</p>}
      </article>;
    })}</div>
  </>;
}

function ResultDetail({ match, config, close }: { match: RecordedMatch; config: HuntConfig; close: () => void }) {
  const [box, setBox] = useState<GameResult | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const task = useRef<ReturnType<typeof inspectHuntGame> | null>(null);
  useEffect(() => () => task.current?.cancel(), []);
  const reconstruct = () => {
    try {
      setLoading(true);
      setError('');
      const job = inspectHuntGame(config, match);
      task.current = job;
      void job.result.then(setBox, failure => setError(String(failure.message ?? failure))).finally(() => setLoading(false));
    } catch { setError('This browser could not start the box score worker.'); setLoading(false); }
  };
  const row = match.observation;
  return <Modal label="Milestone result" onClose={close} className="arena-dialog milestone-detail">
    <div className="milestone-heading"><h2>{UNITS[row.unit].label} results</h2><button className="arena-secondary" onClick={close}>Close</button></div>
    <p>{row.team} · {formatSeason(row.season)} · {row.detail}</p>
    <p>Attempt {n(match.attempt)} · Simulation seed {match.seed}</p>
    <dl className="milestone-totals">{METRICS[row.unit].filter(metric => Number.isFinite(row.stats[metric.id])).map(metric =>
      <div key={metric.id}><dt>{metric.label}</dt><dd>{n(row.stats[metric.id])}</dd></div>)}</dl>
    {(row.unit === 'game' || row.unit === 'playoffGame') && !box && <button className="arena-secondary" type="button" disabled={loading}
      onClick={reconstruct}>{loading ? 'Rebuilding box score…' : 'Open box score'}</button>}
    {error && <p role="alert">{error}</p>}
    {box && <><BoxScoreTable box={box.awayBox} title={box.awayTeamId} /><BoxScoreTable box={box.homeBox} title={box.homeTeamId} /></>}
  </Modal>;
}

export function MilestoneHunt({ onBack }: { onBack: () => void }) {
  const [saved] = useState(readHunts);
  const [config, setConfig] = useState(() => saved.checkpoint?.config ?? saved.config ?? initialConfig());
  const [hunt, setHunt] = useState<HuntState | null>(saved.checkpoint ?? null);
  const [history, setHistory] = useState(saved.history);
  const [tab, setTabState] = useState<'setup' | 'hunt' | 'history' | 'records'>(saved.checkpoint ? 'hunt' : readRememberedTab('milestone', ['setup', 'history', 'records'] as const, 'setup'));
  const setTab = (next: 'setup' | 'hunt' | 'history' | 'records') => { setTabState(next); if (next !== 'hunt') writeRememberedTab('milestone', next); };
  const [data, setData] = useState<NbaHistory | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [running, setRunning] = useState(false);
  const [inFlight, setInFlight] = useState<Counts>();
  const lastSuccesses = useRef(hunt ? successCount(hunt) : 0);
  useEffect(() => {
    if (!hunt) { lastSuccesses.current = 0; return; }
    const now = successCount(hunt);
    if (running && firstSuccessArrived(lastSuccesses.current, now)) alertFirstSuccess(hunt.config.careerPlayer?.name ?? hunt.config.player);
    lastSuccesses.current = now;
  }, [hunt, running]);
  const [alerts, setAlerts] = useState(readHuntAlerts);
  const [archive, setArchive] = useState<HuntState | null>(null);
  const [inspection, setInspection] = useState<{ config: HuntConfig; match: RecordedMatch } | null>(null);
  const active = useRef<ReturnType<typeof runHunt> | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; active.current?.pause(); };
  }, []);
  useEffect(() => {
    let live = true;
    void loadNbaHistory().then(value => { if (live) setData(value); },
      failure => { if (live) setError(String(failure.message ?? failure)); });
    return () => { live = false; };
  }, [revision]);

  const start = (state: HuntState) => {
    { const daily = dailyHunt(); if (isDailyHunt(state.config, daily)) markDailyPlayed(daily.day); }
    if (active.current) return;
    if (!state.lanes.length || state.reason) return;
    setError('');
    setHunt(state);
    setRunning(true);
    setInFlight(undefined);
    setTab('hunt');
    saveCheckpoint(state);
    active.current = runHunt(state, (snapshot, work) => { setHunt(snapshot); setInFlight(work); }, (ended, failure) => {
      active.current = null;
      if (!mounted.current) return;
      setHunt(ended);
      setRunning(false);
      if (ended.reason) {
        setHistory(readHunts().history);
        // A hunt stopped by hand isn't a finished one.
        if (ended.reason !== 'stopped') payXp('milestone', ended.config.difficulty);
        if (ended.reason !== 'stopped') noteWeekRun('milestone', { score: successCount(ended), line: `${successCount(ended)}/${ended.config.milestones.length} milestones` }, `milestone-${ended.id}`);
      }
      if (failure) setError(failure);
    });
  };
  const change = (value: HuntConfig) => {
    setConfig(value);
    const latest = readHunts();
    if (!writeHunts({ ...latest, config: value })) setError('This browser could not save the hunt settings locally.');
  };
  const reuse = (entry: HuntState) => { change(entry.config); setTab('setup'); };
  const [codeStatus, setCodeStatus] = useState<{ id: string; text: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const mark = (entry: HuntState, marks: Parameters<typeof markSavedHunt>[1], done: string) => {
    const next = markSavedHunt(entry.id, marks);
    if (next) setHistory(next);
    setCodeStatus({ id: entry.id, text: next ? done : marks.pinned ? `You can pin up to ${PIN_LIMIT} hunts. Unpin one first.` : 'Could not save the change on this device.' });
  };
  const copyCode = async (entry: HuntState) => {
    try {
      await navigator.clipboard.writeText(encodeHuntChallenge(entry.config));
      setCodeStatus({ id: entry.id, text: 'Challenge code copied.' });
    } catch (failure) {
      setCodeStatus({ id: entry.id, text: failure instanceof Error && failure.message.startsWith('Choose') ? failure.message : 'This browser could not copy the code.' });
    }
  };
  const viewing = hunt && tab === 'hunt';
  return <main className="milestone-hunt">
    <MenuHeading art="hall" line="Chase the marks nobody reached." title="Milestone Hunt" backLabel="Main Menu" onBack={onBack} />
    <nav className="ranked-tabs milestone-nav" aria-label="Milestone Hunt sections">
      <button type="button" className="arena-secondary" aria-pressed={tab === 'setup'} disabled={running} onClick={() => setTab('setup')}>Setup</button>
      <button type="button" className="arena-secondary" aria-pressed={tab === 'hunt'} disabled={!hunt} onClick={() => setTab('hunt')}>Current hunt</button>
      <button type="button" className="arena-secondary" aria-pressed={tab === 'history'} disabled={running} onClick={() => setTab('history')}>History</button>
      <button type="button" className="arena-secondary" aria-pressed={tab === 'records'} disabled={running} onClick={() => setTab('records')}>Record book</button>
    </nav>
    {error && <p role="alert">{error} {!data && <button type="button" className="arena-secondary" onClick={() => { setError(''); setRevision(r => r + 1); }}>Retry data load</button>}</p>}
    {tab === 'setup' && <>
      {!data && !error && <p role="status">Loading the NBA player database…</p>}
      <MilestoneSetup history={data} config={config} change={change}
        onStart={() => start(newHunt({ performance: 'historic-v2', ratingBalance: 'role-v5', attributeModel: CURRENT_HISTORICAL_ATTRIBUTES,
          ...config, recordBook: true }))} />
    </>}
    {viewing && <>
      <div className="milestone-controls">
        {running ? <button type="button" className="arena-secondary" onClick={() => active.current?.pause()}>Pause</button>
          : !hunt.reason && <button type="button" className="arena-gold" onClick={() => start(hunt)}>Resume</button>}
        {!hunt.reason && <button type="button" className="arena-secondary" onClick={() => {
          if (active.current) active.current.stop();
          else { const ended = { ...hunt, reason: 'stopped' as const }; setHunt(ended); saveCheckpoint(ended); setHistory(readHunts().history); }
        }}>Stop</button>}
        {!running && <button type="button" className="arena-secondary" onClick={() => start(newHunt(hunt.config))}>Restart</button>}
      </div>
      <label className="milestone-checkbox milestone-alerts"><input type="checkbox" checked={alerts} onChange={e => { const on = e.target.checked; setAlerts(on); saveHuntAlerts(on); if (on) void askNotificationPermission(); }} /> Alert me with a sound and notification when the first success arrives while I'm in another tab</label>
      <HuntResults hunt={hunt} running={running} inFlight={inFlight} data={data}
        onInspect={match => setInspection({ config: hunt.config, match })} />
    </>}
    {tab === 'history' && <section className="arena-panel"><h2>Previous hunts</h2>
      {!history.length && <p>No finished hunts on this device yet.</p>}
      {history.length > 0 && <p className="hint-text">Pinned hunts stay at the top and are kept for good. The {HISTORY_LIMIT} newest unpinned hunts are kept.</p>}
      {pinnedFirst(history).map(entry => <div key={entry.id} className={`milestone-history-row${entry.pinned ? ' is-pinned' : ''}`}>
        <div>{entry.pinned && <small className="milestone-pinned">Pinned</small>}<strong>{entry.label ?? huntPlayerName(entry.config, data)}</strong>{entry.label && <small> · {huntPlayerName(entry.config, data)}</small>}
          <p>{new Date(entry.started).toLocaleDateString()} · {n(entry.attempts)} attempts · {elapsed(entry.elapsed)} · {successCount(entry)}/{entry.config.milestones.length} completed</p>
          <ul>{entry.config.milestones.map(m => {
            const result = entry.milestones[m.id];
            const best = entry.config.mode === 'combined' ? entry.jointFirst?.[m.id] ?? result.best : result.best;
            return <li key={m.id}>{describeMilestone(m)}{best && ` · ${best.observation.detail} · attempt ${best.attempt}`}</li>;
          })}</ul>
        </div>
        <div className="milestone-controls">
          <button type="button" className="arena-secondary" onClick={() => setArchive(entry)}>View results</button>
          <button type="button" className="arena-secondary" onClick={() => reuse(entry)}>Reuse settings</button>
          <button type="button" className="arena-secondary" onClick={() => start(newHunt(entry.config))}>Replay hunt</button>
          {(() => {
            const missed = rerunMissedConfig(entry);
            return missed && <button type="button" className="arena-secondary" title="Same player and settings, only the goals this hunt didn't complete"
              onClick={() => start(newHunt(missed))}>Rerun {missed.milestones.length} missed {missed.milestones.length === 1 ? 'goal' : 'goals'}</button>;
          })()}
          <button type="button" className="arena-secondary" onClick={() => { void copyCode(entry); }}>Copy challenge code</button>
          <ResultBoard entry={entry} />
          <button type="button" className="arena-secondary" aria-pressed={!!entry.pinned} onClick={() => mark(entry, { pinned: !entry.pinned }, entry.pinned ? 'Hunt unpinned.' : 'Hunt pinned.')}>
            {entry.pinned ? 'Unpin' : 'Pin'}</button>
          {deleting === entry.id
            ? <><button type="button" className="arena-secondary" onClick={() => { const next = deleteSavedHunt(entry.id); if (next) { setHistory(next); if (archive?.id === entry.id) setArchive(null); } setDeleting(null); }}>Delete for good</button>
              <button type="button" className="arena-secondary" onClick={() => setDeleting(null)}>Keep it</button></>
            : <button type="button" className="arena-secondary" onClick={() => setDeleting(entry.id)}>Delete</button>}
        </div>
        <HuntName key={`${entry.id}:${entry.label ?? ''}`} label={entry.label} onSave={label => mark(entry, { label }, label.trim() ? 'Hunt named.' : 'Name cleared.')} />
        {codeStatus?.id === entry.id && <p role="status">{codeStatus.text}</p>}
      </div>)}
    </section>}
    {tab === 'history' && archive && <HuntResults hunt={archive} running={false}
      data={data}
      onInspect={match => setInspection({ config: archive.config, match })} />}
    {tab === 'records' && <HuntRecordBook data={data} />}
    {inspection && <ResultDetail {...inspection} close={() => setInspection(null)} />}
  </main>;
}

function HuntRecordBook({ data }: { data: NbaHistory | null }) {
  const records = readHuntRecords();
  return <section className="arena-panel">
    <h2>Personal record book</h2>
    {!records.length && <p>Play a hunt to start collecting single-game records on this device.</p>}
    {records.map(row => <details className="career-options" key={row.id}>
      <summary>{row.career ? row.name : data?.byId.get(row.name)?.displayName ?? row.name}</summary>
      <dl className="milestone-totals">{Object.entries(HUNT_RECORD_STATS).map(([stat, label]) => {
        const record = row.records[stat as keyof typeof HUNT_RECORD_STATS];
        return record && <div key={stat}><dt>{label}</dt><dd>{n(record.value)}</dd>
          <dd><small>{formatSeason(record.season)} · {record.playoff ? 'Postseason' : 'Regular season'} · {record.detail}</small></dd></div>;
      })}</dl>
    </details>)}
  </section>;
}

function HuntName({ label, onSave }: { label?: string; onSave: (label: string) => void }) {
  const [value, setValue] = useState(label ?? '');
  return <details className="milestone-hunt-name">
    <summary>{label ? 'Rename hunt' : 'Name this hunt'}</summary>
    <label>Hunt name <input maxLength={LABEL_MAX} value={value} placeholder="Wilt's 100 chase" onChange={e => setValue(e.target.value)} /></label>
    <button type="button" className="arena-secondary" onClick={() => onSave(value)}>Save name</button>
  </details>;
}
