begin;

create table cv_dev_private.ranked_pass_clutch_wins (
  user_id uuid not null references public.profiles(id) on delete cascade,
  season text not null,
  wins bigint not null check (wins > 0),
  primary key (user_id, season)
);
alter table cv_dev_private.ranked_pass_clutch_wins enable row level security;
revoke all on cv_dev_private.ranked_pass_clutch_wins from public, anon, authenticated;

-- Carry forward confirmed Clutch wins from before the pass tracked them separately.
lock table cv_dev_private.clutch_rounds in share row exclusive mode;
insert into cv_dev_private.ranked_pass_clutch_wins (user_id, season, wins)
select user_id, season, points / 5 from public.ranked_events
where event = 'cc:' || season and points >= 5;

create function cv_dev_private.note_ranked_pass_clutch_win()
returns trigger language plpgsql set search_path = '' as $$
begin
  insert into cv_dev_private.ranked_pass_clutch_wins as history (user_id, season, wins)
  values (new.player, new.season, 1)
  on conflict (user_id, season) do update set wins = history.wins + 1;
  return new;
end
$$;
revoke all on function cv_dev_private.note_ranked_pass_clutch_win() from public, anon, authenticated;

create trigger ranked_pass_clutch_win
after update of answers on cv_dev_private.clutch_rounds
for each row
when (old.round_id = new.round_id and cardinality(old.answers) = 4
      and cardinality(new.answers) = 5 and new.correct >= 4)
execute function cv_dev_private.note_ranked_pass_clutch_win();

create or replace function cv_dev_private.ranked_pass(p_season text, p_claim boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player_id uuid := auth.uid();
  month_key text := to_char(now() at time zone 'UTC', 'YYYY-MM');
  previous_key text := to_char((now() at time zone 'UTC') - interval '1 month', 'YYYY-MM');
  season_start date;
  pass_xp bigint;
  rewards jsonb;
  receipts jsonb;
  reward_prefix text;
  cosmetic_prefix text;
  collection constant text[] := array[
    'ranked-pass-clock', 'ranked-pass-mint', 'ranked-pass-press',
    'ranked-pass-rim', 'ranked-pass-steel', 'ranked-pass-glass',
    'ranked-pass-playbook', 'ranked-pass-blacklight', 'ranked-pass-afterhours',
    'ranked-pass-bolt', 'ranked-pass-gold', 'ranked-pass-foundry',
    'ranked-pass-prism', 'ranked-pass-spectrum', 'ranked-pass-lastshot'
  ];
begin
  if player_id is null or not exists (
    select 1 from public.profiles p where p.id = player_id and not coalesce(p.banned, false) and p.role is distinct from 'owner'
  ) then raise exception 'A Ranked player account is required.' using errcode = '42501'; end if;
  if p_season is null or p_season not in (month_key, previous_key) then
    raise exception 'Choose the current or previous Ranked season.' using errcode = '22023';
  end if;

  season_start := (p_season || '-01')::date;
  -- Hunt receipts encode the series won. A Rebuild receipt reaches 100 only on a championship
  -- (three stars and a title bonus). Daily Legend exposes the confirmed win directly.
  -- Career of the Week and daily goals are scored activities without a win condition.
  select coalesce((
    select sum(15 * (e.points / 12) + case when e.points = 120 then 100 else 0 end)
    from public.ranked_events e
    where e.user_id = player_id and e.season = p_season and e.event like 'rh:%'
      and e.points between 0 and 120 and e.points % 12 = 0
  ), 0) + (
    select count(*) * 75 from public.daily_legend d
    where d.user_id = player_id and d.won and d.day >= season_start and d.day < season_start + interval '1 month'
  ) + (
    select count(*) * 150 from public.ranked_events e
    where e.user_id = player_id and e.season = p_season and e.event like 'wr:%' and e.points = 100
  ) + coalesce((
    select h.wins * 25 from cv_dev_private.ranked_pass_clutch_wins h
    where h.user_id = player_id and h.season = p_season
  ), 0) into pass_xp;

  reward_prefix := 'ranked-pass-v2:' || player_id || ':' || p_season || ':';
  cosmetic_prefix := 'ranked-pass-cosmetic:' || player_id || ':';

  select jsonb_agg(to_jsonb(t) order by t.tier) into rewards from (
    select tier,
      case when tier <= 30 then tier * 50 else 1500 + (tier - 30) * 100 end as xp,
      case when tier = 30 then 1500 when tier <= 30 and tier % 5 = 0 then 250 + tier * 20
           when tier <= 30 and tier % 3 = 1 then 100 + tier * 25 else 0 end as coins,
      case when tier = 30 then 5 when tier <= 30 and tier % 5 <> 0 and tier % 3 = 2
           then case when tier >= 16 then 2 else 1 end else 0 end as spins,
      case when tier = 30 then 3 when tier <= 30 and tier % 5 = 0 then 1 else 0 end as lucky,
      case when tier = 30 then 40 when tier <= 30 and tier % 5 = 0 then tier
           when tier <= 30 and tier % 3 = 0 then 5 + tier / 3 else 0 end as gems,
      collection[tier - 30] as cosmetic
    from generate_series(1, 45) tier
  ) t;

  if p_claim then
    insert into public.reward_receipts (id, user_id, coins, spins, lucky, gems, cosmetics, label)
    select case when t.cosmetic is null then reward_prefix || t.tier else cosmetic_prefix || t.cosmetic end,
      player_id, t.coins, t.spins, t.lucky, t.gems,
      case when t.cosmetic is null then '[]'::jsonb else jsonb_build_array(t.cosmetic) end,
      'Ranked Pass · ' || p_season || ' · Tier ' || t.tier
    from jsonb_to_recordset(rewards) t(tier int, xp int, coins int, spins int, lucky int, gems int, cosmetic text)
    where t.xp <= pass_xp
    on conflict (id) do nothing;
  end if;

  select jsonb_agg(tier || jsonb_build_object('claimed', r.id is not null) order by (tier->>'tier')::int)
  into rewards from jsonb_array_elements(rewards) tier
  left join public.reward_receipts r on r.user_id = player_id
    and r.id = case when tier->>'cosmetic' is null then reward_prefix || (tier->>'tier')
                 else cosmetic_prefix || (tier->>'cosmetic') end;

  select coalesce(jsonb_agg(to_jsonb(r) - 'user_id' - 'created_at' order by r.id), '[]')
  into receipts from public.reward_receipts r where r.user_id = player_id
    and (starts_with(r.id, reward_prefix) or starts_with(r.id, cosmetic_prefix));

  return jsonb_build_object('xp', pass_xp, 'rewards', rewards, 'receipts', receipts);
end
$$;

-- Profile icons and colors are writable by players. Require the same durable
-- receipt that the locker uses before showing a pass cosmetic on a public profile.
create function cv_dev_private.check_ranked_pass_profile_cosmetics()
returns trigger language plpgsql set search_path = '' as $$
declare
  cosmetic text;
begin
  if new.role = 'owner' then return new; end if;
  for cosmetic in
    select key from (values (new.icon, old.icon), (split_part(new.color, '|', 1), split_part(old.color, '|', 1))) as c(key, previous)
    where starts_with(key, 'ranked-pass-') and key is distinct from previous
  loop
    if not exists (select 1 from public.reward_receipts r where r.user_id = new.id
      and r.id = 'ranked-pass-cosmetic:' || new.id || ':' || cosmetic and r.cosmetics ? cosmetic) then
      raise exception 'Claim this Ranked Pass cosmetic before equipping it.' using errcode = '42501';
    end if;
  end loop;
  return new;
end
$$;
revoke all on function cv_dev_private.check_ranked_pass_profile_cosmetics() from public, anon, authenticated;

create trigger ranked_pass_profile_cosmetics
before update of icon, color on public.profiles
for each row execute function cv_dev_private.check_ranked_pass_profile_cosmetics();

commit;
