-- Owner-only daily visible-tab playtime, derived from bounded server-timed heartbeats.
-- One row per signed-in account and Tbilisi calendar day; no session IDs or client-supplied duration.
alter table cv_dev_private.player_presence add column if not exists engagement_seen timestamptz;
alter table cv_dev_private.config add column if not exists engagement_started_at timestamptz;
create table if not exists cv_dev_private.daily_engagement (
 day date not null,
 user_id uuid not null references auth.users(id) on delete cascade,
 seconds integer not null default 0 check(seconds between 0 and 86400),
 primary key(day,user_id)
);
alter table cv_dev_private.daily_engagement enable row level security;
revoke all on cv_dev_private.daily_engagement from public,anon,authenticated;

create or replace function cv_dev_private.note_engagement(continuous boolean)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t timestamptz:=clock_timestamp(); prev timestamptz;
 d date; midnight timestamptz; span integer:=0; today_seconds integer:=0; yesterday_seconds integer:=0;
begin
 if u is null or not exists (
  select 1 from public.profiles p join auth.users a on a.id=p.id
  where p.id=u and p.role is distinct from 'owner' and not coalesce(p.banned,false)
   and not coalesce(a.is_anonymous,false)
 ) then return; end if;
 d:=(t at time zone 'Asia/Tbilisi')::date;
 insert into cv_dev_private.player_presence(user_id,last_seen) values(u,t) on conflict do nothing;
 select engagement_seen into prev from cv_dev_private.player_presence where user_id=u for update;
 t:=clock_timestamp(); d:=(t at time zone 'Asia/Tbilisi')::date;
 -- Same account across tabs/devices shares one clock. Ignore rapid duplicate heartbeats.
 if prev is not null and t-prev<interval '30 seconds' then
  -- A reconnect/reset must not accidentally credit an interval across a hidden tab.
  if not coalesce(continuous,false) then
   update cv_dev_private.player_presence set engagement_seen=t,last_seen=greatest(last_seen,t) where user_id=u;
  end if;
  return;
 end if;
 -- No credit for first heartbeat, reconnect, long gaps or background time.
 if coalesce(continuous,false) and prev is not null and t-prev<=interval '75 seconds' and t>prev then
  span:=floor(extract(epoch from t-prev))::integer;
 end if;
 update cv_dev_private.player_presence set last_seen=greatest(last_seen,t),engagement_seen=t where user_id=u;
 update cv_dev_private.config set engagement_started_at=t where engagement_started_at is null;
 midnight:=d::timestamp at time zone 'Asia/Tbilisi';
 today_seconds:=least(span,greatest(0,floor(extract(epoch from t-midnight))::integer));
 yesterday_seconds:=span-today_seconds;
 insert into cv_dev_private.daily_engagement(day,user_id,seconds) values(d,u,today_seconds)
 on conflict(day,user_id) do update set seconds=least(86400,cv_dev_private.daily_engagement.seconds+excluded.seconds);
 if yesterday_seconds>0 then
  insert into cv_dev_private.daily_engagement(day,user_id,seconds) values(d-1,u,yesterday_seconds)
  on conflict(day,user_id) do update set seconds=least(86400,cv_dev_private.daily_engagement.seconds+excluded.seconds);
 end if;
 insert into cv_dev_private.daily_visits(day,user_id) values(d,u) on conflict do nothing;
 if found then
  delete from cv_dev_private.daily_visits where day<d-89;
  delete from cv_dev_private.daily_engagement where day<d-89;
 end if;
end $$;
revoke all on function cv_dev_private.note_engagement(boolean) from public,anon,authenticated;
grant execute on function cv_dev_private.note_engagement(boolean) to authenticated;
create or replace function public.cv_note_engagement(continuous boolean default false)
returns void language sql security invoker set search_path='' as $$select cv_dev_private.note_engagement(continuous)$$;
revoke all on function public.cv_note_engagement(boolean) from public,anon,authenticated;
grant execute on function public.cv_note_engagement(boolean) to authenticated;

create or replace function cv_dev_private.engagement_snapshot()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare d date:=(now() at time zone 'Asia/Tbilisi')::date; visit_start date; play_start date; result jsonb;
begin
 perform cv_dev_private.require_owner();
 select (started_at at time zone 'Asia/Tbilisi')::date,(engagement_started_at at time zone 'Asia/Tbilisi')::date
 into visit_start,play_start from cv_dev_private.config;
 with eligible as (
  select p.id,(a.created_at at time zone 'Asia/Tbilisi')::date joined
  from public.profiles p join auth.users a on a.id=p.id
  where p.role is distinct from 'owner' and not coalesce(p.banned,false) and not coalesce(a.is_anonymous,false)
 ), visits as (
  select v.day,count(*) visitors,count(*) filter(where e.joined<v.day) returning_count
  from cv_dev_private.daily_visits v join eligible e on e.id=v.user_id where v.day between d-89 and d group by v.day
 ), play as (
  select g.day,count(*) measured,sum(g.seconds) seconds,max(g.seconds) longest
  from cv_dev_private.daily_engagement g join eligible e on e.id=g.user_id where g.day between d-89 and d group by g.day
 ), days as (select d-i as day from generate_series(0,89) i)
 select jsonb_build_object('asOf',now(),'visitStarted',visit_start,'playStarted',play_start,
 'series',jsonb_agg(jsonb_build_object('day',days.day,
 'visitors',case when days.day>=visit_start then coalesce(v.visitors,0) end,
 'returning',case when days.day>=visit_start then coalesce(v.returning_count,0) end,
 'measuredVisitors',case when days.day>=play_start then coalesce(p.measured,0) end,
 'seconds',case when days.day>=play_start then coalesce(p.seconds,0) end,
 'longestSeconds',case when days.day>=play_start then p.longest end) order by days.day))
 into result from days left join visits v using(day) left join play p using(day);
 return result;
end $$;
revoke all on function cv_dev_private.engagement_snapshot() from public,anon,authenticated;
grant execute on function cv_dev_private.engagement_snapshot() to authenticated;
create or replace function public.cv_dev_engagement()
returns jsonb language sql stable security invoker set search_path='' as $$select cv_dev_private.engagement_snapshot()$$;
revoke all on function public.cv_dev_engagement() from public,anon,authenticated;
grant execute on function public.cv_dev_engagement() to authenticated;
notify pgrst,'reload schema';
