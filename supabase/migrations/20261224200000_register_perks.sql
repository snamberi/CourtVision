-- Reasons to register: automatic progress backups, community events, and a nightly tidy-up that keeps them small.
-- Paste the whole file into Supabase's SQL Editor and run it. Safe to run again.
--
-- What it adds:
--   * Four columns on public.progress: two older, compressed copies of a player's progress in the row they already
--     have, each written over in place. No new rows.
--   * public.community_events: one row for each event the owner starts. Taking part and rewards add no rows.
--   * A nightly job that thins the GM award marks to about 13 rows a player (they grew by one a day, for good), clears
--     the backups of accounts unused for 120 days (their progress itself stays) and removes events older than 120 days.
-- The welcome pack, anniversaries, member cosmetics and award titles need nothing here: the server works them out.
begin;

alter table public.progress
  add column if not exists day_backup bytea,
  add column if not exists day_at timestamptz,
  add column if not exists week_backup bytea,
  add column if not exists week_at timestamptz;
-- The copies arrive gzip-compressed, so Postgres needn't try again.
alter table public.progress
  alter column day_backup set storage external,
  alter column week_backup set storage external;

create table if not exists public.community_events (
  id integer generated always as identity primary key,
  title text not null check (char_length(btrim(title)) between 3 and 60),
  board text not null check (board in ('hunt', 'rebuild', 'career', 'guess', 'hilo', 'bracket')),
  week text not null check (week ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$'),
  goal integer not null check (goal between 1 and 1000000),
  coins integer not null default 0 check (coins between 0 and 100000),
  spins integer not null default 0 check (spins between 0 and 100),
  lucky integer not null default 0 check (lucky between 0 and 100),
  gems integer not null default 0 check (gems between 0 and 1000),
  created_at timestamptz not null default now(),
  -- One event per board and week, so one result is never paid twice.
  unique (week, board),
  check (coins + spins + lucky + gems > 0)
);
alter table public.community_events enable row level security;
revoke all on public.community_events from public, anon, authenticated;
grant select on public.community_events to anon, authenticated, service_role;
grant insert (title, board, week, goal, coins, spins, lucky, gems), delete on public.community_events to authenticated;
drop policy if exists events_read on public.community_events;
create policy events_read on public.community_events for select to anon, authenticated using (true);
drop policy if exists events_owner_start on public.community_events;
create policy events_owner_start on public.community_events for insert to authenticated
  with check ((select cv_dev_private.can_manage_player_voice()));
drop policy if exists events_owner_remove on public.community_events;
create policy events_owner_remove on public.community_events for delete to authenticated
  using ((select cv_dev_private.can_manage_player_voice()));

create or replace function cv_dev_private.tidy_up(p_today date default (now() at time zone 'UTC')::date)
returns void
language plpgsql
set search_path = ''
as $$
declare
  this_month date := pg_catalog.date_trunc('month', p_today::timestamp)::date;
  year_end date := make_date(extract(year from p_today)::int, 12, 30);
begin
  -- Award scores compare a period's end with a GM's mark at its start (or their first one after it). Those starts are
  -- a Monday in the last eight days, the 1st of this month or last, and 30 December. Every other mark is never read.
  if to_regclass('cv_dev_private.gm_xp_marks') is not null then
    if year_end > p_today then year_end := (year_end - interval '1 year')::date; end if;
    with starts(day) as (
      values (this_month), ((this_month - interval '1 month')::date), (year_end), ((year_end - interval '1 year')::date)
    ), needed as (
      select distinct g.user_id, coalesce(
        (select max(m.day) from cv_dev_private.gm_xp_marks m where m.user_id = g.user_id and m.day <= s.day),
        (select min(m.day) from cv_dev_private.gm_xp_marks m where m.user_id = g.user_id and m.day > s.day)) as day
      from (select distinct user_id from cv_dev_private.gm_xp_marks) g cross join starts s
    )
    delete from cv_dev_private.gm_xp_marks m
    where m.day < p_today - 8
      and not exists (select 1 from needed n where n.user_id = m.user_id and n.day = m.day);
  end if;
  update public.progress set day_backup = null, day_at = null, week_backup = null, week_at = null
  where updated_at < p_today - interval '120 days' and (day_backup is not null or week_backup is not null);
  delete from public.community_events where week < pg_catalog.to_char(p_today - 120, 'IYYY-"W"IW');
end;
$$;
revoke all on function cv_dev_private.tidy_up(date) from public, anon, authenticated;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('courtvision-tidy-up', '23 3 * * *', 'select cv_dev_private.tidy_up()');

notify pgrst, 'reload schema';
commit;
