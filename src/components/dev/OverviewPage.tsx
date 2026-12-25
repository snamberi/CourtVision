import { useState } from 'react';
import { activityInsights, playtimeMix } from '../../analytics/devDashboardMetrics';
import { movingAverage, notices, projectAccounts, type DevPage } from '../../analytics/devInsights';
import { useDevData, type DevDashboardData, type DevEngagement } from '../../cloud/devData';
import { AREA_LABEL, type PlayArea } from '../../retention/playTime';
import { LivePlayers } from '../DevLivePlayers';
import { BarCard, Spark, TimeCard } from './charts';
import { useInsights, useOpenPage } from './shared';
import { Block, count, duration, fullDay, Icon, Range, share, shortDay, Stat, type IconName } from './ui';

const QUICK: { label: string; page: DevPage; icon: IconName }[] = [
  { label: 'Send a gift', page: 'gifts', icon: 'gift' }, { label: 'Start an event', page: 'events', icon: 'event' },
  { label: 'Boost or announce', page: 'boosts', icon: 'boost' }, { label: 'Release checks', page: 'release', icon: 'release' },
];
export const areaName = (mode: string) => Object.hasOwn(AREA_LABEL, mode) ? AREA_LABEL[mode as PlayArea] : mode.replace(/[-_]/g, ' ');

/** The accounts so far, and a dotted line for where they are heading. */
export function AccountsCard({ d, range, wide }: { d: DevDashboardData; range: number; wide?: boolean }) {
  const days = d.series.slice(-range);
  const plan = projectAccounts(d.series, Math.max(7, Math.round(range / 3)));
  const ahead = plan && plan.pace > 0 ? plan.line : [];
  const all = [...days.map(x => x.day), ...ahead.map(x => x.day)];
  const heading = !plan || plan.pace <= 0 ? 'No new accounts in the last four weeks.'
    : `${count(plan.pace)} a day over the last four weeks${plan.date ? `. At that pace, ${count(plan.goal)} accounts around ${shortDay(plan.date)}` : ''}.`;
  return <TimeCard title="Accounts in all" value={count(d.registered)} note={heading} wide={wide} labels={all.map(shortDay)} full={all.map(fullDay)} series={[
    { label: 'Accounts', hue: 'blue', kind: 'area', values: [...days.map(x => x.total), ...ahead.map(() => null)] },
    ...(ahead.length ? [{ label: 'At this pace', hue: 'blue' as const, kind: 'dashed' as const, values: [...days.map((x, i) => i === days.length - 1 ? x.total : null), ...ahead.map(x => Math.round(x.total))] }] : []),
  ]} />;
}
export function SignupsCard({ d, range }: { d: DevDashboardData; range: number }) {
  const days = d.series.slice(-range), average = movingAverage(d.series.map(x => x.new)).slice(-range);
  return <TimeCard title="New accounts" value={`+${count(days.reduce((n, x) => n + x.new, 0))}`} note={`In ${range} days`} labels={days.map(x => shortDay(x.day))} full={days.map(x => fullDay(x.day))}
    series={[{ label: 'New accounts', hue: 'blue', values: days.map(x => x.new) }, { label: '7-day average', hue: 'muted', kind: 'line', values: average }]} />;
}
export function VisitorsCard({ d, engagement, range, wide }: { d: DevDashboardData; engagement: DevEngagement | null; range: number; wide?: boolean }) {
  const days = d.series.slice(-range), average = movingAverage(d.series.map(x => x.active)).slice(-range);
  const back = new Map(engagement?.series.map(e => [e.day, e.returning]) ?? []);
  const returning = days.map(x => x.active == null ? null : back.get(x.day) ?? null);
  const split = !!engagement;
  return <TimeCard title="Players each day" wide={wide} note="Signed-in players. The last column is today so far." labels={days.map(x => shortDay(x.day))} full={days.map(x => fullDay(x.day))} series={[
    ...(split ? [{ label: 'Coming back', hue: 'aqua' as const, values: returning }, { label: 'Joined that day', hue: 'blue' as const, values: days.map((x, i) => x.active == null || returning[i] == null ? null : Math.max(0, x.active - returning[i]!)) }]
      : [{ label: 'Players', hue: 'aqua' as const, values: days.map(x => x.active) }]),
    { label: '7-day average', hue: 'muted', kind: 'line', values: average },
  ]} />;
}
export function PlaytimeCard({ engagement, range, wide }: { engagement: DevEngagement; range: number; wide?: boolean }) {
  const days = engagement.series.slice(-range), hours = (s: number | null) => s == null ? null : s / 3600;
  const total = days.some(x => x.seconds != null) ? days.reduce((n, x) => n + (x.seconds ?? 0), 0) : null;
  return <TimeCard title="Playtime each day" value={duration(total)} note={`In ${range} days, with the game on screen`} wide={wide} whole={false} format={v => v == null ? '—' : `${count(v)} h`} labels={days.map(x => shortDay(x.day))} full={days.map(x => fullDay(x.day))}
    series={[{ label: 'Playtime', hue: 'violet', values: days.map(x => hours(x.seconds)) }, { label: '7-day average', hue: 'muted', kind: 'line', values: movingAverage(engagement.series.map(x => hours(x.seconds))).slice(-range) }]} />;
}

export function OverviewPage() {
  const { data: d } = useDevData<DevDashboardData>('dashboard');
  const { data: engagement } = useDevData<DevEngagement>('engagement', 5 * 60_000);
  const { data: desk } = useDevData<{ cases: number; reports: number; appeals: number; nominations: number }>('desk');
  const { insights, missing } = useInsights();
  const open = useOpenPage();
  const [range, setRange] = useState(30);
  if (!d) return null;
  const facts = activityInsights(d.series, range, d.trackingStarted, d.active7, d.returningToday, d.activeToday);
  const week = activityInsights(d.series, 8, d.trackingStarted, d.active7, d.returningToday, d.activeToday);
  const news = notices({ series: d.series, trackingStarted: d.trackingStarted, signupChange: facts.signupChange, recentSignups: facts.recentSignups, previousSignups: facts.previousSignups, desk, insights, insightsMissing: missing });
  const two = d.series.slice(-14), today = engagement?.series.at(-1);
  const played = engagement?.series.slice(-14).map(x => x.seconds) ?? [];
  const mix = playtimeMix(d.modes);
  return <>
    <div className="cvd-grid cvd-headline">
      <Stat label="Players today" value={count(d.activeToday)} detail={week.averageDailyVisitors == null ? 'So far' : `Usually ${count(Math.round(week.averageDailyVisitors))} by midnight`} accent="aqua" spark={<Spark values={two.map(x => x.active)} hue="aqua" />} onOpen={() => open('audience')} />
      <Stat label="New accounts today" value={count(d.newToday)} detail={`${count(d.registered)} in all`} accent="blue" spark={<Spark values={two.map(x => x.new)} hue="blue" />} onOpen={() => open('audience')} />
      <Stat label="Playtime today" value={duration(today?.seconds)} detail={today?.seconds != null && today.measuredVisitors ? `${duration(today.seconds / today.measuredVisitors)} a player` : 'Not recorded yet'} accent="violet" spark={<Spark values={played} hue="violet" />} onOpen={() => open('playtime')} />
      <Stat label="Players this week" value={facts.fullWeek ? count(d.active7) : '—'} detail={facts.fullWeek ? facts.fullMonth ? `${count(d.active30)} in 30 days` : 'Different people, last 7 days' : 'Collecting a full week'} accent="orange" onOpen={() => open('retention')} />
    </div>

    {news.length > 0 && <section className="cvd-panel cvd-news" aria-label="Worth a look"><h2>Worth a look</h2><ul>{news.map(n => <li key={n.id} data-tone={n.tone}>
      <Icon name={n.tone} /><span>{n.text}</span>{n.page && <button type="button" onClick={() => open(n.page!)}>{n.action}</button>}</li>)}</ul></section>}

    <nav className="cvd-quick" aria-label="Quick actions">{QUICK.map(q => <button type="button" key={q.page} onClick={() => open(q.page)}><Icon name={q.icon} />{q.label}</button>)}</nav>

    <Block title="Growth" action={<Range value={range} onChange={setRange} />}>
      <div className="cvd-charts">
        <VisitorsCard d={d} engagement={engagement} range={range} wide />
        <AccountsCard d={d} range={range} />
        <SignupsCard d={d} range={range} />
        {engagement && <PlaytimeCard engagement={engagement} range={range} />}
        <BarCard title="Where the time goes" note={`${count(d.hours)} h played since the start`} hue="violet" rows={mix.slice(0, 7).map(m => ({ label: areaName(m.mode), value: m.hours, text: share(m.share), note: `${count(m.hours)} h` }))} first="Area" second="Share" />
      </div>
    </Block>
    <LivePlayers compact onViewAll={() => open('live')} />
    <section className="cvd-panel"><h2>Newest accounts</h2><ul className="cvd-people">{d.recent.slice(0, 10).map((r, i) => <li key={i}><b>{r.username}</b><small>{shortDay(r.joined)}</small></li>)}</ul></section>
    <p className="cvd-note">Counts leave out guests, owner and banned accounts, and players who opted out of statistics. Days run on Tbilisi time{d.trackingStarted ? `, and visits have been counted since ${shortDay(d.trackingStarted)}` : ''}.</p>
  </>;
}
