-- Fan fund (Update 51.4). Run once in the Supabase SQL editor; running it again changes nothing.
--
-- Everyone gives coins to one pot a month. When it reaches 25,000, every player can claim that month's picture frame.
-- What it adds:
--   fan_fund          one small row per giver and month (about 60 bytes); rows older than three months are removed
--   fan_fund_months   one row per month: its total, how many gave, and when it was reached
--   cv_fan_fund()     what the page shows: the pot, your part, the names on the plaque and last month's result
--   cv_fan_give()     gives 100 to 5,000 coins a month, checked against the coins in your synced save
--
-- Nothing that exists is changed: no table, row or function from before is touched. The game works without this file:
-- the fan fund just doesn't show. To take it out again:
--   drop function public.cv_fan_give(integer, boolean), public.cv_fan_fund(); drop table public.fan_fund, public.fan_fund_months;
begin;

create table if not exists public.fan_fund (
  month date not null check (extract(day from month) = 1),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null check (amount between 100 and 5000),
  named boolean not null default false,
  primary key (month, user_id)
);
create table if not exists public.fan_fund_months (
  month date primary key check (extract(day from month) = 1),
  total integer not null default 0,
  givers integer not null default 0,
  reached_at timestamptz
);
-- Only the two functions below read or write these.
alter table public.fan_fund enable row level security;
alter table public.fan_fund_months enable row level security;
revoke all on public.fan_fund, public.fan_fund_months from anon, authenticated;

create or replace function public.cv_fan_fund() returns jsonb
language sql stable security definer set search_path = '' as $$
  with m as (select date_trunc('month', now() at time zone 'utc')::date as month)
  select jsonb_build_object(
    'month', to_char(m.month, 'YYYY-MM'),
    'goal', 25000,
    'total', coalesce(t.total, 0),
    'givers', coalesce(t.givers, 0),
    'mine', coalesce((select f.amount from public.fan_fund f where f.month = m.month and f.user_id = auth.uid()), 0),
    'named', coalesce((select f.named from public.fan_fund f where f.month = m.month and f.user_id = auth.uid()), false),
    'plaque', coalesce((select jsonb_agg(x.username order by x.amount desc, x.username) from (
      select p.username::text as username, f.amount from public.fan_fund f join public.profiles p on p.id = f.user_id
      where f.month = m.month and f.named and p.username is not null and not coalesce(p.banned, false)
      order by f.amount desc, p.username limit 12) x), '[]'::jsonb),
    'reached', coalesce((select jsonb_agg(to_char(r.month, 'YYYY-MM') order by r.month) from public.fan_fund_months r
      where r.reached_at is not null and r.month >= (m.month - interval '1 month')::date), '[]'::jsonb))
  from m left join public.fan_fund_months t on t.month = m.month;
$$;
revoke all on function public.cv_fan_fund() from public;
grant execute on function public.cv_fan_fund() to anon, authenticated;

create or replace function public.cv_fan_give(p_amount integer, p_named boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  this_month date := date_trunc('month', now() at time zone 'utc')::date;
  had integer; coins numeric := 0;
begin
  if me is null then raise exception 'Sign in to give to the fan fund.'; end if;
  if not exists (select 1 from public.profiles where id = me and username is not null and not coalesce(banned, false)) then raise exception 'Pick a GM name first.'; end if;
  if p_amount is null or p_amount < 100 then raise exception 'Give at least 100 coins.'; end if;
  -- One gift at a time for each player, so two taps can't pass the monthly limit.
  perform pg_advisory_xact_lock(hashtextextended('fan_fund:' || me::text, 0));
  select amount into had from public.fan_fund where month = this_month and user_id = me;
  if coalesce(had, 0) + p_amount > 5000 then raise exception 'You can give 5,000 coins a month. You have % left this month.', 5000 - coalesce(had, 0); end if;
  begin
    select coalesce((data->'storage'->>'cv-relics')::jsonb->>'coins', '0')::numeric into coins from public.progress where user_id = me;
  exception when others then coins := 0;
  end;
  if coalesce(coins, 0) < p_amount then raise exception 'Your synced save has fewer coins than that. Sync in Settings, then try again.'; end if;

  insert into public.fan_fund as f (month, user_id, amount, named) values (this_month, me, p_amount, coalesce(p_named, false))
    on conflict (month, user_id) do update set amount = f.amount + excluded.amount, named = excluded.named;
  insert into public.fan_fund_months as t (month, total, givers, reached_at)
    values (this_month, p_amount, 1, case when p_amount >= 25000 then now() end)
    on conflict (month) do update set total = t.total + p_amount, givers = t.givers + case when had is null then 1 else 0 end,
      reached_at = coalesce(t.reached_at, case when t.total + p_amount >= 25000 then now() end);
  -- Small on purpose: who gave is only needed for the plaque.
  delete from public.fan_fund where month < (this_month - interval '3 months')::date;
  return public.cv_fan_fund();
end $$;
revoke all on function public.cv_fan_give(integer, boolean) from public, anon;
grant execute on function public.cv_fan_give(integer, boolean) to authenticated;

commit;
