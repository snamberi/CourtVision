begin;

create table cv_dev_private.feedback_triage (
  feedback_id uuid primary key references public.player_feedback(id) on delete cascade,
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  tags text[] not null default '{}' check (cardinality(tags) <= 6)
);
alter table cv_dev_private.feedback_triage enable row level security;
revoke all on cv_dev_private.feedback_triage from public, anon, authenticated;

create function cv_dev_private.feedback_desk(action_id uuid, action_priority text, action_tags text[], search_text text, start_at int, category_filter text, new_only boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  if not cv_dev_private.can_manage_player_voice() then raise exception 'Developer access required' using errcode='42501'; end if;
  if action_id is not null then
    insert into cv_dev_private.feedback_triage(feedback_id, priority, tags)
    values(action_id, action_priority, array(select distinct lower(btrim(tag)) from unnest(action_tags) tag where char_length(btrim(tag)) between 1 and 24 order by 1 limit 6))
    on conflict (feedback_id) do update set priority=excluded.priority,tags=excluded.tags;
    return '{}'::jsonb;
  end if;
  with matching as (
    select f.id, f.subject, f.message, f.category, f.status, f.created_at,
           jsonb_build_object('username',p.username) player,
           coalesce(t.priority,'normal') priority, coalesce(t.tags,'{}') tags
    from public.player_feedback f left join public.profiles p on p.id=f.user_id
    left join cv_dev_private.feedback_triage t on t.feedback_id=f.id
    where (category_filter is null or f.category=category_filter)
      and (not coalesce(new_only,false) or f.status='New')
      and (nullif(btrim(search_text),'') is null
        or strpos(lower(concat_ws(' ',f.subject,f.message,p.username,array_to_string(t.tags,' '))), lower(left(btrim(search_text),100)))>0
        or exists (select 1 from public.player_feedback_replies r where r.feedback_id=f.id and strpos(lower(r.body),lower(left(btrim(search_text),100)))>0))
  ),
  page as (select * from matching order by created_at desc,id limit 20 offset greatest(coalesce(start_at,0),0))
  select jsonb_build_object('count',(select count(*) from matching),'rows',coalesce(jsonb_agg(to_jsonb(page) order by created_at desc,id),'[]')) into result from page;
  return result;
end $$;
revoke all on function cv_dev_private.feedback_desk(uuid,text,text[],text,int,text,boolean) from public, anon;
grant execute on function cv_dev_private.feedback_desk(uuid,text,text[],text,int,text,boolean) to authenticated;
create function public.cv_dev_feedback_desk(action_id uuid default null, action_priority text default null, action_tags text[] default null,
 search_text text default null, start_at int default 0, category_filter text default null, new_only boolean default false)
returns jsonb language sql security invoker set search_path = '' as $$
  select cv_dev_private.feedback_desk(action_id,action_priority,action_tags,search_text,start_at,category_filter,new_only)
$$;
revoke all on function public.cv_dev_feedback_desk(uuid,text,text[],text,int,text,boolean) from public, anon;
grant execute on function public.cv_dev_feedback_desk(uuid,text,text[],text,int,text,boolean) to authenticated;

create table cv_dev_private.gift_claim_errors (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  attempted_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table cv_dev_private.gift_claim_errors enable row level security;
revoke all on cv_dev_private.gift_claim_errors from public, anon, authenticated;

create function cv_dev_private.note_gift_claim_error() returns void language sql security definer set search_path = '' as $$
  insert into cv_dev_private.gift_claim_errors(user_id,day)
  select p.id,current_date from public.profiles p where p.id=auth.uid() and exists
    (select 1 from public.gifts g where g.recipient=p.id and g.sender is null and not g.claimed)
  on conflict (user_id,day) do nothing
$$;
revoke all on function cv_dev_private.note_gift_claim_error() from public, anon;
grant execute on function cv_dev_private.note_gift_claim_error() to authenticated;
create function public.cv_note_gift_claim_error() returns void language sql security invoker set search_path = '' as $$
  select cv_dev_private.note_gift_claim_error()
$$;
revoke all on function public.cv_note_gift_claim_error() from public, anon;
grant execute on function public.cv_note_gift_claim_error() to authenticated;

create function cv_dev_private.giveaway_desk() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not cv_dev_private.can_manage_player_voice() then raise exception 'Developer access required' using errcode='42501'; end if;
  return jsonb_build_object(
    'eligible',(select count(*) from public.profiles p join auth.users a on a.id=p.id where not coalesce(a.is_anonymous,false)),
    'campaigns',coalesce((select jsonb_agg(to_jsonb(v) order by created_at desc) from (
      select w.title_key title, w.created_at, w.recipient_count sent,
        (select count(*) from public.gifts g where g.sender is null and g.created_at=w.created_at and g.claimed) claimed
      from cv_dev_private.giveaways w where w.owner_id=auth.uid() order by w.created_at desc limit 20
    ) v),'[]'),
    'failures',coalesce((select jsonb_agg(to_jsonb(e) order by attempted_at desc) from (
      select p.username, e.attempted_at from cv_dev_private.gift_claim_errors e
      join public.profiles p on p.id=e.user_id where e.day>=current_date-29
      order by attempted_at desc limit 50
    ) e),'[]'));
end $$;
revoke all on function cv_dev_private.giveaway_desk() from public, anon;
grant execute on function cv_dev_private.giveaway_desk() to authenticated;
create function public.cv_dev_giveaway_desk() returns jsonb language sql stable security invoker set search_path = '' as $$
  select cv_dev_private.giveaway_desk()
$$;
revoke all on function public.cv_dev_giveaway_desk() from public, anon;
grant execute on function public.cv_dev_giveaway_desk() to authenticated;

alter table public.community_poll_votes add column created_at timestamptz;
alter table public.community_poll_votes alter column created_at set default now();
create index if not exists gifts_giveaway_campaign on public.gifts(created_at) where sender is null;

create function cv_dev_private.poll_insights(poll_ids uuid[]) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not cv_dev_private.can_manage_player_voice() then raise exception 'Developer access required' using errcode='42501'; end if;
  with chosen as (
    select p.* from public.community_polls p where p.id=any(poll_ids) order by p.created_at desc limit 20
  ), days as (
    select v.poll_id, (v.created_at at time zone 'Asia/Tbilisi')::date as day, count(*) as votes
    from public.community_poll_votes v join chosen p on p.id=v.poll_id where v.created_at is not null group by 1,2
  )
  select coalesce(jsonb_object_agg(p.id::text,jsonb_build_object(
    'eligible',(select count(*) from public.profiles pr join auth.users a on a.id=pr.id where not coalesce(pr.banned,false)
      and not coalesce(a.is_anonymous,false) and a.created_at<=least(coalesce(p.closed_at,now()),coalesce(p.scheduled_close_at,now()),now())),
    'days',coalesce((select jsonb_agg(jsonb_build_object('day',d.day,'votes',d.votes) order by d.day) from days d where d.poll_id=p.id),'[]')
  )),'{}') into result from chosen p;
  return result;
end $$;
revoke all on function cv_dev_private.poll_insights(uuid[]) from public, anon;
grant execute on function cv_dev_private.poll_insights(uuid[]) to authenticated;
create function public.cv_dev_poll_insights(poll_ids uuid[]) returns jsonb language sql stable security invoker set search_path = '' as $$
  select cv_dev_private.poll_insights(poll_ids)
$$;
revoke all on function public.cv_dev_poll_insights(uuid[]) from public, anon;
grant execute on function public.cv_dev_poll_insights(uuid[]) to authenticated;

create table cv_dev_private.mode_milestones (
  day date not null,
  mode text not null,
  step text not null,
  hits integer not null default 1,
  primary key (day,mode,step)
);
alter table cv_dev_private.mode_milestones enable row level security;
revoke all on cv_dev_private.mode_milestones from public, anon, authenticated;

create function cv_dev_private.note_mode_milestone(game_mode text, game_step text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if game_mode is null or game_step is null or game_mode not in ('career','franchise','draft','hunt','survival','perfect','story','worldgames','rebuild','yourCareer','category')
    or game_step not in ('start','first_result','finish') or not exists (
      select 1 from public.profiles p where p.id=auth.uid() and not coalesce(p.banned,false) and p.role is distinct from 'owner'
    ) then return; end if;
  insert into cv_dev_private.mode_milestones(day,mode,step)
  values (current_date,game_mode,game_step)
  on conflict (day,mode,step) do update set hits=cv_dev_private.mode_milestones.hits+1;
end $$;
revoke all on function cv_dev_private.note_mode_milestone(text,text) from public, anon;
grant execute on function cv_dev_private.note_mode_milestone(text,text) to authenticated;
create function public.cv_note_mode_milestone(game_mode text, game_step text) returns void language sql security invoker set search_path = '' as $$
  select cv_dev_private.note_mode_milestone(game_mode,game_step)
$$;
revoke all on function public.cv_note_mode_milestone(text,text) from public, anon;
grant execute on function public.cv_note_mode_milestone(text,text) to authenticated;
create function cv_dev_private.mode_snapshot() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not cv_dev_private.can_manage_player_voice() then raise exception 'Developer access required' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(m) order by mode,step) from (
    select mode,step,sum(hits) hits from cv_dev_private.mode_milestones where day>=current_date-29 group by mode,step
  ) m),'[]');
end $$;
revoke all on function cv_dev_private.mode_snapshot() from public, anon;
grant execute on function cv_dev_private.mode_snapshot() to authenticated;
create function public.cv_dev_mode_snapshot() returns jsonb language sql stable security invoker set search_path = '' as $$
  select cv_dev_private.mode_snapshot()
$$;
revoke all on function public.cv_dev_mode_snapshot() from public, anon;
grant execute on function public.cv_dev_mode_snapshot() to authenticated;

notify pgrst, 'reload schema';
commit;
