import { useMemo, useState } from 'react';
import { searchHistoryPlayers, importableSeasons } from '../../history/importPlayer';
import type { NbaHistory } from '../../history/nbaHistoryData';
import { FIRST_START_YEAR } from '../../history/historicalLeague';
import { primaryPosition } from '../../simulation/teamStatus';
import { playerPreview } from '../../milestone/player';
import { checkMilestone, defaultCondition, METRICS, metricFor, newMilestone, OPERATORS, UNITS,
  type Condition, type HuntConfig, type Milestone, type Operator, type Unit } from '../../milestone/model';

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
      change({ ...item, unit, groups: [[{ ...defaultCondition(), value: unit === 'career' ? 20_000 : unit === 'season' ? 1000 : 40 }]] });
    }}>{Object.entries(UNITS).map(([value, unit]) => <option value={value} key={value}>{unit.label}</option>)}</select></label>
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
  const changeConfig = (patch: Partial<HuntConfig>) => change({ ...config, ...patch });
  const selected = history?.byId.get(config.player);
  const matches = useMemo(() => {
    if (!history) return [];
    const found = query.trim().length >= 2 ? searchHistoryPlayers(history, query, history.players.length) : history.players;
    return found.filter(p => (!position || p.pos?.split(/[^A-Z]+/).includes(position))
      && (!decade || (history.seasonsByPlayer.get(p.idx) ?? []).some(s => s.league !== 'ABA' && s.season >= decade && s.season < decade + 10))).slice(0, 45);
  }, [history, query, position, decade]);
  const versions = history && selected ? importableSeasons(history, selected).filter(s => s.end - 1 >= FIRST_START_YEAR).toReversed() : [];
  const preview = useMemo(() => history && config.player && config.endYear ? playerPreview(history, config.player, config.endYear) : undefined,
    [history, config.player, config.endYear]);
  const checks = config.milestones.map(m => checkMilestone(m, config.seasonGames));
  const impossible = config.mode === 'combined' ? checks.some(c => c.impossible) : checks.every(c => c.impossible);
  return <div className="milestone-setup">
    <section className="arena-panel">
      <h2>Player version</h2>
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
          changeConfig({ player: id, endYear: year?.end ?? 0 });
        }}><option value="">Select a player</option>
          {selected && !matches.some(p => p.id === selected.id) && <option value={selected.id}>{selected.displayName}</option>}
          {matches.map(p => <option key={p.id} value={p.id}>{p.displayName}</option>)}</select></label>
        <label>Season version <select disabled={!versions.length} value={config.endYear} onChange={event => changeConfig({ endYear: +event.target.value })}>
          <option value={0}>Select a season</option>{versions.map(s => <option value={s.end} key={s.end}>{s.end - 1}–{String(s.end).slice(-2)} · {s.team}</option>)}
        </select></label>
      </div>
      {preview && <div className="milestone-preview">
        <strong>{preview.player.displayName} · {preview.overall} OVR</strong>
        <span>{primaryPosition(preview.ratings)} · {preview.version.team} · Age {preview.ratings.age}</span>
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
      <h2>Hunt settings</h2>
      <p className="hint-text">Hot shooters get more touches, and stars can play longer in close games. Base ratings stay the same.</p>
      <div className="milestone-settings">
        <label>Hunt type <select value={config.mode} onChange={event => changeConfig({ mode: event.target.value as HuntConfig['mode'] })}>
          <option value="independent">Independent Hunt</option><option value="combined">Combined Hunt</option>
        </select></label>
        <label>Stop rule <select value={config.sample} onChange={event => changeConfig({ sample: event.target.value as HuntConfig['sample'] })}>
          <option value="first">Stop when milestones are met</option><option value="fixed">Complete a fixed sample</option>
        </select></label>
        <label>Attempts <select disabled={config.continuous} value={config.attempts} onChange={event => changeConfig({ attempts: +event.target.value })}>
          {[100, 1000, 10_000, 100_000].map(n => <option key={n} value={n}>{n.toLocaleString()}</option>)}</select></label>
        <label>Maximum runtime <select value={config.minutes} onChange={event => changeConfig({ minutes: +event.target.value })}>
          {[1, 5, 15, 30, 60].map(n => <option key={n} value={n}>{n} min</option>)}</select></label>
        <label>Resource use <select value={config.resources} onChange={event => changeConfig({ resources: +event.target.value })}>
          <option value={1}>Low</option><option value={2}>Balanced</option><option value={4}>High</option></select></label>
        <label>Games per team <select value={config.seasonGames} onChange={event => changeConfig({ seasonGames: +event.target.value })}>
          <option value={0}>Historical schedule length</option>{[10, 20, 40, 82].map(n => <option key={n} value={n}>{n} games</option>)}</select></label>
        <label>Pace <select value={config.pace} onChange={event => changeConfig({ pace: event.target.value as HuntConfig['pace'] })}>
          <option value="realistic">Realistic</option><option value="balanced">Balanced</option><option value="arcade">Arcade</option></select></label>
        <label>Trade difficulty <select value={config.difficulty} onChange={event => changeConfig({ difficulty: event.target.value as HuntConfig['difficulty'] })}>
          <option value="easy">Easy</option><option value="normal">Normal</option><option value="hard">Hard</option></select></label>
        <label>Seed <input type="number" step="1" value={Number.isFinite(config.seed) ? config.seed : ''} onChange={event => changeConfig({ seed: event.target.valueAsNumber })} /></label>
        <label className="milestone-checkbox"><input type="checkbox" checked={config.injuries} onChange={event => changeConfig({ injuries: event.target.checked })} /> Injuries</label>
        <label className="milestone-checkbox"><input type="checkbox" checked={config.continuous} onChange={event => changeConfig({ continuous: event.target.checked })} /> Continuous attempts</label>
      </div>
      <p className="hint-text">{config.mode === 'combined' ? 'All milestones must happen in the same simulated timeline.' : 'Milestones can be met in different attempts. Compatible milestones share simulations.'}
        {config.continuous ? ' Continuous runs still stop at 100,000 attempts or the runtime limit.' : ''} Single-game attempts pick a matchup from the selected team’s schedule.</p>
      <p className="hint-text">Career totals and awards count new simulated seasons. Hall of Fame and all-time rankings include the selected version’s earlier real career.</p>
    </section>
    <div className="milestone-heading"><h2>Milestones</h2>
      <button type="button" className="arena-secondary" disabled={config.milestones.length >= 10} onClick={() => changeConfig({
        milestones: [...config.milestones, newMilestone(Math.max(...config.milestones.map(m => m.id)) + 1)],
      })}>Add milestone</button></div>
    {config.milestones.map((item, index) => <MilestoneBuilder key={item.id} item={item} index={index} count={config.milestones.length} seasonGames={config.seasonGames}
      change={next => changeConfig({ milestones: config.milestones.map(m => m.id === next.id ? next : m) })}
      remove={() => changeConfig({ milestones: config.milestones.filter(m => m.id !== item.id) })} />)}
    <div><button className="arena-gold" type="button" disabled={!preview || !Number.isSafeInteger(config.seed) || impossible || checks.some(c => c.error)}
      onClick={onStart}>Start hunt</button>
      {impossible && <p role="status">Change the impossible conditions before starting this hunt.</p>}</div>
  </div>;
}
