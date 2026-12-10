begin;

alter table public.player_feedback
  add column case_status text check (case_status in ('Open','Investigating','Resolved')),
  add column priority text not null default 'Normal' check (priority in ('Low','Normal','High','Urgent')),
  add column tags text not null default '' check (char_length(tags)<=120),
  add column duplicate_of uuid references public.player_feedback(id) on delete set null;
create index player_feedback_account on public.player_feedback(user_id,created_at desc);
create index player_feedback_duplicates on public.player_feedback(duplicate_of) where duplicate_of is not null;

create table cv_dev_private.desk_messages (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.player_feedback(id) on delete cascade,
  author uuid references public.profiles(id) on delete set null,
  staff boolean not null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index desk_messages_case on cv_dev_private.desk_messages(case_id,created_at);
create table cv_dev_private.desk_replies (
  id uuid primary key default gen_random_uuid(),
  label text not null unique check (char_length(btrim(label)) between 1 and 60),
  body text not null check (char_length(btrim(body)) between 1 and 2000)
);
create table cv_dev_private.desk_roadmap (
  poll_id uuid primary key references public.community_polls(id) on delete cascade,
  option_number integer not null check (option_number between 1 and 6),
  status text not null check (status in ('Under review','Planned','In development','Shipped')),
  note text not null default '' check (char_length(note)<=600),
  release text check (release ~ '^[0-9]{1,3}([.][0-9]{1,2})?$'),
  updated_at timestamptz not null default now()
);
create table cv_dev_private.desk_plans (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('Giveaway','Poll','Announcement')),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  starts_at timestamptz not null
);
create table cv_dev_private.desk_reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid references public.profiles(id) on delete set null,
  subject_user uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('chat','clan')),
  object_key text not null,
  context_title text not null,
  context_body text not null,
  reason text not null check (char_length(btrim(reason)) between 3 and 600),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  unique(reporter,kind,object_key)
);
create index desk_reports_queue on cv_dev_private.desk_reports(created_at desc) where closed_at is null;
create table cv_dev_private.desk_actions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references cv_dev_private.desk_reports(id) on delete set null,
  player uuid not null references public.profiles(id) on delete cascade,
  actor uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('Warning','Chat mute')),
  reason text not null check (char_length(btrim(reason)) between 3 and 600),
  created_at timestamptz not null default now(),
  ends_at timestamptz,
  revoked_at timestamptz,
  appeal text check (char_length(btrim(appeal)) between 3 and 1200),
  appealed_at timestamptz,
  decision text check (decision in ('Upheld','Overturned')),
  decision_note text check (char_length(decision_note)<=600)
);
create index desk_active_mutes on cv_dev_private.desk_actions(player,ends_at)
  where kind='Chat mute' and revoked_at is null;
create table cv_dev_private.desk_nominations (
  id uuid primary key default gen_random_uuid(),
  submitted_by uuid references public.profiles(id) on delete set null,
  nominee uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category in ('Rebuild','Career','Clan')),
  title text not null check (char_length(btrim(title)) between 3 and 100),
  story text not null check (char_length(btrim(story)) between 10 and 700),
  link text check (char_length(link)<=702 and link ~ '^#/[A-Za-z0-9/_?=&.%~+-]+$'),
  status text not null default 'Pending' check (status in ('Pending','Featured','Archived')),
  created_at timestamptz not null default now(),
  featured_at timestamptz
);
create index desk_nominations_submitter on cv_dev_private.desk_nominations(submitted_by,created_at desc);
create index desk_featured_recent on cv_dev_private.desk_nominations(featured_at desc) where status='Featured';
create table cv_dev_private.desk_claim_issues (
  gift_id uuid primary key references public.gifts(id) on delete cascade,
  stage text not null check (stage in ('Claim','Vault save')),
  updated_at timestamptz not null default now()
);
create index desk_giveaway_gifts on public.gifts(created_at) where sender is null;
create table cv_dev_private.desk_daily_activity (
  player uuid references public.profiles(id) on delete cascade,
  day date not null,
  seconds integer not null check (seconds between 0 and 86400),
  primary key (day,player)
);
create table cv_dev_private.desk_reporting_start (
  installed_at timestamptz not null default now()
);
insert into cv_dev_private.desk_reporting_start default values;

alter table cv_dev_private.desk_messages enable row level security;
alter table cv_dev_private.desk_replies enable row level security;
alter table cv_dev_private.desk_roadmap enable row level security;
alter table cv_dev_private.desk_plans enable row level security;
alter table cv_dev_private.desk_reports enable row level security;
alter table cv_dev_private.desk_actions enable row level security;
alter table cv_dev_private.desk_nominations enable row level security;
alter table cv_dev_private.desk_claim_issues enable row level security;
alter table cv_dev_private.desk_daily_activity enable row level security;
alter table cv_dev_private.desk_reporting_start enable row level security;
revoke all on cv_dev_private.desk_messages,cv_dev_private.desk_replies,cv_dev_private.desk_roadmap,
  cv_dev_private.desk_plans,cv_dev_private.desk_reports,cv_dev_private.desk_actions,cv_dev_private.desk_nominations,
  cv_dev_private.desk_claim_issues,cv_dev_private.desk_daily_activity,cv_dev_private.desk_reporting_start
  from public,anon,authenticated,service_role;

create function cv_dev_private.desk_record_activity() returns trigger
language plpgsql security definer set search_path='' as $$
declare delta integer;
begin
  if current_setting('role',true) in ('anon','authenticated') or new.banned or new.role='owner'
    or new.stats->>'lastSeen' is null or new.stats->>'lastSeen' is not distinct from old.stats->>'lastSeen'
    or coalesce(new.stats->>'playSeconds','') !~ '^[0-9]{1,12}$' then return new; end if;
  delta := least(86400,greatest(0,(new.stats->>'playSeconds')::bigint
    - case when coalesce(old.stats->>'playSeconds','') ~ '^[0-9]{1,12}$' then (old.stats->>'playSeconds')::bigint else (new.stats->>'playSeconds')::bigint end));
  if delta>0 then
    insert into cv_dev_private.desk_daily_activity as d(player,day,seconds)
      values(new.id,(now() at time zone 'UTC')::date,delta)
      on conflict(day,player) do update set seconds=least(86400,d.seconds+excluded.seconds);
  end if;
  return new;
end $$;
revoke all on function cv_dev_private.desk_record_activity() from public,anon,authenticated;
create trigger desk_daily_activity after update of stats on public.profiles
  for each row execute function cv_dev_private.desk_record_activity();

create or replace function public.courtchat_send(message text) returns void
language plpgsql security definer set search_path='' as $$
declare last_at timestamptz; mute_end timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended('desk-chat:' || coalesce(auth.uid()::text,''),0));
  perform public.courtchat_presence();
  if coalesce(char_length(trim(message)),0) not between 1 and 400 then raise exception 'Use 1–400 characters.'; end if;
  select last_message into last_at from public.courtchat_presence where user_id=auth.uid() for update;
  select max(a.ends_at) into mute_end from cv_dev_private.desk_actions a
    where a.player=auth.uid() and a.kind='Chat mute' and a.revoked_at is null and a.ends_at>now();
  if mute_end is not null then raise exception 'CourtChat is muted until % UTC. View or appeal the action in Community.', to_char(mute_end at time zone 'UTC','YYYY-MM-DD HH24:MI'); end if;
  if last_at>clock_timestamp()-interval '5 seconds' then raise exception 'Wait five seconds between messages.'; end if;
  update public.courtchat_presence set last_message=clock_timestamp() where user_id=auth.uid();
  insert into public.courtchat_messages(user_id,body) values(auth.uid(),trim(message));
  delete from public.courtchat_messages where created_at<now()-interval '7 days';
end $$;

create function cv_dev_private.desk_public() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'roadmap',coalesce((select jsonb_agg(to_jsonb(x) order by x.updated_at desc) from (
      select r.poll_id,p.question,p.options[r.option_number] as choice,r.status,r.note,r.release,r.updated_at
      from cv_dev_private.desk_roadmap r join public.community_polls p on p.id=r.poll_id
      order by r.updated_at desc limit 50
    ) x),'[]'),
    'spotlights',coalesce((select jsonb_agg(to_jsonb(x) order by x.featured_at desc) from (
      select n.id,n.category,n.title,n.story,n.link,n.featured_at,p.username
      from cv_dev_private.desk_nominations n join public.profiles p on p.id=n.nominee
      where n.status='Featured' and not coalesce(p.banned,false) and p.username is not null
      order by n.featured_at desc limit 20
    ) x),'[]'));
$$;
revoke all on function cv_dev_private.desk_public() from public;
grant execute on function cv_dev_private.desk_public() to anon,authenticated;
create function public.cv_desk_public() returns jsonb
language sql stable security invoker set search_path='' as $$ select cv_dev_private.desk_public() $$;
revoke all on function public.cv_desk_public() from public;
grant execute on function public.cv_desk_public() to anon,authenticated;

create function cv_dev_private.desk_player(operation text, data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  me uuid := auth.uid(); item_id uuid; other uuid; kind text;
  title text; body text; reason text; object_key text; issue_stage text; report_ref text;
begin
  if me is null or not exists(select 1 from public.profiles p join auth.users a on a.id=p.id
    where p.id=me and not coalesce(p.banned,false) and not coalesce(a.is_anonymous,false)) then
    raise exception 'Sign in with an active account.' using errcode='42501';
  end if;
  if operation='my_cases' then
    return coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc) from (
      select f.id,f.category,f.subject,f.message,f.created_at,
        coalesce(f.case_status,case when f.status='Resolved' then 'Resolved' else 'Open' end) as status
      from public.player_feedback f where f.user_id=me order by f.created_at desc limit 60
    ) t),'[]');
  elsif operation='case_thread' then
    item_id := (data->>'id')::uuid;
    if not exists(select 1 from public.player_feedback f where f.id=item_id and f.user_id=me) then raise exception 'Case unavailable' using errcode='42501'; end if;
    return coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from (
      select m.id,m.staff,m.body,m.created_at from cv_dev_private.desk_messages m
      where m.case_id=item_id order by m.created_at desc limit 200
    ) t),'[]');
  elsif operation='case_reply' then
    item_id := (data->>'id')::uuid;
    perform 1 from public.player_feedback f where f.id=item_id and f.user_id=me
      and f.status<>'Resolved' and coalesce(f.case_status,'Open')<>'Resolved' for update;
    if not found then raise exception 'Case unavailable or resolved.' using errcode='42501'; end if;
    if exists(select 1 from cv_dev_private.desk_messages r where r.case_id=item_id and r.author=me and r.created_at>now()-interval '10 seconds') then
      raise exception 'Wait before sending another reply';
    end if;
    insert into cv_dev_private.desk_messages(case_id,author,staff,body) values(item_id,me,false,btrim(data->>'body'));
  elsif operation='report' then
    kind := data->>'kind'; report_ref := data->>'object'; reason := btrim(data->>'reason');
    perform pg_advisory_xact_lock(hashtextextended('desk-report:' || me,0));
    if (select count(*) from cv_dev_private.desk_reports where reporter=me and created_at>now()-interval '1 hour')>=5 then
      raise exception 'Wait before submitting more reports';
    end if;
    if kind='chat' then
      select m.user_id,coalesce('@'||p.username::text,'CourtChat'),m.body into other,title,body
      from public.courtchat_messages m join public.profiles p on p.id=m.user_id
      where m.id=report_ref::bigint and m.created_at>now()-interval '7 days' and not coalesce(p.banned,false);
    elsif kind='clan' then
      select c.owner,c.name, left(concat_ws(' · ',nullif(c.motto,''),nullif(c.description,'')),800) into other,title,body
      from public.clubs c where c.id=report_ref::uuid;
    end if;
    if other is null or other=me then raise exception 'Choose someone else’s message or clan'; end if;
    object_key := report_ref;
    insert into cv_dev_private.desk_reports(reporter,subject_user,kind,object_key,context_title,context_body,reason)
      values(me,other,kind,object_key,title,body,reason) on conflict on constraint desk_reports_reporter_kind_object_key_key do nothing;
  elsif operation='my_actions' then
    return coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc) from (
      select a.id,a.kind,a.reason,a.created_at,a.ends_at,a.revoked_at,a.appeal,a.decision,a.decision_note
      from cv_dev_private.desk_actions a where a.player=me order by a.created_at desc limit 50
    ) t),'[]');
  elsif operation='appeal' then
    item_id := (data->>'id')::uuid;
    update cv_dev_private.desk_actions set appeal=btrim(data->>'body'),appealed_at=now()
      where id=item_id and player=me and appeal is null and nullif(btrim(data->>'body'),'') is not null;
    if not found then raise exception 'Appeal unavailable' using errcode='42501'; end if;
  elsif operation='nominate' then
    perform pg_advisory_xact_lock(hashtextextended('desk-nominate:' || me,0));
    if (select count(*) from cv_dev_private.desk_nominations where submitted_by=me and created_at>now()-interval '1 day')>=3 then
      raise exception 'You can send three nominations per day';
    end if;
    select p.id into other from public.profiles p
      where lower(p.username::text)=lower(ltrim(btrim(data->>'username'),'@')) and not coalesce(p.banned,false) limit 1;
    if other is null then raise exception 'Enter an active GM name'; end if;
    insert into cv_dev_private.desk_nominations(submitted_by,nominee,category,title,story,link)
      values(me,other,data->>'category',btrim(data->>'title'),btrim(data->>'body'),nullif(btrim(data->>'link'),''));
  elsif operation in ('claim_issue','claim_ok') then
    issue_stage := data->>'stage';
    if operation='claim_ok' then
      delete from cv_dev_private.desk_claim_issues issue using public.gifts g
        where issue.gift_id=g.id and g.recipient=me and g.claimed
          and (data->'ids') ? ('gift:'||g.id);
    elsif issue_stage in ('Claim','Vault save') then
      insert into cv_dev_private.desk_claim_issues(gift_id,stage)
        select g.id,issue_stage from public.gifts g
        where g.recipient=me and g.sender is null and
          ((issue_stage='Claim' and not g.claimed) or (issue_stage='Vault save' and (data->'ids') ? ('gift:'||g.id)
            and exists(select 1 from public.reward_receipts r where r.id='gift:'||g.id and r.user_id=me and r.created_at>now()-interval '1 day')))
        order by g.created_at desc limit 100
        on conflict(gift_id) do update set stage=excluded.stage,updated_at=now();
    end if;
  else
    raise exception 'Unknown community action' using errcode='22023';
  end if;
  return '{}'::jsonb;
end $$;
revoke all on function cv_dev_private.desk_player(text,jsonb) from public,anon;
grant execute on function cv_dev_private.desk_player(text,jsonb) to authenticated;
create function public.cv_desk_player(operation text,data jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$ select cv_dev_private.desk_player(operation,data) $$;
revoke all on function public.cv_desk_player(text,jsonb) from public,anon;
grant execute on function public.cv_desk_player(text,jsonb) to authenticated;

create function cv_dev_private.desk_owner(operation text, data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  me uuid := auth.uid(); item_id uuid; player_id uuid; related uuid; case_record public.player_feedback%rowtype;
  q text := lower(btrim(coalesce(data->>'q',''))); value text; note text; reward_title text; mode text;
  item_number integer; minutes integer; ends timestamptz; starts timestamptz;
  since_day date; until_day date; prior_day date;
begin
  perform cv_dev_private.require_owner();
  if operation='overview' then
    return jsonb_build_object(
      'cases',(select count(*) from public.player_feedback f where coalesce(f.case_status,'Open')<>'Resolved' and f.status<>'Resolved'),
      'reports',(select count(*) from cv_dev_private.desk_reports where closed_at is null),
      'appeals',(select count(*) from cv_dev_private.desk_actions where appeal is not null and decision is null),
      'nominations',(select count(*) from cv_dev_private.desk_nominations where status='Pending'));
  elsif operation='cases' then
    item_number := greatest(0,least(10000,coalesce((data->>'page')::integer,0)))*25;
    return jsonb_build_object('cases',coalesce((select jsonb_agg(to_jsonb(c)) from (
      select f.id,f.category,f.subject,f.message,f.user_id,p.username,f.created_at,f.priority,f.tags,f.duplicate_of,
        coalesce(f.case_status,case when f.status='Resolved' then 'Resolved' else 'Open' end) as status
      from public.player_feedback f left join public.profiles p on p.id=f.user_id
      where (coalesce(data->>'status','')='' or coalesce(f.case_status,case when f.status='Resolved' then 'Resolved' else 'Open' end)=data->>'status')
        and (q='' or strpos(lower(concat_ws(' ',f.subject,f.message,p.username::text,f.tags,f.id::text)),q)>0
          or exists(select 1 from cv_dev_private.desk_messages m where m.case_id=f.id and strpos(lower(m.body),q)>0))
      order by case f.priority when 'Urgent' then 0 when 'High' then 1 when 'Normal' then 2 else 3 end,f.created_at desc,f.id
      offset item_number limit 26
    ) c),'[]'), 'replies',coalesce((select jsonb_agg(to_jsonb(r) order by r.label) from cv_dev_private.desk_replies r),'[]'));
  elsif operation='case_thread' then
    item_id := (data->>'id')::uuid;
    return coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from (
      select m.id,m.staff,m.body,m.created_at,p.username from cv_dev_private.desk_messages m
      left join public.profiles p on p.id=m.author where m.case_id=item_id order by m.created_at desc limit 200
    ) c),'[]');
  elsif operation='case_update' then
    item_id := (data->>'id')::uuid; related := nullif(data->>'duplicate_of','')::uuid; value := data->>'status';
    if value not in ('Open','Investigating','Resolved') or value is null then raise exception 'Choose a case status'; end if;
    perform pg_advisory_xact_lock(hashtextextended('desk-case-grouping',0));
    select * into case_record from public.player_feedback where id=item_id for update;
    if not found then raise exception 'Case unavailable'; end if;
    if related is not null and (related=item_id or not exists(select 1 from public.player_feedback where id=related and duplicate_of is null)
      or exists(select 1 from public.player_feedback where duplicate_of=item_id)) then raise exception 'Choose a primary case with no parent'; end if;
    update public.player_feedback set case_status=value,status=case when value='Resolved' then 'Resolved' else 'New' end,
      priority=data->>'priority',tags=btrim(coalesce(data->>'tags','')),duplicate_of=related where id=item_id;
    insert into cv_dev_private.owner_audit(actor,target,action,reason,after_value)
      values(me,case_record.user_id,'support_case_status','Community Desk case change',jsonb_build_object('case',item_id,'status',value,'priority',data->>'priority','duplicate_of',related));
  elsif operation='case_reply' then
    item_id := (data->>'id')::uuid;
    select * into case_record from public.player_feedback where id=item_id;
    if not found then raise exception 'Case unavailable'; end if;
    insert into cv_dev_private.desk_messages(case_id,author,staff,body) values(item_id,me,true,btrim(data->>'body'));
    insert into cv_dev_private.player_updates(target,kind,title,body) values(case_record.user_id,'announcement','Support replied',case_record.subject || ' · Open Feedback & Support to read the reply.');
    insert into cv_dev_private.owner_audit(actor,target,action,reason,after_value)
      values(me,case_record.user_id,'support_reply','Private support reply sent',jsonb_build_object('case',item_id));
  elsif operation='reply_save' then
    item_id := (data->>'id')::uuid;
    if item_id is null then
      insert into cv_dev_private.desk_replies(label,body) values(btrim(data->>'label'),btrim(data->>'body'))
        on conflict(label) do update set body=excluded.body;
    else
      update cv_dev_private.desk_replies set label=btrim(data->>'label'),body=btrim(data->>'body') where id=item_id;
      if not found then raise exception 'Saved reply unavailable'; end if;
    end if;
  elsif operation='reply_delete' then
    delete from cv_dev_private.desk_replies where id=(data->>'id')::uuid;
  elsif operation='roadmap_list' then
    return coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at desc) from (
      select p.id,p.question,p.options,p.created_at,p.closed_at,r.status,r.note,r.release,r.option_number,
        (select jsonb_object_agg(v.option_number,v.n) from (
          select b.option_number,count(*) n from public.community_poll_votes b where b.poll_id=p.id group by b.option_number
        ) v) votes
      from public.community_polls p left join cv_dev_private.desk_roadmap r on p.id=r.poll_id
      order by p.created_at desc limit 100
    ) p),'[]');
  elsif operation='roadmap_save' then
    item_id := (data->>'id')::uuid; item_number := (data->>'option_number')::integer;
    if not exists(select 1 from public.community_polls p where p.id=item_id and item_number between 1 and cardinality(p.options)) then raise exception 'Choose a poll option'; end if;
    insert into cv_dev_private.desk_roadmap(poll_id,option_number,status,note,release)
      values(item_id,item_number,data->>'status',btrim(coalesce(data->>'note','')),nullif(btrim(data->>'release'),''))
      on conflict(poll_id) do update set option_number=excluded.option_number,status=excluded.status,note=excluded.note,release=excluded.release,updated_at=now();
  elsif operation='roadmap_hide' then
    delete from cv_dev_private.desk_roadmap where poll_id=(data->>'id')::uuid;
  elsif operation='calendar' then
    return coalesce((select jsonb_agg(to_jsonb(c) order by c.starts_at) from (
      select * from (
        select r.id::text id,'Multiplier' as kind,r.kind as title,r.starts_at,r.expires_at,r.target,
          p.username::text as username,r.factor,r.event_key,'Live schedule' as state
        from cv_dev_private.reward_multipliers r left join public.profiles p on p.id=r.target where r.revoked_at is null
          and (r.expires_at is null or r.expires_at>=now()-interval '14 days')
        union all
        select b.id::text,'Ability',b.kind,b.created_at,b.expires_at,b.target,p.username::text,b.amount,null,'Live schedule'
        from cv_dev_private.player_boosts b left join public.profiles p on p.id=b.target where b.revoked_at is null
          and (b.expires_at is null or b.expires_at>=now()-interval '14 days')
        union all
        select g.owner_id::text||g.title_key,'Giveaway',g.title_key,g.created_at,null,null,null,null,null,'Published'
        from cv_dev_private.giveaways g where g.created_at>=now()-interval '14 days'
        union all
        select p.id::text,'Poll',p.question,p.created_at,p.closed_at,null,null,null,null,'Published'
        from public.community_polls p where p.closed_at is null or p.created_at>=now()-interval '14 days'
        union all
        select n.id::text,'Announcement',n.title,n.created_at,null,n.target,p.username::text,null,null,'Published'
        from cv_dev_private.player_updates n left join public.profiles p on p.id=n.target where n.kind='announcement'
          and n.created_at>=now()-interval '14 days' and n.title not in ('CourtChat moderation','Support replied','Appeal reviewed')
        union all
        select id::text,kind,title,starts_at,null,null,null,null,null,'Draft' from cv_dev_private.desk_plans
      ) windows order by starts_at limit 500
    ) c),'[]');
  elsif operation='plan_save' then
    starts := (data->>'starts_at')::timestamptz;
    if starts is null or not isfinite(starts) then raise exception 'Choose a date'; end if;
    insert into cv_dev_private.desk_plans(id,kind,title,starts_at)
      values(coalesce((data->>'id')::uuid,gen_random_uuid()),data->>'kind',btrim(data->>'title'),starts)
      on conflict(id) do update set kind=excluded.kind,title=excluded.title,starts_at=excluded.starts_at;
  elsif operation='plan_delete' then
    delete from cv_dev_private.desk_plans where id=(data->>'id')::uuid;
  elsif operation='players' then
    return public.cv_dev_players(q,0);
  elsif operation='history' then
    player_id := (data->>'id')::uuid;
    return jsonb_build_object(
      'profile',(select jsonb_build_object('username',p.username,'title',cv_dev_private.profile_title(p.id),'created_at',p.created_at,'banned',p.banned) from public.profiles p where p.id=player_id),
      'entries',coalesce((select jsonb_agg(to_jsonb(t) order by t.at desc) from (
        select * from (
          select f.created_at at,'Support' kind,f.subject as title,p.username::text as actor,coalesce(f.case_status,f.status) as detail
          from public.player_feedback f left join public.profiles p on p.id=f.user_id where f.user_id=player_id
          union all
          select a.created_at,'Owner action',replace(a.action,'_',' '),p.username::text,
            case when a.action='custom_title' then coalesce(a.after_value #>> '{}','Title removed') else a.reason end
          from cv_dev_private.owner_audit a left join public.profiles p on p.id=a.actor where a.target=player_id
          union all
          select g.created_at,'Gift',left(coalesce(nullif(g.message,''),'Gift'),120),coalesce(p.username::text,'CourtVision'),
            concat_ws(' · ',case when g.claimed then 'Claimed' else 'Pending' end,
              case when g.coins>0 then g.coins || ' coins' end,case when g.gems>0 then g.gems || ' gems' end,
              case when g.spins>0 then g.spins || ' spins' end,case when g.lucky>0 then g.lucky || ' lucky spins' end)
          from public.gifts g left join public.profiles p on p.id=g.sender where g.recipient=player_id
          union all
          select b.starts_at,'Multiplier',b.factor || '× ' || b.kind,p.username::text,coalesce(b.event_key,'Independent')
          from cv_dev_private.reward_multipliers b left join public.profiles p on p.id=b.author
          where b.target=player_id or (b.target is null and b.starts_at>=(select created_at from public.profiles where id=player_id))
          union all
          select b.created_at,'Ability boost',replace(b.kind,'_',' '),p.username::text,case when b.revoked_at is not null then 'Ended' else b.amount::text end
          from cv_dev_private.player_boosts b left join public.profiles p on p.id=b.author
          where b.target=player_id or (b.target is null and b.created_at>=(select created_at from public.profiles where id=player_id))
        ) entries order by at desc limit 200
      ) t),'[]'));
  elsif operation='moderation' then
    return jsonb_build_object(
      'reports',coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at desc) from (
        select r.id,r.kind,r.context_title,r.context_body,r.reason,r.created_at,r.subject_user,p.username::text as reporter,t.username::text as subject_name
        from cv_dev_private.desk_reports r left join public.profiles p on p.id=r.reporter left join public.profiles t on t.id=r.subject_user
        where r.closed_at is null order by r.created_at desc limit 100
      ) c),'[]'),
      'appeals',coalesce((select jsonb_agg(to_jsonb(c) order by c.appealed_at) from (
        select a.id,a.kind,a.reason,a.ends_at,a.appeal,a.appealed_at,p.username
        from cv_dev_private.desk_actions a join public.profiles p on p.id=a.player
        where a.appeal is not null and a.decision is null order by a.appealed_at limit 100
      ) c),'[]'));
  elsif operation='moderate' then
    item_id := (data->>'id')::uuid; mode := data->>'action'; note := btrim(coalesce(data->>'reason',''));
    if mode is null or mode not in ('Dismiss','Warning','Chat mute') then raise exception 'Choose a moderation action'; end if;
    update cv_dev_private.desk_reports set closed_at=now() where id=item_id and closed_at is null returning subject_user into player_id;
    if not found then raise exception 'Report unavailable or already closed'; end if;
    if mode<>'Dismiss' then
      if player_id is null then raise exception 'The account has been deleted'; end if;
      if mode='Chat mute' then
        minutes := (data->>'minutes')::integer;
        if minutes is null or minutes not between 1 and 43200 then raise exception 'Choose a mute duration up to 30 days'; end if;
        ends := now()+make_interval(mins=>minutes);
        perform pg_advisory_xact_lock(hashtextextended('desk-chat:' || player_id,0));
      end if;
      insert into cv_dev_private.desk_actions(report_id,player,actor,kind,reason,ends_at)
        values(item_id,player_id,me,mode,note,ends);
      insert into cv_dev_private.player_updates(target,kind,title,body)
        values(player_id,'announcement','CourtChat moderation',mode || ' · ' || note || ' · View your action in Community.');
    end if;
    insert into cv_dev_private.owner_audit(actor,target,action,reason,after_value)
      values(me,player_id,'community_moderation',coalesce(nullif(note,''),mode),jsonb_build_object('report',item_id,'action',mode,'expires_at',ends));
  elsif operation='appeal_decision' then
    item_id := (data->>'id')::uuid; value := data->>'status'; note := btrim(coalesce(data->>'note',''));
    if value is null or value not in ('Upheld','Overturned') then raise exception 'Choose an appeal decision'; end if;
    update cv_dev_private.desk_actions set decision=value,decision_note=note,
      revoked_at=case when value='Overturned' then now() else revoked_at end
      where id=item_id and appeal is not null and decision is null returning player into player_id;
    if not found then raise exception 'Appeal unavailable'; end if;
    insert into cv_dev_private.player_updates(target,kind,title,body) values(player_id,'announcement','Appeal reviewed',value || ' · Open Community to see the decision.');
    insert into cv_dev_private.owner_audit(actor,target,action,reason,after_value)
      values(me,player_id,'community_appeal',value,jsonb_build_object('action',item_id,'decision',value));
  elsif operation='giveaways' then
    return jsonb_build_object(
      'eligible',(select count(*) from public.profiles p join auth.users a on a.id=p.id where not coalesce(a.is_anonymous,false)),
      'runs',coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc) from (
        select w.title_key as title,w.created_at,w.recipient_count as eligible,
          (select count(*) from public.gifts g where g.sender is null and g.created_at=w.created_at) as delivered,
          (select count(*) from public.gifts g where g.sender is null and g.created_at=w.created_at and g.claimed) as claimed,
          (select count(*) from public.gifts g join cv_dev_private.desk_claim_issues i on i.gift_id=g.id where g.sender is null and g.created_at=w.created_at) as failed
        from cv_dev_private.giveaways w order by w.created_at desc limit 60
      ) t),'[]'));
  elsif operation='eligible' then
    return coalesce((select jsonb_agg(to_jsonb(t)) from (
      select p.username,p.created_at from public.profiles p join auth.users a on a.id=p.id
      where not coalesce(a.is_anonymous,false) and (q='' or strpos(lower(coalesce(p.username::text,'')),q)>0)
      order by p.username nulls last,p.id limit 100
    ) t),'[]');
  elsif operation='claim_issues' then
    starts := (data->>'at')::timestamptz;
    return coalesce((select jsonb_agg(to_jsonb(t) order by t.updated_at desc) from (
      select i.gift_id,i.stage,i.updated_at,p.username from cv_dev_private.desk_claim_issues i
      join public.gifts g on g.id=i.gift_id join public.profiles p on p.id=g.recipient
      where g.sender is null and g.created_at=starts order by i.updated_at desc limit 100
    ) t),'[]');
  elsif operation='event_activity' then
    since_day := (data->>'start')::date; until_day := (data->>'end')::date;
    if since_day is null or until_day is null or not isfinite(since_day) or not isfinite(until_day)
      or until_day-since_day not between 1 and 100 then raise exception 'Choose an event window of up to 100 days'; end if;
    until_day := greatest(since_day,least(until_day,(now() at time zone 'UTC')::date+1));
    prior_day := since_day-(until_day-since_day);
    return (with comparison as (
      select a.player,sum(a.seconds) filter(where a.day>=since_day) as played,
        sum(a.seconds) filter(where a.day<since_day) as prior
      from cv_dev_private.desk_daily_activity a where a.day>=prior_day and a.day<until_day group by a.player
    ) select jsonb_build_object('start',since_day,'end',until_day,'before',prior_day,
      'tracking_since',(select min(installed_at) from cv_dev_private.desk_reporting_start),
      'players',count(played),'previous_players',count(prior),'returning',count(*) filter(where played>0 and prior>0),
      'seconds',coalesce(sum(played),0),'previous_seconds',coalesce(sum(prior),0)) from comparison);
  elsif operation='nominations' then
    return coalesce((select jsonb_agg(to_jsonb(t)) from (
      select n.id,n.category,n.title,n.story,n.link,n.status,n.created_at,n.featured_at,p.username,s.username as sender
      from cv_dev_private.desk_nominations n join public.profiles p on p.id=n.nominee
      left join public.profiles s on s.id=n.submitted_by
      order by (n.status='Pending') desc,n.created_at desc limit 100
    ) t),'[]');
  elsif operation='spotlight' then
    item_id := (data->>'id')::uuid; value := data->>'status'; reward_title := nullif(btrim(data->>'title_reward'),'');
    if value is null or value not in ('Featured','Archived') then raise exception 'Choose a spotlight action'; end if;
    update cv_dev_private.desk_nominations set status=value,featured_at=case when value='Featured' then now() else featured_at end
      where id=item_id returning nominee into player_id;
    if not found then raise exception 'Nomination unavailable'; end if;
    if value='Featured' and reward_title is not null then
      perform cv_dev_private.dev_rewards_command('title',jsonb_build_object('target',player_id,'title',reward_title));
    end if;
    if value='Featured' then
      insert into cv_dev_private.player_updates(target,kind,title,body)
        values(player_id,'announcement','You made the Community Spotlight','Your nomination is featured on the CourtVision main menu.');
    end if;
    insert into cv_dev_private.owner_audit(actor,target,action,reason,after_value)
      values(me,player_id,'community_spotlight',value,jsonb_build_object('nomination',item_id,'status',value));
  else
    raise exception 'Unknown Community Desk action' using errcode='22023';
  end if;
  return '{}'::jsonb;
end $$;
revoke all on function cv_dev_private.desk_owner(text,jsonb) from public,anon;
grant execute on function cv_dev_private.desk_owner(text,jsonb) to authenticated;
create function public.cv_desk_owner(operation text,data jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$ select cv_dev_private.desk_owner(operation,data) $$;
revoke all on function public.cv_desk_owner(text,jsonb) from public,anon;
grant execute on function public.cv_desk_owner(text,jsonb) to authenticated;

notify pgrst,'reload schema';
commit;
