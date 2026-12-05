-- Require a nonempty, unique GM username for every profile.
-- New accounts receive a random, collision-safe default GM name.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare candidate text;
begin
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

-- Handle any unnamed profiles created before this migration.
do $$
declare p record; candidate text; assigned boolean;
begin
 for p in select id from public.profiles where username is null for update loop
  assigned:=false;
  for attempt in 1..100 loop
   candidate:='player'||(1000000+floor(random()*9000000)::integer)::text;
   begin
    update public.profiles set username=candidate,updated_at=now() where id=p.id and username is null;
    assigned:=true; exit;
   exception when unique_violation then null;
   end;
  end loop;
  if not assigned then raise exception 'Could not allocate a unique username'; end if;
 end loop;
end $$;
alter table public.profiles drop constraint if exists profiles_username_check;
alter table public.profiles add constraint profiles_username_check check(username ~ '^[A-Za-z0-9_]{1,18}$');
alter table public.profiles alter column username set not null;
create or replace function cv_dev_private.edit_player(target_id uuid, operation text, new_name text, reason_text text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare oldrow public.profiles%rowtype; newrow public.profiles%rowtype;
begin
 perform cv_dev_private.require_owner();
 if reason_text is null or length(trim(reason_text))<3 or length(reason_text)>300 then raise exception 'Enter a reason (3–300 characters)' using errcode='22023'; end if;
 select * into oldrow from public.profiles where id=target_id for update;
 if not found or oldrow.role='owner' or exists(select 1 from cv_dev_private.owners where user_id=target_id) then raise exception 'Player cannot be edited' using errcode='22023'; end if;
 if operation='rename' then
   if new_name is null or new_name !~ '^[A-Za-z0-9_]{1,18}$' then raise exception 'Invalid username' using errcode='22023'; end if;
   update public.profiles set username=new_name,updated_at=now() where id=target_id returning * into newrow;
 elsif operation in ('ban','unban') then
   update public.profiles set banned=(operation='ban'),updated_at=now() where id=target_id returning * into newrow;
 else raise exception 'Unsupported edit' using errcode='22023'; end if;
 insert into cv_dev_private.owner_audit(actor,target,action,reason,before_value,after_value)
 values(auth.uid(),target_id,operation,trim(reason_text),jsonb_build_object('username',oldrow.username,'banned',oldrow.banned),jsonb_build_object('username',newrow.username,'banned',newrow.banned));
 return jsonb_build_object('ok',true);
end $$;

notify pgrst,'reload schema';
