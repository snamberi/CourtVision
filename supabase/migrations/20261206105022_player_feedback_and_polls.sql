begin;

-- Match the Dev Panel's owner role and private allowlist.
create function cv_dev_private.can_manage_player_voice()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from cv_dev_private.owners o
    join public.profiles p on p.id = o.user_id
    where o.user_id = (select auth.uid()) and p.role = 'owner' and not coalesce(p.banned, false)
  );
$$;
revoke all on function cv_dev_private.can_manage_player_voice() from public, anon, authenticated;
grant execute on function cv_dev_private.can_manage_player_voice() to authenticated;

create table public.player_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  category text not null check (category in ('Idea', 'Bug', 'Support')),
  subject text not null check (char_length(btrim(subject)) between 3 and 100),
  message text not null check (char_length(btrim(message)) between 10 and 2000),
  status text not null default 'New' check (status in ('New', 'Resolved')),
  created_at timestamptz not null default now()
);
create index player_feedback_recent on public.player_feedback (created_at desc, id);
create unique index player_feedback_once_per_minute on public.player_feedback (
  user_id, date_bin(interval '1 minute', created_at, timestamptz '2000-01-01 00:00:00+00')
);
alter table public.player_feedback enable row level security;
revoke all on public.player_feedback from public, anon, authenticated;
grant insert (category, subject, message) on public.player_feedback to authenticated;
grant select, update (status) on public.player_feedback to authenticated;
create policy feedback_submit on public.player_feedback for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = player_feedback.user_id and not coalesce(p.banned, false))
);
create policy feedback_owner_read on public.player_feedback for select to authenticated
  using ((select cv_dev_private.can_manage_player_voice()));
create policy feedback_owner_review on public.player_feedback for update to authenticated
  using ((select cv_dev_private.can_manage_player_voice()))
  with check ((select cv_dev_private.can_manage_player_voice()));

create table public.community_polls (
  id uuid primary key default gen_random_uuid(),
  question text not null check (char_length(btrim(question)) between 5 and 160),
  options text[] not null check (
    array_ndims(options) = 1 and array_lower(options, 1) = 1
    and cardinality(options) between 2 and 6 and array_position(options, null) is null
    and char_length(array_to_string(options, '')) between 2 and 360
    and '' <> all(options)
  ),
  created_at timestamptz not null default now(),
  closed_at timestamptz check (closed_at >= created_at)
);
create index community_polls_recent on public.community_polls (created_at desc, id);
alter table public.community_polls enable row level security;
revoke all on public.community_polls from public, anon, authenticated;
grant select on public.community_polls to anon, authenticated;
grant insert (question, options), update (closed_at) on public.community_polls to authenticated;
create policy polls_read on public.community_polls for select to anon, authenticated using (true);
create policy polls_owner_publish on public.community_polls for insert to authenticated
  with check ((select cv_dev_private.can_manage_player_voice()));
create policy polls_owner_close on public.community_polls for update to authenticated
  using (closed_at is null and (select cv_dev_private.can_manage_player_voice()))
  with check (closed_at is not null and (select cv_dev_private.can_manage_player_voice()));

create table public.community_poll_votes (
  poll_id uuid not null references public.community_polls(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  option_number smallint not null check (option_number between 1 and 6),
  primary key (poll_id, user_id)
);
create index community_poll_votes_player on public.community_poll_votes (user_id);
alter table public.community_poll_votes enable row level security;
revoke all on public.community_poll_votes from public, anon, authenticated;
grant insert (poll_id, option_number), select on public.community_poll_votes to authenticated;
create policy polls_vote_once on public.community_poll_votes for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = community_poll_votes.user_id and not coalesce(p.banned, false))
  and exists (
    select 1 from public.community_polls p
    where p.id = poll_id and p.closed_at is null and option_number <= cardinality(p.options)
  )
);
create policy polls_ballot_read on public.community_poll_votes for select to authenticated using (
  user_id = (select auth.uid()) or (select cv_dev_private.can_manage_player_voice())
);

create function public.cv_community_poll_results(poll_ids uuid[])
returns table(poll_id uuid, option_number smallint, vote_count bigint)
language sql stable security invoker set search_path = ''
as $$
  select v.poll_id, v.option_number, count(*)
  from public.community_poll_votes v
  where v.poll_id = any(poll_ids) and (select cv_dev_private.can_manage_player_voice())
  group by v.poll_id, v.option_number;
$$;
revoke all on function public.cv_community_poll_results(uuid[]) from public, anon, authenticated;
grant execute on function public.cv_community_poll_results(uuid[]) to authenticated;

commit;
