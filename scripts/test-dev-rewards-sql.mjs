import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const owner = randomUUID(), player = randomUUID(), other = randomUUID(), banned = randomUUID(), impersonator = randomUUID();
const migration = new URL('../supabase/migrations/20261209204845_owner_rewards_and_player_updates.sql', import.meta.url);
const ownerSchema = readFileSync(new URL('../supabase/dev_console_v2.sql', import.meta.url), 'utf8');
const as = async (role, id = '') => db.exec(`reset role; set request.jwt.claim.sub='${id}'; set role ${role};`);
const rows = async (sql, params) => (await db.query(sql, params)).rows;
const command = async (operation, payload = {}) =>
  (await rows('select public.cv_dev_rewards_command($1,$2) result', [operation, JSON.stringify(payload)]))[0].result;
const mine = async () => (await rows('select public.cv_my_dev_rewards() result'))[0].result;
const publishedTitle = async id => (await rows('select public.cv_player_dev_title($1) title', [id]))[0].title;

try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema cv_dev_private;
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table auth.users(id uuid primary key, created_at timestamptz default now(), is_anonymous boolean default false);
    create table public.profiles(id uuid primary key, username text, role text, banned boolean default false);
    create table cv_dev_private.owners(user_id uuid primary key);
    insert into public.profiles values ('${owner}','owner','owner',false), ('${player}','player',null,false),
      ('${other}','other',null,false), ('${banned}','banned',null,true), ('${impersonator}','copy','owner',false);
    insert into auth.users(id,created_at) select id,now()-interval '1 year' from public.profiles;
    insert into cv_dev_private.owners values ('${owner}');
  `);
  await db.exec(ownerSchema.slice(ownerSchema.indexOf('create table if not exists cv_dev_private.owner_audit'), ownerSchema.indexOf('create or replace function cv_dev_private.console_details')));
  await db.exec(readFileSync(new URL('../supabase/migrations/2026-10-12-gifts-visitors.sql', import.meta.url), 'utf8'));
  await db.exec(`
    alter table public.gifts alter column sender drop not null, add column gems int not null default 0,
      add column spins int not null default 0, add column items jsonb not null default '[]',
      add column cosmetics jsonb not null default '[]', add column message text;
    create table public.reward_receipts(id text primary key, user_id uuid);
  `);
  await db.exec(readFileSync(migration, 'utf8'));
  await as('anon');
  await assert.rejects(mine, { code: '42501' });
  await assert.rejects(() => command('pending_gifts'), { code: '42501' });
  await assert.rejects(() => rows('select * from cv_dev_private.profile_titles'), { code: '42501' });

  await as('authenticated', player);
  await assert.rejects(() => command('title', { target: player, title: 'forged' }), { code: '42501' });
  await as('authenticated', impersonator);
  await assert.rejects(() => command('pending_gifts'), { code: '42501' });

  const title = 'Captain 🏀 <All-Stars> & Co.';
  const personal = randomUUID(), community = randomUUID(), announce = randomUUID();
  await as('authenticated', owner);
  await assert.rejects(() => command('title', { target: banned, title }), { code: '22023' });
  assert.deepEqual(await command('title', { target: player, title }), { title });
  await command('title', { target: player, title });
  await command('boost', { id: personal, target: player, kind: 'luck', amount: 500, minutes: 60 });
  await command('boost', { id: personal, target: player, kind: 'luck', amount: 500, minutes: 60 });
  await command('boost', { id: community, kind: 'shield', amount: 1, minutes: null });
  await assert.rejects(() => command('boost', { id: randomUUID(), kind: 'ovr', amount: 15, minutes: 43201 }), { code: '22023' });
  await command('announcement', { id: announce, title: 'Welcome!', body: 'A new event is coming.' });
  assert.equal((await command('boosts')).length, 2);
  await as('anon');
  assert.equal(await publishedTitle(player), title);
  await as('authenticated', player);
  const received = await mine();
  assert.equal(received.title, title);
  assert.equal(received.boosts.length, 2);
  assert.equal(received.updates.filter(update => update.kind === 'title').length, 1);
  assert.equal(received.updates.filter(update => update.id === `dev:${personal}`).length, 1);
  assert.equal(received.updates.filter(update => update.id === `dev:${announce}`).length, 1);
  await as('authenticated', other);
  const publicOnly = await mine();
  assert.deepEqual(publicOnly.boosts, [{ kind: 'shield', amount: 1, expires_at: null }]);
  assert.ok(publicOnly.updates.every(update => update.kind !== 'title' && update.id !== `dev:${personal}`));
  await as('authenticated', banned);
  assert.deepEqual(await mine(), { title: null, boosts: [], updates: [] });
  const newcomer = randomUUID();
  await db.exec('reset role');
  await rows('insert into public.profiles(id,username) values ($1,$2)', [newcomer, 'newcomer']);
  await rows("insert into auth.users(id,created_at) values ($1,now()+interval '1 hour')", [newcomer]);
  await as('authenticated', newcomer);
  assert.equal((await mine()).boosts.length, 1);
  assert.deepEqual((await mine()).updates, []);
  await db.exec('reset role');
  await rows("update cv_dev_private.player_boosts set expires_at=now()-interval '1 second' where id=$1", [personal]);
  await as('authenticated', owner);
  await command('revoke_boost', { id: community });
  await command('title', { target: player, title: '' });
  assert.deepEqual(await command('boosts'), []);
  await as('authenticated', player);
  assert.deepEqual((await mine()).boosts, []);
  assert.equal(await publishedTitle(player), null);

  const pending = randomUUID(), claimed = randomUUID(), newer = randomUUID(), friendGift = randomUUID();
  await db.exec('reset role');
  await rows(`insert into public.gifts(id,sender,recipient,day,claimed,message,created_at) values
    ($1,$5,$6,current_date,false,'Enjoy the gift!',now()-interval '3 minutes'),
    ($2,null,$6,current_date,true,'Collected',now()-interval '2 minutes'),
    ($3,null,$6,current_date,false,'New',now()+interval '1 hour'),
    ($4,$7,$6,current_date,false,null,now()-interval '1 minute')`,
  [pending, claimed, newer, friendGift, owner, player, other]);
  await rows('insert into public.reward_receipts values ($1,$2)', [`gift:${claimed}`, player]);
  await as('authenticated', player);
  const notices = (await mine()).updates.filter(update => update.kind === 'gift');
  assert.deepEqual(new Set(notices.map(update => update.id)), new Set([`gift:${pending}`, `gift:${newer}`]));
  assert.match(notices.find(update => update.id === `gift:${pending}`).body, /Enjoy the gift!\s+150 coins/);
  await assert.rejects(() => command('delete_pending_gifts', { confirm: 'DELETE PENDING GIFTS' }), { code: '42501' });
  await as('authenticated', owner);
  const review = await command('pending_gifts');
  assert.equal(review.count, 2);
  await assert.rejects(() => command('delete_pending_gifts', { cutoff: review.cutoff, confirm: 'WRONG' }), { code: '22023' });
  assert.equal((await command('pending_gifts')).count, 2);
  assert.deepEqual(await command('delete_pending_gifts', { cutoff: review.cutoff, confirm: 'DELETE PENDING GIFTS' }), { deleted: 2 });
  assert.deepEqual(await command('delete_pending_gifts', { cutoff: review.cutoff, confirm: 'DELETE PENDING GIFTS' }), { deleted: 0 });
  await db.exec('reset role');
  assert.deepEqual(new Set((await rows('select id from public.gifts')).map(row => row.id)), new Set([claimed, newer]));
  assert.equal((await rows('select * from public.reward_receipts')).length, 1);
  assert.equal((await rows("select * from cv_dev_private.owner_audit where action='delete_pending_gifts'")).length, 1);

  await db.exec(readFileSync(new URL('../supabase/migrations/20261209212156_scheduled_reward_boosts.sql', import.meta.url), 'utf8'));
  const schedule = async (operation, payload = {}) => (await rows(
    'select public.cv_dev_reward_schedule($1,$2) result', [operation, JSON.stringify(payload)]))[0].result;
  const rewardSchedule = async () => (await rows('select public.cv_my_reward_schedule() result'))[0].result;
  const syncXp = async (id, earned, previous = null) =>
    Number((await rows('select public.cv_sync_reward_xp($1,$2,$3) bonus', [id, earned, previous]))[0].bonus);
  const xpPersonal = randomUUID(), xpCommunity = randomUUID(), eventId = randomUUID();
  const year = new Date().getUTCFullYear() + 1;
  const eventKey = `newyear-${year}`;

  await as('authenticated', player);
  await assert.rejects(() => schedule('list'), { code: '42501' });
  await assert.rejects(() => syncXp(player, 999999), { code: '42501' });
  await as('authenticated', owner);
  await command('title', { target: player, title });
  const personalMultiplier = { id: xpPersonal, target: player, kind: 'xp', factor: 2 };
  await schedule('schedule', personalMultiplier);
  await schedule('schedule', personalMultiplier);
  await schedule('schedule', { id: xpCommunity, target: null, kind: 'xp', factor: 3 });
  await schedule('schedule', { id: eventId, target: null, kind: 'luck', factor: 4.5, event_key: eventKey });
  await assert.rejects(() => schedule('schedule', { id: randomUUID(), factor: 2, kind: 'coins', event_key: eventKey,
    expires_at: `${year + 1}-01-09T00:00:00Z` }), { code: '22023' });
  await assert.rejects(() => schedule('schedule', { id: randomUUID(), factor: 2, kind: 'gems', starts_at: `${year}-12-30T00:00:00Z`,
    expires_at: `${year}-12-29T00:00:00Z` }), { code: '22023' });
  const scheduled = await schedule('list');
  assert.equal(scheduled.length, 3);
  const linked = scheduled.find(boost => boost.id === eventId);
  assert.equal(linked.event_key, eventKey);
  assert.equal(Date.parse(linked.starts_at), Date.UTC(year, 11, 26));
  assert.equal(Date.parse(linked.expires_at), Date.UTC(year + 1, 0, 8));

  await as('anon');
  const [{ titles }] = await rows('select public.cv_player_dev_titles($1,$2) titles', [[player, other], ['player']]);
  assert.deepEqual(titles, { [`id:${player}`]: title, 'name:player': title });
  await assert.rejects(rewardSchedule, { code: '42501' });
  await as('authenticated', other);
  assert.ok((await rewardSchedule()).boosts.every(boost => boost.id !== xpPersonal));
  await as('service_role');
  assert.equal(await syncXp(player, 100), 0);
  assert.equal(await syncXp(player, 120), 100);
  assert.equal(await syncXp(player, 120), 100);
  assert.equal(await syncXp(player, 105), 100);
  assert.equal(await syncXp(other, 110, 100), 20);
  await as('authenticated', owner);
  await schedule('end', { id: xpPersonal });
  await as('service_role');
  assert.equal(await syncXp(player, 130), 120);
  await db.exec('reset role');
  await rows("update cv_dev_private.reward_multipliers set starts_at=now()-interval '1 day',expires_at=now()-interval '1 second' where id=$1", [xpCommunity]);
  await as('service_role');
  assert.equal(await syncXp(player, 145), 120);
  await as('authenticated', player);
  const mineAfter = await rewardSchedule();
  assert.equal(mineAfter.xp, 120);
  assert.deepEqual(mineAfter.boosts.map(boost => boost.id), [eventId]);
  await as('authenticated', banned);
  assert.deepEqual(await rewardSchedule(), { boosts: [], xp: 0 });
  await db.exec('reset role');
  await db.exec(readFileSync(new URL('../supabase/migrations/20261209232115_display_ability_boost_details.sql', import.meta.url), 'utf8'));
  const streakId = randomUUID(), ironId = randomUUID();
  await as('authenticated', owner);
  await command('boost', { id: streakId, target: player, kind: 'luck', amount: 500, minutes: 45 });
  await command('boost', { id: ironId, kind: 'shield', amount: 1, minutes: null });
  await as('authenticated', player);
  const displayed = await mine();
  const streak = displayed.boosts.find(boost => boost.id === streakId);
  assert.equal(streak.amount, 500);
  assert.ok(Date.parse(streak.expires_at) > Date.now());
  assert.deepEqual(displayed.updates.find(update => update.id === `dev:${streakId}`).ability,
    { ...streak, revoked_at: null });
  assert.equal(displayed.boosts.find(boost => boost.id === ironId).expires_at, null);
  await as('authenticated', other);
  assert.ok((await mine()).boosts.every(boost => boost.id !== streakId));
  assert.ok((await mine()).updates.every(update => update.id !== `dev:${streakId}`));
  await as('authenticated', owner);
  await command('revoke_boost', { id: streakId });
  await as('authenticated', player);
  const ended = await mine();
  assert.ok(ended.boosts.every(boost => boost.id !== streakId));
  assert.ok(ended.updates.find(update => update.id === `dev:${streakId}`).ability.revoked_at);
  await db.exec('reset role');
  await db.exec(`
    alter table public.profiles add column created_at timestamptz not null default now(),
      add column stats jsonb not null default '{}';
    alter table public.reward_receipts add column created_at timestamptz not null default now();
    grant select on public.profiles to authenticated;
    create table public.clubs(id uuid primary key,owner uuid,name text,motto text,description text);
    create table cv_dev_private.giveaways(owner_id uuid,title_key text,created_at timestamptz,recipient_count integer);
    create function public.cv_dev_players(q text,page_no integer) returns jsonb language sql as $$
      select jsonb_build_object('rows',(select jsonb_agg(to_jsonb(p)) from public.profiles p where lower(p.username) like '%' || lower(q) || '%'));
    $$;
  `);
  for (const path of ['20261206105022_player_feedback_and_polls.sql','2026-11-01-courtchat.sql','20261210113808_community_desk.sql']) {
    await db.exec(readFileSync(new URL(`../supabase/migrations/${path}`, import.meta.url), 'utf8'));
  }
  const desk = async (who, operation, data = {}) => (await rows(
    `select public.cv_desk_${who}($1,$2) result`, [operation, JSON.stringify(data)]))[0].result;
  const publicDesk = async () => (await rows('select public.cv_desk_public() result'))[0].result;
  await as('anon');
  assert.deepEqual(await publicDesk(), { roadmap: [], spotlights: [] });
  await assert.rejects(() => desk('player', 'my_cases'), { code: '42501' });
  await as('authenticated', player);
  await assert.rejects(() => desk('owner', 'overview'), { code: '42501' });
  await assert.rejects(() => rows('select * from cv_dev_private.desk_reports'), { code: '42501' });
  await rows("insert into public.player_feedback(category,subject,message) values('Bug','Sync failure','My Career did not sync.')");
  const [ticket] = await desk('player','my_cases');
  assert.equal(ticket.status,'Open');
  await as('authenticated', other);
  assert.deepEqual(await desk('player','my_cases'), []);
  await assert.rejects(() => desk('player','case_thread',{id:ticket.id}), { code: '42501' });
  await rows("insert into public.player_feedback(category,subject,message) values('Bug','Same issue','I also could not sync.')");
  const [otherCase] = await desk('player','my_cases');

  await as('authenticated',owner);
  assert.equal((await desk('owner','overview')).cases,2);
  await desk('owner','case_update',{id:ticket.id,status:'Investigating',priority:'High',tags:'sync'});
  await desk('owner','case_update',{id:otherCase.id,status:'Open',priority:'Normal',tags:'sync',duplicate_of:ticket.id});
  await assert.rejects(() => desk('owner','case_update',{id:ticket.id,status:'Open',priority:'High',duplicate_of:otherCase.id}));
  await desk('owner','reply_save',{label:'Sync',body:'Please send the time it occurred.'});
  await desk('owner','case_reply',{id:ticket.id,body:'Please send the time it occurred.'});
  const inbox = await desk('owner','cases',{q:'occurred',status:'Investigating'});
  assert.equal(inbox.cases[0].priority,'High');
  assert.equal(inbox.replies.length,1);
  assert.equal((await desk('owner','cases',{q:'same issue'})).cases[0].duplicate_of,ticket.id);
  const history = await desk('owner','history',{id:player});
  assert.ok(history.entries.some(e=>e.actor==='owner'));
  await as('authenticated',player);
  assert.equal((await desk('player','my_cases'))[0].status,'Investigating');
  await desk('player','case_reply',{id:ticket.id,body:'It happened just now.'});
  const conversation = await desk('player','case_thread',{id:ticket.id});
  assert.deepEqual(conversation.map(r=>r.staff),[true,false]);
  assert.equal(conversation[0].username,undefined);

  await as('authenticated',owner);
  const [{id:poll}] = await rows("insert into public.community_polls(question,options) values('Which mode next?',array['Career','Franchise']) returning id");
  await as('authenticated',player);
  await rows('insert into public.community_poll_votes(poll_id,option_number) values($1,1)',[poll]);
  await as('authenticated',owner);
  assert.equal((await desk('owner','roadmap_list'))[0].votes['1'],1);
  await desk('owner','roadmap_save',{id:poll,option_number:1,status:'Shipped',release:'50.1',note:'New Career features.'});
  const draft = randomUUID();
  await desk('owner','plan_save',{id:draft,kind:'Giveaway',title:'Future gift',starts_at:new Date(Date.now()+86_400_000).toISOString()});
  assert.ok((await desk('owner','calendar')).some(entry=>entry.id===draft && entry.state==='Draft'));
  await as('anon');
  assert.equal((await publicDesk()).roadmap[0].release,'50.1');

  await db.exec('reset role');
  const [{id:message}] = await rows('insert into public.courtchat_messages(user_id,body) values($1,$2) returning id',[other,'This message was reported.']);
  const clan = randomUUID();
  await rows('insert into public.clubs values($1,$2,$3,$4,$5)',[clan,other,'Fast Break','Team motto','Clan description']);
  await as('authenticated',player);
  await desk('player','report',{kind:'chat',object:String(message),reason:'Personal attack'});
  await desk('player','report',{kind:'clan',object:clan,reason:'Please review this clan'});
  await assert.rejects(() => desk('player','nominate',{username:'other',category:'Career',title:'Playoff miracle',body:'He won following a difficult rebuild.',link:'https://example.invalid/'}), {code:'23514'});
  await desk('player','nominate',{username:'other',category:'Career',title:'Playoff miracle',body:'He won following a difficult rebuild.',link:'#/u/other'});
  await as('authenticated',owner);
  const moderation = await desk('owner','moderation');
  assert.equal(moderation.reports.length,2);
  assert.equal(moderation.reports.find(r=>r.kind==='clan').context_title,'Fast Break');
  await desk('owner','moderate',{id:moderation.reports.find(r=>r.kind==='chat').id,action:'Chat mute',minutes:15,reason:'Personal attack confirmed.'});
  const [nomination] = await desk('owner','nominations');
  await desk('owner','spotlight',{id:nomination.id,status:'Featured',title_reward:'Comeback King'});
  assert.equal((await publicDesk()).spotlights[0].username,'other');
  assert.equal(await publishedTitle(other),'Comeback King');
  await as('authenticated',other);
  await assert.rejects(() => rows('select public.courtchat_send($1)',['This is blocked']), /muted until/);
  const [mute] = await desk('player','my_actions');
  await desk('player','appeal',{id:mute.id,body:'Please review the context.'});
  await as('authenticated',owner);
  assert.equal((await desk('owner','moderation')).appeals[0].id,mute.id);
  await desk('owner','appeal_decision',{id:mute.id,status:'Overturned',note:'Appeal accepted.'});
  await as('authenticated',other);
  assert.equal((await desk('player','my_actions'))[0].decision,'Overturned');
  await rows('select public.courtchat_send($1)',['I can send again']);

  await db.exec('reset role');
  const gift = randomUUID(), at = new Date().toISOString();
  await rows("insert into cv_dev_private.giveaways values($1,'holiday gift',$2,1)",[owner,at]);
  await rows('insert into public.gifts(id,recipient,day,created_at) values($1,$2,current_date,$3)',[gift,player,at]);
  await as('authenticated',player);
  await desk('player','claim_issue',{stage:'Claim'});
  await as('authenticated',owner);
  assert.equal((await desk('owner','giveaways')).runs[0].failed,1);
  assert.equal((await desk('owner','claim_issues',{at}))[0].username,'player');
  assert.ok((await desk('owner','eligible',{q:'player'})).length>0);
  await db.exec('reset role');
  await rows('update public.gifts set claimed=true where id=$1',[gift]);
  await rows('update public.profiles set stats=$2 where id=$1',[player,JSON.stringify({playSeconds:200,lastSeen:'first'})]);
  await rows('update public.profiles set stats=$2 where id=$1',[player,JSON.stringify({playSeconds:900,lastSeen:'next'})]);
  await as('authenticated',player);
  await desk('player','claim_ok',{ids:[`gift:${gift}`]});
  await as('authenticated',owner);
  assert.equal((await desk('owner','giveaways')).runs[0].failed,0);
  const today = new Date().toISOString().slice(0,10), tomorrow = new Date(Date.now()+86_400_000).toISOString().slice(0,10);
  const activity = await desk('owner','event_activity',{start:today,end:tomorrow});
  assert.equal(activity.players,1);
  assert.equal(activity.seconds,700);
  console.log('Developer rewards and all seven Community Desk flows passed, including player privacy and mute enforcement.');
} finally {
  await db.close();
}
