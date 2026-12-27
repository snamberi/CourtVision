-- Log in with a GM name and a password. Run once in the Supabase SQL editor; running it again changes nothing.
--
-- What it adds:
--   cv_dev_private.login_tries   counts tries, so nobody can guess passwords by name. It empties itself: a row is
--                                deleted 15 minutes after its first try, and names nobody has get no row at all.
--   cv_login_try()               finds the account behind a name for the game's server, and says when to wait
--   cv_login_ok()                a log in that worked: its tries are forgotten
--   cv_sign_in_ways()            whether Discord sign-in has ever worked, so the game only shows a button that works
--
-- Only the game's server can call the first two (the service key). No player's row is read by, changed for or shown to
-- anyone else, and no password comes anywhere near this file: Supabase Auth checks and keeps those itself.
-- The game works without this file: logging in by name says to use the email instead, until it has run.
begin;

create table if not exists cv_dev_private.login_tries (
  who text primary key,
  tries integer not null default 1,
  since timestamptz not null default now()
);
alter table cv_dev_private.login_tries enable row level security;
revoke all on cv_dev_private.login_tries from public, anon, authenticated;

/* One more try for `p_who`: 0 while it is still allowed, otherwise the seconds left to wait. */
create or replace function cv_dev_private.note_login_try(p_who text, p_most integer) returns integer
language sql security definer set search_path = '' as $$
  insert into cv_dev_private.login_tries as t (who) values (p_who)
  on conflict (who) do update set tries = t.tries + 1
  returning case when t.tries <= p_most then 0 else greatest(1, ceil(extract(epoch from t.since + interval '15 minutes' - now())))::integer end
$$;

create or replace function public.cv_login_try(p_name text, p_from text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  account uuid;
  wait integer;
begin
  delete from cv_dev_private.login_tries where since < now() - interval '15 minutes';
  wait := cv_dev_private.note_login_try('from ' || left(p_from, 64), 40);
  if wait > 0 then return jsonb_build_object('wait', wait, 'all', true); end if;
  -- Names are citext: capitals don't matter, and no two GMs have the same one.
  select p.id into account from public.profiles p where p.username operator(public.=) p_name::public.citext;
  if account is null then return '{}'::jsonb; end if;
  wait := cv_dev_private.note_login_try('gm ' || account, 10);
  if wait > 0 then return jsonb_build_object('wait', wait); end if;
  return (select jsonb_build_object('user', u.id, 'email', u.email) from auth.users u where u.id = account and u.email is not null);
end $$;

create or replace function public.cv_login_ok(p_user uuid, p_from text) returns void
language sql security definer set search_path = '' as $$
  delete from cv_dev_private.login_tries where who = 'gm ' || p_user;
  update cv_dev_private.login_tries set tries = greatest(0, tries - 1) where who = 'from ' || left(p_from, 64);
$$;

create or replace function public.cv_sign_in_ways() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('discord', exists (select 1 from auth.identities where provider = 'discord'))
$$;

revoke all on function cv_dev_private.note_login_try(text, integer) from public, anon, authenticated;
revoke all on function public.cv_login_try(text, text) from public, anon, authenticated;
revoke all on function public.cv_login_ok(uuid, text) from public, anon, authenticated;
revoke all on function public.cv_sign_in_ways() from public, anon, authenticated;
grant execute on function public.cv_login_try(text, text), public.cv_login_ok(uuid, text), public.cv_sign_in_ways() to service_role;

commit;
notify pgrst, 'reload schema';
