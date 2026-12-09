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
    create role anon; create role authenticated;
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

  console.log('Developer titles, owner permissions, temporary and permanent boosts, gift alerts and safe gift cleanup passed.');
} finally {
  await db.close();
}
