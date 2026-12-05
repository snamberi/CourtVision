-- Owner console v2; install after dev_dashboard.sql.
begin;
create table if not exists cv_dev_private.owner_audit (
 id bigint generated always as identity primary key,
 actor uuid references auth.users(id) on delete set null,
 target uuid references auth.users(id) on delete set null,
 action text not null, reason text not null, before_value jsonb, after_value jsonb,
 created_at timestamptz not null default now()
);
alter table cv_dev_private.owner_audit enable row level security;
revoke all on cv_dev_private.owner_audit from public,anon,authenticated;
create or replace function cv_dev_private.require_owner()
returns void language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from cv_dev_private.owners o join public.profiles p on p.id=o.user_id where o.user_id=auth.uid() and p.role='owner' and not coalesce(p.banned,false))
 then raise exception 'Not found' using errcode='42501'; end if;
end $$;
revoke all on function cv_dev_private.require_owner() from public,anon,authenticated;

create or replace function cv_dev_private.console_details()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform cv_dev_private.require_owner();
 with board as (select b.* from public.lb_progress b join public.profiles p on p.id=b.id where p.role is distinct from 'owner' and not coalesce(p.banned,false)),
 careers as (select c.* from public.lb_players c join public.profiles p on p.id=c.user_id where p.role is distinct from 'owner' and not coalesce(p.banned,false)),
 matches as (select m.* from public.pvp_matches m join public.profiles a on a.id=m.challenger join public.profiles b on b.id=m.defender where a.role is distinct from 'owner' and b.role is distinct from 'owner' and not coalesce(a.banned,false) and not coalesce(b.banned,false)),
 scored as (select (g->>'us')::numeric us,(g->>'them')::numeric them from matches cross join lateral jsonb_array_elements(case when jsonb_typeof(games)='array' then games else '[]'::jsonb end) g where jsonb_typeof(g->'us')='number' and jsonb_typeof(g->'them')='number')
, community_gifts as (select g.* from public.gifts g where not exists(select 1 from cv_dev_private.owners o where o.user_id=g.recipient) and not exists(select 1 from public.profiles p where p.id=g.recipient and p.role='owner'))
 select jsonb_build_object(
 'community',jsonb_build_array(jsonb_build_object('label','Named accounts','value',(select count(*) from public.profiles where username is not null),'detail',''),
jsonb_build_object('label','Unnamed accounts','value',(select count(*) from public.profiles where username is null),'detail',''),
jsonb_build_object('label','Owner accounts','value',(select count(*) from public.profiles where role='owner'),'detail',''),
jsonb_build_object('label','Banned profiles','value',(select count(*) from public.profiles where banned is true),'detail',''),
jsonb_build_object('label','Profiles with positive XP','value',(select count(*) from board where xp>0),'detail',''),
jsonb_build_object('label','Average GM level','value',(select round(avg(level),2) from board),'detail',''),
jsonb_build_object('label','Maximum GM level','value',(select max(level) from board),'detail',''),
jsonb_build_object('label','Median GM level','value',(select percentile_cont(.5) within group(order by level) from board),'detail',''),
jsonb_build_object('label','Average Court Score','value',(select round(avg(xp),2) from board),'detail',''),
jsonb_build_object('label','Median Court Score','value',(select percentile_cont(.5) within group(order by xp) from board),'detail',''),
jsonb_build_object('label','Total Court Score','value',(select sum(xp) from board),'detail',''),
jsonb_build_object('label','Average tracked playtime (h)','value',(select round(avg(play_hours),2) from board),'detail',''),
jsonb_build_object('label','Accounts with tracked playtime','value',(select count(*) from board where stats ? 'playSeconds'),'detail',''),
jsonb_build_object('label','Synced progress rows','value',(select count(*) from public.progress),'detail',''),
jsonb_build_object('label','Accounts synced last 24h','value',(select count(*) from public.progress where updated_at>=now()-interval '24 hours'),'detail',''),
jsonb_build_object('label','Accounts synced last 7 days','value',(select count(*) from public.progress where updated_at>=now()-interval '7 days'),'detail',''),
jsonb_build_object('label','Account trophy records','value',(select count(*) from public.game_trophies where game='courtvision'),'detail',''),
jsonb_build_object('label','Achievement unlock rows','value',(select count(*) from public.user_achievements),'detail','')),
 'simulation',jsonb_build_array(jsonb_build_object('label','Career records','value',(select count(*) from careers),'detail',''),
jsonb_build_object('label','Career GMs','value',(select count(distinct user_id) from careers),'detail',''),
jsonb_build_object('label','Career seasons','value',(select sum(seasons) from careers),'detail',''),
jsonb_build_object('label','Average career length','value',(select round(avg(seasons),2) from careers),'detail',''),
jsonb_build_object('label','Average career PPG','value',(select round(avg(ppg::numeric),2) from careers),'detail','Unweighted career averages'),
jsonb_build_object('label','Average career RPG','value',(select round(avg(rpg::numeric),2) from careers),'detail',''),
jsonb_build_object('label','Average career APG','value',(select round(avg(apg::numeric),2) from careers),'detail',''),
jsonb_build_object('label','Career points total','value',(select sum(points) from careers),'detail',''),
jsonb_build_object('label','Career points per player','value',(select round(avg(points),1) from careers),'detail',''),
jsonb_build_object('label','Career championships','value',(select sum(titles) from careers),'detail',''),
jsonb_build_object('label','Career MVP awards','value',(select sum(mvps) from careers),'detail',''),
jsonb_build_object('label','Career All-Star selections','value',(select sum(all_stars) from careers),'detail',''),
jsonb_build_object('label','Average legacy score','value',(select round(avg(legacy),2) from careers),'detail',''),
jsonb_build_object('label','Maximum career PPG','value',(select max(ppg) from careers),'detail',''),
jsonb_build_object('label','Maximum career RPG','value',(select max(rpg) from careers),'detail',''),
jsonb_build_object('label','Maximum career APG','value',(select max(apg) from careers),'detail',''),
jsonb_build_object('label','Longest career','value',(select max(seasons) from careers),'detail',''),
jsonb_build_object('label','Most career MVPs','value',(select max(mvps) from careers),'detail',''),
jsonb_build_object('label','Most career titles','value',(select max(titles) from careers),'detail',''),
jsonb_build_object('label','Highest career point total','value',(select max(points) from careers),'detail',''),
jsonb_build_object('label','PvP series stored','value',(select count(*) from matches),'detail',''),
jsonb_build_object('label','PvP pending series','value',(select count(*) from matches where status='pending'),'detail',''),
jsonb_build_object('label','PvP scored games','value',(select count(*) from scored),'detail',''),
jsonb_build_object('label','PvP average challenger points','value',(select round(avg(us),2) from scored),'detail',''),
jsonb_build_object('label','PvP average defender points','value',(select round(avg(them),2) from scored),'detail',''),
jsonb_build_object('label','PvP average combined points','value',(select round(avg(us+them),2) from scored),'detail',''),
jsonb_build_object('label','PvP average scoring margin','value',(select round(avg(abs(us-them)),2) from scored),'detail',''),
jsonb_build_object('label','PvP highest game score','value',(select max(greatest(us,them)) from scored),'detail',''),
jsonb_build_object('label','PvP largest margin','value',(select max(abs(us-them)) from scored),'detail',''),
jsonb_build_object('label','PvP challenger win %','value',(select round(100*avg((us>them)::int),2) from scored),'detail',''),
jsonb_build_object('label','Franchise-wide FG%','value',(select null::numeric),'detail','Not uploaded; local-only games excluded'),
jsonb_build_object('label','Franchise-wide pace','value',(select null::numeric),'detail','Not uploaded'),
jsonb_build_object('label','League-wide PPG','value',(select null::numeric),'detail','Not uploaded')),
 'modes',jsonb_build_array(jsonb_build_object('label','Wins · total','value',(select sum(case when jsonb_typeof(stats->'wins')='number' then (stats->>'wins')::numeric end) from board),'detail',''),
jsonb_build_object('label','Wins · average','value',(select round(avg(case when jsonb_typeof(stats->'wins')='number' then (stats->>'wins')::numeric end),2) from board),'detail','Among profiles with numeric values'),
jsonb_build_object('label','Seasons · total','value',(select sum(case when jsonb_typeof(stats->'seasons')='number' then (stats->>'seasons')::numeric end) from board),'detail',''),
jsonb_build_object('label','Seasons · average','value',(select round(avg(case when jsonb_typeof(stats->'seasons')='number' then (stats->>'seasons')::numeric end),2) from board),'detail','Among profiles with numeric values'),
jsonb_build_object('label','Championships · total','value',(select sum(case when jsonb_typeof(stats->'titles')='number' then (stats->>'titles')::numeric end) from board),'detail',''),
jsonb_build_object('label','Championships · average','value',(select round(avg(case when jsonb_typeof(stats->'titles')='number' then (stats->>'titles')::numeric end),2) from board),'detail','Among profiles with numeric values'),
jsonb_build_object('label','Retired careers · total','value',(select sum(case when jsonb_typeof(stats->'careers')='number' then (stats->>'careers')::numeric end) from board),'detail',''),
jsonb_build_object('label','Retired careers · average','value',(select round(avg(case when jsonb_typeof(stats->'careers')='number' then (stats->>'careers')::numeric end),2) from board),'detail','Among profiles with numeric values'),
jsonb_build_object('label','Hall of Famers · total','value',(select sum(case when jsonb_typeof(stats->'hallOfFame')='number' then (stats->>'hallOfFame')::numeric end) from board),'detail',''),
jsonb_build_object('label','Hall of Famers · average','value',(select round(avg(case when jsonb_typeof(stats->'hallOfFame')='number' then (stats->>'hallOfFame')::numeric end),2) from board),'detail','Among profiles with numeric values'),
jsonb_build_object('label','Hunt runs · total','value',(select sum(case when jsonb_typeof(stats->'huntRuns')='number' then (stats->>'huntRuns')::numeric end) from board),'detail',''),
jsonb_build_object('label','Hunt runs · average','value',(select round(avg(case when jsonb_typeof(stats->'huntRuns')='number' then (stats->>'huntRuns')::numeric end),2) from board),'detail','Among profiles with numeric values'),
jsonb_build_object('label','Hunt wins · total','value',(select sum(case when jsonb_typeof(stats->'huntWins')='number' then (stats->>'huntWins')::numeric end) from board),'detail',''),
jsonb_build_object('label','Hunt wins · average','value',(select round(avg(case when jsonb_typeof(stats->'huntWins')='number' then (stats->>'huntWins')::numeric end),2) from board),'detail','Among profiles with numeric values'),
jsonb_build_object('label','Daily wins · total','value',(select sum(case when jsonb_typeof(stats->'dailyWins')='number' then (stats->>'dailyWins')::numeric end) from board),'detail',''),
jsonb_build_object('label','Daily wins · average','value',(select round(avg(case when jsonb_typeof(stats->'dailyWins')='number' then (stats->>'dailyWins')::numeric end),2) from board),'detail','Among profiles with numeric values'),
jsonb_build_object('label','Rebuild stars · total','value',(select sum(case when jsonb_typeof(stats->'rebuildStars')='number' then (stats->>'rebuildStars')::numeric end) from board),'detail',''),
jsonb_build_object('label','Rebuild stars · average','value',(select round(avg(case when jsonb_typeof(stats->'rebuildStars')='number' then (stats->>'rebuildStars')::numeric end),2) from board),'detail','Among profiles with numeric values'),
jsonb_build_object('label','Rebuild titles · total','value',(select sum(case when jsonb_typeof(stats->'rebuildTitles')='number' then (stats->>'rebuildTitles')::numeric end) from board),'detail',''),
jsonb_build_object('label','Rebuild titles · average','value',(select round(avg(case when jsonb_typeof(stats->'rebuildTitles')='number' then (stats->>'rebuildTitles')::numeric end),2) from board),'detail','Among profiles with numeric values'),
jsonb_build_object('label','Perfect titles · total','value',(select sum(case when jsonb_typeof(stats->'perfectTitles')='number' then (stats->>'perfectTitles')::numeric end) from board),'detail',''),
jsonb_build_object('label','Perfect titles · average','value',(select round(avg(case when jsonb_typeof(stats->'perfectTitles')='number' then (stats->>'perfectTitles')::numeric end),2) from board),'detail','Among profiles with numeric values'),
jsonb_build_object('label','Perfect 98-0 runs · total','value',(select sum(case when jsonb_typeof(stats->'perfect98')='number' then (stats->>'perfect98')::numeric end) from board),'detail',''),
jsonb_build_object('label','Perfect 98-0 runs · average','value',(select round(avg(case when jsonb_typeof(stats->'perfect98')='number' then (stats->>'perfect98')::numeric end),2) from board),'detail','Among profiles with numeric values'),
jsonb_build_object('label','Achievements · total','value',(select sum(case when jsonb_typeof(stats->'achievements')='number' then (stats->>'achievements')::numeric end) from board),'detail',''),
jsonb_build_object('label','Achievements · average','value',(select round(avg(case when jsonb_typeof(stats->'achievements')='number' then (stats->>'achievements')::numeric end),2) from board),'detail','Among profiles with numeric values'),
jsonb_build_object('label','Mode achievements · total','value',(select sum(case when jsonb_typeof(stats->'modeAchievements')='number' then (stats->>'modeAchievements')::numeric end) from board),'detail',''),
jsonb_build_object('label','Mode achievements · average','value',(select round(avg(case when jsonb_typeof(stats->'modeAchievements')='number' then (stats->>'modeAchievements')::numeric end),2) from board),'detail','Among profiles with numeric values'),
jsonb_build_object('label','Trophies · total','value',(select sum(case when jsonb_typeof(stats->'trophies')='number' then (stats->>'trophies')::numeric end) from board),'detail',''),
jsonb_build_object('label','Trophies · average','value',(select round(avg(case when jsonb_typeof(stats->'trophies')='number' then (stats->>'trophies')::numeric end),2) from board),'detail','Among profiles with numeric values'),
jsonb_build_object('label','Weekly score records','value',(select count(*) from public.weekly_scores),'detail',''),
jsonb_build_object('label','Ranked event entries','value',(select count(*) from public.ranked_events),'detail',''),
jsonb_build_object('label','Ranked event points','value',(select sum(points) from public.ranked_events),'detail',''),
jsonb_build_object('label','Rebuild records','value',(select count(*) from public.rebuild_records),'detail',''),
jsonb_build_object('label','Average rebuild stars','value',(select round(avg(stars),2) from public.rebuild_records),'detail',''),
jsonb_build_object('label','Daily challenge entries','value',(select count(*) from public.daily_legend),'detail',''),
jsonb_build_object('label','Daily challenges won','value',(select count(*) from public.daily_legend where won is true),'detail',''),
jsonb_build_object('label','Average daily score','value',(select round(avg(score),2) from public.daily_legend),'detail',''),
jsonb_build_object('label','Code results','value',(select count(*) from public.code_results),'detail',''),
jsonb_build_object('label','Code wins','value',(select sum(wins) from public.code_results),'detail',''),
jsonb_build_object('label','Code losses','value',(select sum(losses) from public.code_results),'detail',''),
jsonb_build_object('label','Average code score','value',(select round(avg(score),2) from public.code_results),'detail',''),
jsonb_build_object('label','Hunt ghosts','value',(select count(*) from public.hunt_ghosts),'detail',''),
jsonb_build_object('label','Average Hunt rating','value',(select round(avg(rating),2) from public.hunt_ghosts),'detail',''),
jsonb_build_object('label','Highest Hunt rating','value',(select max(rating) from public.hunt_ghosts),'detail','')),
 'social',jsonb_build_array(jsonb_build_object('label','Follows','value',(select count(*) from public.follows),'detail',''),
jsonb_build_object('label','Clans','value',(select count(*) from public.clubs),'detail',''),
jsonb_build_object('label','Clan members','value',(select count(*) from public.club_members),'detail',''),
jsonb_build_object('label','Profile-view records','value',(select count(*) from public.profile_views),'detail',''),
jsonb_build_object('label','Gifts sent','value',(select count(*) from community_gifts),'detail','Excludes gifts received by owner accounts'),
jsonb_build_object('label','Gifts claimed','value',(select count(*) from community_gifts where claimed is true),'detail','Excludes gifts received by owner accounts'),
jsonb_build_object('label','Gifts pending','value',(select count(*) from community_gifts where claimed is false),'detail','Excludes gifts received by owner accounts'),
jsonb_build_object('label','Coins gifted','value',(select coalesce(sum(coins),0) from community_gifts),'detail','Excludes gifts received by owner accounts'),
jsonb_build_object('label','Gems gifted','value',(select coalesce(sum(gems),0) from community_gifts),'detail','Excludes gifts received by owner accounts'),
jsonb_build_object('label','Spins gifted','value',(select coalesce(sum(spins),0) from community_gifts),'detail','Excludes gifts received by owner accounts'),
jsonb_build_object('label','Lucky spins gifted','value',(select coalesce(sum(lucky),0) from community_gifts),'detail','Excludes gifts received by owner accounts'),
jsonb_build_object('label','Relics gifted','value',(select coalesce(sum(case when jsonb_typeof(items)='array' then jsonb_array_length(items) else 0 end),0) from community_gifts),'detail','Excludes gifts received by owner accounts'),
jsonb_build_object('label','Cosmetics gifted','value',(select coalesce(sum(case when jsonb_typeof(cosmetics)='array' then jsonb_array_length(cosmetics) else 0 end),0) from community_gifts),'detail','Excludes gifts received by owner accounts'),
jsonb_build_object('label','Reward receipts','value',(select count(*) from public.reward_receipts),'detail',''),
jsonb_build_object('label','Reports','value',(select count(*) from public.reports),'detail',''),
jsonb_build_object('label','CourtChat messages','value',(select count(*) from public.courtchat_messages),'detail',''),
jsonb_build_object('label','Online leagues','value',(select count(*) from public.online_leagues),'detail',''),
jsonb_build_object('label','Online league members','value',(select count(*) from public.online_league_members),'detail',''),
jsonb_build_object('label','Online trades','value',(select count(*) from public.online_trades),'detail',''),
jsonb_build_object('label','Career cloud snapshots','value',(select count(*) from public.career_snapshots),'detail','')),
 'careers',(select coalesce(jsonb_agg(to_jsonb(r) order by r.legacy desc,r.name),'[]'::jsonb) from (select name,username::text gm,legacy,seasons,titles,mvps,all_stars,ppg,rpg,apg,points from careers order by legacy desc,user_id,career_id limit 100) r),
 'careerRecords',jsonb_build_array((select jsonb_build_object('label','Points','name',name,'gm',username::text,'value',points) from careers where points is not null order by points desc,user_id,career_id limit 1),(select jsonb_build_object('label','PPG','name',name,'gm',username::text,'value',ppg) from careers where ppg is not null order by ppg desc,user_id,career_id limit 1),(select jsonb_build_object('label','RPG','name',name,'gm',username::text,'value',rpg) from careers where rpg is not null order by rpg desc,user_id,career_id limit 1),(select jsonb_build_object('label','APG','name',name,'gm',username::text,'value',apg) from careers where apg is not null order by apg desc,user_id,career_id limit 1),(select jsonb_build_object('label','MVPs','name',name,'gm',username::text,'value',mvps) from careers where mvps is not null order by mvps desc,user_id,career_id limit 1),(select jsonb_build_object('label','Titles','name',name,'gm',username::text,'value',titles) from careers where titles is not null order by titles desc,user_id,career_id limit 1),(select jsonb_build_object('label','Seasons','name',name,'gm',username::text,'value',seasons) from careers where seasons is not null order by seasons desc,user_id,career_id limit 1),(select jsonb_build_object('label','All-Stars','name',name,'gm',username::text,'value',all_stars) from careers where all_stars is not null order by all_stars desc,user_id,career_id limit 1),(select jsonb_build_object('label','Legacy','name',name,'gm',username::text,'value',legacy) from careers where legacy is not null order by legacy desc,user_id,career_id limit 1)),
 'giftHistory',(select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc),'[]'::jsonb) from (select coalesce(a.username::text,'Unnamed GM') sender,coalesce(b.username::text,'Unnamed GM') recipient,g.coins,g.gems,g.spins,g.lucky,g.items,g.cosmetics,g.claimed,g.created_at from public.gifts g left join public.profiles a on a.id=g.sender left join public.profiles b on b.id=g.recipient order by g.created_at desc limit 100) r),
 'audit',(select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc),'[]'::jsonb) from (select a.action,a.reason,a.before_value,a.after_value,a.created_at,coalesce(p.username::text,'Deleted/unnamed GM') gm from cv_dev_private.owner_audit a left join public.profiles p on p.id=a.target order by a.id desc limit 100) r),
 'inventory',(select coalesce(jsonb_agg(to_jsonb(r) order by r.table_name),'[]'::jsonb) from (select table_name,count(*) columns from information_schema.columns where table_schema='public' group by table_name) r)
 ) into result;
 return result;
end $$;
revoke all on function cv_dev_private.console_details() from public,anon,authenticated;
grant execute on function cv_dev_private.console_details() to authenticated;
create or replace function public.cv_dev_console_details() returns jsonb language sql stable security invoker set search_path='' as $$ select cv_dev_private.console_details() $$;
revoke all on function public.cv_dev_console_details() from public,anon,authenticated;
grant execute on function public.cv_dev_console_details() to authenticated;

create or replace function cv_dev_private.players(q text, page_no integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform cv_dev_private.require_owner();
 with filtered as (
 select p.id,p.username::text username,p.level,p.xp,p.banned,p.role,p.created_at,p.stats->>'lastSeen' last_seen,
 p.stats->'playSeconds' play_seconds,p.stats->'titles' titles,p.stats->'wins' wins,p.stats->'seasons' seasons,
 p.stats->'careers' careers,p.stats->'huntWins' hunt_wins,p.stats->'perfectTitles' perfect_titles
 from public.profiles p where q is null or q='' or strpos(lower(coalesce(p.username::text,'')),lower(left(q,100)))>0
 ), paged as (select * from filtered order by xp desc,id limit 100 offset (least(greatest(coalesce(page_no,0),0),10000)::bigint*100))
 select jsonb_build_object('total',(select count(*) from filtered),'rows',(select coalesce(jsonb_agg(to_jsonb(paged) order by xp desc,id),'[]'::jsonb) from paged)) into result;
 return result;
end $$;
revoke all on function cv_dev_private.players(text,integer) from public,anon,authenticated;
grant execute on function cv_dev_private.players(text,integer) to authenticated;
create or replace function public.cv_dev_players(q text default '',page_no integer default 0) returns jsonb language sql stable security invoker set search_path='' as $$select cv_dev_private.players(q,page_no)$$;
revoke all on function public.cv_dev_players(text,integer) from public,anon,authenticated;
grant execute on function public.cv_dev_players(text,integer) to authenticated;

create or replace function cv_dev_private.edit_player(target_id uuid, operation text, new_name text, reason_text text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare oldrow public.profiles%rowtype; newrow public.profiles%rowtype;
begin
 perform cv_dev_private.require_owner();
 if reason_text is null or length(trim(reason_text))<3 or length(reason_text)>300 then raise exception 'Enter a reason (3–300 characters)' using errcode='22023'; end if;
 select * into oldrow from public.profiles where id=target_id for update;
 if not found or oldrow.role='owner' or exists(select 1 from cv_dev_private.owners where user_id=target_id) then raise exception 'Player cannot be edited' using errcode='22023'; end if;
 if operation='rename' then
   if new_name is null or new_name !~ '^[A-Za-z0-9_]{1,18} then raise exception 'Invalid username' using errcode='22023'; end if;
   update public.profiles set username=new_name,updated_at=now() where id=target_id returning * into newrow;
 elsif operation in ('ban','unban') then
   update public.profiles set banned=(operation='ban'),updated_at=now() where id=target_id returning * into newrow;
 else raise exception 'Unsupported edit' using errcode='22023'; end if;
 insert into cv_dev_private.owner_audit(actor,target,action,reason,before_value,after_value)
 values(auth.uid(),target_id,operation,trim(reason_text),jsonb_build_object('username',oldrow.username,'banned',oldrow.banned),jsonb_build_object('username',newrow.username,'banned',newrow.banned));
 return jsonb_build_object('ok',true);
end $$;
revoke all on function cv_dev_private.edit_player(uuid,text,text,text) from public,anon,authenticated;
grant execute on function cv_dev_private.edit_player(uuid,text,text,text) to authenticated;
create or replace function public.cv_dev_edit_player(target_id uuid,operation text,new_name text,reason_text text) returns jsonb language sql security invoker set search_path='' as $$select cv_dev_private.edit_player(target_id,operation,new_name,reason_text)$$;
revoke all on function public.cv_dev_edit_player(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.cv_dev_edit_player(uuid,text,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
 then raise exception 'Invalid username' using errcode='22023'; end if;
   update public.profiles set username=new_name,updated_at=now() where id=target_id returning * into newrow;
 elsif operation in ('ban','unban') then
   update public.profiles set banned=(operation='ban'),updated_at=now() where id=target_id returning * into newrow;
 else raise exception 'Unsupported edit' using errcode='22023'; end if;
 insert into cv_dev_private.owner_audit(actor,target,action,reason,before_value,after_value)
 values(auth.uid(),target_id,operation,trim(reason_text),jsonb_build_object('username',oldrow.username,'banned',oldrow.banned),jsonb_build_object('username',newrow.username,'banned',newrow.banned));
 return jsonb_build_object('ok',true);
end $$;
revoke all on function cv_dev_private.edit_player(uuid,text,text,text) from public,anon,authenticated;
grant execute on function cv_dev_private.edit_player(uuid,text,text,text) to authenticated;
create or replace function public.cv_dev_edit_player(target_id uuid,operation text,new_name text,reason_text text) returns jsonb language sql security invoker set search_path='' as $$select cv_dev_private.edit_player(target_id,operation,new_name,reason_text)$$;
revoke all on function public.cv_dev_edit_player(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.cv_dev_edit_player(uuid,text,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
