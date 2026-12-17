-- Separate the tougher 82-0 competitions without replacing any legacy scores.
alter table public.weekly_scores drop constraint if exists weekly_scores_board_check;
alter table public.weekly_scores add constraint weekly_scores_board_check
  check (board in ('rebuild', 'career', 'hunt', 'perfect', 'category', 'guess', 'hilo', 'bracket', 'perfect_hard', 'category_hard'));

-- Do not admit new scores to the wrong weekly period, including from a stale sync server.
-- NOT VALID preserves pre-migration rows intact; the read views below hide wrong-period rows.
alter table public.weekly_scores drop constraint if exists weekly_scores_perfect_rules_week_check;
alter table public.weekly_scores add constraint weekly_scores_perfect_rules_week_check
  check ((board not in ('perfect', 'category') or week < '2026-W52')
     and (board not in ('perfect_hard', 'category_hard') or week >= '2026-W52')) not valid;

create or replace view public.lb_weekly with (security_invoker = on) as
  select w.*, p.username, p.title, p.icon, p.color, p.avatar from public.weekly_scores w join public.profiles p on p.id = w.user_id
  where p.username is not null and not p.banned and p.role is distinct from 'owner'
    and (w.board not in ('perfect', 'category') or w.week < '2026-W52')
    and (w.board not in ('perfect_hard', 'category_hard') or w.week >= '2026-W52');

create or replace view public.lb_club_weekly with (security_invoker = on) as
  with s as (
    select w.board, w.week, w.user_id, w.score, max(w.score) over (partition by w.board, w.week) as top
    from public.weekly_scores w join public.profiles p on p.id = w.user_id where not p.banned and p.role is distinct from 'owner'
    and (w.board not in ('perfect', 'category') or w.week < '2026-W52')
    and (w.board not in ('perfect_hard', 'category_hard') or w.week >= '2026-W52')
  )
  select m.club_id, c.name, c.tag, c.badge, c.color, s.week,
    sum(round(100.0 * greatest(s.score, 0) / greatest(s.top, 1)))::int as points, count(distinct s.user_id)::int as players, c.flag
  from s join public.club_members m on m.user_id = s.user_id join public.clubs c on c.id = m.club_id
  group by m.club_id, c.name, c.tag, c.badge, c.color, s.week, c.flag;

create or replace view public.lb_club_members with (security_invoker = on) as
  with s as (
    select w.board, w.week, w.user_id, w.score, max(w.score) over (partition by w.board, w.week) as top
    from public.weekly_scores w join public.profiles p on p.id = w.user_id where not p.banned and p.role is distinct from 'owner'
    and (w.board not in ('perfect', 'category') or w.week < '2026-W52')
    and (w.board not in ('perfect_hard', 'category_hard') or w.week >= '2026-W52')
  )
  select m.club_id, m.user_id, m.joined_at, p.username, p.title, p.icon, p.color, p.avatar, p.level, p.xp, s.week,
    coalesce(sum(round(100.0 * greatest(s.score, 0) / greatest(s.top, 1))), 0)::int as points
  from public.club_members m join public.profiles p on p.id = m.user_id
  left join s on s.user_id = m.user_id
  where p.username is not null and not p.banned
  group by m.club_id, m.user_id, m.joined_at, p.username, p.title, p.icon, p.color, p.avatar, p.level, p.xp, s.week;
