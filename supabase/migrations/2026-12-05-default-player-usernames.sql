-- New accounts receive a random, collision-safe default GM name.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare candidate text;
begin
  if coalesce(new.is_anonymous,false) then
    insert into public.profiles (id) values (new.id) on conflict do nothing;
    return new;
  end if;
  for attempt in 1..100 loop
    candidate := 'player' || (1000000 + floor(random()*9000000)::integer)::text;
    if exists(select 1 from public.profiles where lower(username::text)=candidate) then continue; end if;
    -- The existing case-insensitive UNIQUE constraint handles concurrent signups.
    insert into public.profiles (id, username) values (new.id, candidate) on conflict do nothing;
    if found or exists(select 1 from public.profiles where id=new.id) then return new; end if;
  end loop;
  raise exception 'Could not allocate a unique player username';
end $$;
revoke execute on function public.handle_new_user() from public,anon,authenticated;
