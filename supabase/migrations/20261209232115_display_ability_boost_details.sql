begin;

create or replace function cv_dev_private.my_dev_rewards() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid := auth.uid(); joined timestamptz; valid boolean;
begin
  select a.created_at,not coalesce(a.is_anonymous,false) and not coalesce(p.banned,false) into joined,valid
    from public.profiles p join auth.users a on a.id=p.id where p.id=me;
  if not coalesce(valid,false) then return jsonb_build_object('title',null,'boosts','[]'::jsonb,'updates','[]'::jsonb); end if;
  return jsonb_build_object(
    'title',cv_dev_private.profile_title(me),
    'boosts',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'kind',b.kind,'amount',b.amount,'expires_at',b.expires_at))
      from cv_dev_private.player_boosts b where (b.target=me or b.target is null) and b.revoked_at is null
        and (b.expires_at is null or b.expires_at>now())),'[]'),
    'updates',coalesce((select jsonb_agg(to_jsonb(updates) order by at desc) from (
      select * from (
        select 'dev:' || n.id as id,n.kind,n.title,n.body,n.created_at as at,
          case when b.id is not null then jsonb_build_object('id',b.id,'kind',b.kind,'amount',b.amount,
            'expires_at',b.expires_at,'revoked_at',b.revoked_at) end as ability
        from cv_dev_private.player_updates n
        left join cv_dev_private.player_boosts b on n.kind='boost' and n.id=b.id and n.target is not distinct from b.target
        where n.target=me or (n.target is null and n.created_at>=joined)
        union all
        select 'gift:' || g.id,'gift',case when g.sender is null then 'CourtVision giveaway' else 'A developer sent you a gift' end,
          concat_ws(E'\n\n',nullif(g.message,''),nullif(concat_ws(' · ',
            case when g.coins>0 then g.coins || ' coins' end,
            case when g.gems>0 then g.gems || ' gems' end,
            case when g.spins>0 then g.spins || ' spins' end,
            case when g.lucky>0 then g.lucky || ' lucky spins' end,
            case when jsonb_array_length(g.items)>0 then jsonb_array_length(g.items) || ' relics' end,
            case when jsonb_array_length(g.cosmetics)>0 then jsonb_array_length(g.cosmetics) || ' cosmetics' end),'')),g.created_at,null::jsonb
        from public.gifts g where g.recipient=me and not g.claimed and
          (g.sender is null or exists (select 1 from cv_dev_private.owners o join public.profiles p on p.id=o.user_id where o.user_id=g.sender and p.role='owner'))
      ) events order by at desc,id desc limit 80
    ) updates),'[]'));
end $$;

notify pgrst,'reload schema';
commit;
