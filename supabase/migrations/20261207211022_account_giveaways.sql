begin;

create schema if not exists cv_dev_private;
create table if not exists cv_dev_private.giveaways (
  owner_id uuid not null,
  title_key text not null,
  reward jsonb not null,
  created_at timestamptz not null,
  recipient_count integer not null default 0,
  primary key (owner_id, title_key)
);
alter table cv_dev_private.giveaways enable row level security;
revoke all on cv_dev_private.giveaways from public, anon, authenticated, service_role;
grant usage on schema cv_dev_private to service_role;

-- A null sender identifies a CourtVision giveaway. Player gifts keep their
-- sender, daily limit and uniqueness constraint.
alter table public.gifts alter column sender drop not null;

create or replace function cv_dev_private.publish_giveaway(p_owner uuid, p_title text, p_reward jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  normalized_title text := lower(btrim(p_title));
  published_at timestamptz := statement_timestamp();
  prior_reward jsonb;
  sent_count integer;
begin
  if not exists (
    select 1 from public.profiles p where p.id=p_owner and p.role='owner' and not p.banned
  ) then
    raise exception 'Only the game owner can publish giveaways.' using errcode='42501';
  end if;

  insert into cv_dev_private.giveaways(owner_id, title_key, reward, created_at)
  values(p_owner, normalized_title, p_reward, published_at)
  on conflict do nothing;

  if not found then
    select g.reward, g.recipient_count into prior_reward, sent_count
      from cv_dev_private.giveaways g
      where g.owner_id=p_owner and g.title_key=normalized_title;
    if prior_reward is distinct from p_reward then
      return jsonb_build_object('conflict', true);
    end if;
    return jsonb_build_object('recipients', sent_count, 'alreadyPublished', true);
  end if;

  insert into public.gifts(sender, recipient, day, coins, spins, lucky, gems, items, cosmetics, message, created_at)
    select null, p.id, (published_at at time zone 'UTC')::date,
      (p_reward->>'coins')::integer, (p_reward->>'spins')::integer,
      (p_reward->>'lucky')::integer, (p_reward->>'gems')::integer,
      p_reward->'items', p_reward->'cosmetics',
      concat_ws(' · ', btrim(p_title), nullif(p_reward->>'message','')), published_at
    from public.profiles p join auth.users a on a.id=p.id
    where not coalesce(a.is_anonymous,false) and coalesce(a.created_at,p.created_at) <= published_at;
  get diagnostics sent_count = row_count;
  update cv_dev_private.giveaways g set recipient_count=sent_count
    where g.owner_id=p_owner and g.title_key=normalized_title;
  return jsonb_build_object('recipients', sent_count, 'alreadyPublished', false);
end $$;
revoke all on function cv_dev_private.publish_giveaway(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function cv_dev_private.publish_giveaway(uuid,text,jsonb) to service_role;

create or replace function public.cv_publish_giveaway(p_owner uuid, p_title text, p_reward jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
  select cv_dev_private.publish_giveaway(p_owner,p_title,p_reward);
$$;
revoke all on function public.cv_publish_giveaway(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.cv_publish_giveaway(uuid,text,jsonb) to service_role;

create or replace function public.claim_gifts_v2()
returns table(id text, coins integer, spins integer, lucky integer, gems integer, items jsonb, cosmetics jsonb, label text)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  g public.gifts%rowtype;
  rotation_week integer;
  coin_multiplier integer;
begin
  if me is null or not exists(select 1 from public.profiles p where p.id=me and not p.banned) then
    raise exception 'Sign in to collect gifts.';
  end if;
  rotation_week := floor(extract(epoch from (now()-timestamptz '2026-01-05 00:00:00+00'))/604800);
  coin_multiplier := case when (rotation_week<41 and mod(mod(rotation_week,5)+5,5)=3)
    or (rotation_week>=41 and mod(rotation_week-41,6)=4) then 2 else 1 end;
  for g in select * from public.gifts where recipient=me and not claimed for update loop
    insert into public.reward_receipts(id,user_id,coins,spins,lucky,gems,items,cosmetics,label)
    values('gift:'||g.id,me,
      case when g.sender is null then g.coins else g.coins*coin_multiplier end,
      g.spins,g.lucky,g.gems,g.items,g.cosmetics,
      case when g.sender is null then 'CourtVision giveaway' else
        'Gift from '||coalesce((select p.username::text from public.profiles p where p.id=g.sender),'a friend') end)
    on conflict do nothing;
    update public.gifts set claimed=true where gifts.id=g.id;
  end loop;
  return query select r.id,r.coins,r.spins,r.lucky,r.gems,r.items,r.cosmetics,r.label
    from public.reward_receipts r where r.user_id=me and r.id like 'gift:%' order by r.created_at desc limit 1000;
end $$;
revoke all on function public.claim_gifts_v2() from public, anon;
grant execute on function public.claim_gifts_v2() to authenticated;

notify pgrst, 'reload schema';
commit;
