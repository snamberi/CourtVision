-- Friends and following (Update 51.2). Run once in the Supabase SQL editor; running it again changes nothing.
--
-- What it adds:
--   gm_blocks          who you blocked: one small row per block, readable only by you
--   cv_block_gm()      blocks a GM (both follows end) or lets them back
--   "remove follower"  you may delete a follow made to you, not only your own
--   follows_guard      no follows across a block, at most 200 follows per GM and 40 new ones an hour
--   follows_target     finds "who follows me" without reading the whole table
--
-- No row is changed or removed. public.follows is shared with Ninefold's other games: its columns, its data and its
-- existing rules stay as they are, so reading, following and unfollowing there work as before.
-- The game works without this file: only Block and Remove follower are left out until it has run.
begin;

create table if not exists public.gm_blocks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  primary key (user_id, target_id),
  check (user_id <> target_id)
);
alter table public.gm_blocks enable row level security;
revoke all on public.gm_blocks from anon, authenticated;
grant select on public.gm_blocks to authenticated;
drop policy if exists "own blocks" on public.gm_blocks;
create policy "own blocks" on public.gm_blocks for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.cv_block_gm(p_target uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if p_target is null or p_target = me then raise exception 'Pick another GM.'; end if;
  if not p_on then
    delete from public.gm_blocks where user_id = me and target_id = p_target;
    return;
  end if;
  if (select count(*) from public.gm_blocks where user_id = me) >= 200 then raise exception 'You have blocked 200 GMs. Unblock someone first.'; end if;
  if not exists (select 1 from public.profiles where id = p_target) then raise exception 'That GM is not here any more.'; end if;
  insert into public.gm_blocks (user_id, target_id) values (me, p_target) on conflict do nothing;
  delete from public.follows where (user_id = me and target_id = p_target) or (user_id = p_target and target_id = me);
end $$;
revoke all on function public.cv_block_gm(uuid, boolean) from public, anon, authenticated;
grant execute on function public.cv_block_gm(uuid, boolean) to authenticated;

-- Beside the existing "unfollow" rule (your own follows): the follows made to you.
drop policy if exists "remove follower" on public.follows;
create policy "remove follower" on public.follows for delete to authenticated using ((select auth.uid()) = target_id);

create index if not exists follows_target on public.follows (target_id);

create or replace function public.follows_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- The time is the server's, so nobody can make a follow that always looks new.
  new.created_at := now();
  -- Already following: let the insert end as the duplicate it is.
  if exists (select 1 from public.follows where user_id = new.user_id and target_id = new.target_id) then return new; end if;
  if exists (select 1 from public.gm_blocks where user_id = new.user_id and target_id = new.target_id) then
    raise exception 'You blocked this GM. Unblock them first.';
  end if;
  if exists (select 1 from public.gm_blocks where user_id = new.target_id and target_id = new.user_id) then
    raise exception 'You can''t follow this GM.';
  end if;
  if (select count(*) from public.follows where user_id = new.user_id) >= 200 then
    raise exception 'You follow 200 GMs, the most there is. Unfollow someone first.';
  end if;
  if (select count(*) from public.follows where user_id = new.user_id and created_at > now() - interval '1 hour') >= 40 then
    raise exception 'That''s a lot of follows at once. Try again in an hour.';
  end if;
  return new;
end $$;
revoke all on function public.follows_guard() from public, anon, authenticated;
drop trigger if exists follows_guard on public.follows;
create trigger follows_guard before insert on public.follows for each row execute function public.follows_guard();

commit;
