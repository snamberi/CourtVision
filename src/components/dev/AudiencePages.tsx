import { useState } from 'react';
import { activityInsights, playtimeMix } from '../../analytics/devDashboardMetrics';
import { busiestHour, LEVEL_BANDS, PLAYED_BANDS, weekdayPattern, WEEKDAYS } from '../../analytics/devInsights';
import { useDevData, type DevDashboardData, type DevDetails, type DevEngagement, type EngagementDay } from '../../cloud/devData';
import type { OperationReport } from '../../cloud/devExpansion';
import { BarCard, Split, TimeCard, WeekHeat, type Part } from './charts';
import { AccountsCard, areaName, PlaytimeCard, SignupsCard, VisitorsCard } from './OverviewPage';
import { AllNumbers, modeName, useInsights, WaitingForFile } from './shared';
import { Block, ChartCard, count, DataTable, duration, fullDay, Range, share, shortDay, Stat, Waiting } from './ui';

const signed = (n: number) => `${n > 0 ? '+' : ''}${count(n)}`;

export function AudiencePage() {
  const { data: d } = useDevData<DevDashboardData>('dashboard');
  const { data: engagement } = useDevData<DevEngagement>('engagement');
  const { data: details } = useDevData<DevDetails>('details');
  const { insights } = useInsights();
  const [range, setRange] = useState(30);
  if (!d) return null;
  const facts = activityInsights(d.series, range, d.trackingStarted, d.active7, d.returningToday, d.activeToday);
  const pattern = weekdayPattern(d.series, d.trackingStarted);
  const top = insights && busiestHour(insights.hours);
  return <>
    <div className="cvd-grid cvd-headline">
      <Stat label="Accounts" value={count(d.registered)} detail={`+${count(d.series.slice(-30).reduce((n, x) => n + x.new, 0))} in 30 days`} accent="blue" />
      <Stat label="Week on week" value={facts.signupChange != null ? `${facts.signupChange > 0 ? '+' : ''}${Math.round(facts.signupChange * 100)}%` : facts.signupDelta != null ? signed(facts.signupDelta) : '—'} detail={facts.recentSignups == null ? 'Needs 14 full days' : `${facts.recentSignups} new, ${facts.previousSignups} the week before`} accent="blue" />
      <Stat label="Players a day" value={count(facts.averageDailyVisitors)} detail={`Average of ${facts.trackedDays} full days`} accent="aqua" />
      <Stat label="Coming back today" value={share(facts.returningShare)} detail={`${count(d.returningToday)} of ${count(d.activeToday)} joined earlier`} accent="aqua" />
    </div>
    <Block title="Growth" action={<Range value={range} onChange={setRange} />}>
      <div className="cvd-charts"><VisitorsCard d={d} engagement={engagement} range={range} wide /><AccountsCard d={d} range={range} /><SignupsCard d={d} range={range} /></div>
    </Block>
    <Block title="When they play">
      <div className="cvd-charts">
        <TimeCard title="Best days" value={pattern.best ? `${pattern.best} is busiest` : undefined} note="Average players on each weekday, from full days" labels={WEEKDAYS} first="Weekday" whole={false} series={[{ label: 'Players', hue: 'aqua', values: pattern.averages }]} />
        {insights && <ChartCard title="Busy hours" value={top ? `Peak ${top.label}` : undefined} note="Players doing something in each hour, last 60 days, Tbilisi time"
          table={{ headers: ['Hour', ...WEEKDAYS], rows: Array.from({ length: 24 }, (_, h) => [`${String(h).padStart(2, '0')}:00`, ...WEEKDAYS.map((_, i) => insights.hours[i * 24 + h])]) }}>
          <WeekHeat hours={insights.hours} days={WEEKDAYS} unit={['player', 'players']} /></ChartCard>}
      </div>
    </Block>
    {insights && <Block title="Who they are">
      <div className="cvd-charts">
        <StatusCard status={insights.status} />
        <TimeCard title="GM levels" note="How far players have got" first="Level" labels={LEVEL_BANDS} series={[{ label: 'Players', hue: 'blue', values: insights.levels }]} />
      </div>
    </Block>}
    <WaitingForFile what="Busy hours, levels and quiet players" />
    {details ? <AllNumbers metrics={details.community} /> : <Waiting title="All numbers" />}
  </>;
}

export function StatusCard({ status }: { status: { fresh: number; active: number; cooling: number; quiet: number } }) {
  const parts: Part[] = [
    { label: 'New', value: status.fresh, hue: 'blue', note: 'Joined this week' }, { label: 'Playing', value: status.active, hue: 'aqua', note: 'Seen in the last 7 days' },
    { label: 'Slipping away', value: status.cooling, hue: 'orange', note: 'Last seen 7 to 30 days ago' }, { label: 'Gone quiet', value: status.quiet, hue: 'muted', note: 'Not seen for 30 days' },
  ];
  return <ChartCard title="Where players are now" note="By their last visit, sign-in or sync" table={{ headers: ['Group', 'Players'], rows: parts.map(p => [p.label, count(p.value)]) }}><Split parts={parts} /></ChartCard>;
}

export function PlaytimePage() {
  const { data: engagement, error } = useDevData<DevEngagement>('engagement', 5 * 60_000);
  const { data: d } = useDevData<DevDashboardData>('dashboard');
  const { insights } = useInsights();
  const [range, setRange] = useState(30);
  if (!engagement || !d) return <Waiting title="Playtime" error={!!error} />;
  const all = engagement.series, today = all.at(-1), days = all.slice(-range);
  const sum = (rows: EngagementDay[], field: 'seconds' | 'visitors' | 'measuredVisitors') => rows.reduce((n, x) => n + (x[field] ?? 0), 0);
  const full = all.slice(0, -1).slice(-range).filter(x => engagement.playStarted != null && x.day > engagement.playStarted && x.seconds != null);
  const total = days.some(x => x.seconds != null) ? sum(days, 'seconds') : null, measured = sum(days, 'measuredVisitors'), visitors = sum(days, 'visitors');
  const peak = days.reduce<EngagementDay | null>((best, x) => x.seconds != null && x.seconds > (best?.seconds ?? 0) ? x : best, null);
  const mix = playtimeMix(d.modes), long = insights?.history.filter(h => h[4] != null || h[5] != null) ?? [];
  const tracked = (n: number) => all.length >= n && engagement.visitStarted != null && all.at(-n)!.day > engagement.visitStarted;
  const habits = [
    ...(tracked(7) && d.active7 ? [{ label: 'Of this week’s players, here today', value: d.activeToday / d.active7, note: `${d.activeToday} of ${d.active7}` }] : []),
    ...(tracked(30) && d.active30 ? [{ label: 'Of this month’s players, here this week', value: d.active7 / d.active30, note: `${d.active7} of ${d.active30}` }] : []),
  ];
  return <>
    <div className="cvd-grid cvd-headline">
      <Stat label="Playtime today" value={duration(today?.seconds)} detail="So far" accent="violet" />
      <Stat label="Average player today" value={duration(today?.seconds != null && today.measuredVisitors ? today.seconds / today.measuredVisitors : null)} detail={`${count(today?.measuredVisitors)} measured`} accent="violet" />
      <Stat label="Longest today" value={duration(today?.longestSeconds)} detail="One player’s whole day" accent="orange" />
      <Stat label="All time" value={d.hours == null ? '—' : `${count(d.hours)} h`} detail="Synced from every account" accent="blue" />
    </div>
    <Block title="Trend" action={<Range value={range} onChange={setRange} />}>
      <div className="cvd-charts">
        <PlaytimeCard engagement={engagement} range={range} wide />
        <TimeCard title="Time per player" value={duration(total == null || !measured ? null : total / measured)} note="Average for each player who came that day" whole={false} format={v => v == null ? '—' : v >= 60 ? `${count(v / 60)} h` : `${count(v)} m`} labels={days.map(x => shortDay(x.day))} full={days.map(x => fullDay(x.day))}
          series={[{ label: 'Average time', hue: 'violet', values: days.map(x => x.seconds == null || !x.measuredVisitors ? null : x.seconds / x.measuredVisitors / 60) }]} />
        {habits.length > 0 && <BarCard title="How often they come" note="A higher share means a stronger habit" hue="aqua" max={1} format={share} rows={habits} first="Group" second="Share" />}
        {long.length > 1 && <TimeCard title="Players over a week and a month" note="Different people, saved every night" labels={long.map(h => shortDay(h[0]))} full={long.map(h => fullDay(h[0]))}
          series={[{ label: 'In 7 days', hue: 'aqua', kind: 'line', values: long.map(h => h[4]) }, { label: 'In 30 days', hue: 'blue', kind: 'line', values: long.map(h => h[5]) }]} />}
      </div>
    </Block>
    <Block title="What they play">
      <div className="cvd-charts">
        <BarCard title="Playtime by area" note="Every synced hour so far" hue="violet" rows={mix.map(m => ({ label: areaName(m.mode), value: m.hours, text: `${count(m.hours)} h`, note: share(m.share) }))} first="Area" second="Hours" />
        {insights && <TimeCard title="Time each player has put in" note="All-time, by account" first="Time" labels={PLAYED_BANDS} series={[{ label: 'Players', hue: 'violet', values: insights.played }]} />}
      </div>
    </Block>
    <WaitingForFile what="Long-term trends and time per account" />
    <details className="cvd-panel cvd-fold"><summary>Day by day <small>{range} days</small></summary>
      <div className="cvd-grid">
        <Stat label="A normal day" value={duration(full.length ? sum(full, 'seconds') / full.length : null)} detail={`${full.length} full days measured`} />
        <Stat label="Best day" value={duration(peak?.seconds)} detail={peak ? shortDay(peak.day) : 'Not tracked'} />
        <Stat label="Players measured" value={share(visitors && total != null ? measured / visitors : null)} detail={`${count(measured)} of ${count(visitors)} daily visits`} />
      </div>
      <DataTable label="Day by day" headers={['Day', 'Players', 'New', 'Coming back', 'Measured', 'Playtime', 'Each']} rows={[...days].reverse().map(x => [
        <>{shortDay(x.day)}{x.day === today?.day ? ' (today)' : ''}</>, count(x.visitors), count(x.visitors == null || x.returning == null ? null : x.visitors - x.returning), count(x.returning), count(x.measuredVisitors), duration(x.seconds), duration(x.seconds == null || !x.measuredVisitors ? null : x.seconds / x.measuredVisitors),
      ])} />
    </details>
    <p className="cvd-note">Playtime is counted while the game is on screen, menus included, so it is an estimate. {engagement.playStarted ? `It has been measured since ${shortDay(engagement.playStarted)}; earlier days are unknown, not zero.` : 'Nothing has been measured yet.'} Averages leave out today and the first day.</p>
  </>;
}

const least = 5;
export function RetentionPage() {
  const { insights, loading } = useInsights();
  const { data: ops, error } = useDevData<OperationReport>('operations');
  const rate = (n: number) => { const c = insights?.curve[n - 1]; return c && c[0] >= least ? c[1] / c[0] : null; };
  const base = (n: number) => { const c = insights?.curve[n - 1]; return !c || !c[0] ? 'No one that old yet' : c[0] < least ? `Only ${c[0]} so far` : `${c[1]} of ${c[0]} new players`; };
  const weeks = insights?.cohorts ?? [], most = Math.max(0, ...weeks.map(w => w.back.length));
  return <>
    {insights ? <>
      <div className="cvd-grid cvd-headline">
        <Stat label="Back the next day" value={share(rate(1))} detail={base(1)} accent="aqua" />
        <Stat label="Back on day 7" value={share(rate(7))} detail={base(7)} accent="aqua" />
        <Stat label="Back on day 30" value={share(rate(30))} detail={base(30)} accent="aqua" />
        <Stat label="Slipping away" value={count(insights.status.cooling)} detail="Last seen 7 to 30 days ago" accent="orange" />
      </div>
      <div className="cvd-charts">
        <TimeCard title="Who comes back" note="Share of new players who played on each day after joining" wide first="Day" format={share} whole={false} labels={insights.curve.map((_, i) => String(i + 1))} full={insights.curve.map((c, i) => `Day ${i + 1} · ${c[1]} of ${c[0]}`)}
          series={[{ label: 'Played that day', hue: 'aqua', kind: 'area', values: insights.curve.map(([n, back]) => n >= least ? back / n : null) }]} />
        <section className="cvd-panel cvd-card" data-wide><h3>Week by week</h3><p className="cvd-note">Each row is the people who joined that week, and how many played in the weeks after.</p>
          <div className="cvd-tablewrap"><table className="cvd-cohorts"><thead><tr><th>Joined</th><th>People</th>{Array.from({ length: most }, (_, k) => <th key={k}>{k ? `+${k}` : 'Same'}</th>)}</tr></thead>
            <tbody>{[...weeks].reverse().map(w => <tr key={w.week}><th scope="row">{shortDay(w.week)}</th><td>{w.size}</td>{Array.from({ length: most }, (_, k) => {
              const part = w.back[k] == null ? null : w.back[k] / w.size;
              return <td key={k}>{part == null ? '' : <span title={`${w.back[k]} of ${w.size}`} style={{ background: `color-mix(in srgb, var(--cvd-s-aqua) ${Math.round(10 + 55 * part)}%, transparent)` }}>{share(part)}</span>}</td>;
            })}</tr>)}</tbody></table></div>
          {!weeks.length && <p className="cvd-empty">Nobody has joined since visits started being counted.</p>}
        </section>
        <StatusCard status={insights.status} />
      </div></> : loading ? <Waiting title="Who comes back" /> : <WaitingForFile what="Return rates for every day, and weekly groups" />}
    {ops ? <Block title="By their first mode"><div className="cvd-charts">
      {([['Back the next day', 'returned_1', 'eligible_1'], ['Back a week later', 'returned_7', 'eligible_7']] as const).map(([title, got, of]) =>
        <BarCard key={title} title={title} note="New players in the last 30 days, by the first mode they started" max={1} format={share} hue="aqua" first="First mode" second="Came back"
          rows={ops.cohorts.map(c => ({ label: modeName(c.mode), value: c[of] ? c[got] / c[of] : null, text: c[of] ? share(c[got] / c[of]) : '—', note: c[of] ? `${c[got]} of ${c[of]}` : `${c.players} too new to tell` }))} />)}
    </div></Block> : <Waiting title="By their first mode" error={!!error} />}
    <p className="cvd-note">Small groups swing a lot: one person in a group of ten is 10%. A share is only shown from {least} people up.</p>
  </>;
}
