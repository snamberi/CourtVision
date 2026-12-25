-- Update 51: Clutch Calls difficulty. Normal rounds stay as they were (four of five right, 5 Ranked points);
-- Pro rounds need all five right and give 8. Old clients keep calling with four arguments and get Normal.
begin;

alter table cv_dev_private.clutch_rounds add column if not exists tier text not null default 'normal'
  check (tier in ('normal','pro'));

create function cv_dev_private.clutch_calls_tiered(p_action text, p_round uuid, p_step integer, p_pick integer, p_tier text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  player_id uuid := auth.uid();
  month_key text := to_char(now() at time zone 'UTC','YYYY-MM');
  game cv_dev_private.clutch_rounds%rowtype;
  next_prompt cv_dev_private.clutch_prompts%rowtype;
  previous_prompt cv_dev_private.clutch_prompts%rowtype;
  step integer;
  choice integer;
  selected integer;
  prompt_ids integer[];
  need integer;
  award integer;
begin
  if player_id is null or not exists (
    select 1 from public.profiles p where p.id=player_id and not coalesce(p.banned,false) and p.role is distinct from 'owner'
  ) then raise exception 'A Ranked player account is required.' using errcode='42501'; end if;
  if p_action is null or p_action not in ('status','start','answer') then
    raise exception 'Unknown Clutch Calls action.' using errcode='22023';
  end if;
  if coalesce(p_tier,'normal') not in ('normal','pro') then
    raise exception 'Unknown Clutch Calls difficulty.' using errcode='22023';
  end if;

  if p_action='start' then
    select array_agg(s.id) into prompt_ids
      from (select id from cv_dev_private.clutch_prompts order by random() limit 5) s;
    insert into cv_dev_private.clutch_rounds(player,round_id,season,prompts,rotations,tier)
      values(player_id,gen_random_uuid(),month_key,prompt_ids,array(select floor(random()*3)::int from generate_series(1,5)),coalesce(p_tier,'normal'))
    on conflict (player) do update set
      round_id=excluded.round_id,season=excluded.season,prompts=excluded.prompts,rotations=excluded.rotations,
      answers='{}',correct=0,tier=excluded.tier
    where clutch_rounds.season<>month_key or cardinality(clutch_rounds.answers)=5;
  end if;

  select * into game from cv_dev_private.clutch_rounds where player=player_id for update;
  if game.round_id is null or game.season<>month_key then return 'null'::jsonb; end if;
  step:=cardinality(game.answers);
  -- Normal: four of five right for 5 points. Pro: all five right for 8 points.
  need:=case when game.tier='pro' then 5 else 4 end;
  award:=case when game.tier='pro' then 8 else 5 end;
  if p_action='answer' then
    if p_round is distinct from game.round_id or p_step is null or p_step<0 or p_step>step or p_pick is null or p_pick not between 0 and 2 then
      raise exception 'This call has changed. Refresh to continue.' using errcode='22023';
    end if;
    -- A retried or stale answer returns the checkpoint without awarding extra points.
    if p_step=step and step<5 then
      selected:=mod(p_pick+game.rotations[step+1],3);
      update cv_dev_private.clutch_rounds set answers=array_append(game.answers,p_pick),
         correct=game.correct+case when selected=0 then 1 else 0 end
       where player=player_id returning * into game;
      step:=step+1;
      if step=5 and game.correct>=need then
        insert into public.ranked_events(user_id,event,season,points)
          values(player_id,'cc:'||month_key,month_key,award)
          on conflict (user_id,event) do update set points=ranked_events.points+excluded.points;
      end if;
    end if;
  end if;

  if step<5 then
    select * into next_prompt from cv_dev_private.clutch_prompts where id=game.prompts[step+1];
    choice:=game.rotations[step+1];
  end if;
  if step>0 then select * into previous_prompt from cv_dev_private.clutch_prompts where id=game.prompts[step]; end if;
  return jsonb_build_object(
    'id',game.round_id,'step',step,'correct',game.correct,'points',case when step=5 and game.correct>=need then award else 0 end,'tier',game.tier,'need',need,
    'question',case when step<5 then jsonb_build_object('situation',next_prompt.situation,
      'choices',array[next_prompt.choices[choice+1],next_prompt.choices[mod(choice+1,3)+1],next_prompt.choices[mod(choice+2,3)+1]]) end,
    'last',case when step>0 then jsonb_build_object(
      'correct',mod(game.answers[step]+game.rotations[step],3)=0,
      'answer',previous_prompt.choices[1],'explanation',previous_prompt.explanation) end
  );
end $$;

drop function if exists public.cv_clutch_calls(text,uuid,int,int);
create function public.cv_clutch_calls(p_action text, p_round uuid default null, p_step int default null, p_pick int default null, p_tier text default 'normal')
returns jsonb language sql security invoker set search_path='' as $$
  select cv_dev_private.clutch_calls_tiered(p_action,p_round,p_step,p_pick,p_tier)
$$;
revoke all on function cv_dev_private.clutch_calls_tiered(text,uuid,int,int,text), public.cv_clutch_calls(text,uuid,int,int,text) from public, anon, authenticated;
grant execute on function cv_dev_private.clutch_calls_tiered(text,uuid,int,int,text), public.cv_clutch_calls(text,uuid,int,int,text) to authenticated;

commit;
