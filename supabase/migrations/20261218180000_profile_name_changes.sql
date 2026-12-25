-- Update 51 profile edit mode: a player can change their own GM name once every 30 days.
-- Safe to run while main is live: it adds one column, one trigger and one read function, and changes no data.
--  * The limit applies only when a signed-in player renames their own profile. The game owner, the owner's player tools
--    (cv_dev_private.edit_player), the server and new-account setup are not limited.
--  * Swapping the generated playerNNNNNNN name for your first real one is free and doesn't start the wait.
--  * Players who renamed before this runs have no recorded change, so their next change is open.
--  * The same blocked words as the app (src/lib/names.ts) are refused here too, so no client can skip the check.

alter table public.profiles add column if not exists username_changed_at timestamptz;
-- Players can't write it: the column grant on profiles stays (username, title, frame, icon, color, updated_at).

create or replace function public.profiles_name_change_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  flat text;
  wait_until timestamptz;
begin
  if new.username is not distinct from old.username then return new; end if;
  if auth.uid() is distinct from old.id then return new; end if;

  flat := regexp_replace(lower(new.username::text), '[^a-z]', '', 'g');
  if flat ~ '(fuck|shit|cunt|nigg|fag|bitch|whore|rape|nazi|hitler|slut|retard|penis|vagina|porn)' then
    raise exception 'name_blocked' using errcode = 'P0001';
  end if;

  -- The game owner isn't limited.
  if old.role = 'owner' or exists(select 1 from cv_dev_private.owners o where o.user_id = old.id) then return new; end if;

  if old.username_changed_at is not null then
    wait_until := old.username_changed_at + interval '30 days';
    if wait_until > now() then
      raise exception 'name_change_wait:%', to_char(wait_until at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
        using errcode = 'P0001', hint = 'A GM name can change once every 30 days.';
    end if;
  end if;

  if old.username_changed_at is null and old.username::text ~ '^player[1-9][0-9]{6}$' then return new; end if;
  new.username_changed_at := now();
  return new;
end $$;
revoke execute on function public.profiles_name_change_guard() from public, anon, authenticated;

drop trigger if exists profiles_name_change_guard on public.profiles;
create trigger profiles_name_change_guard before update of username on public.profiles
  for each row execute function public.profiles_name_change_guard();

-- Your own status, for the edit mode: when the name last changed, when the next change opens, and whether the
-- next one is the free first pick.
create or replace function public.my_name_change() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'changed_at', p.username_changed_at,
    'next_at', case when p.username_changed_at + interval '30 days' > now() then p.username_changed_at + interval '30 days' end,
    'first_free', p.username_changed_at is null and p.username::text ~ '^player[1-9][0-9]{6}$')
  from public.profiles p where p.id = auth.uid();
$$;
revoke execute on function public.my_name_change() from public, anon;
grant execute on function public.my_name_change() to authenticated;

notify pgrst, 'reload schema';
