begin;

create table cv_dev_private.mode_activity_days (
  day date not null default current_date,
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null,
  started_at timestamptz,
  decided boolean not null default false,
  finished boolean not null default false,
  primary key (day, user_id, mode)
);
create index mode_activity_user_day on cv_dev_private.mode_activity_days (user_id, day);
alter table cv_dev_private.mode_activity_days enable row level security;
revoke all on cv_dev_private.mode_activity_days from public, anon, authenticated;

create table cv_dev_private.operation_samples (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  recorded_at timestamptz not null default now(),
  section text not null,
  result text not null,
  league_size integer not null,
  duration_ms integer not null
);
create index operation_samples_time on cv_dev_private.operation_samples (recorded_at);
create index operation_samples_user_time on cv_dev_private.operation_samples (user_id, recorded_at);
alter table cv_dev_private.operation_samples enable row level security;
revoke all on cv_dev_private.operation_samples from public, anon, authenticated;

create or replace function cv_dev_private.note_mode_milestone(game_mode text, game_step text)
returns void language plpgsql security definer set search_path = '' as $$
declare viewer uuid := auth.uid();
begin
  if game_mode is null or game_step is null or game_mode not in
     ('career','franchise','draft','hunt','survival','perfect','story','worldgames','rebuild','yourCareer','category','ranked')
     or game_step not in ('start','first_decision','first_result','finish') or not exists (
       select 1 from auth.users a join public.profiles p on p.id=a.id
       where a.id=viewer and not coalesce(a.is_anonymous,false) and not coalesce(p.banned,false) and p.role is distinct from 'owner'
     ) then return; end if;
  insert into cv_dev_private.mode_milestones(day, mode, step, hits)
  values (current_date,game_mode,game_step,1)
  on conflict (day,mode,step) do update set hits=cv_dev_private.mode_milestones.hits+1;
  insert into cv_dev_private.mode_activity_days as activity (user_id,mode,started_at,decided,finished)
  values (viewer,game_mode,case when game_step='start' then now() end,game_step='first_decision',game_step='finish')
  on conflict (day,user_id,mode) do update
    set started_at=coalesce(activity.started_at,excluded.started_at), decided=activity.decided or excluded.decided, finished=activity.finished or excluded.finished
    where (excluded.started_at is not null and activity.started_at is null) or (excluded.decided and not activity.decided) or (excluded.finished and not activity.finished);
end $$;

create function cv_dev_private.note_operation(section text, result text, league_size integer, duration_ms integer)
returns void language plpgsql security definer set search_path = '' as $$
declare viewer uuid := auth.uid();
begin
  if section is null or result is null
    or not ((section='save' and result in ('failed','retry','recovered'))
      or (section in ('franchise','career','rebuild') and result in ('completed','paused','failed')))
    or not exists (select 1 from auth.users a join public.profiles p on p.id=a.id
      where a.id=viewer and not coalesce(a.is_anonymous,false) and not coalesce(p.banned,false)) then return; end if;
  if (select count(*) from cv_dev_private.operation_samples s
      where s.user_id=viewer and s.recorded_at>=now()-interval '1 hour') >= 120 then return; end if;
  insert into cv_dev_private.operation_samples(user_id,section,result,league_size,duration_ms)
  values(viewer,section,result,greatest(0,least(100,league_size)),greatest(0,least(1800000,duration_ms)));
end $$;
revoke all on function cv_dev_private.note_operation(text,text,integer,integer) from public, anon;
grant execute on function cv_dev_private.note_operation(text,text,integer,integer) to authenticated;

create function public.cv_note_operation(section text, result text, league_size integer, duration_ms integer)
returns void language sql security invoker set search_path = '' as $$
  select cv_dev_private.note_operation(section,result,league_size,duration_ms)
$$;
revoke all on function public.cv_note_operation(text,text,integer,integer) from public, anon;
grant execute on function public.cv_note_operation(text,text,integer,integer) to authenticated;

create function cv_dev_private.operation_report()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not cv_dev_private.can_manage_player_voice() then raise exception 'Developer access required' using errcode='42501'; end if;
  return (
    with recent as (
      select * from cv_dev_private.mode_activity_days where day>=current_date-29
    ), first_modes as (
      select distinct on (user_id) user_id, day, mode
      from cv_dev_private.mode_activity_days where started_at is not null order by user_id, day, started_at, mode
    ), cohort_members as (
      select f.*,
        exists (select 1 from recent r where r.user_id=f.user_id and r.day=f.day+1) as returned_1,
        exists (select 1 from recent r where r.user_id=f.user_id and r.day=f.day+7) as returned_7
      from first_modes f where f.day>=current_date-29
    ), cohorts as (
      select mode, count(*) as players, count(*) filter(where day<current_date) as eligible_1,
        count(*) filter(where day<=current_date-7) as eligible_7,
        count(*) filter(where returned_1) as returned_1, count(*) filter(where returned_7) as returned_7
      from cohort_members group by mode
    ), funnels as (
      select mode, count(*) as player_days, count(*) filter(where started_at is not null and not decided and not finished) as stopped_before_decision,
        count(*) filter(where decided and not finished) as stopped_after_decision
      from recent group by mode
    ), samples as (
      select * from cv_dev_private.operation_samples where recorded_at>=current_date-29
    ), durations as (
      select section, league_size, count(*) as runs,
        round(percentile_cont(0.5) within group (order by duration_ms)) as median_ms,
        round(percentile_cont(0.95) within group (order by duration_ms)) as p95_ms
      from samples where section<>'save' and result='completed' group by section,league_size
    ), saves as (
      select result, count(*) as hits from samples where section='save' group by result
    )
    select jsonb_build_object(
      'cohorts',coalesce((select jsonb_agg(to_jsonb(cohorts) order by mode) from cohorts),'[]'),
      'funnels',coalesce((select jsonb_agg(to_jsonb(funnels) order by mode) from funnels),'[]'),
      'simulations',coalesce((select jsonb_agg(to_jsonb(durations) order by section,league_size) from durations),'[]'),
      'saves',coalesce((select jsonb_object_agg(result,hits) from saves),'{}')
    )
  );
end $$;
revoke all on function cv_dev_private.operation_report() from public, anon;
grant execute on function cv_dev_private.operation_report() to authenticated;
create function public.cv_dev_operation_report()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select cv_dev_private.operation_report()
$$;
revoke all on function public.cv_dev_operation_report() from public, anon;
grant execute on function public.cv_dev_operation_report() to authenticated;

create function cv_dev_private.giveaway_receipts(campaign_time timestamptz)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not cv_dev_private.can_manage_player_voice() then raise exception 'Developer access required' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(receipt) order by username,id) from (
    select g.id,p.username,g.claimed,
      (select max(e.attempted_at) from cv_dev_private.gift_claim_errors e
        where e.user_id=g.recipient and e.attempted_at>=g.created_at) as latest_gift_failure
    from public.gifts g join public.profiles p on p.id=g.recipient
    where g.sender is null and g.created_at=campaign_time
      and exists (select 1 from cv_dev_private.giveaways w where w.owner_id=auth.uid() and w.created_at=campaign_time)
    order by p.username,g.id limit 100
  ) receipt),'[]');
end $$;
revoke all on function cv_dev_private.giveaway_receipts(timestamptz) from public, anon;
grant execute on function cv_dev_private.giveaway_receipts(timestamptz) to authenticated;
create function public.cv_dev_giveaway_receipts(campaign_time timestamptz)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select cv_dev_private.giveaway_receipts(campaign_time)
$$;
revoke all on function public.cv_dev_giveaway_receipts(timestamptz) from public, anon;
grant execute on function public.cv_dev_giveaway_receipts(timestamptz) to authenticated;

commit;
