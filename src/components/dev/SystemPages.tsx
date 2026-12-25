import { useState } from 'react';
import { bytes, FREE_DATABASE_BYTES, SAVE_BANDS, storageForecast } from '../../analytics/devInsights';
import { useDevData, useDevUsage, type DevDetails } from '../../cloud/devData';
import { BarCard, Meter, TimeCard } from './charts';
import { INSIGHTS_FILE, useInsights } from './shared';
import { count, DataTable, fullDay, shortDay, stamp, Stat, Waiting } from './ui';

const TABLES: Record<string, string> = {
  'public.progress': 'Player saves', 'public.profiles': 'Profiles', 'public.activity': 'Activity feed', 'public.gifts': 'Gifts', 'public.user_achievements': 'Achievements', 'public.game_saves': 'Other game saves',
  'public.game_summaries': 'Game summaries', 'public.created_players': 'Finished careers', 'public.career_snapshots': 'Career backups', 'public.ranked_events': 'Ranked results', 'public.weekly_scores': 'Weekly scores',
  'public.courtchat_messages': 'CourtChat', 'cv_dev_private.gm_xp_marks': 'GM award marks', 'cv_dev_private.operation_samples': 'Sim and save timings', 'cv_dev_private.mode_activity_days': 'Modes played each day',
  'cv_dev_private.daily_visits': 'Daily visits', 'cv_dev_private.daily_engagement': 'Daily playtime', 'cron.job_run_details': 'Log of scheduled jobs', 'auth.refresh_tokens': 'Sign-in tokens', 'auth.sessions': 'Sign-in sessions', 'auth.audit_log_entries': 'Sign-in log', 'auth.users': 'Accounts',
};

function InstallCard() {
  return <section className="cvd-panel cvd-install"><h2>One database file turns on the rest</h2>
    <p>Storage, return rates, busy hours, levels, runs a day and features used need <b>{INSIGHTS_FILE}</b>. It adds one owner-only call that returns counts, and one small row a night (about 40 KB a year). Players notice nothing.</p>
    <ol><li>Open the file on GitHub and copy it.</li><li>In Supabase, open SQL Editor and paste it into a new query.</li><li>Run it, then press refresh here.</li></ol>
    <a className="cvd-button" href={`https://github.com/snamberi/courtvision/blob/main/supabase/migrations/${INSIGHTS_FILE}`} target="_blank" rel="noreferrer">Open the file</a>
  </section>;
}

export function StoragePage() {
  const { insights, missing, failed } = useInsights();
  const { data: details } = useDevData<DevDetails>('details');
  const usage = useDevUsage();
  const plan = insights && storageForecast(insights.history, insights.storage.total);
  const sizes = insights?.history.filter(h => h[6] != null) ?? [];
  const named = insights?.storage.tables.reduce((n, t) => n + t[1], 0) ?? 0;
  return <>
    {missing && <InstallCard />}
    {!insights && !missing && <Waiting title="Storage" error={failed} />}
    {insights && <>
      <section className="cvd-panel cvd-storage"><h2>Database</h2><p className="cvd-card-value">{bytes(insights.storage.total)}</p>
        <Meter label="Database used" value={insights.storage.total} limit={FREE_DATABASE_BYTES} format={bytes} />
        <p className="cvd-note">{!plan ? 'The size is saved every night. After a week this line says when the free plan would be full.' : plan.perDay <= 0 ? 'It hasn’t grown lately.' : `Growing about ${bytes(plan.perDay)} a day${plan.date ? `, so the free 500 MB would last until around ${fullDay(plan.date)}` : '. The free 500 MB is years away'}.`}</p>
      </section>
      <div className="cvd-grid cvd-headline">
        <Stat label="Player saves" value={bytes(insights.storage.saves)} detail={`${Math.round(insights.storage.saves / insights.storage.total * 100)}% of the database`} accent="blue" />
        <Stat label="A save on disk" value={bytes(insights.saves.count ? insights.storage.saves / insights.saves.count : null)} detail={`Average of ${count(insights.saves.count)}`} accent="blue" />
        <Stat label="Biggest save" value={bytes(insights.saves.largest)} detail="Before it is compressed" accent="orange" />
        <Stat label="1,000 players would need" value={bytes(insights.saves.count ? insights.storage.saves / insights.saves.count * 1000 : null)} detail="For saves, at today’s average" accent="violet" />
      </div>
      <div className="cvd-charts">
        <BarCard title="What takes the space" format={bytes} first="Table" second="Size" rows={[...insights.storage.tables.map(([name, size]) => ({ label: TABLES[name] ?? name.replace(/^(public|cv_dev_private)\./, '').replace(/_/g, ' '), value: size })), { label: 'Everything else', value: Math.max(0, insights.storage.total - named), hue: 'muted' as const, note: 'Postgres itself and small tables' }]} />
        <TimeCard title="Save sizes" note="Saves by size before compression. A few big ones usually decide the total." first="Size" labels={SAVE_BANDS} series={[{ label: 'Players', hue: 'blue', values: insights.saves.buckets }]} />
        {sizes.length > 1 && <TimeCard title="Size over time" wide whole={false} format={v => v == null ? '—' : `${count(v)} MB`} labels={sizes.map(h => shortDay(h[0]))} full={sizes.map(h => fullDay(h[0]))} series={[{ label: 'Whole database', hue: 'blue', kind: 'area', values: sizes.map(h => h[6]! / 1024 ** 2) }, { label: 'Player saves', hue: 'orange', kind: 'line', values: sizes.map(h => h[7] == null ? null : h[7] / 1024 ** 2) }]} />}
      </div>
    </>}
    <section className="cvd-panel"><h2>What this page costs</h2><p>Since you opened it, the panel has asked for its numbers {count(usage.calls)} {usage.calls === 1 ? 'time' : 'times'} and received about {bytes(usage.bytes)} before compression. It keeps answers for ten minutes. The refresh button asks again.</p>
      <p className="cvd-note">Supabase’s own Usage page shows the month’s downloads against the free 5 GB. The panel can’t read that number.</p></section>
    <details className="cvd-panel cvd-fold"><summary>Tables and columns {details && <small>{details.inventory.length}</small>}</summary><p className="cvd-note">Names only. Saves, emails, sign-in details, chats and payments are never shown here.</p>
      {details ? <DataTable label="Tables and columns" headers={['Table or view', 'Columns']} rows={details.inventory.map(r => [r.table_name, count(r.columns)])} /> : <p role="status">Loading…</p>}</details>
  </>;
}

const ACTIONS: Record<string, string> = {
  rename: 'Renamed', ban: 'Banned from leaderboards', unban: 'Unbanned', gift: 'Gift sent', player_boost: 'Boost given', revoke_boost: 'Boost ended', player_announcement: 'Announcement sent',
  reward_multiplier: 'Multiplier scheduled', end_reward_multiplier: 'Multiplier ended', luck_override: 'Your luck changed', spin_ovr_bonus: 'Your spin rating changed', custom_title: 'Custom title', delete_pending_gifts: 'Waiting gifts deleted',
  support_case_status: 'Support case updated', support_reply: 'Support reply', community_moderation: 'Report handled', community_appeal: 'Appeal decided', community_spotlight: 'Spotlight',
};
const actionName = (action: string) => ACTIONS[action] ?? action.charAt(0).toUpperCase() + action.slice(1).replace(/_/g, ' ');
const words = (value: unknown): string => value == null ? '—' : typeof value === 'object' ? Object.entries(value).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v == null ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join(', ') : String(value);
export function AuditPage() {
  const { data: details, error } = useDevData<DevDetails>('details');
  const [find, setFind] = useState('');
  if (!details) return <Waiting title="Your changes" error={!!error} />;
  const q = find.trim().toLowerCase();
  const rows = details.audit.filter(a => !q || `${a.gm} ${a.action} ${actionName(a.action)} ${a.reason}`.toLowerCase().includes(q));
  return <section className="cvd-panel"><h2>Your changes</h2><p className="cvd-note">The last 100 changes made from this panel, newest first.</p>
    <input className="cvd-search" type="search" aria-label="Search changes" placeholder="Search a player, action or reason" value={find} onChange={e => setFind(e.target.value)} />
    {rows.length ? <ol className="cvd-log">{rows.map((a, i) => <li key={i}><header><b>{actionName(a.action)}</b><span>{a.gm}</span><time dateTime={a.created_at}>{stamp(a.created_at)}</time></header>
      <p>{a.reason}</p>{(a.before_value != null || a.after_value != null) && <p className="cvd-note"><span>{words(a.before_value)}</span> → <span>{words(a.after_value)}</span></p>}</li>)}</ol> : <p>{details.audit.length ? 'No changes match.' : 'No changes yet.'}</p>}
  </section>;
}
