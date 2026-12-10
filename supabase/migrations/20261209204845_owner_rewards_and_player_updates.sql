begin;

create table cv_dev_private.profile_titles (
  player_id uuid primary key references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120)
);
create table cv_dev_private.player_boosts (
  id uuid primary key,
  target uuid references public.profiles(id) on delete cascade,
  author uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('luck','ovr','respin','comeback','extra_pick','shield')),
  amount integer not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  check ((kind='luck' and amount between 1 and 100000000) or (kind='ovr' and amount between 1 and 100)
    or (kind in ('respin','comeback','extra_pick','shield') and amount=1))
);
create index player_boosts_active on cv_dev_private.player_boosts(target,expires_at) where revoked_at is null;
create table cv_dev_private.player_updates (
  id uuid primary key default gen_random_uuid(),
  target uuid references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('title','boost','announcement')),
  title text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index player_updates_recent on cv_dev_private.player_updates(target,created_at desc);
alter table cv_dev_private.profile_titles enable row level security;
alter table cv_dev_private.player_boosts enable row level security;
alter table cv_dev_private.player_updates enable row level security;
revoke all on cv_dev_private.profile_titles,cv_dev_private.player_boosts,cv_dev_private.player_updates from public,anon,authenticated;
grant usage on schema cv_dev_private to anon,authenticated;

create function cv_dev_private.profile_title(player_id uuid) returns text
language sql stable security definer set search_path='' as $$
  select t.title from cv_dev_private.profile_titles t join public.profiles p on p.id=t.player_id
  where t.player_id=$1 and not coalesce(p.banned,false) and p.username is not null
$$;
revoke all on function cv_dev_private.profile_title(uuid) from public;
grant execute on function cv_dev_private.profile_title(uuid) to anon,authenticated;
create function public.cv_player_dev_title(player_id uuid) returns text
language sql stable security invoker set search_path='' as $$ select cv_dev_private.profile_title(player_id) $$;
revoke all on function public.cv_player_dev_title(uuid) from public;
grant execute on function public.cv_player_dev_title(uuid) to anon,authenticated;

create function cv_dev_private.dev_rewards_command(operation text, payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  player uuid; event_id uuid; old_title text; next_title text; headline text; note text;
  boost_kind text; quantity integer; minutes integer; expiry timestamptz; review_time timestamptz;
  moment timestamptz := statement_timestamp(); affected integer; boost cv_dev_private.player_boosts%rowtype;
begin
  perform cv_dev_private.require_owner();
  if operation in ('title','boost','announcement') then
    player := nullif(payload->>'target','')::uuid;
    if player is not null and not exists (select 1 from public.profiles where id=player and not coalesce(banned,false)) then
      raise exception 'Choose an available player' using errcode='22023';
    end if;
  end if;
  if operation='title' then
    if player is null then raise exception 'Choose a player' using errcode='22023'; end if;
    next_title := nullif(btrim(payload->>'title'),'');
    if char_length(next_title)>120 then raise exception 'Titles can contain up to 120 characters' using errcode='22023'; end if;
    perform 1 from public.profiles where id=player for update;
    select title into old_title from cv_dev_private.profile_titles where player_id=player;
    if next_title is distinct from old_title then
      if next_title is null then delete from cv_dev_private.profile_titles where player_id=player;
      else insert into cv_dev_private.profile_titles values(player,next_title)
        on conflict(player_id) do update set title=excluded.title;
      end if;
      insert into cv_dev_private.player_updates(target,kind,title,body)
        values(player,'title',case when next_title is null then 'Profile title removed' else 'You received a custom title' end,
          coalesce(next_title,'Your developer title was removed from your profile.'));
      insert into cv_dev_private.owner_audit(actor,target,action,reason,before_value,after_value)
        values(auth.uid(),player,'custom_title','Developer profile title',to_jsonb(old_title),to_jsonb(next_title));
    end if;
    return jsonb_build_object('title',next_title);
  elsif operation='boost' then
    event_id := (payload->>'id')::uuid;
    boost_kind := payload->>'kind';
    quantity := (payload->>'amount')::integer;
    minutes := (payload->>'minutes')::integer;
    if minutes is not null then
      if minutes not between 1 and 43200 then raise exception 'Choose a duration up to 30 days' using errcode='22023'; end if;
      expiry := moment + make_interval(mins=>minutes);
    end if;
    insert into cv_dev_private.player_boosts(id,target,author,kind,amount,expires_at)
      values(event_id,player,auth.uid(),boost_kind,quantity,expiry) on conflict (id) do nothing;
    if found then
      headline := case boost_kind when 'luck' then 'Lucky streak' when 'ovr' then 'Spin power-up'
        when 'respin' then 'Extra respin unlocked' when 'comeback' then 'Second Wind unlocked'
        when 'extra_pick' then 'Extra Pick unlocked' when 'shield' then 'Iron Will unlocked' end;
      note := case boost_kind when 'luck' then '+' || quantity || '% luck on eligible solo runs.'
        when 'ovr' then '+' || quantity || ' OVR on eligible solo player spins.'
        when 'respin' then 'Start new Career wheel runs with an extra respin.'
        when 'comeback' then 'Start new solo League Hunts with an extra life.'
        when 'extra_pick' then 'Start new solo 82–0 runs with an extra draft reroll.'
        when 'shield' then 'Start new solo Survival runs with an extra shield.' end;
      insert into cv_dev_private.player_updates(id,target,kind,title,body) values(event_id,player,'boost',headline,
        note || case when minutes is null then ' This boost stays on until revoked.' else ' This boost lasts ' || minutes || ' minutes.' end);
      insert into cv_dev_private.owner_audit(actor,target,action,reason,after_value)
        values(auth.uid(),player,'player_boost','Developer boost',jsonb_build_object('kind',boost_kind,'amount',quantity,'expires_at',expiry,'id',event_id));
    end if;
    return jsonb_build_object('id',event_id);
  elsif operation='revoke_boost' then
    update cv_dev_private.player_boosts set revoked_at=moment
      where id=(payload->>'id')::uuid and revoked_at is null and (expires_at is null or expires_at>moment) returning * into boost;
    if found then
      insert into cv_dev_private.player_updates(target,kind,title,body)
        values(boost.target,'boost','Boost ended','A developer boost was ended. New runs use your current boosts.');
      insert into cv_dev_private.owner_audit(actor,target,action,reason,before_value)
        values(auth.uid(),boost.target,'revoke_boost','Developer boost ended',to_jsonb(boost));
    end if;
    return '{}'::jsonb;
  elsif operation='announcement' then
    event_id := (payload->>'id')::uuid;
    headline := coalesce(btrim(payload->>'title'),'');
    note := coalesce(btrim(payload->>'body'),'');
    if char_length(headline) not between 1 and 120 or char_length(note) not between 1 and 600 then
      raise exception 'Enter a headline and message' using errcode='22023';
    end if;
    insert into cv_dev_private.player_updates(id,target,kind,title,body) values(event_id,player,'announcement',headline,note)
      on conflict(id) do nothing;
    if found then insert into cv_dev_private.owner_audit(actor,target,action,reason,after_value)
      values(auth.uid(),player,'player_announcement','Developer announcement',jsonb_build_object('id',event_id,'title',headline)); end if;
    return jsonb_build_object('id',event_id);
  elsif operation='boosts' then
    return coalesce((select jsonb_agg(to_jsonb(b) order by b.created_at desc) from (
      select b.id,b.kind,b.amount,b.target,p.username,b.created_at,b.expires_at
      from cv_dev_private.player_boosts b left join public.profiles p on p.id=b.target
      where b.revoked_at is null and (b.expires_at is null or b.expires_at>moment)
      order by b.created_at desc
    ) b),'[]'::jsonb);
  elsif operation='pending_gifts' then
    return jsonb_build_object('cutoff',moment,'count',(select count(*) from public.gifts where not claimed and created_at<=moment));
  elsif operation='delete_pending_gifts' then
    review_time := (payload->>'cutoff')::timestamptz;
    if payload->>'confirm' is distinct from 'DELETE PENDING GIFTS' or review_time is null or review_time>moment
      or review_time<moment-interval '10 minutes' then
      raise exception 'Review pending gifts again before deleting' using errcode='22023';
    end if;
    delete from public.gifts where not claimed and created_at<=review_time;
    get diagnostics affected = row_count;
    if affected>0 then insert into cv_dev_private.owner_audit(actor,action,reason,after_value)
      values(auth.uid(),'delete_pending_gifts','Owner confirmed pending gift cleanup',jsonb_build_object('deleted',affected,'cutoff',review_time)); end if;
    return jsonb_build_object('deleted',affected);
  end if;
  raise exception 'Unknown owner action' using errcode='22023';
end $$;
revoke all on function cv_dev_private.dev_rewards_command(text,jsonb) from public,anon;
grant execute on function cv_dev_private.dev_rewards_command(text,jsonb) to authenticated;
create function public.cv_dev_rewards_command(operation text,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$ select cv_dev_private.dev_rewards_command(operation,payload) $$;
revoke all on function public.cv_dev_rewards_command(text,jsonb) from public,anon;
grant execute on function public.cv_dev_rewards_command(text,jsonb) to authenticated;

create function cv_dev_private.my_dev_rewards() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid := auth.uid(); joined timestamptz; valid boolean;
begin
  select a.created_at,not coalesce(a.is_anonymous,false) and not coalesce(p.banned,false) into joined,valid
    from public.profiles p join auth.users a on a.id=p.id where p.id=me;
  if not coalesce(valid,false) then return jsonb_build_object('title',null,'boosts','[]'::jsonb,'updates','[]'::jsonb); end if;
  return jsonb_build_object(
    'title',cv_dev_private.profile_title(me),
    'boosts',coalesce((select jsonb_agg(jsonb_build_object('kind',b.kind,'amount',b.amount,'expires_at',b.expires_at))
      from cv_dev_private.player_boosts b where (b.target=me or b.target is null) and b.revoked_at is null
        and (b.expires_at is null or b.expires_at>now())),'[]'),
    'updates',coalesce((select jsonb_agg(to_jsonb(updates) order by at desc) from (
      select * from (
        select 'dev:' || n.id as id,n.kind,n.title,n.body,n.created_at as at
        from cv_dev_private.player_updates n where n.target=me or (n.target is null and n.created_at>=joined)
        union all
        select 'gift:' || g.id,'gift',case when g.sender is null then 'CourtVision giveaway' else 'A developer sent you a gift' end,
          concat_ws(E'\n\n',nullif(g.message,''),nullif(concat_ws(' · ',
            case when g.coins>0 then g.coins || ' coins' end,
            case when g.gems>0 then g.gems || ' gems' end,
            case when g.spins>0 then g.spins || ' spins' end,
            case when g.lucky>0 then g.lucky || ' lucky spins' end,
            case when jsonb_array_length(g.items)>0 then jsonb_array_length(g.items) || ' relics' end,
            case when jsonb_array_length(g.cosmetics)>0 then jsonb_array_length(g.cosmetics) || ' cosmetics' end),'')),g.created_at
        from public.gifts g where g.recipient=me and not g.claimed and
          (g.sender is null or exists (select 1 from cv_dev_private.owners o join public.profiles p on p.id=o.user_id where o.user_id=g.sender and p.role='owner'))
      ) events order by at desc,id desc limit 80
    ) updates),'[]'));
end $$;
revoke all on function cv_dev_private.my_dev_rewards() from public,anon;
grant execute on function cv_dev_private.my_dev_rewards() to authenticated;
create function public.cv_my_dev_rewards() returns jsonb
language sql stable security invoker set search_path='' as $$ select cv_dev_private.my_dev_rewards() $$;
revoke all on function public.cv_my_dev_rewards() from public,anon;
grant execute on function public.cv_my_dev_rewards() to authenticated;

notify pgrst,'reload schema';
commit;
