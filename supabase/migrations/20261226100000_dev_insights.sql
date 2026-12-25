-- Dev Panel insights. Paste the whole file into Supabase's SQL Editor and run it. Safe to run again.
--
-- What it adds, all of it readable by the owner account only:
--   * cv_dev_insights(): one call that feeds the newer Dev Panel graphs (storage, retention, busiest hours, levels,
--     features used). It returns counts, never names, and reads no save contents.
--   * cv_dev_private.daily_totals: one small row a day (about 100 bytes, so roughly 40 KB a year) with that day's
--     visitors, playtime and database size. Daily visits are deleted after 90 days, so this is what keeps the
--     long-term trend, and it is how the panel can tell when the free 500 MB would run out.
--   * A nightly job that writes yesterday's row, just after midnight in Tbilisi.
-- Nothing players see or have changes. The panel works without this file; those graphs then say they are waiting.
begin;

create table if not exists cv_dev_private.daily_totals (
  day date primary key,
  accounts integer not null,
  visitors integer,
  returning_visitors integer,
  seconds bigint,
  active7 integer,
  active30 integer,
  db_bytes bigint,
  saves_bytes bigint
);
alter table cv_dev_private.daily_totals enable row level security;
revoke all on cv_dev_private.daily_totals from public, anon, authenticated;

-- One day's totals. Days before visit tracking keep null, not zero; a database size can only be read on the night.
create or replace function cv_dev_private.note_daily_totals(p_day date default null)
returns void language plpgsql set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Tbilisi')::date;
  d date := coalesce(p_day, today - 1);
  visits_from date;
  play_from date;
begin
  if d >= today then return; end if;
  select (started_at at time zone 'Asia/Tbilisi')::date, (engagement_started_at at time zone 'Asia/Tbilisi')::date
    into visits_from, play_from from cv_dev_private.config;
  insert into cv_dev_private.daily_totals as t
    (day, accounts, visitors, returning_visitors, seconds, active7, active30, db_bytes, saves_bytes)
  with players as (
    select a.id, (a.created_at at time zone 'Asia/Tbilisi')::date as joined
    from auth.users a join public.profiles p on p.id = a.id
    where not coalesce(a.is_anonymous, false) and p.role is distinct from 'owner' and not coalesce(p.banned, false)
  ), seen as (
    select v.day, v.user_id, c.joined from cv_dev_private.daily_visits v join players c on c.id = v.user_id
    where v.day between d - 29 and d
  )
  select d,
    (select count(*) from auth.users a where not coalesce(a.is_anonymous, false) and (a.created_at at time zone 'Asia/Tbilisi')::date <= d),
    case when d >= visits_from then (select count(*) from seen where day = d) end,
    case when d >= visits_from then (select count(*) from seen where day = d and joined < d) end,
    case when d >= play_from then (select coalesce(sum(g.seconds), 0) from cv_dev_private.daily_engagement g join players c on c.id = g.user_id where g.day = d) end,
    case when d - 6 >= visits_from then (select count(distinct user_id) from seen where day >= d - 6) end,
    case when d - 29 >= visits_from then (select count(distinct user_id) from seen) end,
    case when d = today - 1 then pg_catalog.pg_database_size(pg_catalog.current_database()) end,
    case when d = today - 1 then pg_catalog.pg_total_relation_size('public.progress') end
  on conflict (day) do update set
    db_bytes = coalesce(t.db_bytes, excluded.db_bytes),
    saves_bytes = coalesce(t.saves_bytes, excluded.saves_bytes);
end $$;
revoke all on function cv_dev_private.note_daily_totals(date) from public, anon, authenticated;

create or replace function cv_dev_private.insights()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  d date := (now() at time zone 'Asia/Tbilisi')::date;
  visits_from date;
  answer jsonb;
begin
  perform cv_dev_private.require_owner();
  select (started_at at time zone 'Asia/Tbilisi')::date into visits_from from cv_dev_private.config;
  with players as (
    select a.id, (a.created_at at time zone 'Asia/Tbilisi')::date as joined, a.created_at, a.last_sign_in_at, p.level,
      case when jsonb_typeof(p.stats->'playSeconds') = 'number' then (p.stats->>'playSeconds')::numeric else 0 end as played
    from auth.users a join public.profiles p on p.id = a.id
    where not coalesce(a.is_anonymous, false) and p.role is distinct from 'owner' and not coalesce(p.banned, false)
  ), visits as (
    select v.day, v.user_id, c.joined from cv_dev_private.daily_visits v join players c on c.id = v.user_id
  ), last_seen as (
    select c.id, c.joined, greatest(
      (c.last_sign_in_at at time zone 'Asia/Tbilisi')::date,
      (g.updated_at at time zone 'Asia/Tbilisi')::date,
      (select max(v.day) from visits v where v.user_id = c.id)) as day
    from players c left join public.progress g on g.user_id = c.id
  ), sizes as (
    select n.nspname || '.' || c.relname as name, pg_catalog.pg_total_relation_size(c.oid) as bytes
    from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p', 'm') and n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast')
    order by 2 desc limit 10
  ), curve as (
    -- Accounts that joined on a full tracked day and have had a full day N since, and how many were back on that day.
    select n, (select count(*) from players c where c.joined > visits_from and c.joined + n < d) as eligible,
      (select count(*) from visits v where v.joined > visits_from and v.day = v.joined + n and v.day < d) as back
    from generate_series(1, 30) n
  ), weeks as (
    select date_trunc('week', c.joined::timestamp)::date as week, c.id from players c
    where c.joined >= greatest(visits_from, d - 83)
  ), cohort as (
    select w.week, (v.day - w.week) / 7 as k, count(distinct w.id) as back
    from weeks w join visits v on v.user_id = w.id group by 1, 2
  ), moments as (
    -- Each player counts once an hour, whatever they did in it.
    select distinct x.user_id, date_trunc('hour', x.at at time zone 'Asia/Tbilisi') as hour from (
      select user_id, created_at as at from public.activity where created_at >= now() - interval '60 days'
      union all select user_id, started_at from cv_dev_private.mode_activity_days where started_at >= now() - interval '60 days'
      union all select user_id, recorded_at from cv_dev_private.operation_samples where recorded_at >= now() - interval '60 days'
      union all select id, created_at from players where created_at >= now() - interval '60 days'
    ) x join players c on c.id = x.user_id
  ), by_hour as (
    select (extract(isodow from hour)::int - 1) * 24 + extract(hour from hour)::int as slot, count(*) as n from moments group by 1
  ), starts as (
    select mode, day, sum(hits) as n from cv_dev_private.mode_milestones where step = 'start' and day >= current_date - 29 group by 1, 2
  ), work as (
    select (recorded_at at time zone 'Asia/Tbilisi')::date as day,
      count(*) filter (where section <> 'save' and result = 'completed') as runs,
      count(*) filter (where section <> 'save' and result = 'failed') as failed_runs,
      count(*) filter (where section = 'save' and result = 'failed') as save_failed,
      count(*) filter (where section = 'save' and result = 'recovered') as save_recovered,
      round(percentile_cont(0.5) within group (order by duration_ms) filter (where section <> 'save' and result = 'completed')) as median_ms
    from cv_dev_private.operation_samples where recorded_at >= now() - interval '30 days' group by 1
  )
  select jsonb_build_object(
    'asOf', now(), 'visitsFrom', visits_from,
    'storage', jsonb_build_object(
      'total', pg_catalog.pg_database_size(pg_catalog.current_database()),
      'saves', pg_catalog.pg_total_relation_size('public.progress'),
      'tables', (select jsonb_agg(jsonb_build_array(name, bytes) order by bytes desc) from sizes)),
    'saves', (select jsonb_build_object('count', count(*), 'largest', coalesce(max(size), 0), 'total', coalesce(sum(size), 0), 'buckets', jsonb_build_array(
        count(*) filter (where size < 10000), count(*) filter (where size >= 10000 and size < 50000),
        count(*) filter (where size >= 50000 and size < 200000), count(*) filter (where size >= 200000 and size < 500000),
        count(*) filter (where size >= 500000 and size < 1000000), count(*) filter (where size >= 1000000))) from public.progress),
    -- Every day for three months, then one day a week, so the answer stays small for years.
    'history', (select coalesce(jsonb_agg(jsonb_build_array(day, accounts, visitors, seconds, active7, active30, db_bytes, saves_bytes) order by day), '[]')
      from cv_dev_private.daily_totals where day >= d - 90 or (extract(isodow from day) = 1 and day >= d - 1100)),
    'curve', (select jsonb_agg(jsonb_build_array(eligible, back) order by n) from curve),
    'cohorts', (select coalesce(jsonb_agg(jsonb_build_object('week', s.week, 'size', s.size, 'back',
        (select jsonb_agg(coalesce(c.back, 0) order by k.k) from generate_series(0, (d - s.week) / 7) k(k) left join cohort c on c.week = s.week and c.k = k.k)) order by s.week), '[]')
      from (select week, count(*) as size from weeks group by week) s),
    'status', (select jsonb_build_object(
        'fresh', count(*) filter (where joined > d - 7),
        'active', count(*) filter (where joined <= d - 7 and day > d - 7),
        'cooling', count(*) filter (where joined <= d - 7 and day <= d - 7 and day > d - 30),
        'quiet', count(*) filter (where joined <= d - 7 and (day is null or day <= d - 30))) from last_seen),
    'levels', (select jsonb_build_array(
        count(*) filter (where level < 5), count(*) filter (where level between 5 and 9), count(*) filter (where level between 10 and 19),
        count(*) filter (where level between 20 and 29), count(*) filter (where level between 30 and 49),
        count(*) filter (where level between 50 and 99), count(*) filter (where level >= 100)) from players),
    'played', (select jsonb_build_array(
        count(*) filter (where played < 60), count(*) filter (where played >= 60 and played < 3600),
        count(*) filter (where played >= 3600 and played < 18000), count(*) filter (where played >= 18000 and played < 72000),
        count(*) filter (where played >= 72000 and played < 180000), count(*) filter (where played >= 180000)) from players),
    'hours', (select jsonb_agg(coalesce(b.n, 0) order by s.slot) from generate_series(0, 167) s(slot) left join by_hour b using (slot)),
    'starts', (select coalesce(jsonb_object_agg(m.mode, (select jsonb_agg(coalesce(s.n, 0) order by g.i)
        from generate_series(0, 29) g(i) left join starts s on s.mode = m.mode and s.day = current_date - 29 + g.i)), '{}')
      from (select distinct mode from starts) m),
    'startsTo', current_date,
    'boards', (select coalesce(jsonb_agg(jsonb_build_array(week, board, n) order by week, board), '[]')
      from (select week, board, count(*) as n from public.weekly_scores where week >= to_char(d - 55, 'IYYY-"W"IW') group by 1, 2) w),
    'work', (select coalesce(jsonb_agg(jsonb_build_array(day, runs, failed_runs, save_failed, save_recovered, median_ms) order by day), '[]') from work),
    'features', jsonb_build_object(
      'accounts', (select count(*) from players),
      'careers', (select count(distinct t.user_id) from public.created_players t join players c on c.id = t.user_id),
      'weekly', (select count(distinct t.user_id) from public.weekly_scores t join players c on c.id = t.user_id),
      'ranked', (select count(distinct t.user_id) from public.ranked_events t join players c on c.id = t.user_id),
      'codes', (select count(distinct t.user_id) from public.code_results t join players c on c.id = t.user_id),
      'gifts', (select count(distinct t.sender) from public.gifts t join players c on c.id = t.sender),
      'follows', (select count(distinct t.user_id) from public.follows t join players c on c.id = t.user_id),
      'clans', (select count(distinct t.user_id) from public.club_members t join players c on c.id = t.user_id),
      'leagues', (select count(distinct t.user_id) from public.online_league_members t join players c on c.id = t.user_id),
      'chat', (select count(distinct t.user_id) from public.courtchat_messages t join players c on c.id = t.user_id),
      'battles', (select count(distinct t.challenger) from public.pvp_matches t join players c on c.id = t.challenger),
      'polls', (select count(distinct t.user_id) from public.community_poll_votes t join players c on c.id = t.user_id),
      'push', (select count(distinct t.user_id) from public.push_subscriptions t join players c on c.id = t.user_id),
      'feedback', (select count(distinct t.user_id) from public.player_feedback t join players c on c.id = t.user_id))
  ) into answer;
  return answer;
end $$;
revoke all on function cv_dev_private.insights() from public, anon, authenticated;
grant execute on function cv_dev_private.insights() to authenticated;
create or replace function public.cv_dev_insights()
returns jsonb language sql stable security invoker set search_path = '' as $$ select cv_dev_private.insights() $$;
revoke all on function public.cv_dev_insights() from public, anon, authenticated;
grant execute on function public.cv_dev_insights() to authenticated;

-- Fill in the days that are still on record, then keep going every night (00:07 in Tbilisi).
select cv_dev_private.note_daily_totals(g::date)
from cv_dev_private.config, generate_series(((started_at at time zone 'Asia/Tbilisi')::date)::timestamp, ((now() at time zone 'Asia/Tbilisi')::date - 1)::timestamp, interval '1 day') g;
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('courtvision-daily-totals', '7 20 * * *', 'select cv_dev_private.note_daily_totals()');

notify pgrst, 'reload schema';
commit;
