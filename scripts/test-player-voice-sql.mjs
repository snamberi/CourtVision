import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const player = '10000000-0000-4000-8000-000000000001';
const other = '10000000-0000-4000-8000-000000000002';
const owner = '10000000-0000-4000-8000-000000000003';
const impostor = '10000000-0000-4000-8000-000000000004';
const banned = '10000000-0000-4000-8000-000000000005';
const migration = new URL('../supabase/migrations/20261206105022_player_feedback_and_polls.sql', import.meta.url);
const as = async (role, id = '') => {
  await db.exec(`reset role; set request.jwt.claim.sub = '${id}'; set role ${role};`);
};
const rows = async (sql, args) => (await db.query(sql, args)).rows;

try {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create schema cv_dev_private;
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table public.profiles (id uuid primary key, username text, role text, banned boolean default false);
    create table cv_dev_private.owners (user_id uuid primary key);
    grant usage on schema auth to anon, authenticated;
    grant usage on schema cv_dev_private to authenticated;
    grant select on public.profiles to authenticated;
    insert into public.profiles values
      ('${player}','Player',null,false), ('${other}','Other',null,false), ('${owner}','Owner','owner',false),
      ('${impostor}','OtherOwner','owner',false), ('${banned}','Banned',null,true);
    insert into cv_dev_private.owners values ('${owner}');
  `);
  await db.exec(readFileSync(migration, 'utf8'));

  const feedback = "insert into public.player_feedback(category, subject, message) values ('Bug', 'Test report', 'The standings are blank after a game.')";
  const poll = "insert into public.community_polls(question, options) values ('What should we build next?', array['Draft', 'Trades']) returning id";
  await as('anon');
  await assert.rejects(rows(feedback), { code: '42501' });
  await assert.rejects(rows('select * from public.player_feedback'), { code: '42501' });
  assert.deepEqual(await rows('select * from public.community_polls'), []);

  await as('authenticated', player);
  await rows(feedback);
  assert.deepEqual(await rows('select * from public.player_feedback'), []);
  assert.deepEqual(await rows("update public.player_feedback set status = 'Resolved' returning id"), []);
  await assert.rejects(rows(poll), { code: '42501' });
  await as('authenticated', banned);
  await assert.rejects(rows(feedback), { code: '42501' });
  await as('authenticated', impostor);
  await assert.rejects(rows(poll), { code: '42501' });
  assert.deepEqual(await rows('select * from public.player_feedback'), []);

  await as('authenticated', owner);
  const inbox = await rows('select f.subject, p.username from public.player_feedback f join public.profiles p on p.id=f.user_id');
  assert.deepEqual(inbox, [{ subject: 'Test report', username: 'Player' }]);
  assert.deepEqual(await rows("update public.player_feedback set status = 'Resolved' returning status"), [{ status: 'Resolved' }]);
  const [{ id }] = await rows(poll);
  await as('anon');
  assert.deepEqual(await rows('select id from public.community_polls'), [{ id }]);
  await assert.rejects(rows('select * from public.community_poll_votes'), { code: '42501' });

  const vote = 'insert into public.community_poll_votes(poll_id,option_number) values ($1,$2)';
  await as('authenticated', player);
  await assert.rejects(rows(vote, [id, 3]), { code: '42501' });
  await rows(vote, [id, 1]);
  await assert.rejects(rows(vote, [id, 2]), { code: '23505' });
  assert.deepEqual(await rows('select * from public.cv_community_poll_results(array[$1]::uuid[])', [id]), []);
  await as('authenticated', other);
  assert.deepEqual(await rows('select * from public.community_poll_votes'), []);
  await rows(vote, [id, 2]);
  await as('authenticated', banned);
  await assert.rejects(rows(vote, [id, 1]), { code: '42501' });

  await as('authenticated', owner);
  const results = await rows('select option_number,vote_count::int from public.cv_community_poll_results(array[$1]::uuid[]) order by option_number', [id]);
  assert.deepEqual(results, [{ option_number: 1, vote_count: 1 }, { option_number: 2, vote_count: 1 }]);
  await rows('update public.community_polls set closed_at=now() where id=$1', [id]);
  await assert.rejects(rows(vote, [id, 2]), { code: '42501' });
  console.log('Feedback privacy, owner allowlist, poll publishing, ballots, totals, and closing passed.');
} finally {
  await db.close();
}
