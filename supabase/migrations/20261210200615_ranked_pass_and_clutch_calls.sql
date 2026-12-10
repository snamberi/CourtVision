begin;

-- One checkpoint per player. The five calls and their answer keys stay private.
create table cv_dev_private.clutch_rounds (
  player uuid primary key references public.profiles(id) on delete cascade,
  round_id uuid not null unique,
  season text not null,
  prompts integer[] not null check (cardinality(prompts) = 5),
  rotations integer[] not null check (cardinality(rotations) = 5),
  answers integer[] not null default '{}' check (cardinality(answers) <= 5),
  correct integer not null default 0 check (correct between 0 and 5)
);
alter table cv_dev_private.clutch_rounds enable row level security;
revoke all on cv_dev_private.clutch_rounds from public, anon, authenticated;

create table cv_dev_private.clutch_prompts (
  id integer primary key,
  situation text not null,
  choices text[] not null check (cardinality(choices) = 3),
  explanation text not null
);
alter table cv_dev_private.clutch_prompts enable row level security;
revoke all on cv_dev_private.clutch_prompts from public, anon, authenticated;
-- The first listed choice is the answer. The game rotates choices independently on every call.
insert into cv_dev_private.clutch_prompts values
 (1, 'Trailing by three with 1.2 seconds left. Your shooter is open beyond the arc.', array['Inbound for the open three', 'Take a quick layup', 'Dribble toward the rim'], 'The open three can tie the game before the horn.'),
 (2, 'Leading by two with 18 seconds left and a fresh shot clock. The opponents are chasing for a foul.', array['Shield the ball and let the clock run', 'Take the first contested jumper', 'Throw a long crosscourt pass'], 'Protecting possession forces the opponent to foul or let time expire.'),
 (3, 'The defender goes under the screen against your best pull-up shooter.', array['Take the open pull-up', 'Drive into the waiting center', 'Reset and burn the clock'], 'Going under gives a strong shooter room to pull up.'),
 (4, 'Two defenders trap the ball handler above the arc. Your big has slipped to the foul line.', array['Hit the big on the short roll', 'Split both defenders with a dribble', 'Hold for the trap to tighten'], 'The short roll gets the ball out of the trap and creates a numbers advantage.'),
 (5, 'Your cutter has a clear lane after their weak-side defender leaves the rim to double the post.', array['Hit the cutter behind the double', 'Force a fadeaway over the double', 'Pass to the covered strong-side wing'], 'The cutter attacks the space the double-team created.'),
 (6, 'Up three in the final two seconds. Their shooter catches beyond the arc and is already in the shooting motion.', array['Contest vertically without contact', 'Foul the shooter immediately', 'Leave the shooter to guard the rim'], 'A clean contest protects the lead without giving up three free throws.'),
 (7, 'Your big is pulled out of the lane and the ball handler has beaten their defender to the rim. The weak-side low defender is free.', array['Rotate the low defender to the rim', 'Send the nearest defender to the ball handler’s original spot', 'Keep every defender on the perimeter'], 'The low defender is the quickest help against an uncontested layup.'),
 (8, 'Your team has a timeout and possesses the ball in the frontcourt after a rebound. Two seconds remain and a defender has pinned your ball handler in the corner.', array['Call timeout to set up the final shot', 'Wait for the defender to foul', 'Dribble back to the top of the arc'], 'The timeout stops the clock and lets the team set a clean inbound play.'),
 (9, 'A small guard switches onto your strong post scorer. Their help stays hugged to the shooters.', array['Feed the post mismatch', 'Settle for a contested long jumper', 'Send both corner shooters toward the post'], 'The switch leaves a clear size advantage and the defense has stayed home on the perimeter.'),
 (10, 'They overload the strong side while the weak-side corner shooter is open and the passing lane is clear.', array['Swing the ball to the open corner', 'Take a contested strong-side jumper', 'Drive toward the two help defenders'], 'Moving the ball across the floor punishes the overload.'),
 (11, 'You trail by one with three seconds left. Your center is alone under the rim and the passing lane is clear.', array['Find the center for the layup', 'Take a contested three', 'Hold for a better chance'], 'An open two is enough to take the lead.'),
 (12, 'You lead by one. Five seconds remain and the opponent is driving into the paint. Your nearest teammate is free to help.', array['Help at the rim and contest vertically', 'Switch to full-court pressure', 'Stay outside and concede the layup'], 'The opponent can win with a two, so take away the clearest shot.'),
 (13, 'Their ball handler just picked up the dribble and the shot clock shows two seconds.', array['Deny the easiest outlet and stay vertical', 'Reach across both arms', 'Back away from their closest shooter'], 'The defense can use the clock by denying a quick pass and avoiding a foul.'),
 (14, 'A hard closeout flies past your shooter. The rim protector has followed a cutter out of the paint.', array['Attack the open lane', 'Shoot through the closeout', 'Wait for the rim protector to recover'], 'The fly-by and empty paint create a clear driving lane.'),
 (15, 'On defense, your opponent immediately goes backdoor when you overplay their entry pass.', array['Open your stance and protect the cutting lane', 'Move farther into the passing lane', 'Turn your back to watch the ball'], 'An open stance lets you see the pass and stay between the cutter and the rim.'),
 (16, 'You recover a loose ball on a two-on-one. The only defender steps toward you and your teammate has an open lane.', array['Pass to the teammate for the finish', 'Pull up for a contested jumper', 'Veer into the defender for contact'], 'The pass uses the numbers advantage after the defender commits.'),
 (17, 'Three seconds remain on the shot clock. Your teammate has caught the ball in rhythm for an open corner three.', array['Take the open shot immediately', 'Reset the offense at half court', 'Run a new pick-and-roll'], 'There is time for the clean catch-and-shoot and little time to build another look.'),
 (18, 'You lead by four with ten seconds left. The opposing wing drives and their best shooter waits open in the corner.', array['Stay attached to the corner shooter', 'Double the driver with the corner defender', 'Foul the driver from behind'], 'Protecting the three-point line makes the four-point margin harder to erase.');

create function cv_dev_private.clutch_calls(p_action text, p_round uuid, p_step integer, p_pick integer)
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
begin
  if player_id is null or not exists (
    select 1 from public.profiles p where p.id=player_id and not coalesce(p.banned,false) and p.role is distinct from 'owner'
  ) then raise exception 'A Ranked player account is required.' using errcode='42501'; end if;
  if p_action is null or p_action not in ('status','start','answer') then
    raise exception 'Unknown Clutch Calls action.' using errcode='22023';
  end if;

  if p_action='start' then
    select array_agg(s.id) into prompt_ids
      from (select id from cv_dev_private.clutch_prompts order by random() limit 5) s;
    insert into cv_dev_private.clutch_rounds(player,round_id,season,prompts,rotations)
      values(player_id,gen_random_uuid(),month_key,prompt_ids,array(select floor(random()*3)::int from generate_series(1,5)))
    on conflict (player) do update set
      round_id=excluded.round_id,season=excluded.season,prompts=excluded.prompts,rotations=excluded.rotations,
      answers='{}',correct=0
    where clutch_rounds.season<>month_key or cardinality(clutch_rounds.answers)=5;
  end if;

  select * into game from cv_dev_private.clutch_rounds where player=player_id for update;
  if game.round_id is null or game.season<>month_key then return 'null'::jsonb; end if;
  step:=cardinality(game.answers);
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
      if step=5 and game.correct>=4 then
        insert into public.ranked_events(user_id,event,season,points)
          values(player_id,'cc:'||month_key,month_key,5)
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
    'id',game.round_id,'step',step,'correct',game.correct,'points',case when step=5 and game.correct>=4 then 5 else 0 end,
    'question',case when step<5 then jsonb_build_object('situation',next_prompt.situation,
      'choices',array[next_prompt.choices[choice+1],next_prompt.choices[mod(choice+1,3)+1],next_prompt.choices[mod(choice+2,3)+1]]) end,
    'last',case when step>0 then jsonb_build_object(
      'correct',mod(game.answers[step]+game.rotations[step],3)=0,
      'answer',previous_prompt.choices[1],'explanation',previous_prompt.explanation) end
  );
end $$;

create function cv_dev_private.ranked_pass(p_season text, p_claim boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  player_id uuid := auth.uid();
  month_key text := to_char(now() at time zone 'UTC','YYYY-MM');
  previous_key text := to_char((now() at time zone 'UTC')-interval '1 month','YYYY-MM');
  total bigint;
  rewards jsonb;
  receipts jsonb;
  prefix text;
  ledger constant jsonb := '[
    {"points":25,"coins":100,"spins":0,"lucky":0,"gems":0},
    {"points":75,"coins":0,"spins":1,"lucky":0,"gems":0},
    {"points":150,"coins":0,"spins":0,"lucky":0,"gems":5},
    {"points":300,"coins":250,"spins":0,"lucky":1,"gems":0},
    {"points":500,"coins":0,"spins":0,"lucky":0,"gems":15},
    {"points":800,"coins":400,"spins":2,"lucky":1,"gems":0}
  ]';
begin
  if player_id is null or not exists (
    select 1 from public.profiles p where p.id=player_id and not coalesce(p.banned,false) and p.role is distinct from 'owner'
  ) then raise exception 'A Ranked player account is required.' using errcode='42501'; end if;
  if p_season is null or p_season not in (month_key,previous_key) then
    raise exception 'Choose the current or previous Ranked season.' using errcode='22023';
  end if;
  select coalesce(sum(e.points),0) into total from public.ranked_events e where e.user_id=player_id and e.season=p_season;
  prefix:='ranked-pass:'||player_id||':'||p_season||':';

  if p_claim then
    insert into public.reward_receipts(id,user_id,coins,spins,lucky,gems,label)
      select prefix||t.points, player_id,t.coins,t.spins,t.lucky,t.gems,'Ranked Pass · '||p_season||' · '||t.points||' points'
      from jsonb_to_recordset(ledger) t(points int,coins int,spins int,lucky int,gems int)
      where t.points<=total
      on conflict (id) do nothing;
  end if;

  select jsonb_agg(tier||jsonb_build_object('claimed',r.id is not null) order by (tier->>'points')::int)
    into rewards from jsonb_array_elements(ledger) tier
    left join public.reward_receipts r on r.id=prefix||(tier->>'points') and r.user_id=player_id;
  select coalesce(jsonb_agg(to_jsonb(r)-'user_id'-'created_at' order by r.id),'[]')
    into receipts from public.reward_receipts r where r.user_id=player_id and starts_with(r.id,prefix);
  return jsonb_build_object('points',total,'rewards',rewards,'receipts',receipts);
end $$;

create function public.cv_clutch_calls(p_action text, p_round uuid default null, p_step int default null, p_pick int default null)
returns jsonb language sql security invoker set search_path='' as $$
  select cv_dev_private.clutch_calls(p_action,p_round,p_step,p_pick)
$$;
create function public.cv_ranked_pass(p_season text,p_claim boolean default false)
returns jsonb language sql security invoker set search_path='' as $$
  select cv_dev_private.ranked_pass(p_season,p_claim)
$$;
revoke all on function cv_dev_private.clutch_calls(text,uuid,int,int), cv_dev_private.ranked_pass(text,boolean),
  public.cv_clutch_calls(text,uuid,int,int), public.cv_ranked_pass(text,boolean) from public, anon, authenticated;
grant execute on function cv_dev_private.clutch_calls(text,uuid,int,int), cv_dev_private.ranked_pass(text,boolean),
  public.cv_clutch_calls(text,uuid,int,int), public.cv_ranked_pass(text,boolean) to authenticated;

commit;
