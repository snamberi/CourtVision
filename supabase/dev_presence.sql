-- Private last heartbeat per account; no per-session history, IP, device or page details.
begin;
create table if not exists cv_dev_private.player_presence (
 user_id uuid primary key references auth.users(id) on delete cascade,
 last_seen timestamptz not null default now()
);
alter table cv_dev_private.player_presence enable row level security;
revoke all on cv_dev_private.player_presence from public,anon,authenticated;
create or replace function cv_dev_private.note_presence()
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or not exists (
 select 1 from public.profiles p join auth.users a on a.id=p.id
 where p.id=u and p.role is distinct from 'owner' and not coalesce(p.banned,false) and not coalesce(a.is_anonymous,false)
 ) then return; end if;
 insert into cv_dev_private.player_presence(user_id,last_seen) values(u,now())
 on conflict(user_id) do update set last_seen=excluded.last_seen
 where cv_dev_private.player_presence.last_seen < excluded.last_seen-interval '30 seconds';
end $$;
revoke all on function cv_dev_private.note_presence() from public,anon,authenticated;
grant execute on function cv_dev_private.note_presence() to authenticated;
create or replace function public.cv_note_presence() returns void language sql security invoker set search_path='' as $$select cv_dev_private.note_presence()$$;
revoke all on function public.cv_note_presence() from public,anon,authenticated;
grant execute on function public.cv_note_presence() to authenticated;

create or replace function cv_dev_private.presence_snapshot(q text,page_no integer,online_only boolean)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform cv_dev_private.require_owner();
 with players as (
  select p.id,p.username::text username,
    case when pp.last_seen>=now()-interval '120 seconds' then 'online'
         when pp.last_seen is not null then 'offline' else 'unknown' end status,
    pp.last_seen last_online,
    greatest(g.updated_at,a.last_sign_in_at) last_account_activity,
    case when g.updated_at is not null and (a.last_sign_in_at is null or g.updated_at>=a.last_sign_in_at) then 'Cloud sync'
         when a.last_sign_in_at is not null then 'Sign-in' else null end activity_source
  from public.profiles p join auth.users a on a.id=p.id
  left join cv_dev_private.player_presence pp on pp.user_id=p.id
  left join public.progress g on g.user_id=p.id
  where p.role is distinct from 'owner' and not coalesce(p.banned,false) and not coalesce(a.is_anonymous,false)
 ), filtered as (
  select * from players where (not coalesce(online_only,false) or status='online')
   and (coalesce(q,'')='' or strpos(lower(coalesce(username,'')),lower(left(q,100)))>0)
 ), paged as (
  select * from filtered order by (status='online') desc,coalesce(last_online,last_account_activity) desc nulls last,id
  limit 100 offset least(greatest(coalesce(page_no,0),0),10000)::bigint*100
 )
 select jsonb_build_object('asOf',now(),
 'online',(select count(*) from players where status='online'),
 'offline',(select count(*) from players where status='offline'),
 'unknown',(select count(*) from players where status='unknown'),
 'total',(select count(*) from filtered),
 'rows',(select coalesce(jsonb_agg(to_jsonb(paged) order by (status='online') desc,coalesce(last_online,last_account_activity) desc nulls last,id),'[]'::jsonb) from paged))
 into result;
 return result;
end $$;
revoke all on function cv_dev_private.presence_snapshot(text,integer,boolean) from public,anon,authenticated;
grant execute on function cv_dev_private.presence_snapshot(text,integer,boolean) to authenticated;
create or replace function public.cv_dev_presence(q text default '',page_no integer default 0,online_only boolean default false)
returns jsonb language sql stable security invoker set search_path='' as $$select cv_dev_private.presence_snapshot(q,page_no,online_only)$$;
revoke all on function public.cv_dev_presence(text,integer,boolean) from public,anon,authenticated;
grant execute on function public.cv_dev_presence(text,integer,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
