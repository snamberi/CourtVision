-- Update 51: a GM's best finished Ranked month, shown as a badge on their public profile. Only finalized seasons
-- count, and only the place, field size, points and month are shared (not points by mode).
begin;

create function public.cv_ranked_best_finish(p_user uuid)
returns table(season text, place int, players int, points int) language sql stable security definer set search_path='' as $$
  select r.season, coalesce(r.best_place, r.place), r.players, r.points
  from public.ranked_season_recaps r join public.profiles p on p.id = r.user_id
  where r.user_id = p_user and r.finalized and not coalesce(p.banned, false)
  order by coalesce(r.best_place, r.place), r.points desc, r.season desc limit 1
$$;
revoke all on function public.cv_ranked_best_finish(uuid) from public, anon, authenticated;
grant execute on function public.cv_ranked_best_finish(uuid) to anon, authenticated;

commit;
