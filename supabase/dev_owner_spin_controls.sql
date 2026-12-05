-- Owner-only personal test luck. Apply after dev_console_v2.sql.
begin;
create table if not exists cv_dev_private.owner_luck (
 user_id uuid primary key references auth.users(id) on delete cascade,
 percent numeric(11,2) not null check(percent>=0 and percent<=100000000),
 updated_at timestamptz not null default now()
);
-- Upgrade the installed owner luck settings; keep existing values.
alter table cv_dev_private.owner_luck alter column percent type numeric(11,2);
alter table cv_dev_private.owner_luck drop constraint if exists owner_luck_percent_check;
alter table cv_dev_private.owner_luck add constraint owner_luck_percent_check check(percent>=0 and percent<=100000000);
alter table cv_dev_private.owner_luck enable row level security;
revoke all on cv_dev_private.owner_luck from public,anon,authenticated;
create or replace function cv_dev_private.get_owner_luck()
returns numeric language plpgsql stable security definer set search_path='' as $$
declare v numeric;
begin
 perform cv_dev_private.require_owner();
 select percent into v from cv_dev_private.owner_luck where user_id=auth.uid();
 return v;
end $$;
revoke all on function cv_dev_private.get_owner_luck() from public,anon,authenticated;
grant execute on function cv_dev_private.get_owner_luck() to authenticated;
create or replace function public.cv_dev_get_luck()
returns numeric language sql stable security invoker set search_path='' as $$select cv_dev_private.get_owner_luck()$$;
revoke all on function public.cv_dev_get_luck() from public,anon,authenticated;
grant execute on function public.cv_dev_get_luck() to authenticated;

create or replace function cv_dev_private.set_owner_luck(luck_percent numeric)
returns numeric language plpgsql security definer set search_path='' as $$
declare old_value numeric; new_value numeric;
begin
 perform cv_dev_private.require_owner();
 if luck_percent is not null and (luck_percent<0 or luck_percent>100000000 or luck_percent='NaN'::numeric) then
   raise exception 'Luck must be between 0 and 100000000 percent' using errcode='22023';
 end if;
 -- Serialize changes for this owner; record exact before/after values.
 perform 1 from cv_dev_private.owners where user_id=auth.uid() for update;
 select percent into old_value from cv_dev_private.owner_luck where user_id=auth.uid();
 if luck_percent is null then
   delete from cv_dev_private.owner_luck where user_id=auth.uid();
 else
   insert into cv_dev_private.owner_luck(user_id,percent) values(auth.uid(),round(luck_percent,2))
   on conflict(user_id) do update set percent=excluded.percent,updated_at=now()
   returning percent into new_value;
 end if;
 if old_value is distinct from new_value then
   insert into cv_dev_private.owner_audit(actor,target,action,reason,before_value,after_value)
   values(auth.uid(),auth.uid(),'luck_override','Owner personal testing',jsonb_build_object('percent',old_value),jsonb_build_object('percent',new_value));
 end if;
 return new_value;
end $$;
revoke all on function cv_dev_private.set_owner_luck(numeric) from public,anon,authenticated;
grant execute on function cv_dev_private.set_owner_luck(numeric) to authenticated;
create or replace function public.cv_dev_set_luck(luck_percent numeric)
returns numeric language sql security invoker set search_path='' as $$select cv_dev_private.set_owner_luck(luck_percent)$$;
revoke all on function public.cv_dev_set_luck(numeric) from public,anon,authenticated;
grant execute on function public.cv_dev_set_luck(numeric) to authenticated;
create table if not exists cv_dev_private.owner_spin_bonus (
 user_id uuid primary key references auth.users(id) on delete cascade,
 bonus integer not null check(bonus between 0 and 100),
 updated_at timestamptz not null default now()
);
alter table cv_dev_private.owner_spin_bonus enable row level security;
revoke all on cv_dev_private.owner_spin_bonus from public,anon,authenticated;
create or replace function cv_dev_private.get_owner_spin_bonus() returns integer language plpgsql stable security definer set search_path='' as $$
declare v integer;
begin
 perform cv_dev_private.require_owner();
 select bonus into v from cv_dev_private.owner_spin_bonus where user_id=auth.uid();
 return coalesce(v,10);
end $$;
revoke all on function cv_dev_private.get_owner_spin_bonus() from public,anon,authenticated;
grant execute on function cv_dev_private.get_owner_spin_bonus() to authenticated;
create or replace function public.cv_dev_get_spin_bonus() returns integer language sql stable security invoker set search_path='' as $$select cv_dev_private.get_owner_spin_bonus()$$;
revoke all on function public.cv_dev_get_spin_bonus() from public,anon,authenticated;
grant execute on function public.cv_dev_get_spin_bonus() to authenticated;
create or replace function cv_dev_private.set_owner_spin_bonus(spin_bonus integer) returns integer language plpgsql security definer set search_path='' as $$
declare old_value integer;
begin
 perform cv_dev_private.require_owner();
 if spin_bonus is null or spin_bonus<0 or spin_bonus>100 then raise exception 'OVR bonus must be between 0 and 100' using errcode='22023'; end if;
 perform 1 from cv_dev_private.owners where user_id=auth.uid() for update;
 select bonus into old_value from cv_dev_private.owner_spin_bonus where user_id=auth.uid();
 insert into cv_dev_private.owner_spin_bonus(user_id,bonus) values(auth.uid(),spin_bonus) on conflict(user_id) do update set bonus=excluded.bonus,updated_at=now();
 if coalesce(old_value,10) is distinct from spin_bonus then
 insert into cv_dev_private.owner_audit(actor,target,action,reason,before_value,after_value) values(auth.uid(),auth.uid(),'spin_ovr_bonus','Owner personal testing',jsonb_build_object('bonus',coalesce(old_value,10)),jsonb_build_object('bonus',spin_bonus));
 end if;
 return spin_bonus;
end $$;
revoke all on function cv_dev_private.set_owner_spin_bonus(integer) from public,anon,authenticated;
grant execute on function cv_dev_private.set_owner_spin_bonus(integer) to authenticated;
create or replace function public.cv_dev_set_spin_bonus(spin_bonus integer) returns integer language sql security invoker set search_path='' as $$select cv_dev_private.set_owner_spin_bonus(spin_bonus)$$;
revoke all on function public.cv_dev_set_spin_bonus(integer) from public,anon,authenticated;
grant execute on function public.cv_dev_set_spin_bonus(integer) to authenticated;
notify pgrst,'reload schema';
commit;
