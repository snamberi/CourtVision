-- Award Races and Award History (Update 51.2). Paste the whole file into Supabase's SQL Editor and run it. Safe to run again.
--
-- What it adds:
--   * public.cv_award_races(): the GM of the Week, Month and Year races and the Legacy Maker race as they stand right
--     now, worked out when asked from the daily marks that already exist and everyone's current totals. It stores
--     nothing. Only the server may call it; the game reads Cloudflare's copy of the answer (server/awards.ts).
--   * Three small columns on public.gm_awards (one row an award, about 90 a year): who came second, their score and how
--     many GMs were in the race, so Award History can say how close each one was. About 3 KB a year in all.
-- How awards are scored and when they are given stays exactly the same.
begin;

alter table public.gm_awards
  add column if not exists runner_up uuid references public.profiles(id) on delete set null,
  add column if not exists runner_up_value bigint,
  add column if not exists field int;

create or replace view public.lb_gm_awards with (security_invoker = on) as
  select a.kind, a.period, a.place, a.user_id, a.value, a.detail, a.starts_on, a.ends_on, a.awarded_at,
         p.username, p.title, p.icon, p.color, p.avatar,
         r.username as runner_up, a.runner_up_value, a.field
  from public.gm_awards a join public.profiles p on p.id = a.user_id
  left join public.profiles r on r.id = a.runner_up and not r.banned
  where p.username is not null and not p.banned;
grant select on public.lb_gm_awards to anon, authenticated;

-- The same winners as before, now with second place and the size of the race.
create or replace function cv_dev_private.give_gm_award(p_kind text, p_period text, p_from date, p_to date)
returns void
language sql
set search_path = ''
as $$
  with race as materialized (select * from cv_dev_private.gm_award_scores(p_from, p_to))
  insert into public.gm_awards (kind, period, place, user_id, value, detail, starts_on, ends_on, runner_up, runner_up_value, field)
  select p_kind, p_period, 1, g.user_id, greatest(1, round(g.score * 100))::bigint, g.detail, p_from, p_to,
         s.user_id, round(s.score * 100)::bigint, (select count(*) from race)::int
  from race g left join race s on s.pos = 2 where g.pos = 1
  on conflict do nothing;
$$;

create or replace function cv_dev_private.give_all_gm_teams(p_period text, p_from date, p_to date)
returns void
language sql
set search_path = ''
as $$
  with race as materialized (select * from cv_dev_private.gm_award_scores(p_from, p_to))
  insert into public.gm_awards (kind, period, place, user_id, value, detail, starts_on, ends_on, field)
  select 'all-gm-' || ((g.pos - 1) / 5 + 1), p_period, ((g.pos - 1) % 5 + 1)::int, g.user_id, greatest(1, round(g.score * 100))::bigint, g.detail, p_from, p_to,
         (select count(*) from race)::int
  from race g where g.pos <= 15
  on conflict do nothing;
$$;

-- The careers in a month's Legacy Maker race, best first: the order the award goes by.
create or replace function cv_dev_private.legacy_race(p_from date, p_to date)
returns table (user_id uuid, career_id text, name text, legacy bigint, pos bigint)
language sql
stable
set search_path = ''
as $$
  select c.user_id, c.career_id::text, c.name::text, c.legacy::bigint, row_number() over (order by c.legacy desc, s.first_seen, c.user_id)
  from public.lb_players c
  join cv_dev_private.career_first_seen s on s.user_id = c.user_id and s.career_id = c.career_id
  where s.first_seen >= p_from::timestamp at time zone 'UTC' and s.first_seen < p_to::timestamp at time zone 'UTC' and c.legacy > 0;
$$;

-- Second place is the best career of another GM.
create or replace function cv_dev_private.give_legacy_maker(p_period text, p_from date, p_to date)
returns void
language sql
set search_path = ''
as $$
  with race as materialized (select * from cv_dev_private.legacy_race(p_from, p_to))
  insert into public.gm_awards (kind, period, place, user_id, value, detail, starts_on, ends_on, runner_up, runner_up_value, field)
  select 'legacy', p_period, 1, w.user_id, w.legacy, w.name, p_from, p_to, s.user_id, s.legacy, (select count(distinct user_id) from race)::int
  from race w
  left join lateral (select r.user_id, r.legacy from race r where r.user_id <> w.user_id order by r.pos limit 1) s on true
  where w.pos = 1
  on conflict do nothing;
$$;

-- Awards given before this file ran, while the marks they were scored from are still there (about eight days).
do $$
declare a record;
begin
  for a in select * from public.gm_awards where field is null and kind <> 'legacy' loop
    update public.gm_awards g set
      field = nullif((select count(*) from cv_dev_private.gm_award_scores(a.starts_on, a.ends_on)), 0)::int,
      runner_up = s.user_id, runner_up_value = round(s.score * 100)::bigint
    from (select 1) one left join (select * from cv_dev_private.gm_award_scores(a.starts_on, a.ends_on)) s
      on s.pos = 2 and a.kind in ('week', 'month', 'year')
    where g.kind = a.kind and g.period = a.period and g.place = a.place;
  end loop;
  for a in select * from public.gm_awards where field is null and kind = 'legacy' loop
    update public.gm_awards g set
      field = nullif((select count(distinct r.user_id) from cv_dev_private.legacy_race(a.starts_on, a.ends_on) r), 0)::int,
      runner_up = s.user_id, runner_up_value = s.legacy
    from (select 1) one left join (
      select r.user_id, r.legacy from cv_dev_private.legacy_race(a.starts_on, a.ends_on) r where r.user_id <> a.user_id order by r.pos limit 1) s on true
    where g.kind = a.kind and g.period = a.period and g.place = a.place;
  end loop;
end;
$$;

-- Everyone's totals this minute, counted exactly as mark_gm_xp counts them for the daily marks, plus how many of this
-- week's boards each GM leads (a board counts as a win once its week is over and at least 3 GMs played it).
create or replace function cv_dev_private.gm_totals_now()
returns table (user_id uuid, xp bigint, trophies bigint, ranked bigint, weekly_wins bigint, boards_led bigint)
language sql
stable
set search_path = ''
as $$
  with clock as (
    select pg_catalog.to_char((now() at time zone 'UTC')::date, 'IYYY-"W"IW') as this_week
  ), boards as (
    select w.board, w.week, max(w.score) as top
    from public.lb_weekly w join public.lb_gms g on g.id = w.user_id
    where w.week <= (select this_week from clock)
    group by w.board, w.week having count(*) >= 3
  ), wins as (
    select w.user_id, count(*) filter (where w.week < c.this_week) as won, count(*) filter (where w.week = c.this_week) as led
    from public.lb_weekly w join boards b on b.board = w.board and b.week = w.week and w.score = b.top cross join clock c
    group by w.user_id
  ), ranked as (
    select e.user_id, sum(e.points)::bigint as n from public.ranked_events e group by e.user_id
  )
  select g.id, coalesce(g.xp, 0)::bigint,
         case when jsonb_typeof(g.stats -> 'trophies') = 'number' then greatest(0, floor((g.stats ->> 'trophies')::numeric))::bigint else 0 end,
         coalesce(r.n, 0)::bigint, coalesce(w.won, 0)::bigint, coalesce(w.led, 0)::bigint
  from public.lb_gms g
  left join ranked r on r.user_id = g.id
  left join wins w on w.user_id = g.id;
$$;

-- The races as one answer: up to 100 GMs in each, their place at the last daily mark (00:00 UTC), and the top five's
-- score at each daily mark of the last week. A GM without a mark yet joins the race at the next one.
create or replace function public.cv_award_races()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with clock as (
    select (now() at time zone 'UTC')::date as today,
           (select max(m.day) from cv_dev_private.gm_xp_marks m) as snap,
           (select min(m.day) from cv_dev_private.gm_xp_marks m) as oldest
  ), year_start as (
    select case when c.today >= make_date(extract(year from c.today)::int, 12, 30) then make_date(extract(year from c.today)::int, 12, 30)
                else make_date(extract(year from c.today)::int - 1, 12, 30) end as day from clock c
  ), spans as (
    select 'week' as kind, pg_catalog.date_trunc('week', c.today::timestamp)::date as from_day, (pg_catalog.date_trunc('week', c.today::timestamp) + interval '7 days')::date as to_day from clock c
    union all select 'month', pg_catalog.date_trunc('month', c.today::timestamp)::date, (pg_catalog.date_trunc('month', c.today::timestamp) + interval '1 month')::date from clock c
    union all select 'year', y.day, (y.day + interval '1 year')::date from year_start y
  ), totals as materialized (
    select * from cv_dev_private.gm_totals_now()
  ), gains as materialized (
    select s.kind, t.user_id, greatest(0, t.xp - b.xp) as xp, greatest(0, t.trophies - b.trophies) as tr,
           greatest(0, t.ranked - b.ranked) as rp, greatest(0, t.weekly_wins - b.weekly_wins) as ww
    from spans s cross join totals t cross join lateral (
      select m.* from (
        (select m1.* from cv_dev_private.gm_xp_marks m1 where m1.user_id = t.user_id and m1.day <= s.from_day order by m1.day desc limit 1)
        union all
        (select m2.* from cv_dev_private.gm_xp_marks m2 where m2.user_id = t.user_id and m2.day > s.from_day order by m2.day limit 1)
      ) m order by (m.day <= s.from_day) desc limit 1
    ) b
  ), best as (
    select g.kind, max(g.xp) as xp, max(g.tr) as tr, max(g.rp) as rp, max(g.ww) as ww from gains g group by g.kind
  ), scored as (
    select g.*, coalesce(45 * g.xp::numeric / nullif(b.xp, 0), 0) + coalesce(45 * g.tr::numeric / nullif(b.tr, 0), 0)
        + coalesce(8 * g.rp::numeric / nullif(b.rp, 0), 0) + coalesce(2 * g.ww::numeric / nullif(b.ww, 0), 0) as score
    from gains g join best b on b.kind = g.kind
  ), race as materialized (
    select s.*, row_number() over (partition by s.kind order by s.score desc, s.xp desc, s.user_id) as pos,
           count(*) over (partition by s.kind) as players
    from scored s where s.score > 0
  ), grid as materialized (
    select s.kind, s.from_day, d.day::date as day, d.day::date = c.snap as latest
    from spans s cross join clock c
    cross join lateral pg_catalog.generate_series(greatest(s.from_day + 1, c.snap - 6)::timestamp, c.snap::timestamp, interval '1 day') d(day)
  ), marked as materialized (
    select g.kind, g.day, g.latest, h.user_id, h.score, h.pos from grid g cross join lateral cv_dev_private.gm_award_scores(g.from_day, g.day) h
  ), past as materialized (
    select m.* from marked m join race r on r.kind = m.kind and r.user_id = m.user_id and (r.pos <= 5 or (r.pos <= 100 and m.latest))
  ), careers as materialized (
    select l.*, count(*) over () as entries from spans s cross join lateral cv_dev_private.legacy_race(s.from_day, s.to_day) l where s.kind = 'month'
  ), people as materialized (
    select p.id, (row_number() over (order by p.id) - 1)::int as n, jsonb_strip_nulls(jsonb_build_object(
      'id', p.id, 'u', p.username, 'i', p.icon, 'c', p.color, 't', nullif(p.title, ''), 'a', p.avatar, 'l', nullif(t.boards_led, 0))) as card
    from public.profiles p left join totals t on t.user_id = p.id
    where p.id in (select r.user_id from race r where r.pos <= 100 union select c.user_id from careers c where c.pos <= 10)
  )
  select jsonb_build_object(
    'at', pg_catalog.to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'snap', c.snap,
    'gms', coalesce((select jsonb_agg(p.card order by p.n) from people p), '[]'::jsonb),
    'races', (select jsonb_object_agg(s.kind, jsonb_build_object(
        'from', s.from_day, 'to', s.to_day, 'since', greatest(s.from_day, c.oldest),
        'players', coalesce((select max(r.players) from race r where r.kind = s.kind), 0),
        'best', (select jsonb_build_array(b.xp, b.tr, b.rp, b.ww) from best b where b.kind = s.kind),
        -- GM, score x 100, XP, trophies, Ranked points, weekly wins, place at the last daily mark
        'rows', coalesce((select jsonb_agg(jsonb_build_array(p.n, round(r.score * 100)::int, r.xp, r.tr, r.rp, r.ww, h.pos) order by r.pos)
          from race r join people p on p.id = r.user_id left join past h on h.kind = r.kind and h.user_id = r.user_id and h.latest
          where r.kind = s.kind and r.pos <= 100), '[]'::jsonb),
        -- The top five's score x 100 at each daily mark, oldest first
        'days', coalesce((select jsonb_agg(d.day order by d.day) from grid d where d.kind = s.kind), '[]'::jsonb),
        'lines', coalesce((select jsonb_agg(x.points order by x.pos) from (
            select r.pos, (select jsonb_agg(coalesce(round(h.score * 100)::int, 0) order by d.day)
              from grid d left join past h on h.kind = d.kind and h.user_id = r.user_id and h.day = d.day where d.kind = s.kind) as points
            from race r where r.kind = s.kind and r.pos <= 5) x where x.points is not null), '[]'::jsonb)))
      from spans s),
    'legacy', (select jsonb_build_object('from', s.from_day, 'to', s.to_day,
        'players', coalesce((select max(k.entries) from careers k), 0),
        'gms', (select count(distinct k.user_id) from careers k),
        -- GM, Legacy, the player's name
        'rows', coalesce((select jsonb_agg(jsonb_build_array(p.n, k.legacy, k.name) order by k.pos) from careers k join people p on p.id = k.user_id where k.pos <= 10), '[]'::jsonb))
      from spans s where s.kind = 'month'))
  from clock c;
$$;

revoke all on function cv_dev_private.legacy_race(date, date) from public, anon, authenticated;
revoke all on function cv_dev_private.gm_totals_now() from public, anon, authenticated;
revoke all on function cv_dev_private.give_gm_award(text, text, date, date) from public, anon, authenticated;
revoke all on function cv_dev_private.give_all_gm_teams(text, date, date) from public, anon, authenticated;
revoke all on function cv_dev_private.give_legacy_maker(text, date, date) from public, anon, authenticated;
revoke all on function public.cv_award_races() from public, anon, authenticated;
grant execute on function public.cv_award_races() to service_role;

notify pgrst, 'reload schema';
commit;
