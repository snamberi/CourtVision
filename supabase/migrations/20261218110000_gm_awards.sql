begin;

-- GM of the Week, Month and Year: one GM each, by the profile XP gained in that period (the same XP the GM board
-- ranks by, so every mode counts). The award stays on the winner's profile for good.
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

create table public.gm_awards (
  kind text not null check (kind in ('week', 'month', 'year')),
  period text not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  xp_gained bigint not null check (xp_gained > 0),
  starts_on date not null,
  ends_on date not null,
  awarded_at timestamptz not null default now(),
  primary key (kind, period)
);
create index gm_awards_user on public.gm_awards (user_id);
alter table public.gm_awards enable row level security;
revoke all on public.gm_awards from public, anon, authenticated;
grant select on public.gm_awards to anon, authenticated;
create policy "Anyone reads the GM awards" on public.gm_awards for select to anon, authenticated using (true);

-- The awards with each winner's public name tag. Banned accounts drop out of the list.
create view public.lb_gm_awards with (security_invoker = on) as
  select a.kind, a.period, a.user_id, a.xp_gained, a.starts_on, a.ends_on, a.awarded_at,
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
$$;

-- The GM board (lb_gms) leaves out banned accounts and the owner. Ties go to the higher total XP, then the account id.
create function cv_dev_private.give_gm_award(p_kind text, p_period text, p_from date, p_to date)
returns void
language sql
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
  insert into public.gm_awards (kind, period, user_id, xp_gained, starts_on, ends_on)
  select p_kind, p_period, user_id, gained, p_from, p_to from gains
  where gained > 0
  order by gained desc, xp desc, user_id
  limit 1
  on conflict (kind, period) do nothing;
$$;

-- Runs every hour, so a missed run is made up later the same day; marks and awards are only ever written once.
-- Week: Monday 00:00 UTC, for the ISO week that just ended (the weekly boards' reset).
-- Month: the 1st at 00:00 UTC, for the month that just ended.
-- Year: 30 December at 00:00 UTC, for the year since last 30 December.
create function cv_dev_private.run_gm_awards(p_at timestamptz default now())
returns void
language plpgsql
set search_path = ''
as $$
declare
  d date := (p_at at time zone 'UTC')::date;
begin
  perform cv_dev_private.mark_gm_xp(d);
  if extract(isodow from d) = 1 then
    perform cv_dev_private.give_gm_award('week', pg_catalog.to_char(d - 7, 'IYYY-"W"IW'), d - 7, d);
  end if;
  if extract(day from d) = 1 then
    perform cv_dev_private.give_gm_award('month', pg_catalog.to_char(d - 1, 'YYYY-MM'), (d - interval '1 month')::date, d);
  end if;
  if extract(month from d) = 12 and extract(day from d) = 30 then
    perform cv_dev_private.give_gm_award('year', pg_catalog.to_char(d, 'YYYY'), (d - interval '1 year')::date, d);
  end if;
end;
$$;

revoke all on function cv_dev_private.mark_gm_xp(date) from public, anon, authenticated;
revoke all on function cv_dev_private.give_gm_award(text, text, date, date) from public, anon, authenticated;
revoke all on function cv_dev_private.run_gm_awards(timestamptz) from public, anon, authenticated;

select cv_dev_private.run_gm_awards();
select cron.schedule('courtvision-gm-awards', '1 * * * *', 'select cv_dev_private.run_gm_awards()');

commit;
