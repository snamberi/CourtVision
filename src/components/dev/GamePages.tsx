import { useState } from 'react';
import { calculatedBreakdown } from '../../analytics/devDashboardMetrics';
import { addDays, giftsByDay, histogram, dayInTbilisi, type DevInsights } from '../../analytics/devInsights';
import { useDevData, type DevDashboardData, type DevDetails } from '../../cloud/devData';
import type { Giveaways, ModeMilestone, OperationReport } from '../../cloud/devExpansion';
import { weekStart } from '../../retention/week';
import { BalancePresets } from '../DevExpansion';
import { BarCard, ink, Scatter, Split, TimeCard, type Hue, type Series } from './charts';
import { AllNumbers, BOARDS, modeName, MODES, useInsights, WaitingForFile } from './shared';
import { Block, ChartCard, count, DataTable, fullDay, share, shortDay, Stat, Waiting } from './ui';

const seconds = (ms: number | null | undefined) => ms == null ? '—' : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;

function Rates({ tab, metrics }: { tab: string; metrics: { label: string; value: number | string | null; detail: string }[] }) {
  return <div className="cvd-grid">{calculatedBreakdown(tab, metrics).map(m => <Stat key={m.label} label={m.label} value={m.value == null ? '—' : count(m.value) + (m.suffix ?? '')} detail={m.detail} />)}</div>;
}

const STEPS = [['start', 'Started'], ['first_decision', 'First choice'], ['first_result', 'First result'], ['finish', 'Finished']] as const;
/** How far runs get in each mode. Each step is a deeper shade of the same colour. */
function Funnels({ rows }: { rows: ModeMilestone[] }) {
  const modes = new Map<string, Partial<Record<ModeMilestone['step'], number>>>();
  for (const r of rows) modes.set(r.mode, { ...modes.get(r.mode), [r.step]: r.hits });
  const list = [...modes].sort((a, b) => (b[1].start ?? 0) - (a[1].start ?? 0));
  const top = Math.max(1, ...rows.map(r => r.hits));
  return <ChartCard title="How far they get" note="Last 30 days. A finish can belong to a run started earlier, and a Franchise finish is a completed regular season." wide
    table={{ headers: ['Mode', ...STEPS.map(s => s[1])], rows: list.map(([mode, c]) => [modeName(mode), ...STEPS.map(([k]) => c[k] == null ? '—' : count(c[k]))]) }}>
    {list.length ? <><ul className="cvd-funnels">{list.map(([mode, c]) => <li key={mode}><b>{modeName(mode)}</b><div>{STEPS.map(([k, label], i) => <span key={k} title={`${label}: ${c[k] ?? 'not recorded'}`}>
      <i style={{ height: `${(c[k] ?? 0) / top * 100}%`, opacity: 0.45 + i * 0.18, background: ink('blue') }} /><em>{c[k] == null ? '—' : count(c[k])}</em></span>)}</div></li>)}</ul>
      <ul className="cvd-legend">{STEPS.map(([k, label], i) => <li key={k}><i style={{ background: ink('blue'), opacity: 0.45 + i * 0.18 }} />{label}</li>)}</ul></> : <p className="cvd-empty">Nothing recorded yet.</p>}
  </ChartCard>;
}

/** One series for each known name in its own colour, and everything else together as "Other". */
function stacked<T>(names: Record<string, { label: string; hue: Hue }>, keys: string[], pick: (key: string) => T[], read: (row: T) => number): Series[] {
  const out = keys.filter(k => names[k] && names[k].hue !== 'muted').sort((a, b) => Object.keys(names).indexOf(a) - Object.keys(names).indexOf(b)).map((k): Series => ({ label: names[k].label, hue: names[k].hue, values: pick(k).map(read) }));
  const rest = keys.filter(k => !names[k] || names[k].hue === 'muted').map(k => pick(k).map(read));
  if (rest.length) out.push({ label: 'Other', hue: 'muted', values: rest[0].map((_, i) => rest.reduce((n, r) => n + r[i], 0)) });
  return out;
}
export function BoardsCard({ insights, wide }: { insights: DevInsights; wide?: boolean }) {
  const weeks = [...new Set(insights.boards.map(b => b[0]))].sort(), keys = [...new Set(insights.boards.map(b => b[1]))];
  const day = (w: string) => { const d = weekStart(w); return d ? shortDay(d.toISOString().slice(0, 10)) : w; };
  return <TimeCard title="Weekly boards" note="Players with a score on each board, by week. An event’s goal has to be under these." wide={wide} first="Week of" labels={weeks.map(day)}
    series={stacked(BOARDS, keys, k => weeks.map(w => insights.boards.find(b => b[0] === w && b[1] === k)?.[2] ?? 0), n => n)} />;
}
const FEATURES: [key: string, label: string][] = [['careers', 'Finished a career'], ['weekly', 'Weekly boards'], ['ranked', 'Ranked'], ['codes', 'Challenge codes'], ['gifts', 'Sent a gift'], ['follows', 'Follows someone'], ['clans', 'In a clan'], ['leagues', 'Online leagues'], ['chat', 'CourtChat'], ['battles', 'Challenged a player'], ['polls', 'Voted in a poll'], ['push', 'Notifications on'], ['feedback', 'Wrote to you']];
export function FeaturesCard({ insights }: { insights: DevInsights }) {
  const all = insights.features.accounts || 1;
  return <BarCard title="What players have tried" note={`Share of all ${count(insights.features.accounts)} players who ever used it`} hue="green" max={1} format={share} first="Feature" second="Share"
    rows={FEATURES.map(([k, label]) => ({ label, value: (insights.features[k] ?? 0) / all, note: `${count(insights.features[k])} players` })).sort((a, b) => b.value - a.value)} />;
}

export function ModesPage() {
  const { data: modes, error } = useDevData<ModeMilestone[]>('modes');
  const { data: ops } = useDevData<OperationReport>('operations');
  const { data: details } = useDevData<DevDetails>('details');
  const { insights } = useInsights();
  const keys = insights ? Object.keys(insights.starts) : [];
  const days = insights ? Array.from({ length: 30 }, (_, i) => addDays(insights.startsTo, i - 29)) : [];
  return <>
    <div className="cvd-charts">
      {modes ? <Funnels rows={modes} /> : <Waiting title="How far they get" error={!!error} />}
      {insights && <TimeCard title="Runs started" note="Each day, by mode" wide labels={days.map(shortDay)} full={days.map(fullDay)} series={stacked(MODES, keys.length ? keys : ['perfect'], k => insights.starts[k] ?? days.map(() => 0), n => n)} />}
      <div className="cvd-stack">{insights && <BoardsCard insights={insights} />}
      {ops && <section className="cvd-panel cvd-card"><h3>Where they stop</h3><p className="cvd-note">Days a player opened a mode, last 30 days</p>
        {ops.funnels.length ? ops.funnels.map(f => <div key={f.mode} className="cvd-stops"><b>{modeName(f.mode)}</b><Split parts={[
          { label: 'Kept going', value: Math.max(0, f.player_days - f.stopped_before_decision - f.stopped_after_decision), hue: 'aqua' },
          { label: 'Left after a first choice', value: f.stopped_after_decision, hue: 'yellow' }, { label: 'Left before choosing anything', value: f.stopped_before_decision, hue: 'orange' }]} /></div>) : <p className="cvd-empty">Nothing recorded yet.</p>}
      </section>}</div>
      {insights && <FeaturesCard insights={insights} />}
    </div>
    <WaitingForFile what="Runs per day, weekly boards and features used" />
    {details ? <><Rates tab="Game modes" metrics={details.modes} /><AllNumbers metrics={details.modes} /></> : <Waiting title="All numbers" />}
    <BalancePresets />
  </>;
}

export function SimulationPage() {
  const { data: ops, error } = useDevData<OperationReport>('operations');
  const { data: details } = useDevData<DevDetails>('details');
  const { insights } = useInsights();
  const work = insights?.work ?? [], saves = ops?.saves ?? {};
  const slow = Math.max(1, ...(ops?.simulations.map(s => s.p95_ms) ?? []));
  const careers = details?.careers ?? [];
  const edges = [0, 5, 10, 15, 20, 25, 30, 35];
  return <>
    <div className="cvd-grid cvd-headline">
      <Stat label="Season sims" value={count(ops?.simulations.reduce((n, s) => n + s.runs, 0))} detail="Finished in the last 30 days" accent="blue" />
      <Stat label="Saves that failed" value={count(ops ? saves.failed ?? 0 : null)} detail="Last 30 days" accent={saves.failed ? 'orange' : 'aqua'} />
      <Stat label="Tried again" value={count(ops ? saves.retry ?? 0 : null)} detail="Save retries" accent="aqua" />
      <Stat label="Recovered" value={count(ops ? saves.recovered ?? 0 : null)} detail="Saved on a later try" accent="aqua" />
    </div>
    <div className="cvd-charts">
      {ops ? <ChartCard title="How long a season takes" note="Dot: a normal run. Bar: up to the slowest 5%." wide table={{ headers: ['Mode', 'Teams', 'Runs', 'Normal', 'Slowest 5%'], rows: ops.simulations.map(s => [modeName(s.section), s.league_size, s.runs, seconds(s.median_ms), seconds(s.p95_ms)]) }}>
        {ops.simulations.length ? <ul className="cvd-spans">{ops.simulations.map(s => <li key={s.section + s.league_size}><span>{modeName(s.section)}<small>{s.league_size} teams · {count(s.runs)} runs</small></span><b>{seconds(s.median_ms)}<small>to {seconds(s.p95_ms)}</small></b>
          <div aria-hidden="true"><i style={{ left: `${s.median_ms / slow * 100}%`, width: `${Math.max(0, s.p95_ms - s.median_ms) / slow * 100}%` }} /><em style={{ left: `${s.median_ms / slow * 100}%` }} /></div></li>)}</ul> : <p className="cvd-empty">No finished sims recorded yet.</p>}
      </ChartCard> : <Waiting title="How long a season takes" error={!!error} />}
      {insights && <TimeCard title="Sims each day" labels={work.map(w => shortDay(w[0]))} full={work.map(w => fullDay(w[0]))} series={[{ label: 'Finished', hue: 'blue', values: work.map(w => w[1]) }, { label: 'Failed', hue: 'red', values: work.map(w => w[2]) }]} />}
      {insights && <TimeCard title="Normal sim time" note="Goes up if an update makes the game slower" whole={false} format={v => v == null ? '—' : `${count(v)} s`} labels={work.map(w => shortDay(w[0]))} full={work.map(w => fullDay(w[0]))} series={[{ label: 'Normal run', hue: 'blue', kind: 'area', values: work.map(w => w[5] == null ? null : w[5] / 1000) }]} />}
      {insights && <TimeCard title="Save trouble" note="Failed saves, and the ones that made it later" labels={work.map(w => shortDay(w[0]))} full={work.map(w => fullDay(w[0]))} series={[{ label: 'Lost', hue: 'red', values: work.map(w => Math.max(0, w[3] - w[4])) }, { label: 'Recovered', hue: 'aqua', values: work.map(w => w[4]) }]} />}
      {careers.length > 0 && <TimeCard title="Scoring in great careers" note={`Points a game in the top ${careers.length} careers. A lump far right means scoring is too easy.`} first="Points a game" labels={edges.map((e, i) => i === edges.length - 1 ? `${e}+` : `${e}–${edges[i + 1]}`)} series={[{ label: 'Careers', hue: 'orange', values: histogram(careers.map(c => Number(c.ppg)), edges) }]} />}
      {careers.length > 0 && <ChartCard title="Legacy and length" note="Each dot is one of those careers" table={{ headers: ['Player', 'Seasons', 'Legacy'], rows: careers.map(c => [c.name, count(c.seasons), count(c.legacy)]) }}><Scatter name="Legacy score by seasons played" xLabel="Seasons" yLabel="legacy" hue="orange" points={careers.map(c => ({ x: Number(c.seasons), y: Number(c.legacy), label: c.name }))} /></ChartCard>}
    </div>
    <WaitingForFile what="Sims, sim time and save trouble day by day" />
    {details ? <><Rates tab="Simulation" metrics={details.simulation} /><AllNumbers metrics={details.simulation} note="Career averages count every stored career the same, and PvP averages use recorded score pairs. Franchise games stay on the player’s device, so league-wide shooting and pace aren’t known." /></> : <Waiting title="All numbers" />}
  </>;
}

const metric = (rows: DevDetails['social'], label: string) => { const v = rows.find(m => m.label === label)?.value; return v == null ? null : Number(v); };
export function EconomyPage() {
  const { data: details, error } = useDevData<DevDetails>('details');
  const { data: giveaways } = useDevData<Giveaways>('giveaways');
  const { insights } = useInsights();
  if (!details) return <Waiting title="Gifts and social" error={!!error} />;
  const s = details.social, sent = metric(s, 'Gifts sent'), claimed = metric(s, 'Gifts claimed');
  const daily = giftsByDay(details.giftHistory, dayInTbilisi(Date.now()));
  return <>
    <div className="cvd-grid cvd-headline">
      <Stat label="Gifts sent" value={count(sent)} detail="To players, all time" accent="orange" />
      <Stat label="Opened" value={share(sent && claimed != null ? claimed / sent : null)} detail={`${count(claimed)} of ${count(sent)}`} accent="aqua" />
      <Stat label="Coins given away" value={count(metric(s, 'Coins gifted'))} detail={`${count(metric(s, 'Gems gifted'))} gems with them`} accent="orange" />
      <Stat label="Follows" value={count(metric(s, 'Follows'))} detail={`${count(metric(s, 'Clan members'))} players in ${count(metric(s, 'Clans'))} clans`} accent="blue" />
    </div>
    <div className="cvd-charts">
      <TimeCard title="Gifts each day" note={details.giftHistory.length >= 100 ? 'From the newest 100 gifts' : 'Last 30 days'} wide labels={daily.days.map(shortDay)} full={daily.days.map(fullDay)} series={[{ label: 'Opened', hue: 'aqua', values: daily.claimed }, { label: 'Waiting', hue: 'orange', values: daily.waiting }]} />
      {giveaways && <BarCard title="Giveaways opened" note={`${count(giveaways.eligible)} accounts would get one sent now`} max={1} hue="aqua" format={share} first="Giveaway" second="Opened" rows={giveaways.campaigns.map(c => ({ label: c.title, value: c.sent ? c.claimed / c.sent : 0, note: `${c.claimed} of ${c.sent} · ${shortDay(c.created_at.slice(0, 10))}` }))} />}
      {insights && <FeaturesCard insights={insights} />}
    </div>
    <WaitingForFile what="Features players have tried" />
    <Rates tab="Social & economy" metrics={s} />
    <AllNumbers metrics={s} />
  </>;
}

export function RecordsPage() {
  const { data: d } = useDevData<DevDashboardData>('dashboard');
  const { data: details, error } = useDevData<DevDetails>('details');
  const [find, setFind] = useState('');
  if (!d) return null;
  const has = (...names: (string | null)[]) => names.some(n => n?.toLowerCase().includes(find.trim().toLowerCase()));
  const holders: { label: string; name?: string; gm?: string; value: unknown }[] = [
    { label: 'Court Score', name: d.scoreRecord?.name, value: d.scoreRecord?.value }, { label: 'Hours played', name: d.hoursRecord?.name, value: d.hoursRecord?.value },
    { label: 'Hunt wins', name: d.huntRecord?.name, value: d.huntRecord?.value }, { label: '82–0 titles', name: d.perfectRecord?.name, value: d.perfectRecord?.value },
  ];
  return <>
    <Block title="Community"><ul className="cvd-records">{holders.map(r => <li key={r.label}><small>{r.label}</small><strong>{count(r.value as number)}</strong><span>{r.name ?? '—'}</span></li>)}
      <li><small>Most new accounts in a day</small><strong>{count(d.peakRegistrations?.count)}</strong><span>{shortDay(d.peakRegistrations?.day)}</span></li>
      <li><small>Most players in a day</small><strong>{count(d.peakVisits?.count)}</strong><span>{shortDay(d.peakVisits?.day)}</span></li></ul></Block>
    {details ? <Block title="Careers"><ul className="cvd-records">{details.careerRecords.filter(r => r !== null).map(r => <li key={r.label}><small>{r.label}</small><strong>{count(r.value)}</strong><span>{r.name}<em>{r.gm}</em></span></li>)}</ul></Block> : <Waiting title="Careers" error={!!error} />}
    <input className="cvd-search" type="search" aria-label="Find a player in the lists" placeholder="Find a player in the lists" value={find} onChange={e => setFind(e.target.value)} />
    <section className="cvd-panel"><h2>Top 100 by Court Score</h2><DataTable label="Top 100 by Court Score" headers={['Rank', 'GM', 'Level', 'Score']} rows={d.leaderboard.filter(r => has(r.username)).map(r => [r.rank, r.username, count(r.level), Number(r.xp).toLocaleString('en-US')])} /></section>
    {details && <section className="cvd-panel"><h2>Top 100 careers by legacy</h2><DataTable label="Top 100 careers by legacy" headers={['Player', 'GM', 'Legacy', 'Seasons', 'Titles', 'MVP', 'All-Star', 'PPG', 'RPG', 'APG', 'Points']}
      rows={details.careers.filter(r => has(r.name, r.gm)).map(r => [r.name, r.gm, count(r.legacy), count(r.seasons), count(r.titles), count(r.mvps), count(r.all_stars), count(r.ppg), count(r.rpg), count(r.apg), Number(r.points).toLocaleString('en-US')])} /></section>}
    <details className="cvd-panel cvd-fold"><summary>Account totals</summary><div className="cvd-grid">
      <Stat label="Ranked profiles" value={count(d.rankedPlayers)} /><Stat label="Titles won" value={count(d.titles)} /><Stat label="Seasons played" value={count(d.seasons)} /><Stat label="Created players" value={count(d.createdPlayers)} />
      <Stat label="Signed in today" value={count(d.signedInToday)} /><Stat label="Synced today" value={count(d.syncedToday)} /><Stat label="New in 7 days" value={count(d.new7)} /><Stat label="New in 30 days" value={count(d.new30)} />
    </div></details>
  </>;
}
