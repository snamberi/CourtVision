-- Owner dashboard and minimal daily signed-in activity. No IPs, emails, device IDs, or gameplay contents are stored.
-- Run after schema.sql; safe to rerun. Existing owner accounts are enrolled on first installation only.
begin;
create schema if not exists cv_dev_private;
revoke all on schema cv_dev_private from public, anon, authenticated;
grant usage on schema cv_dev_private to authenticated;
create table if not exists cv_dev_private.owners (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table if not exists cv_dev_private.config (
  singleton boolean primary key default true check (singleton),
  started_at timestamptz not null default now()
);
create table if not exists cv_dev_private.daily_visits (
  day date not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (day,user_id)
);
alter table cv_dev_private.owners enable row level security;
alter table cv_dev_private.config enable row level security;
alter table cv_dev_private.daily_visits enable row level security;
revoke all on all tables in schema cv_dev_private from public, anon, authenticated;
do $$
begin
  if not exists (select 1 from cv_dev_private.config) then
    if not exists (select 1 from public.profiles where role = 'owner' and not coalesce(banned,false)) then
      raise exception 'No existing owner account found';
    end if;
    insert into cv_dev_private.owners(user_id)
      select id from public.profiles where role = 'owner' and not coalesce(banned,false);
    insert into cv_dev_private.config(singleton) values (true);
  end if;
end $$;

create or replace function cv_dev_private.note_visit()
returns void language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  d date := (now() at time zone 'Asia/Tbilisi')::date;
begin
  if u is null or not exists (
    select 1 from public.profiles p join auth.users a on a.id=p.id
    where p.id=u and p.role is distinct from 'owner' and not coalesce(p.banned,false)
      and not coalesce(a.is_anonymous,false)
  ) then return; end if;
  insert into cv_dev_private.daily_visits(day,user_id) values(d,u) on conflict do nothing;
  -- Retain at most 90 calendar days; no per-session or per-page history.
  delete from cv_dev_private.daily_visits where day < d-89;
end $$;
revoke all on function cv_dev_private.note_visit() from public, anon, authenticated;
grant execute on function cv_dev_private.note_visit() to authenticated;
create or replace function public.cv_note_daily_visit()
returns void language sql security invoker set search_path = '' as $$
  select cv_dev_private.note_visit();
$$;
revoke all on function public.cv_note_daily_visit() from public, anon, authenticated;
grant execute on function public.cv_note_daily_visit() to authenticated;

create or replace function cv_dev_private.dashboard()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  d date := (now() at time zone 'Asia/Tbilisi')::date;
  start_day date;
  result jsonb;
begin
  -- Both the private allowlist and the current server-managed profile role must agree.
  if auth.uid() is null or not exists (
    select 1 from cv_dev_private.owners o join public.profiles p on p.id=o.user_id
    where o.user_id=auth.uid() and p.role='owner' and not coalesce(p.banned,false)
  ) then raise exception 'Not found' using errcode='42501'; end if;
  select (started_at at time zone 'Asia/Tbilisi')::date into start_day from cv_dev_private.config;
  with
  accounts as (
    select id, (created_at at time zone 'Asia/Tbilisi')::date joined,
      (last_sign_in_at at time zone 'Asia/Tbilisi')::date signed_in
    from auth.users where not coalesce(is_anonymous,false)
  ),
  community as (
    select a.* from accounts a join public.profiles p on p.id=a.id
    where p.role is distinct from 'owner' and not coalesce(p.banned,false)
  ),
  visits as (
    select v.day,v.user_id,c.joined from cv_dev_private.daily_visits v
    join community c on c.id=v.user_id where v.day>=d-89
  ),
  registrations as (select joined as day,count(*) n from accounts group by joined),
  daily_activity as (select day,count(*) n from visits group by day),
  days as (select d-i as day from generate_series(0,89) i),
  board as (
    select b.id,b.username::text username,b.level,b.xp,b.play_hours,b.trophies,b.hunt_wins,b.perfect_titles,b.stats
    from public.lb_progress b
    join public.profiles p on p.id=b.id
    where p.role is distinct from 'owner' and not coalesce(p.banned,false)
  ),
  top_board as (
    select row_number() over(order by xp desc,id) rank,username,level,xp
    from board order by xp desc,id limit 100
  ),
  mode_totals as (
    select e.key as mode, sum(case when jsonb_typeof(e.value)='number' then greatest(0,(e.value#>>'{}')::numeric) else 0 end) as seconds
    from board cross join lateral jsonb_each(
      case when jsonb_typeof(stats->'playAreas')='object' then stats->'playAreas' else '{}'::jsonb end
    ) e where jsonb_typeof(e.value)='number'
    group by e.key
  )
  select jsonb_build_object(
    'asOf', now(), 'trackingStarted', start_day,
    'registered', (select count(*) from accounts),
    'newToday', (select count(*) from accounts where joined=d),
    'new7', (select count(*) from accounts where joined>=d-6),
    'previous7', (select count(*) from accounts where joined between d-13 and d-7),
    'new30', (select count(*) from accounts where joined>=d-29),
    'signedInToday', (select count(*) from community where signed_in=d),
    'syncedToday', (select count(*) from community c join public.progress p on p.user_id=c.id where (p.updated_at at time zone 'Asia/Tbilisi')::date=d),
    'activeToday', (select count(*) from visits where day=d),
    'active7', (select count(distinct user_id) from visits where day>=d-6),
    'active30', (select count(distinct user_id) from visits where day>=d-29),
    'returningToday', (select count(*) from visits where day=d and joined<d),
    'hours', (select sum(play_hours) from board),
    'rankedPlayers', (select count(*) from board),
    'titles', (select sum(case when jsonb_typeof(stats->'titles')='number' then (stats->>'titles')::numeric end) from board),
    'seasons', (select sum(case when jsonb_typeof(stats->'seasons')='number' then (stats->>'seasons')::numeric end) from board),
    'createdPlayers', (select count(*) from public.lb_players),
    'peakRegistrations', (select jsonb_build_object('day',day,'count',n) from registrations order by n desc,day desc limit 1),
    'peakVisits', (select jsonb_build_object('day',day,'count',n) from daily_activity order by n desc,day desc limit 1),
    'scoreRecord', (select jsonb_build_object('name',username,'value',xp) from board order by xp desc,id limit 1),
    'hoursRecord', (select jsonb_build_object('name',username,'value',play_hours) from board where play_hours is not null order by play_hours desc,id limit 1),
    'huntRecord', (select jsonb_build_object('name',username,'value',hunt_wins) from board order by hunt_wins desc,id limit 1),
    'perfectRecord', (select jsonb_build_object('name',username,'value',perfect_titles) from board order by perfect_titles desc,id limit 1),
    'legacyRecord', (select jsonb_build_object('name',name,'value',legacy) from public.lb_players order by legacy desc,user_id,career_id limit 1),
    'series', (select coalesce(jsonb_agg(jsonb_build_object('day',days.day,'new',coalesce(r.n,0),'total',(select count(*) from accounts where joined<=days.day),'active',case when days.day>=start_day then coalesce(a.n,0) end) order by days.day),'[]'::jsonb) from days left join registrations r using(day) left join daily_activity a using(day)),
    'leaderboard', (select coalesce(jsonb_agg(to_jsonb(top_board) order by rank),'[]'::jsonb) from top_board),
    'modes', (select coalesce(jsonb_agg(jsonb_build_object('mode',mode,'hours',round(seconds/3600,1)) order by seconds desc),'[]'::jsonb) from mode_totals),
    'recent', (select coalesce(jsonb_agg(to_jsonb(r) order by r.joined desc),'[]'::jsonb) from (select coalesce(p.username::text,'Unnamed GM') username,a.joined from accounts a left join public.profiles p on p.id=a.id order by a.joined desc,a.id limit 15) r)
  ) into result;
  return result;
end $$;
revoke all on function cv_dev_private.dashboard() from public, anon, authenticated;
grant execute on function cv_dev_private.dashboard() to authenticated;
create or replace function public.cv_dev_dashboard()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select cv_dev_private.dashboard();
$$;
revoke all on function public.cv_dev_dashboard() from public, anon, authenticated;
grant execute on function public.cv_dev_dashboard() to authenticated;
notify pgrst, 'reload schema';
commit;
