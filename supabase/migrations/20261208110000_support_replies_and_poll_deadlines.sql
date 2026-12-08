begin;

create index player_feedback_sender_recent on public.player_feedback(user_id, created_at desc);
create policy feedback_sender_read on public.player_feedback for select to authenticated
  using (user_id = (select auth.uid()));

create table public.player_feedback_replies (
  id uuid primary key default gen_random_uuid(),
  feedback_id uuid not null references public.player_feedback(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  from_developer boolean not null default cv_dev_private.can_manage_player_voice(),
  created_at timestamptz not null default now()
);
create index feedback_replies_thread on public.player_feedback_replies(feedback_id, created_at, id);
alter table public.player_feedback_replies enable row level security;
revoke all on public.player_feedback_replies from public, anon, authenticated;
grant select, insert (feedback_id, body) on public.player_feedback_replies to authenticated;
create policy feedback_replies_read on public.player_feedback_replies for select to authenticated
  using (exists (select 1 from public.player_feedback f where f.id = feedback_id));
create policy feedback_replies_write on public.player_feedback_replies for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and not coalesce(p.banned, false))
  and exists (select 1 from public.player_feedback f where f.id = feedback_id and f.status = 'New')
);

alter table public.community_polls
  add column scheduled_close_at timestamptz check (scheduled_close_at > created_at),
  add column publish_results boolean not null default false;
grant insert (scheduled_close_at, publish_results) on public.community_polls to authenticated;

alter policy polls_vote_once on public.community_poll_votes with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = community_poll_votes.user_id and not coalesce(p.banned, false))
  and exists (
    select 1 from public.community_polls p where p.id = poll_id and p.closed_at is null
      and (p.scheduled_close_at is null or p.scheduled_close_at > statement_timestamp())
      and option_number <= cardinality(p.options)
  )
);

create function cv_dev_private.check_poll_vote_window() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  poll public.community_polls%rowtype;
begin
  select * into poll from public.community_polls where id = new.poll_id for share;
  if not found or poll.closed_at is not null or poll.scheduled_close_at <= clock_timestamp() then
    raise exception 'Voting is closed' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function cv_dev_private.check_poll_vote_window() from public, anon, authenticated;
create trigger poll_vote_window before insert on public.community_poll_votes
  for each row execute function cv_dev_private.check_poll_vote_window();

create function cv_dev_private.poll_results(poll_ids uuid[])
returns table(poll_id uuid, option_number smallint, vote_count bigint)
language sql stable security definer set search_path = ''
as $$
  select v.poll_id, v.option_number, count(*)
  from public.community_poll_votes v join public.community_polls p on p.id = v.poll_id
  where v.poll_id = any(poll_ids) and (
    (select cv_dev_private.can_manage_player_voice())
    or (p.publish_results and (p.closed_at is not null or p.scheduled_close_at <= statement_timestamp()))
  )
  group by v.poll_id, v.option_number;
$$;
revoke all on function cv_dev_private.poll_results(uuid[]) from public, anon, authenticated;
grant execute on function cv_dev_private.poll_results(uuid[]) to authenticated;
create or replace function public.cv_community_poll_results(poll_ids uuid[])
returns table(poll_id uuid, option_number smallint, vote_count bigint)
language sql stable security invoker set search_path = ''
as $$ select * from cv_dev_private.poll_results(poll_ids) $$;
notify pgrst, 'reload schema';
commit;
