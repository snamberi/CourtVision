import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { packPart, splitSave } from '../cloud/saveParts';
import type { ProgressBlob } from '../cloud/merge';

const sql = readFileSync(new URL('../../supabase/migrations/20261229100000_fan_fund.sql', import.meta.url), 'utf8');
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const db = new PGlite();
const rows = async <T>(query: string) => (await db.query<T>(query)).rows;
type Fund = { month: string; goal: number; total: number; givers: number; mine: number; named: boolean; plaque: string[]; reached: string[] };
async function as<T>(user: string | null, query: string): Promise<T> {
  return db.transaction(async t => {
    await t.exec(`set local role ${user ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${user ?? ''}', true);`);
    return (await t.query<{ v: T }>(query)).rows[0]?.v;
  });
}
const see = (user: string | null = null) => as<Fund>(user, 'select public.cv_fan_fund() v');
const give = (n: number, amount: number | null, named = false) => as<Fund>(id(n), `select public.cv_fan_give(${amount}, ${named}) v`);

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role; grant execute on function auth.uid() to anon, authenticated, service_role;
    create table public.profiles(id uuid primary key, username text, banned boolean not null default false);
    create table public.progress(user_id uuid primary key references public.profiles on delete cascade, data jsonb not null, careers bytea, cards bytea);
    insert into public.profiles select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'gm' || n, n = 9 from generate_series(1, 20) n;
    insert into public.profiles values ('${id(30)}', null, false);
    insert into public.progress select id, jsonb_build_object('storage', jsonb_build_object('cv-relics', '{"v":1,"coins":9000}')) from public.profiles;
    update public.progress set data = '{"storage":{"cv-relics":"{\\"coins\\":150}"}}' where user_id = '${id(7)}';
    update public.progress set data = '{"storage":{"cv-relics":"broken"}}' where user_id = '${id(8)}';
  `);
  await db.exec(sql);
  await db.exec(sql);
});
beforeEach(async () => { await db.exec('delete from public.fan_fund; delete from public.fan_fund_months;'); });

describe('the fan fund database update', () => {
  it('starts empty, and anyone can see the pot', async () => {
    expect(await see()).toEqual({ month: new Date().toISOString().slice(0, 7), goal: 25000, total: 0, givers: 0, mine: 0, named: false, plaque: [], reached: [] });
  });
  it('adds up gifts, and names only the givers who want it', async () => {
    await give(1, 100); await give(2, 3000, true); await give(3, 500, true);
    const mine = await give(1, 400);
    expect(mine).toMatchObject({ total: 4000, givers: 3, mine: 500, named: false, plaque: ['gm2', 'gm3'] });
    expect(await see()).toMatchObject({ total: 4000, givers: 3, mine: 0 });
    expect((await give(1, 100, true)).plaque).toEqual(['gm2', 'gm1', 'gm3']);
  });
  it('holds everyone to 100 to 5,000 coins a month that their save really has', async () => {
    await expect(give(1, 99)).rejects.toThrow(/at least 100/);
    await expect(give(1, null)).rejects.toThrow(/at least 100/);
    await expect(give(1, -500)).rejects.toThrow(/at least 100/);
    await give(1, 4900);
    await expect(give(1, 200)).rejects.toThrow(/You have 100 left/);
    await expect(give(7, 200)).rejects.toThrow(/fewer coins/);
    await expect(give(8, 100)).rejects.toThrow(/fewer coins/);
    expect((await give(7, 150)).total).toBe(5050);
  });
  it('reads the coins of a big save, whose careers and cards are stored packed', async () => {
    const save = { version: 1, updatedAt: 1, storage: { 'cv-relics': '{"v":1,"coins":2000}', 'cv-card-album': 'x'.repeat(9_000), 'cv-card-sets': '{}' },
      careers: Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, updatedAt: i, status: 'retired' })) } as unknown as ProgressBlob;
    const { parts } = splitSave(save);
    expect(parts.careers).toHaveLength(30); expect(parts.cards).toBeTruthy(); expect(parts.data.storage['cv-card-album']).toBeUndefined();
    await db.query('update public.progress set data = $1::jsonb, careers = $2::text::bytea, cards = $3::text::bytea where user_id = $4', [JSON.stringify(parts.data), await packPart(parts.careers), await packPart(parts.cards), id(10)]);
    expect(await rows(`select careers is not null and cards is not null packed from public.progress where user_id = '${id(10)}'`)).toEqual([{ packed: true }]);
    expect((await give(10, 2000)).mine).toBe(2000);
    await expect(give(10, 2100)).rejects.toThrow(/fewer coins/);
  });
  it('takes nothing from a guest, a player without a name, or a banned one', async () => {
    await expect(as(null, 'select public.cv_fan_give(100, false) v')).rejects.toThrow(/permission denied/);
    await expect(give(30, 100)).rejects.toThrow(/GM name/);
    await expect(give(9, 100)).rejects.toThrow(/GM name/);
    for (const table of ['fan_fund', 'fan_fund_months']) { await expect(as(id(1), `select count(*) v from public.${table}`)).rejects.toThrow(/permission denied/); await expect(as(id(1), `insert into public.${table}(month) values ('2026-12-01')`)).rejects.toThrow(/permission denied/); }
  });
  it('is reached at 25,000, once, and last month still counts', async () => {
    for (const n of [1, 2, 3, 4]) await give(n, 5000);
    expect((await see()).reached).toEqual([]);
    const done = await give(5, 5000);
    expect(done).toMatchObject({ total: 25000, reached: [done.month] });
    const [{ at }] = await rows<{ at: string }>('select reached_at::text at from public.fan_fund_months');
    await give(6, 1000);
    expect((await rows<{ at: string }>('select reached_at::text at from public.fan_fund_months'))[0].at).toBe(at);
    await db.exec(`insert into public.fan_fund_months values ((date_trunc('month', now() at time zone 'utc') - interval '1 month')::date, 26000, 9, now()), ((date_trunc('month', now() at time zone 'utc') - interval '2 months')::date, 26000, 9, now())`);
    expect((await see()).reached).toHaveLength(2);
  });
  it('stays small: names older than three months go, totals stay', async () => {
    await db.exec(`insert into public.fan_fund select (date_trunc('month', now() at time zone 'utc') - make_interval(months => k))::date, '${id(2)}', 100, true from generate_series(1, 6) k; insert into public.fan_fund_months select (date_trunc('month', now() at time zone 'utc') - make_interval(months => k))::date, 100, 1, null from generate_series(1, 6) k`);
    await give(1, 100);
    expect(await rows('select count(*)::int n from public.fan_fund')).toEqual([{ n: 4 }]);
    expect(await rows('select count(*)::int n from public.fan_fund_months')).toEqual([{ n: 7 }]);
    expect(await rows(`select max(pg_column_size(f.*))::int < 90 small from public.fan_fund f`)).toEqual([{ small: true }]);
  });
});
