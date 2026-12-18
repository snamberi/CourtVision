import { calculateOverall, displayRating } from '../../simulation/engine/overall';
import { formatSeasonYear } from '../../simulation/calendar';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import type { CareerMeta } from '../../career/career';
import { listCareers } from '../../career/storage';
import { searchHistoryPlayers, importableSeasons } from '../../history/importPlayer';
import type { NbaHistory } from '../../history/nbaHistoryData';
import { FIRST_START_YEAR } from '../../history/historicalLeague';
import { primaryPosition } from '../../simulation/teamStatus';
import { huntDefaultStartYear, huntOriginalTeam, huntStartingTeams, playerPreview } from '../../milestone/player';
import { loadCareerPlayerForHunt } from '../../milestone/careerPlayer';
import { HARD_MINUTES } from '../../milestone/hunt';
import { checkMilestone, defaultCondition, formatHuntRuntime, huntScenario, HUNT_ROTATIONS, METRICS, metricFor, newMilestone, OPERATORS, UNITS,
  type Condition, type HuntConfig, type HuntPlayerTuning, type Milestone, type Operator, type Unit } from '../../milestone/model';
import { addTemplate, MILESTONE_TEMPLATES } from '../../milestone/templates';
import { makeHuntCode, readHuntCode } from '../../milestone/shareCode';
import { Modal } from '../Modal';
import { PixelIcon } from '../PixelIcon';
import { PlayerAvatar } from '../PlayerAvatar';
import { decodeHuntChallenge, encodeHuntChallenge, RECORD_CHALLENGES } from '../../milestone/challenges';

const ATTEMPTS = [100, 1000, 10_000, 100_000, 1_000_000, 10_000_000];
const RUNTIMES = [1, 5, 15, 30, 60, 120, 240, 480, 720, HARD_MINUTES, 'unlimited'] as const;

function UnrealisticSettings({ current, onApply, onClose }: {
  current?: HuntPlayerTuning; onApply: (next: HuntPlayerTuning) => void; onClose: () => void;
}) {
  const [tuning, setTuning] = useState(current ?? {});
  const update = (patch: HuntPlayerTuning) => setTuning(previous => ({ ...previous, ...patch }));
  const rotation = tuning.rotation ?? 'realistic';
  const options = (Object.keys(HUNT_ROTATIONS) as (keyof typeof HUNT_ROTATIONS)[]).map(key => [key, HUNT_ROTATIONS[key]] as const);
  return <Modal label="Unrealistic" onClose={onClose} className="arena-dialog" panelClassName="milestone-unrealistic">
    <div className="milestone-heading"><h2>Unrealistic</h2><button type="button" className="arena-secondary" onClick={onClose}>Close</button></div>
    <p className="hint-text">Set how the selected player is used. Base ratings stay the same.</p>
    <fieldset className="milestone-rotations">
      <legend>Minutes per game</legend>
      {options.map(([key, value]) => <label key={key}>
        <input type="radio" name="hunt-rotation" value={key} checked={rotation === key} onChange={() => update({ rotation: key })} />
        <span><strong>{value.label}</strong><small>{value.description}</small></span>
      </label>)}
    </fieldset>
    {rotation === 'custom' && <label>Custom minutes
      <input type="number" min={1} max={48} step={1} value={tuning.customMinutes ?? ''}
        placeholder="36" onChange={event => update({ customMinutes: event.target.value ? event.target.valueAsNumber : undefined })} />
    </label>}
    <div className="milestone-settings">
      <label><span id="hunt-usage-label">Offensive usage</span>
        <select aria-labelledby="hunt-usage-label" aria-describedby="hunt-usage-help" value={tuning.usage ?? 1} onChange={event => update({ usage: +event.target.value })}>
          {[.25, .5, 1, 1.5, 2, 3, 5, 10, 25].map(mult => <option key={mult} value={mult}>{mult}×{mult === 1 ? ' · Original' : ''}</option>)}
        </select>
        <small id="hunt-usage-help">Changes how often the player gets the ball and receives passes.</small>
      </label>
      <label><span id="hunt-threes-label">Three-point volume</span>
        <select aria-labelledby="hunt-threes-label" aria-describedby="hunt-threes-help" value={tuning.threePointVolume ?? 1} onChange={event => update({ threePointVolume: +event.target.value })}>
          {[.25, .5, 1, 1.5, 2, 4, 8, 12].map(mult => <option key={mult} value={mult}>{mult}×{mult === 1 ? ' · Original' : ''}</option>)}
        </select>
        <small id="hunt-threes-help">Changes how often the player chooses a three.</small>
      </label>
    </div>
    <label className="milestone-checkbox"><input type="checkbox" checked={tuning.ignoreFatigue === true} onChange={event => update({ ignoreFatigue: event.target.checked })} /> Ignore fatigue for this player</label>
    <p className="hint-text">Minutes are regulation targets. Injuries, foul-outs, and overtime can change the final line.</p>
    <div className="milestone-controls">
      <button type="button" className="arena-secondary" onClick={() => setTuning({})}>Reset</button>
      <button type="button" className="arena-gold"
        disabled={rotation === 'custom' && tuning.customMinutes != null && (!Number.isInteger(tuning.customMinutes) || tuning.customMinutes < 1 || tuning.customMinutes > 48)}
        onClick={() => onApply(tuning)}>Apply overrides</button>
    </div>
  </Modal>;
}

const untouched = (m: Milestone) => JSON.stringify(m) === JSON.stringify(newMilestone(m.id));

function QuickGoals({ milestones, onChange }: { milestones: Milestone[]; onChange: (next: Milestone[]) => void }) {
  const full = milestones.length >= 10 && !(milestones.length === 1 && untouched(milestones[0]));
  return <section className="arena-panel milestone-templates">
    <h3>Quick goals</h3>
    <p className="hint-text">Tap a goal to add it. You can edit it like any other milestone.</p>
    <div className="milestone-template-row">
      {MILESTONE_TEMPLATES.map(template => <button key={template.id} type="button" className="arena-secondary" disabled={full}
        onClick={() => onChange(addTemplate(milestones, template, untouched))}>{template.label}</button>)}
    </div>
    {full && <p className="hint-text">You already have 10 milestones. Remove one to add a quick goal.</p>}
  </section>;
}

function HuntCodePanel({ config, onLoad }: { config: HuntConfig; onLoad: (next: HuntConfig) => void }) {
  const [input, setInput] = useState('');
  const [message, setMessage] = useState('');
  const copy = async () => {
    let code: string;
    try { code = makeHuntCode(config); } catch (failure) { setMessage((failure as Error).message); return; }
    try { await navigator.clipboard.writeText(code); setMessage('Hunt code copied. A friend can paste it here to run the same hunt.'); }
    catch { setInput(code); setMessage('Copy the code from the box by hand.'); }
  };
  const load = () => {
    try { onLoad(readHuntCode(input)); setInput(''); setMessage('Hunt code loaded. Check the settings, then start the hunt.'); }
    catch (failure) { setMessage((failure as Error).message); }
  };
  return <section className="arena-panel milestone-share">
    <h3>Share code</h3>
    <p className="hint-text">The code holds the player, settings, milestones and seed, so the same hunt plays out the same way.</p>
    <div className="milestone-controls">
      <button type="button" className="arena-secondary" disabled={!config.player} onClick={() => { void copy(); }}>Copy hunt code</button>
    </div>
    <label>Paste a hunt code <input value={input} onChange={event => setInput(event.target.value)} placeholder="CVH1." spellCheck={false} /></label>
    <div className="milestone-controls">
      <button type="button" className="arena-secondary" disabled={!input.trim()} onClick={load}>Load code</button>
    </div>
    {message && <p role="status">{message}</p>}
  </section>;
}

function MilestoneBuilder({ item, index, count, seasonGames, change, remove }: {
  item: Milestone; index: number; count: number; seasonGames: number; change: (next: Milestone) => void; remove: () => void;
}) {
  const validation = checkMilestone(item, seasonGames);
  const replace = (group: number, condition: number, next: Condition) =>
    change({ ...item, groups: item.groups.map((clauses, g) => g === group ? clauses.map((c, i) => i === condition ? next : c) : clauses) });
  const removeCondition = (group: number, condition: number) =>
    change({ ...item, groups: item.groups.map((clauses, g) => g === group ? clauses.filter((_, i) => i !== condition) : clauses).filter(g => g.length) });
  return <section className="arena-panel milestone-builder">
    <div className="milestone-heading"><h3>Milestone {index + 1}</h3>
      {count > 1 && <button type="button" className="arena-secondary" onClick={remove} aria-label={`Remove milestone ${index + 1}`}>Remove</button>}</div>
    <label>Category <select value={item.unit} onChange={event => {
      const unit = event.target.value as Unit;
      change({ ...item, unit, streak: undefined, opponent: undefined,
        groups: [[{ ...defaultCondition(), value: unit === 'career' ? 20_000 : unit === 'season' ? 1000 : 40 }]] });
    }}>{Object.entries(UNITS).map(([value, unit]) => <option value={value} key={value}>{unit.label}</option>)}</select></label>
    {(item.unit === 'game' || item.unit === 'playoffGame') && <details className="career-options" open={(item.streak ?? 1) > 1 || undefined}>
      <summary>Streak and opponent filters</summary>
      <div className="milestone-settings">
        <label>Consecutive games <input type="number" min={1} max={100} value={item.streak ?? 1} onChange={e => change({ ...item, streak: +e.target.value })} /></label>
        <label>Opponent player <input maxLength={120} placeholder="Full player name" value={item.opponent?.player ?? ''}
          onChange={e => change({ ...item, opponent: { ...item.opponent, player: e.target.value || undefined } })} /></label>
        <label className="milestone-checkbox"><input type="checkbox" checked={!!item.opponent?.topFiveDefense}
          onChange={e => change({ ...item, opponent: { ...item.opponent, topFiveDefense: e.target.checked } })} /> Top-five rated defense</label>
        <label className="milestone-checkbox"><input type="checkbox" checked={!!item.opponent?.away}
          onChange={e => change({ ...item, opponent: { ...item.opponent, away: e.target.checked } })} /> Road games only</label>
        {item.unit === 'playoffGame' && <label className="milestone-checkbox"><input type="checkbox" checked={!!item.opponent?.homeCourtAdvantage}
          onChange={e => change({ ...item, opponent: { ...item.opponent, homeCourtAdvantage: e.target.checked } })} /> Opponent has home-court advantage</label>}
      </div>
      <p className="hint-text">Streaks count consecutive appearances in one regular season or playoff run. A named opponent must play in the game.</p>
    </details>}
    {item.groups.map((group, g) => <fieldset key={g} className="milestone-conditions">
      {item.groups.length > 1 && <legend>{g === 0 ? 'First group' : `OR group ${g + 1}`}</legend>}
      {group.map((condition, i) => {
        const definition = metricFor(item.unit, condition.metric);
        return <div className="milestone-condition" key={i}>
          {i > 0 && <small>AND</small>}
          <label>Statistic <select value={condition.metric} onChange={event => replace(g, i, { ...condition, metric: event.target.value, minimum: 1 })}>
            {METRICS[item.unit].map(metric => <option key={metric.id} value={metric.id}>{metric.label}</option>)}
          </select></label>
          <label>Comparison <select value={condition.op} onChange={event => replace(g, i, { ...condition, op: event.target.value as Operator })}>
            {OPERATORS.map(op => <option key={op}>{op}</option>)}
          </select></label>
          <label>Target <input type="number" step="any" value={Number.isFinite(condition.value) ? condition.value : ''}
            onChange={event => replace(g, i, { ...condition, value: event.target.valueAsNumber })} /></label>
          {definition?.sample && <label>{definition.sample === 'games' ? 'Min. games' : 'Min. attempts'}
            <input type="number" min={1} step={1} value={Number.isFinite(condition.minimum) ? condition.minimum : ''}
              onChange={event => replace(g, i, { ...condition, minimum: event.target.valueAsNumber })} /></label>}
          {(item.groups.length > 1 || group.length > 1) && <button type="button" className="arena-secondary"
            onClick={() => removeCondition(g, i)} aria-label={`Remove condition ${i + 1} from group ${g + 1}`}>Remove</button>}
        </div>;
      })}
      <button type="button" className="arena-secondary" onClick={() => change({ ...item,
        groups: item.groups.map((clauses, i) => i === g ? [...clauses, defaultCondition()] : clauses) })}>Add AND condition</button>
    </fieldset>)}
    <button type="button" className="arena-secondary" onClick={() => change({ ...item, groups: [...item.groups, [defaultCondition()]] })}>Add OR group</button>
    {item.groups.some(group => group.some(c => metricFor(item.unit, c.metric)?.max === 1)) &&
      <p className="hint-text">For yes/no stats, use 1 for yes and 0 for no.</p>}
    {validation.error && <p role="alert">{validation.error}</p>}
    {validation.impossible && <p className="milestone-impossible" role="status">Impossible under these conditions.</p>}
  </section>;
}

export function MilestoneSetup({ history, config, change, onStart }: {
  history: NbaHistory | null; config: HuntConfig; change: (next: HuntConfig) => void; onStart: () => void;
}) {
  const [query, setQuery] = useState('Jordan');
  const [position, setPosition] = useState('');
  const [decade, setDecade] = useState(0);
  const [unrealistic, setUnrealistic] = useState(false);
  const [challenge, setChallenge] = useState('');
  const [challengeMessage, setChallengeMessage] = useState('');
  const careerSource = config.playerSource === 'career' || !!config.careerPlayer;
  const [careers, setCareers] = useState<CareerMeta[]>();
  const [careerLoadError, setCareerLoadError] = useState('');
  const fixedSampleLabel = !config.continuous ? 'Complete a fixed sample'
    : config.minutes === 'unlimited' ? 'Run until stopped' : 'Run until the time limit';
  const changeConfig = (patch: Partial<HuntConfig>) => change({ ...config, ...patch });
  const changeStart = (patch: NonNullable<HuntConfig['careerStart']>) =>
    changeConfig({ careerStart: { ...config.careerStart, ...patch } });
  const applyCareerPlayer = useEffectEvent((id: string, careerPlayer: NonNullable<HuntConfig['careerPlayer']>) => {
    if (careerSource && config.player === id && !config.careerPlayer) changeConfig({ careerPlayer });
  });
  useEffect(() => {
    if (!careerSource) return;
    let live = true;
    void listCareers().then(saves => { if (live) setCareers(saves); });
    return () => { live = false; };
  }, [careerSource]);
  const selectedSave = careerSource && !config.careerPlayer ? careers?.find(save => save.id === config.player) : undefined;
  useEffect(() => {
    if (!selectedSave) return;
    let live = true;
    void loadCareerPlayerForHunt(selectedSave).then(player => {
      if (live) applyCareerPlayer(selectedSave.id, player);
    }, () => {
      if (live) setCareerLoadError(selectedSave.id);
    });
    return () => { live = false; };
  }, [selectedSave]);
  const chooseSource = (source: HuntConfig['playerSource'], player = '') => {
    setCareerLoadError('');
    changeConfig({ playerSource: source, careerPlayer: undefined, player, endYear: 0, careerStart: undefined });
  };
  const selected = careerSource ? undefined : history?.byId.get(config.player);
  const matches = useMemo(() => {
    if (!history || careerSource) return [];
    const found = query.trim().length >= 2 ? searchHistoryPlayers(history, query, history.players.length) : history.players;
    return found.filter(p => (!position || p.pos?.split(/[^A-Z]+/).includes(position))
      && (!decade || (history.seasonsByPlayer.get(p.idx) ?? []).some(s => s.league !== 'ABA' && s.season >= decade && s.season < decade + 10))).slice(0, 45);
  }, [history, query, position, decade, careerSource]);
  const versions = history && selected ? importableSeasons(history, selected).filter(s => s.end - 1 >= FIRST_START_YEAR).toReversed() : [];
  const nbaPreview = useMemo(() => history && !careerSource && config.player && config.endYear ? playerPreview(history, config.player, config.endYear) : undefined,
    [history, careerSource, config.player, config.endYear]);
  const savedPlayer = config.careerPlayer;
  const preview = savedPlayer ? {
    name: savedPlayer.name, ratings: { ...savedPlayer.build, season: savedPlayer.season, teamId: savedPlayer.teamId, source: 'user' as const, highRatings: true },
    team: savedPlayer.teamId,
  } : nbaPreview && { name: nbaPreview.player.displayName, ratings: nbaPreview.ratings, team: nbaPreview.version.team };
  const defaultStart = history ? huntDefaultStartYear(history, config) : undefined;
  const start = config.careerStart?.seasonYear ?? defaultStart;
  const teams = history && preview && start !== undefined ? huntStartingTeams(history, start) : [];
  const recordedTeam = preview?.team?.split('/').at(-1);
  const originalTeam = history && recordedTeam && start !== undefined ? huntOriginalTeam(history, recordedTeam, start) : undefined;
  const teamId = config.careerStart?.teamId ?? (originalTeam ? originalTeam.abbr : undefined);
  const invalidStart = !!preview && !teams.some(team => team.abbr === teamId);
  const tuning = config.playerTuning;
  const adjusted = (tuning?.rotation && tuning.rotation !== 'realistic') || (tuning?.usage ?? 1) !== 1
    || (tuning?.threePointVolume ?? 1) !== 1 || tuning?.ignoreFatigue;
  const checks = config.milestones.map(m => checkMilestone(m, config.seasonGames));
  const impossible = config.mode === 'combined' ? checks.some(c => c.impossible) : checks.every(c => c.impossible);
  return <div className="milestone-setup">
    <section className="arena-panel">
      <h2>Player</h2>
      <div className="milestone-settings">
        <label>Player source <select value={careerSource ? 'career' : 'nba'} onChange={event => chooseSource(event.target.value === 'career' ? 'career' : undefined)}>
          <option value="nba">NBA archive</option><option value="career">My Career players</option>
        </select></label>
        {careerSource && <label>Career save <select value={config.player} disabled={!careers?.length && !savedPlayer}
          onChange={event => chooseSource('career', event.target.value)}>
          <option value="">Select a Career player</option>
          {savedPlayer && !careers?.some(save => save.id === config.player) && <option value={config.player}>{savedPlayer.name} · Hunt snapshot</option>}
          {careers?.map(save => <option key={save.id} value={save.id}>
            {save.identity.name} · {save.status === 'retired' ? 'Retired' : 'Active'} · {formatSeasonYear(save.retired?.season ?? save.years.at(-1)?.season ?? save.startSeason)} · {new Date(save.updatedAt).toLocaleDateString()}
          </option>)}
        </select></label>}
      </div>
      <details className="career-options">
        <summary>Same-seed comparison and challenge codes</summary>
        <p className="hint-text">Pin one setup, then change the player or their settings. Both setups run the same attempt seeds with the same milestones.</p>
        {config.comparison ? <div className="milestone-controls">
          <span>Comparison player · {config.comparison.careerPlayer?.name ?? history?.byId.get(config.comparison.player)?.displayName ?? config.comparison.player}</span>
          <button type="button" className="arena-secondary" onClick={() => changeConfig({ comparison: undefined })}>Remove comparison</button>
        </div> : <button type="button" className="arena-secondary" disabled={!preview || invalidStart}
          onClick={() => changeConfig({ comparison: huntScenario(config), sample: 'fixed' })}>Pin this setup for comparison</button>}
        <label>Challenge code <textarea rows={3} maxLength={48000} value={challenge} onChange={event => setChallenge(event.target.value)} /></label>
        <div className="milestone-controls">
          <button type="button" className="arena-secondary" disabled={!preview || invalidStart} onClick={() => {
            try { setChallenge(encodeHuntChallenge(config)); setChallengeMessage('Code ready to copy. It includes the selected build and setup.'); }
            catch (error) { setChallengeMessage((error as Error).message); }
          }}>Generate code</button>
          <button type="button" className="arena-secondary" disabled={!challenge.trim()} onClick={async () => {
            try { await navigator.clipboard.writeText(challenge); setChallengeMessage('Challenge code copied.'); }
            catch { setChallengeMessage('Select and copy the code from the text box.'); }
          }}>Copy code</button>
          <button type="button" className="arena-secondary" disabled={!challenge.trim()} onClick={() => {
            try { change(decodeHuntChallenge(challenge)); setChallengeMessage('Challenge loaded. Review the setup to start.'); }
            catch (error) { setChallengeMessage((error as Error).message); }
          }}>Load challenge</button>
        </div>
        {challengeMessage && <p role="status">{challengeMessage}</p>}
      </details>
      {careerSource ? <>
        {!careers && !savedPlayer && <p role="status">Loading Career saves…</p>}
        {careers?.length === 0 && !savedPlayer && <p className="hint-text">Create or restore a Career save on this device to use your player.</p>}
        {selectedSave && careerLoadError !== selectedSave.id && <p role="status">Loading player build…</p>}
        {config.player && !savedPlayer && (careerLoadError === config.player || (careers && !selectedSave)) &&
          <p role="alert">This Career save could not be loaded. Choose another save or reopen Career Mode.</p>}
      </> : <>
      <div className="milestone-settings">
        <label>Search players <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Player name" /></label>
        <label>Position <select value={position} onChange={event => setPosition(event.target.value)}>
          <option value="">All positions</option>{['PG', 'SG', 'SF', 'PF', 'C', 'G', 'F'].map(pos => <option key={pos}>{pos}</option>)}
        </select></label>
        <label>Era filter <select value={decade} onChange={event => setDecade(+event.target.value)}>
          <option value={0}>All eras</option>{Array.from({ length: 9 }, (_, i) => 1940 + i * 10).map(year => <option key={year} value={year}>{year}s</option>)}
        </select></label>
      </div>
      <div className="milestone-settings">
        <label>Player <select value={config.player} disabled={!history} onChange={event => {
          const id = event.target.value;
          const picked = history?.byId.get(id);
          const years = picked && history ? importableSeasons(history, picked).filter(s => s.end - 1 >= FIRST_START_YEAR) : [];
          const year = (decade ? years.filter(s => s.end >= decade && s.end < decade + 10).at(-1) : undefined) ?? years.at(-1);
          changeConfig({ player: id, endYear: year?.end ?? 0, careerStart: { ...config.careerStart, teamId: undefined } });
        }}><option value="">Select a player</option>
          {selected && !matches.some(p => p.id === selected.id) && <option value={selected.id}>{selected.displayName}</option>}
          {matches.map(p => <option key={p.id} value={p.id}>{p.displayName}</option>)}</select></label>
        <label>Season version <select disabled={!versions.length} value={config.endYear}
          onChange={event => changeConfig({ endYear: +event.target.value, careerStart: { ...config.careerStart, teamId: undefined } })}>
          <option value={0}>Select a season</option>{versions.map(s => <option value={s.end} key={s.end}>{s.end} · {s.team}</option>)}
        </select></label>
      </div>
      </>}
      {preview && <div className="milestone-preview">
        <div className="milestone-preview-player">
          <PlayerAvatar playerId={savedPlayer ? preview.ratings.playerId : config.player} teamId={teamId ?? recordedTeam}
            age={config.careerStart?.age ?? preview.ratings.age} jerseyNumber={savedPlayer ? preview.ratings.jerseyNumber : undefined}
            appearance={savedPlayer ? preview.ratings.appearance : undefined} size={76} />
          <div><strong>{preview.name}</strong><p>{primaryPosition(preview.ratings)} · {teamId ?? preview.team ?? 'Choose a team'} · Age {config.careerStart?.age ?? preview.ratings.age}</p>
            {savedPlayer && <p className="hint-text">{savedPlayer.reconstructed ? 'Rebuilt from Career save' : 'Saved Career build'} · {formatSeasonYear(savedPlayer.season)}</p>}</div>
          <div className="milestone-preview-overall"><b>{displayRating(calculateOverall(preview.ratings))}</b><small>OVR</small></div>
        </div>
        <details><summary>Attributes</summary><div className="milestone-settings">
          {Object.entries(preview.ratings.attributes).map(([category, values]) => <div key={category}>
            <h4>{category.replace(/([a-z])([A-Z])/g, '$1 $2')}</h4>
            <dl>{Object.entries(values).filter(([, value]) => typeof value === 'number').map(([name, value]) =>
              <div key={name}><dt>{name.replace(/([a-z])([A-Z])/g, '$1 $2')}</dt><dd>{Math.round(Number(value))}</dd></div>)}</dl>
          </div>)}
        </div></details>
      </div>}
    </section>
    <section className="arena-panel">
      <div className="milestone-heading"><h2>Hunt settings</h2>
        <button type="button" className="arena-secondary milestone-unrealistic-button" onClick={() => setUnrealistic(true)}>
          <PixelIcon name="settings" size={16} /> Unrealistic{adjusted ? ' · Active' : ''}
        </button>
      </div>
      <div className="milestone-settings">
        <label>Hunt type <select value={config.mode} onChange={event => changeConfig({ mode: event.target.value as HuntConfig['mode'] })}>
          <option value="independent">Independent Hunt</option><option value="combined">Combined Hunt</option>
        </select></label>
        <label>Stop rule <select value={config.comparison ? 'fixed' : config.sample} disabled={!!config.comparison} onChange={event => changeConfig({ sample: event.target.value as HuntConfig['sample'] })}>
          <option value="first">Stop when milestones are met</option><option value="fixed">{fixedSampleLabel}</option>
        </select></label>
        <label>Maximum attempts <select value={config.continuous ? 'unlimited' : config.attempts} onChange={event => {
          const value = event.target.value;
          changeConfig(value === 'unlimited' ? { continuous: true } : { continuous: false, attempts: +value });
        }}>{ATTEMPTS.map(n => <option key={n} value={n}>{n.toLocaleString()}</option>)}
          <option value="unlimited">No attempt limit</option></select></label>
        <label>Maximum runtime <select value={config.minutes} onChange={event => {
          const value = event.target.value;
          changeConfig({ minutes: value === 'unlimited' ? value : Number(value) });
        }}>{RUNTIMES.map(value => <option key={value} value={value}>{formatHuntRuntime(value)}</option>)}</select></label>
        <label>Resource use <select value={config.resources} onChange={event => changeConfig({ resources: +event.target.value })}>
          {[1, 2, 4, 8, 16].map(count => <option key={count} value={count}>{count === 1 ? '1 worker' : `Up to ${count} workers`}</option>)}
        </select></label>
        <label>Games per team <select value={config.seasonGames} onChange={event => changeConfig({ seasonGames: +event.target.value })}>
          <option value={0}>Historical schedule length</option>{[10, 20, 40, 82].map(n => <option key={n} value={n}>{n} games</option>)}</select></label>
        <label>Pace <select value={config.pace} onChange={event => changeConfig({ pace: event.target.value as HuntConfig['pace'] })}>
          <option value="realistic">Realistic</option><option value="balanced">Balanced</option><option value="arcade">Arcade</option></select></label>
        <label>Trade difficulty <select value={config.difficulty} onChange={event => changeConfig({ difficulty: event.target.value as HuntConfig['difficulty'] })}>
          <option value="easy">Easy</option><option value="normal">Normal</option><option value="hard">Hard</option></select></label>
        <label>Seed <input type="number" step="1" value={Number.isFinite(config.seed) ? config.seed : ''} onChange={event => changeConfig({ seed: event.target.valueAsNumber })} /></label>
        <label className="milestone-checkbox"><input type="checkbox" checked={config.injuries} onChange={event => changeConfig({ injuries: event.target.checked })} /> Injuries</label>
        <label className="milestone-checkbox"><input type="checkbox" checked={config.lightweight !== false}
          onChange={event => changeConfig({ lightweight: event.target.checked })} /> Lightweight simulation</label>
      </div>
      <p className="hint-text">{config.mode === 'combined' ? 'All milestones must happen in the same simulated timeline.' : 'Milestones can be met in different attempts. Compatible milestones share simulations.'}
        {config.minutes === 'unlimited' && ' Browsers may suspend hunts in background tabs.'}</p>
    </section>
    <section className="arena-panel">
      <h2>Career & league setup</h2>
      <div className="milestone-settings">
        <label>League simulation <select value={config.simulationDetail ?? 'full'} onChange={event => changeConfig({ simulationDetail: event.target.value === 'fast' ? 'fast' : 'full' })}>
          <option value="fast">Fast · detailed player games</option><option value="full">Full · detailed league games</option>
        </select></label>
        <label>Starting season <select disabled={!preview} value={config.careerStart?.seasonYear ?? ''} onChange={event =>
          changeStart({ seasonYear: event.target.value ? +event.target.value : undefined, teamId: undefined })}>
          <option value="">{savedPlayer && defaultStart !== undefined ? `Archive default · ${formatSeasonYear(defaultStart)}` : 'Use the season version'}</option>
          {history && Array.from({ length: history.manifest.coverage.supportedStartYears[1] - FIRST_START_YEAR + 1 }, (_, i) =>
            history.manifest.coverage.supportedStartYears[1] - i).map(year => <option key={year} value={year}>{formatSeasonYear(year)}</option>)}
        </select></label>
        <label>Starting team <select disabled={!preview} value={config.careerStart?.teamId ?? ''} onChange={event => changeStart({ teamId: event.target.value || undefined })}>
          <option value="">{originalTeam ? `Original franchise · ${originalTeam.name}` : 'Choose a team'}</option>
          {teams.map(team => <option key={team.abbr} value={team.abbr}>{team.name}</option>)}
        </select></label>
        <label>Starting age <select disabled={!preview} value={config.careerStart?.age ?? ''} onChange={event => changeStart({ age: event.target.value ? +event.target.value : undefined })}>
          <option value="">{preview ? `${savedPlayer ? 'Saved' : 'Recorded'} age · ${preview.ratings.age}` : 'Recorded age'}</option>
          {Array.from({ length: 28 }, (_, i) => i + 18).map(age => <option key={age} value={age}>{age}</option>)}
        </select></label>
        <label>Offseason progression <select value={config.careerStart?.progression ?? (savedPlayer ? '' : 'normal')} onChange={event =>
          changeStart({ progression: (event.target.value || undefined) as NonNullable<HuntConfig['careerStart']>['progression'] })}>
          {savedPlayer && <option value="">Use saved progression</option>}
          <option value="normal">Standard</option><option value="slow">Slow (0.5×)</option>
          <option value="fast">Fast (1.5×)</option><option value="fixed">No offseason growth or decline</option>
        </select></label>
      </div>
      {invalidStart && <p role="status">Choose a starting team that played in this season.</p>}
      {config.simulationDetail === 'fast' && <p className="hint-text">Your player’s team and the playoffs use the full engine. Other regular-season games use box-score simulation.</p>}
      <p className="hint-text">{savedPlayer ? 'The hunt copies your build and starts with a fresh stat line.'
        : 'Milestone totals count simulated seasons. All-time rankings include eligible seasons from the player’s real career.'}</p>
    </section>
    <div className="milestone-heading"><h2>Milestones</h2>
      <button type="button" className="arena-secondary" disabled={config.milestones.length >= 10} onClick={() => changeConfig({
        milestones: [...config.milestones, newMilestone(Math.max(...config.milestones.map(m => m.id)) + 1)],
      })}>Add milestone</button></div>
    <QuickGoals milestones={config.milestones} onChange={milestones => changeConfig({ milestones })} />
    <label>Real record preset <select value="" disabled={config.milestones.length >= 10} onChange={event => {
      const preset = RECORD_CHALLENGES[+event.target.value];
      if (!preset || !event.target.value) return;
      const id = Math.max(...config.milestones.map(item => item.id)) + 1;
      changeConfig({ milestones: [...config.milestones, { id, unit: preset.unit, groups: [preset.conditions] }] });
    }}><option value="">Add a record to chase</option>{RECORD_CHALLENGES.map((preset, i) => <option key={preset.label} value={i}>{preset.label}</option>)}</select></label>
    {config.milestones.map((item, index) => <MilestoneBuilder key={item.id} item={item} index={index} count={config.milestones.length} seasonGames={config.seasonGames}
      change={next => changeConfig({ milestones: config.milestones.map(m => m.id === next.id ? next : m) })}
      remove={() => changeConfig({ milestones: config.milestones.filter(m => m.id !== item.id) })} />)}
    <div><button className="arena-gold" type="button" disabled={!history || !preview || invalidStart || !Number.isSafeInteger(config.seed) || impossible || checks.some(c => c.error)}
      onClick={onStart}>Start hunt</button>
      {impossible && <p role="status">Change the impossible conditions before starting this hunt.</p>}</div>
    <HuntCodePanel config={config} onLoad={next => { setCareerLoadError(''); change(next); }} />
    {unrealistic && <UnrealisticSettings current={tuning} onClose={() => setUnrealistic(false)} onApply={next => {
      changeConfig({ playerTuning: next });
      setUnrealistic(false);
    }} />}
  </div>;
}
