-- Update 51: the Daily Clutch set. Every player gets the same five calls, in the same order and with the same
-- choice order, each UTC day. One try a day; the board ranks right calls, then who finished first. No Ranked points.
begin;

create table cv_dev_private.daily_clutch (
  player uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  answers integer[] not null default '{}' check (cardinality(answers) <= 5),
  correct integer not null default 0 check (correct between 0 and 5),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  primary key (player, day)
);
alter table cv_dev_private.daily_clutch enable row level security;
revoke all on cv_dev_private.daily_clutch from public, anon, authenticated;

create function cv_dev_private.daily_clutch_set(p_day date)
returns table(prompt integer, rotation integer) language sql stable set search_path='' as $$
  select id, (('x'||substr(md5(id::text||':'||p_day::text),1,8))::bit(32)::int & 2147483647) % 3
  from cv_dev_private.clutch_prompts order by md5(p_day::text||':'||id::text) limit 5
$$;

create function cv_dev_private.daily_clutch(p_action text, p_step integer, p_pick integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  player_id uuid := auth.uid();
  today date := (now() at time zone 'UTC')::date;
  game cv_dev_private.daily_clutch%rowtype;
  prompts integer[]; rotations integer[];
  step integer; choice integer; selected integer;
  next_prompt cv_dev_private.clutch_prompts%rowtype;
  previous_prompt cv_dev_private.clutch_prompts%rowtype;
begin
  if player_id is null or not exists (
    select 1 from public.profiles p where p.id=player_id and not coalesce(p.banned,false)
  ) then raise exception 'A signed-in account is required.' using errcode='42501'; end if;
  if p_action is null or p_action not in ('status','start','answer') then raise exception 'Unknown action.' using errcode='22023'; end if;
  select array_agg(s.prompt), array_agg(s.rotation) into prompts, rotations from cv_dev_private.daily_clutch_set(today) s;
  if p_action='start' then
    insert into cv_dev_private.daily_clutch(player, day) values (player_id, today) on conflict do nothing;
  end if;
  select * into game from cv_dev_private.daily_clutch where player=player_id and day=today for update;
  if game.player is null then return jsonb_build_object('day', today, 'step', 0, 'correct', 0, 'started', false); end if;
  step:=cardinality(game.answers);
  if p_action='answer' then
    if p_step is null or p_step<0 or p_step>step or p_pick is null or p_pick not between 0 and 2 then
      raise exception 'This call has changed. Refresh to continue.' using errcode='22023';
    end if;
    if p_step=step and step<5 then
      selected:=mod(p_pick+rotations[step+1],3);
      update cv_dev_private.daily_clutch set answers=array_append(game.answers,p_pick),
        correct=game.correct+case when selected=0 then 1 else 0 end,
        finished_at=case when step+1=5 then now() else null end
       where player=player_id and day=today returning * into game;
      step:=step+1;
    end if;
  end if;
  if step<5 then select * into next_prompt from cv_dev_private.clutch_prompts where id=prompts[step+1]; choice:=rotations[step+1]; end if;
  if step>0 then select * into previous_prompt from cv_dev_private.clutch_prompts where id=prompts[step]; end if;
  return jsonb_build_object('day',today,'started',true,'step',step,'correct',game.correct,
    'question',case when step<5 then jsonb_build_object('situation',next_prompt.situation,
      'choices',array[next_prompt.choices[choice+1],next_prompt.choices[mod(choice+1,3)+1],next_prompt.choices[mod(choice+2,3)+1]]) end,
    'last',case when step>0 then jsonb_build_object('correct',mod(game.answers[step]+rotations[step],3)=0,
      'answer',previous_prompt.choices[1],'explanation',previous_prompt.explanation) end);
end $$;

create function public.cv_daily_clutch(p_action text, p_step int default null, p_pick int default null)
returns jsonb language sql security invoker set search_path='' as $$ select cv_dev_private.daily_clutch(p_action,p_step,p_pick) $$;

-- Today's board: finished tries only, best first.
create function public.cv_daily_clutch_board()
returns table(username text, correct integer, seconds integer) language sql stable security definer set search_path='' as $$
  select p.username::text, d.correct, extract(epoch from d.finished_at - d.started_at)::int
  from cv_dev_private.daily_clutch d join public.profiles p on p.id=d.player
  where d.day=(now() at time zone 'UTC')::date and d.finished_at is not null and not coalesce(p.banned,false) and p.username is not null
  order by d.correct desc, d.finished_at - d.started_at, d.finished_at limit 20
$$;

revoke all on function cv_dev_private.daily_clutch_set(date), cv_dev_private.daily_clutch(text,int,int),
  public.cv_daily_clutch(text,int,int), public.cv_daily_clutch_board() from public, anon, authenticated;
grant execute on function cv_dev_private.daily_clutch(text,int,int), public.cv_daily_clutch(text,int,int), public.cv_daily_clutch_board() to authenticated;
grant execute on function cv_dev_private.daily_clutch_set(date) to authenticated;

commit;
