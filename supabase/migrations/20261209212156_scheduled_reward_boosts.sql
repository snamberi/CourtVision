begin;

create function cv_dev_private.profile_titles_for(player_ids uuid[], usernames text[]) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_object_agg(k.key, t.title), '{}')
  from cv_dev_private.profile_titles t join public.profiles p on p.id=t.player_id
  cross join lateral (values ('id:' || p.id, p.id=any(player_ids[1:200])),
    ('name:' || lower(p.username::text), lower(p.username::text)=any(usernames[1:200]))) k(key, matched)
  where p.username is not null and not coalesce(p.banned,false) and k.matched
$$;
revoke all on function cv_dev_private.profile_titles_for(uuid[],text[]) from public;
grant execute on function cv_dev_private.profile_titles_for(uuid[],text[]) to anon,authenticated;
create function public.cv_player_dev_titles(player_ids uuid[], usernames text[]) returns jsonb
language sql stable security invoker set search_path='' as $$
  select cv_dev_private.profile_titles_for(player_ids,usernames)
$$;
revoke all on function public.cv_player_dev_titles(uuid[],text[]) from public;
grant execute on function public.cv_player_dev_titles(uuid[],text[]) to anon,authenticated;

create table cv_dev_private.reward_multipliers (
  id uuid primary key,
  target uuid references public.profiles(id) on delete cascade,
  author uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('luck','xp','gems','coins')),
  factor numeric(5,2) not null check (factor between 1.01 and 100),
  starts_at timestamptz not null,
  expires_at timestamptz,
  event_key text,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  check (expires_at is null or expires_at>starts_at)
);
create index reward_multipliers_audience on cv_dev_private.reward_multipliers(target,starts_at,expires_at)
  where revoked_at is null;
create table cv_dev_private.reward_xp (
  player uuid primary key references public.profiles(id) on delete cascade,
  high_water bigint not null default 0,
  bonus numeric not null default 0
);
alter table cv_dev_private.reward_multipliers enable row level security;
alter table cv_dev_private.reward_xp enable row level security;
revoke all on cv_dev_private.reward_multipliers,cv_dev_private.reward_xp from public,anon,authenticated;

-- UTC dates from the shipped holiday calendar. The key identifies one occurrence, including events that cross New Year.
create function cv_dev_private.reward_event_window(event_key text)
returns table(starts_at timestamptz,expires_at timestamptz)
language sql immutable set search_path='' as $$
  select make_timestamptz(y.year, c.start_month, c.start_day, 0, 0, 0, 'UTC'),
    make_timestamptz(y.year + (c.end_month<c.start_month)::int, c.end_month, c.end_day, 0, 0, 0, 'UTC')
  from (values ('halloween',10,1,11,1),('christmas',12,1,1,1),('newyear',12,26,1,8),
    ('valentine',2,1,3,1),('allstar',2,14,2,22),('easter',3,1,5,1),('playoffs',4,1,7,1),
    ('summer',6,1,9,1),('anniversary',9,27,10,1)) c(id,start_month,start_day,end_month,end_day)
  cross join lateral (select substring(event_key from '[0-9]{4}$')::int as year) y
  where event_key=c.id || '-' || y.year and y.year between 2020 and 2100
$$;
revoke all on function cv_dev_private.reward_event_window(text) from public;

create function cv_dev_private.reward_schedule(operation text, payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  player_id uuid; grant_id uuid; moment timestamptz := statement_timestamp();
  multiplier_kind text; multiplier numeric; event text;
  start_at timestamptz; end_at timestamptz;
  event_start timestamptz; event_end timestamptz; affected cv_dev_private.reward_multipliers%rowtype;
begin
  perform cv_dev_private.require_owner();
  if operation='schedule' then
    player_id := (payload->>'target')::uuid;
    grant_id := (payload->>'id')::uuid;
    multiplier_kind := payload->>'kind';
    multiplier := (payload->>'factor')::numeric;
    event := nullif(payload->>'event_key','');
    start_at := (payload->>'starts_at')::timestamptz;
    end_at := (payload->>'expires_at')::timestamptz;
    if player_id is not null and not exists(select 1 from public.profiles where id=player_id and not coalesce(banned,false)) then
      raise exception 'Choose an available player' using errcode='22023';
    end if;
    if multiplier is null or multiplier not between 1.01 and 100 or multiplier<>round(multiplier,2) then
      raise exception 'Enter a multiplier between 1.01× and 100× with up to two decimals' using errcode='22023';
    end if;
    if event is not null then
      select w.starts_at,w.expires_at into event_start,event_end from cv_dev_private.reward_event_window(event) w;
      if not found then raise exception 'Choose a valid event' using errcode='22023'; end if;
      start_at := coalesce(start_at,event_start); end_at := coalesce(end_at,event_end);
      if start_at<event_start or end_at>event_end then raise exception 'Dates must stay inside the event' using errcode='22023'; end if;
    else
      start_at := coalesce(start_at,moment);
    end if;
    if not isfinite(start_at) or (end_at is not null and (not isfinite(end_at) or end_at<=greatest(start_at,moment))) then
      raise exception 'Expiration must be in the future and after the start' using errcode='22023';
    end if;
    insert into cv_dev_private.reward_multipliers(id,target,author,kind,factor,starts_at,expires_at,event_key)
      values(grant_id,player_id,auth.uid(),multiplier_kind,multiplier,start_at,end_at,event)
      on conflict(id) do nothing returning * into affected;
    if found then
      insert into cv_dev_private.owner_audit(actor,target,action,reason,after_value)
        values(auth.uid(),player_id,'reward_multiplier','Developer reward boost',to_jsonb(affected));
    end if;
    return jsonb_build_object('id',grant_id);
  elsif operation='end' then
    grant_id := (payload->>'id')::uuid;
    update cv_dev_private.reward_multipliers set revoked_at=moment
      where id=grant_id and revoked_at is null and (expires_at is null or expires_at>moment) returning * into affected;
    if found then
      insert into cv_dev_private.owner_audit(actor,target,action,reason,before_value)
        values(auth.uid(),affected.target,'end_reward_multiplier','Developer ended a reward multiplier',to_jsonb(affected));
    end if;
    return '{}'::jsonb;
  elsif operation='list' then
    return coalesce((select jsonb_agg(to_jsonb(b) order by b.starts_at,b.id) from (
      select r.id,r.target,p.username,r.kind,r.factor,r.starts_at,r.expires_at,r.event_key
      from cv_dev_private.reward_multipliers r left join public.profiles p on p.id=r.target
      where r.revoked_at is null and (r.expires_at is null or r.expires_at>moment)
    ) b),'[]');
  end if;
  raise exception 'Unknown reward boost operation' using errcode='22023';
end $$;
revoke all on function cv_dev_private.reward_schedule(text,jsonb) from public,anon;
grant execute on function cv_dev_private.reward_schedule(text,jsonb) to authenticated;
create function public.cv_dev_reward_schedule(operation text,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$ select cv_dev_private.reward_schedule(operation,payload) $$;
revoke all on function public.cv_dev_reward_schedule(text,jsonb) from public,anon;
grant execute on function public.cv_dev_reward_schedule(text,jsonb) to authenticated;

create function cv_dev_private.my_reward_schedule() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid := auth.uid(); joined timestamptz;
begin
  select a.created_at into joined from auth.users a join public.profiles p on p.id=a.id
    where a.id=me and not coalesce(a.is_anonymous,false) and not coalesce(p.banned,false);
  if not found then return jsonb_build_object('boosts','[]'::jsonb,'xp',0); end if;
  return jsonb_build_object(
    'boosts', coalesce((select jsonb_agg(to_jsonb(b) order by b.starts_at,b.id) from (
      select r.id,r.kind,r.factor,r.starts_at,r.expires_at,r.event_key,
        greatest(r.created_at,r.starts_at) as announced_at,
        (r.target is not null or greatest(r.created_at,r.starts_at)>=joined) as notify
      from cv_dev_private.reward_multipliers r
      where (r.target=me or r.target is null) and r.revoked_at is null
        and (r.expires_at is null or r.expires_at>now())
    ) b),'[]'),
    'xp',coalesce((select floor(bonus) from cv_dev_private.reward_xp where player=me),0)
  );
end $$;
revoke all on function cv_dev_private.my_reward_schedule() from public,anon;
grant execute on function cv_dev_private.my_reward_schedule() to authenticated;
create function public.cv_my_reward_schedule() returns jsonb
language sql stable security invoker set search_path='' as $$ select cv_dev_private.my_reward_schedule() $$;
revoke all on function public.cv_my_reward_schedule() from public,anon;
grant execute on function public.cv_my_reward_schedule() to authenticated;

-- Sync supplies game-derived base XP. An atomic high-water mark prevents retries or two devices paying the same XP twice.
create function public.cv_sync_reward_xp(player_id uuid, base_xp bigint, previous_base bigint) returns bigint
language plpgsql security invoker set search_path='' as $$
declare last_base bigint; extra numeric; result bigint; moment timestamptz := statement_timestamp();
begin
  if base_xp is null or base_xp<0 then raise exception 'Invalid base XP' using errcode='22023'; end if;
  insert into cv_dev_private.reward_xp(player,high_water) values(player_id,coalesce(previous_base,base_xp))
    on conflict(player) do nothing;
  select high_water into last_base from cv_dev_private.reward_xp where player=player_id for update;
  if base_xp>last_base then
    select exp(least(ln(1000::numeric),coalesce(sum(ln(r.factor)),0)))-1 into extra
      from cv_dev_private.reward_multipliers r
      where r.kind='xp' and r.revoked_at is null and (r.target=player_id or r.target is null)
        and greatest(r.created_at,r.starts_at)<=moment and (r.expires_at is null or moment<r.expires_at);
    update cv_dev_private.reward_xp set high_water=base_xp, bonus=least(1000000000,bonus+(base_xp-last_base)*round(extra,8))
      where player=player_id;
  end if;
  select floor(bonus) into result from cv_dev_private.reward_xp where player=player_id;
  return result;
end $$;
grant usage on schema cv_dev_private to service_role;
grant select,insert,update on cv_dev_private.reward_xp to service_role;
grant select on cv_dev_private.reward_multipliers to service_role;
revoke all on function public.cv_sync_reward_xp(uuid,bigint,bigint) from public,anon,authenticated;
grant execute on function public.cv_sync_reward_xp(uuid,bigint,bigint) to service_role;

notify pgrst,'reload schema';
commit;
