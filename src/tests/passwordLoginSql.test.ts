import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

const sql = readFileSync(new URL('../../supabase/migrations/20261227190000_password_login.sql', import.meta.url), 'utf8');
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const db = new PGlite({ extensions: { citext } });
async function as<T = Record<string, unknown>>(role: string, query: string): Promise<T[]> {
  return db.transaction(async t => { await t.exec(`set local role ${role}`); return (await t.query<T>(query)).rows; });
}
const tryName = async (name: string, from = 'home') => (await as<{ r: { user?: string; email?: string; wait?: number; all?: boolean } }>('service_role', `select public.cv_login_try('${name}', '${from}') r`))[0].r;
const tries = async () => (await db.query<{ who: string; tries: number }>('select who, tries from cv_dev_private.login_tries order by who')).rows;

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema cv_dev_private; create extension citext;
    create table auth.users(id uuid primary key, email text);
    create table auth.identities(provider text);
    create table public.profiles(id uuid primary key references auth.users(id) on delete cascade, username citext unique);
    grant usage on schema public to anon, authenticated, service_role;
    insert into auth.users values ('${id(1)}', 'ana@x.test'), ('${id(2)}', 'ben@x.test');
    insert into public.profiles values ('${id(1)}', 'Ana_23'), ('${id(2)}', 'BEN');
  `);
  await db.exec(sql); await db.exec(sql);
});
beforeEach(async () => { await db.exec('delete from cv_dev_private.login_tries; delete from auth.identities'); });

describe('logging in by name, in the database', () => {
  it('finds a GM whatever the capitals, and says nothing about a name nobody has', async () => {
    expect(await tryName('aNA_23')).toEqual({ user: id(1), email: 'ana@x.test' });
    expect(await tryName('Ana')).toEqual({}); expect(await tryName('ana_23\'\' or 1=1')).toEqual({});
    expect((await tries()).map(t => t.who)).toEqual(['from home', `gm ${id(1)}`]);
  });
  it('stops after ten tries for one GM, from anywhere, and after forty from one connection', async () => {
    for (let i = 0; i < 10; i++) expect((await tryName('Ben', `place ${i}`)).email).toBe('ben@x.test');
    const stopped = await tryName('Ben', 'somewhere else'); expect(stopped.email).toBeUndefined(); expect(stopped.wait).toBeGreaterThan(14 * 60); expect(stopped.wait).toBeLessThanOrEqual(15 * 60);
    expect((await tryName('Ana_23')).email).toBe('ana@x.test');
    for (let i = 0; i < 39; i++) await tryName(`nobody${i}`);
    expect(await tryName('Ana_23')).toMatchObject({ all: true }); expect((await tryName('Ana_23', 'elsewhere')).email).toBe('ana@x.test');
  });
  it('forgets the tries 15 minutes after the first one, and when a log in works', async () => {
    for (let i = 0; i < 12; i++) await tryName('Ben');
    await db.exec('update cv_dev_private.login_tries set since = now() - interval \'16 minutes\'');
    expect((await tryName('Ben')).email).toBe('ben@x.test'); expect(await tries()).toEqual([{ who: 'from home', tries: 1 }, { who: `gm ${id(2)}`, tries: 1 }]);
    await as('service_role', `select public.cv_login_ok('${id(2)}', 'home')`); expect(await tries()).toEqual([{ who: 'from home', tries: 0 }]);
  });
  it('is for the game\'s server only', async () => {
    for (const role of ['anon', 'authenticated']) {
      for (const call of ['public.cv_login_try(\'Ben\', \'x\')', `public.cv_login_ok('${id(2)}', 'x')`, 'public.cv_sign_in_ways()', 'cv_dev_private.note_login_try(\'x\', 1)'])
        await expect(as(role, `select ${call}`)).rejects.toThrow(/permission denied/);
      await expect(as(role, 'select * from cv_dev_private.login_tries')).rejects.toThrow(/permission denied/);
    }
  });
  it('knows whether Discord has ever worked', async () => {
    const ways = async () => (await as<{ r: unknown }>('service_role', 'select public.cv_sign_in_ways() r'))[0].r;
    expect(await ways()).toEqual({ discord: false }); await db.exec('insert into auth.identities values (\'google\'), (\'discord\')'); expect(await ways()).toEqual({ discord: true });
  });
});
