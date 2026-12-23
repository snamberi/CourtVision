-- Update 51: the GM of the Week race so far. The top three and your own place, with the gains behind each score,
-- from this week's Monday 00:00 UTC to the latest hourly mark. Read-only; awards are still given by run_gm_awards.
begin;

create function public.cv_gm_award_race()
returns jsonb language sql stable security definer set search_path='' as $$
  with span as (
    select date_trunc('week', now() at time zone 'UTC')::date as from_day,
           coalesce((select max(day) from cv_dev_private.gm_xp_marks), (now() at time zone 'UTC')::date) as to_day
  ), race as (
    select s.*, p.username from span, cv_dev_private.gm_award_scores(span.from_day, span.to_day) s
    join public.profiles p on p.id = s.user_id
  )
  select jsonb_build_object(
    'from', (select from_day from span), 'to', (select to_day from span), 'players', (select count(*) from race),
    'top', coalesce((select jsonb_agg(jsonb_build_object('place', pos, 'username', username, 'score', round(score, 1), 'detail', detail) order by pos)
                     from race where pos <= 3), '[]'::jsonb),
    'me', (select jsonb_build_object('place', pos, 'score', round(score, 1), 'detail', detail) from race where user_id = auth.uid()))
$$;
revoke all on function public.cv_gm_award_race() from public, anon, authenticated;
grant execute on function public.cv_gm_award_race() to authenticated;

commit;
