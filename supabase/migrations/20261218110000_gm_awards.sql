begin;

-- GM awards, kept on the winner's profile for good:
--   GM of the Week, Month and Year: one GM each, by the profile XP gained in that period (the same XP the GM board
--   ranks by, so every mode counts).
--   All-GM First, Second and Third Teams: five GMs each, places 1-5, 6-10 and 11-15 by XP gained that year.
--   Legacy Maker: one GM each month, whose Career player first reached the server that month with the highest Legacy.
create extension if not exists pg_cron with schema pg_catalog;
create schema if not exists cv_dev_private;

-- Each GM's profile XP at the first run of every UTC day. Two marks give the XP gained between them. A GM who has no
-- mark before the period starts counts from their first mark inside it, so progress brought in from before doesn't count.
create table cv_dev_private.gm_xp_marks (
  day date not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  xp bigint not null,
  primary key (day, user_id)
);
create index gm_xp_marks_user on cv_dev_private.gm_xp_marks (user_id, day);
alter table cv_dev_private.gm_xp_marks enable row level security;
revoke all on cv_dev_private.gm_xp_marks from public, anon, authenticated;

-- When the server first saw each retired Career player. A sync rewrites created_players.retired_at from the device,
-- so Legacy Maker goes by this instead.
create table cv_dev_private.career_first_seen (
  user_id uuid not null references public.profiles(id) on delete cascade,
  career_id text not null,
  first_seen timestamptz not null,
  primary key (user_id, career_id)
);
create index career_first_seen_at on cv_dev_private.career_first_seen (first_seen);
alter table cv_dev_private.career_first_seen enable row level security;
revoke all on cv_dev_private.career_first_seen from public, anon, authenticated;
-- Players retired before this update keep the date they were recorded with.
insert into cv_dev_private.career_first_seen (user_id, career_id, first_seen)
select c.user_id, c.career_id, least(c.retired_at, now()) from public.created_players c where c.user_id is not null
on conflict do nothing;

create table public.gm_awards (
  kind text not null check (kind in ('week', 'month', 'year', 'all-gm-1', 'all-gm-2', 'all-gm-3', 'legacy')),
  period text not null,
  place int not null default 1 check (place between 1 and 5),
  user_id uuid not null references public.profiles(id) on delete cascade,
  -- XP gained in the period, or the Legacy score for Legacy Maker.
  value bigint not null check (value > 0),
  -- Legacy Maker: the Career player's name.
  detail text,
  starts_on date not null,
  ends_on date not null,
  awarded_at timestamptz not null default now(),
  primary key (kind, period, place)
);
create index gm_awards_user on public.gm_awards (user_id);
alter table public.gm_awards enable row level security;
revoke all on public.gm_awards from public, anon, authenticated;
grant select on public.gm_awards to anon, authenticated;
create policy "Anyone reads the GM awards" on public.gm_awards for select to anon, authenticated using (true);

-- The awards with each winner's public name tag. Banned accounts drop out of the list.
create view public.lb_gm_awards with (security_invoker = on) as
  select a.kind, a.period, a.place, a.user_id, a.value, a.detail, a.starts_on, a.ends_on, a.awarded_at,
         p.username, p.title, p.icon, p.color, p.avatar
  from public.gm_awards a join public.profiles p on p.id = a.user_id
  where p.username is not null and not p.banned;
grant select on public.lb_gm_awards to anon, authenticated;

create function cv_dev_private.mark_gm_xp(p_day date)
returns void
language sql
set search_path = ''
as $$
  insert into cv_dev_private.gm_xp_marks (day, user_id, xp)
  select p_day, g.id, coalesce(g.xp, 0)::bigint from public.lb_gms g
  on conflict (day, user_id) do nothing;
  insert into cv_dev_private.career_first_seen (user_id, career_id, first_seen)
  select c.user_id, c.career_id, now() from public.created_players c where c.user_id is not null
  on conflict do nothing;
$$;

-- XP gained from p_from to p_to, best first. The GM board (lb_gms) leaves out banned accounts and the owner. Ties go
-- to the higher total XP, then the account id.
create function cv_dev_private.gm_xp_gains(p_from date, p_to date)
returns table (user_id uuid, gained bigint, pos bigint)
language sql
stable
set search_path = ''
as $$
  with gains as (
    select e.user_id, e.xp,
      e.xp - coalesce(
        (select b.xp from cv_dev_private.gm_xp_marks b where b.user_id = e.user_id and b.day <= p_from order by b.day desc limit 1),
        (select b.xp from cv_dev_private.gm_xp_marks b where b.user_id = e.user_id and b.day > p_from and b.day <= p_to order by b.day limit 1)
      ) as gained
    from cv_dev_private.gm_xp_marks e
    join public.lb_gms g on g.id = e.user_id
    where e.day = p_to
  )
  select g.user_id, g.gained, row_number() over (order by g.gained desc, g.xp desc, g.user_id)
  from gains g where g.gained > 0;
$$;

create function cv_dev_private.give_gm_award(p_kind text, p_period text, p_from date, p_to date)
returns void
language sql
set search_path = ''
as $$
  insert into public.gm_awards (kind, period, place, user_id, value, starts_on, ends_on)
  select p_kind, p_period, 1, g.user_id, g.gained, p_from, p_to
  from cv_dev_private.gm_xp_gains(p_from, p_to) g where g.pos = 1
  on conflict do nothing;
$$;

-- All-GM teams need 15 GMs with XP gained; a short year fills the teams it can, in order.
create function cv_dev_private.give_all_gm_teams(p_period text, p_from date, p_to date)
returns void
language sql
set search_path = ''
as $$
  insert into public.gm_awards (kind, period, place, user_id, value, starts_on, ends_on)
  select 'all-gm-' || ((g.pos - 1) / 5 + 1), p_period, ((g.pos - 1) % 5 + 1)::int, g.user_id, g.gained, p_from, p_to
  from cv_dev_private.gm_xp_gains(p_from, p_to) g where g.pos <= 15
  on conflict do nothing;
$$;

-- lb_players is the Legacy board: no owner, no banned accounts, no Create Anything, Rookie or Your Player careers.
create function cv_dev_private.give_legacy_maker(p_period text, p_from date, p_to date)
returns void
language sql
set search_path = ''
as $$
  insert into public.gm_awards (kind, period, place, user_id, value, detail, starts_on, ends_on)
  select 'legacy', p_period, 1, c.user_id, c.legacy, c.name, p_from, p_to
  from public.lb_players c
  join cv_dev_private.career_first_seen s on s.user_id = c.user_id and s.career_id = c.career_id
  where s.first_seen >= p_from::timestamp at time zone 'UTC' and s.first_seen < p_to::timestamp at time zone 'UTC' and c.legacy > 0
  order by c.legacy desc, s.first_seen, c.user_id
  limit 1
  on conflict do nothing;
$$;

-- Runs every hour, so a missed run is made up later the same day; marks and awards are only ever written once.
-- Week: Monday 00:00 UTC, for the ISO week that just ended (the weekly boards' reset).
-- Month and Legacy Maker: the 1st at 00:00 UTC, for the month that just ended.
-- Year and All-GM teams: 30 December at 00:00 UTC, for the year since last 30 December.
create function cv_dev_private.run_gm_awards(p_at timestamptz default now())
returns void
language plpgsql
set search_path = ''
as $$
declare
  d date := (p_at at time zone 'UTC')::date;
  last_month date := (d - interval '1 month')::date;
  last_year date := (d - interval '1 year')::date;
begin
  perform cv_dev_private.mark_gm_xp(d);
  if extract(isodow from d) = 1 then
    perform cv_dev_private.give_gm_award('week', pg_catalog.to_char(d - 7, 'IYYY-"W"IW'), d - 7, d);
  end if;
  if extract(day from d) = 1 then
    perform cv_dev_private.give_gm_award('month', pg_catalog.to_char(last_month, 'YYYY-MM'), last_month, d);
    perform cv_dev_private.give_legacy_maker(pg_catalog.to_char(last_month, 'YYYY-MM'), last_month, d);
  end if;
  if extract(month from d) = 12 and extract(day from d) = 30 then
    perform cv_dev_private.give_gm_award('year', pg_catalog.to_char(d, 'YYYY'), last_year, d);
    perform cv_dev_private.give_all_gm_teams(pg_catalog.to_char(d, 'YYYY'), last_year, d);
  end if;
end;
$$;

revoke all on function cv_dev_private.mark_gm_xp(date) from public, anon, authenticated;
revoke all on function cv_dev_private.gm_xp_gains(date, date) from public, anon, authenticated;
revoke all on function cv_dev_private.give_gm_award(text, text, date, date) from public, anon, authenticated;
revoke all on function cv_dev_private.give_all_gm_teams(text, date, date) from public, anon, authenticated;
revoke all on function cv_dev_private.give_legacy_maker(text, date, date) from public, anon, authenticated;
revoke all on function cv_dev_private.run_gm_awards(timestamptz) from public, anon, authenticated;

select cv_dev_private.run_gm_awards();
select cron.schedule('courtvision-gm-awards', '1 * * * *', 'select cv_dev_private.run_gm_awards()');

commit;
