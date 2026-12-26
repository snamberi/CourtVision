import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

const sql = readFileSync(new URL('../../supabase/migrations/20261226130000_friends.sql', import.meta.url), 'utf8');
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [ANA, BEN, CAL] = [id(1), id(2), id(3)];
const db = new PGlite();
const rows = async <T>(query: string) => (await db.query<T>(query)).rows;
/** Runs one statement the way PostgREST would for this player (null: the server's own key). */
async function as<T = Record<string, unknown>>(user: string | null, query: string): Promise<T[]> {
  return db.transaction(async t => {
    await t.exec(`set local role ${user ? 'authenticated' : 'service_role'}; select set_config('request.jwt.claim.sub', '${user ?? ''}', true);`);
    return (await t.query<T>(query)).rows;
  });
}
const follow = (from: string, to: string, by: string | null = from) => as(by, `insert into public.follows(user_id, target_id) values ('${from}', '${to}')`);
const pairs = async () => (await rows<{ a: string; b: string }>('select user_id a, target_id b from public.follows order by 1, 2')).map(r => `${Number(r.a.slice(-4))}>${Number(r.b.slice(-4))}`);

beforeAll(async () => {
  // The tables and rules as they are on the live database before this update.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role; grant execute on function auth.uid() to anon, authenticated, service_role;
    create table public.profiles(id uuid primary key, username text);
    create table public.follows(user_id uuid not null references public.profiles on delete cascade, target_id uuid not null references public.profiles on delete cascade, created_at timestamptz not null default now(), primary key (user_id, target_id), check (user_id <> target_id));
    alter table public.follows enable row level security;
    create policy "public read" on public.follows for select using (true);
    create policy "follow" on public.follows for insert with check (auth.uid() = user_id);
    create policy "unfollow" on public.follows for delete using (auth.uid() = user_id);
    grant all on public.follows to anon, authenticated, service_role; grant select on public.profiles to anon, authenticated, service_role;
    insert into public.profiles select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'gm' || n from generate_series(1, 300) n;
    insert into public.follows values ('${ANA}', '${BEN}', '2026-10-12T00:00:00Z'), ('${BEN}', '${ANA}', '2026-10-13T00:00:00Z'), ('${ANA}', '${CAL}', '2026-11-01T00:00:00Z');
  `);
  await db.exec(sql);
  await db.exec(sql);
});
beforeEach(async () => { await db.exec(`delete from public.gm_blocks; delete from public.follows where not (user_id, target_id) in (('${ANA}', '${BEN}'), ('${BEN}', '${ANA}'), ('${ANA}', '${CAL}'));`); });

describe('the friends database update', () => {
  it('keeps every follow there was, with its date, and runs twice', async () => {
    expect(await pairs()).toEqual(['1>2', '1>3', '2>1']);
    expect(await rows('select count(*)::int n from public.follows where created_at < now() - interval \'1 day\'')).toEqual([{ n: 3 }]);
  });
  it('still lets you follow and unfollow only as yourself, as Ninefold\'s other games do', async () => {
    await follow(BEN, CAL);
    await expect(follow(BEN, id(9), CAL)).rejects.toThrow(/row-level security/);
    await as(CAL, `delete from public.follows where user_id = '${BEN}' and target_id = '${ANA}'`);
    expect(await pairs()).toEqual(['1>2', '1>3', '2>1', '2>3']);
    await as(BEN, `delete from public.follows where user_id = '${BEN}' and target_id = '${CAL}'`);
    expect(await pairs()).toEqual(['1>2', '1>3', '2>1']);
  });
  it('lets you remove a follower, and nobody else\'s', async () => {
    expect(await as(CAL, `delete from public.follows where user_id = '${ANA}' and target_id = '${CAL}' returning user_id`)).toHaveLength(1);
    expect(await pairs()).toEqual(['1>2', '2>1']);
    await follow(ANA, CAL);
  });
  it('says a repeated follow is a repeat, and dates new ones itself', async () => {
    await expect(follow(ANA, BEN)).rejects.toThrow(/duplicate key/);
    await as(BEN, `insert into public.follows(user_id, target_id, created_at) values ('${BEN}', '${CAL}', '2099-01-01')`);
    expect(await rows(`select created_at < now() + interval '1 minute' ok from public.follows where user_id = '${BEN}' and target_id = '${CAL}'`)).toEqual([{ ok: true }]);
  });
  it('blocks both ways, ends both follows and tells the blocked GM nothing', async () => {
    await as(ANA, `select public.cv_block_gm('${BEN}', true)`);
    expect(await pairs()).toEqual(['1>3']);
    await expect(follow(BEN, ANA)).rejects.toThrow('You can\'t follow this GM.');
    await expect(follow(ANA, BEN)).rejects.toThrow('You blocked this GM. Unblock them first.');
    // An accepted invite goes in with the server's key: a block still holds.
    await expect(follow(BEN, ANA, null)).rejects.toThrow('You can\'t follow this GM.');
    expect(await as(ANA, 'select target_id from public.gm_blocks')).toEqual([{ target_id: BEN }]);
    expect(await as(BEN, 'select target_id from public.gm_blocks')).toEqual([]);
    await as(BEN, `select public.cv_block_gm('${ANA}', false)`);
    await expect(follow(BEN, ANA)).rejects.toThrow('You can\'t follow this GM.');
    await as(ANA, `select public.cv_block_gm('${BEN}', false)`);
    await follow(BEN, ANA); await follow(ANA, BEN);
    expect(await pairs()).toEqual(['1>2', '1>3', '2>1']);
  });
  it('keeps the block list out of reach except through the block button', async () => {
    await expect(as(ANA, `insert into public.gm_blocks values ('${ANA}', '${CAL}')`)).rejects.toThrow(/permission denied/);
    await expect(as(ANA, 'delete from public.gm_blocks')).rejects.toThrow(/permission denied/);
    await expect(db.transaction(async t => { await t.exec('set local role anon'); await t.query('select * from public.gm_blocks'); })).rejects.toThrow(/permission denied/);
    await expect(db.transaction(async t => { await t.exec('set local role anon'); await t.query(`select public.cv_block_gm('${CAL}', true)`); })).rejects.toThrow(/permission denied/);
    await expect(as(ANA, `select public.cv_block_gm('${ANA}', true)`)).rejects.toThrow('Pick another GM.');
  });
  it('stops at 40 new follows an hour and 200 in all', async () => {
    const many = (from: number, to: number) => as(CAL, `insert into public.follows(user_id, target_id) select '${CAL}', id from public.profiles where id between '${id(from)}' and '${id(to)}'`);
    const later = () => db.exec(`update public.follows set created_at = now() - interval '2 hours' where user_id = '${CAL}'`);
    await many(10, 49);
    await expect(many(50, 50)).rejects.toThrow('a lot of follows at once');
    for (const from of [50, 90, 130, 170]) { await later(); await many(from, from + 39); }
    await later();
    expect(await rows(`select count(*)::int n from public.follows where user_id = '${CAL}'`)).toEqual([{ n: 200 }]);
    await expect(many(210, 210)).rejects.toThrow('You follow 200 GMs');
  });
  it('goes with the account', async () => {
    await as(id(250), `select public.cv_block_gm('${id(251)}', true)`);
    await db.exec(`delete from public.profiles where id = '${id(251)}'`);
    expect(await rows('select count(*)::int n from public.gm_blocks')).toEqual([{ n: 0 }]);
  });
});
