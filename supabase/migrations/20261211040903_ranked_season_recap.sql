begin;

create extension if not exists pg_cron with schema pg_catalog;
create schema if not exists cv_dev_private;

create table public.ranked_season_recaps (
  user_id uuid not null references public.profiles(id) on delete cascade,
  season text not null,
  place int not null,
  best_place int,
  players int not null,
  points int not null,
  points_by_mode jsonb not null,
  finalized boolean not null,
  primary key (user_id, season)
);
alter table public.ranked_season_recaps enable row level security;
revoke all on public.ranked_season_recaps from public, anon, authenticated;
grant select on public.ranked_season_recaps to authenticated;
create policy "Players read their own season recaps" on public.ranked_season_recaps
  for select to authenticated using ((select auth.uid()) = user_id);

create table cv_dev_private.ranked_recap_closed_seasons (season text primary key);
alter table cv_dev_private.ranked_recap_closed_seasons enable row level security;
revoke all on cv_dev_private.ranked_recap_closed_seasons from public, anon, authenticated;

create function cv_dev_private.refresh_ranked_recaps(p_at timestamptz default now())
returns void
language sql
set search_path = ''
as $$
  with utc as (
    select pg_catalog.date_trunc('month', p_at at time zone 'UTC') as month_start,
           p_at at time zone 'UTC' as at
  ), bounds as (
    select pg_catalog.to_char(month_start, 'YYYY-MM') as current_season,
           pg_catalog.to_char(month_start - interval '1 month', 'YYYY-MM') as previous_season,
           at >= month_start + interval '7 days' as previous_ended
    from utc
  ), closed as (
    -- Allow the first week for weekly events that started in the preceding month.
    insert into cv_dev_private.ranked_recap_closed_seasons (season)
    select distinct e.season
    from bounds
    join public.ranked_events e on e.season < bounds.previous_season
      or (e.season = bounds.previous_season and bounds.previous_ended)
    where not exists (
      select 1 from cv_dev_private.ranked_recap_closed_seasons c where c.season = e.season
    )
    on conflict do nothing
    returning season
  ), included as (
    select season, true as finalized from closed
    union all select current_season, false from bounds
    union all select previous_season, false from bounds where not previous_ended
  ), board as (
    select b.season, b.user_id, b.points, i.finalized,
           row_number() over (partition by b.season order by b.points desc, b.user_id)::int as place,
           count(*) over (partition by b.season)::int as players
    from public.lb_ranked b join included i on i.season = b.season
  ), by_mode as (
    select e.user_id, e.season, split_part(e.event, ':', 1) as mode, sum(e.points)::int as points
    from public.ranked_events e join included i on i.season = e.season
    group by e.user_id, e.season, split_part(e.event, ':', 1)
  ), breakdown as (
    select user_id, season, jsonb_object_agg(mode, points) as points_by_mode
    from by_mode group by user_id, season
  )
  insert into public.ranked_season_recaps as recap
    (user_id, season, place, best_place, players, points, points_by_mode, finalized)
  select b.user_id, b.season, b.place, case when not b.finalized then b.place end,
         b.players, b.points, d.points_by_mode, b.finalized
  from board b join breakdown d using (user_id, season)
  on conflict (user_id, season) do update
  set place = excluded.place,
      best_place = case when recap.best_place is not null then least(recap.best_place, excluded.place) end,
      players = excluded.players,
      points = excluded.points,
      points_by_mode = excluded.points_by_mode,
      finalized = excluded.finalized
  where not recap.finalized
    and (recap.place, recap.players, recap.points, recap.points_by_mode, recap.finalized)
      is distinct from (excluded.place, excluded.players, excluded.points, excluded.points_by_mode, excluded.finalized);
$$;

revoke all on function cv_dev_private.refresh_ranked_recaps(timestamptz) from public, anon, authenticated;

select cv_dev_private.refresh_ranked_recaps();
select cron.schedule('courtvision-ranked-season-recap', '5 * * * *', 'select cv_dev_private.refresh_ranked_recaps()');

commit;
