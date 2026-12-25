import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import type { DevInsights } from '../analytics/devInsights';

const sql = readFileSync(new URL('../../supabase/migrations/20261226100000_dev_insights.sql', import.meta.url), 'utf8').replace('create extension if not exists pg_cron with schema pg_catalog;', '');
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const OWNER = id(999);
const db = new PGlite();
const rows = async <T>(query: string) => (await db.query<T>(query)).rows;
const as = (user: string | null, role = 'authenticated') => db.exec(`reset role; set request.jwt.claim.sub = '${user ?? ''}'; set role ${role};`);
const insights = async () => { await as(OWNER); const [row] = await rows<{ v: DevInsights }>('select public.cv_dev_insights() as v'); await db.exec('reset role;'); return row.v; };
/** Noon in Tbilisi, n days ago. */
const ago = (n: number) => `(((now() at time zone 'Asia/Tbilisi')::date - ${n})::timestamp + interval '12 hours') at time zone 'Asia/Tbilisi'`;
const day = (n: number) => `(now() at time zone 'Asia/Tbilisi')::date - ${n}`;

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema cron; create schema cv_dev_private;
    create table cron.jobs(name text primary key, schedule text, command text);
    create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.jobs values(n, s, c) on conflict (name) do update set command = excluded.command; select 1::bigint $$;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, cv_dev_private to authenticated; grant execute on function auth.uid() to authenticated;
    create table auth.users(id uuid primary key, created_at timestamptz, last_sign_in_at timestamptz, is_anonymous boolean default false);
    create table public.profiles(id uuid primary key, username text, level int default 1, xp int default 0, stats jsonb default '{}', role text, banned boolean default false);
    create table public.progress(user_id uuid primary key, data jsonb not null, size int not null default 0, updated_at timestamptz not null default now());
    create table cv_dev_private.owners(user_id uuid primary key);
    create table cv_dev_private.config(singleton boolean primary key default true, started_at timestamptz, engagement_started_at timestamptz);
    create table cv_dev_private.daily_visits(day date, user_id uuid, primary key(day, user_id));
    create table cv_dev_private.daily_engagement(day date, user_id uuid, seconds int, primary key(day, user_id));
    create table cv_dev_private.mode_milestones(day date, mode text, step text, hits int, primary key(day, mode, step));
    create table cv_dev_private.mode_activity_days(day date default current_date, user_id uuid, mode text, started_at timestamptz, decided boolean default false, finished boolean default false, primary key(day, user_id, mode));
    create table cv_dev_private.operation_samples(id bigint generated always as identity primary key, user_id uuid, recorded_at timestamptz default now(), section text, result text, league_size int, duration_ms int);
    create table public.activity(id serial primary key, user_id uuid, game text, kind text, text text, created_at timestamptz);
    create table public.weekly_scores(board text, week text, user_id uuid, score int);
    create table public.created_players(user_id uuid, career_id text); create table public.ranked_events(user_id uuid, event text); create table public.code_results(code text, user_id uuid);
    create table public.gifts(id uuid default gen_random_uuid(), sender uuid, recipient uuid); create table public.follows(user_id uuid, target_id uuid); create table public.club_members(user_id uuid, club_id uuid);
    create table public.online_league_members(league_id uuid, user_id uuid); create table public.courtchat_messages(id serial, user_id uuid); create table public.pvp_matches(id uuid, challenger uuid, defender uuid);
    create table public.community_poll_votes(poll_id uuid, user_id uuid); create table public.push_subscriptions(endpoint text, user_id uuid); create table public.player_feedback(id uuid, user_id uuid);
    create function cv_dev_private.require_owner() returns void language plpgsql stable security definer set search_path = '' as $$ begin
      if auth.uid() is null or not exists (select 1 from cv_dev_private.owners o join public.profiles p on p.id = o.user_id where o.user_id = auth.uid() and p.role = 'owner') then raise exception 'Not found' using errcode = '42501'; end if; end $$;

    insert into cv_dev_private.config values (true, ${ago(20)}, ${ago(19)});
    insert into cv_dev_private.owners values ('${OWNER}');
    insert into auth.users values ('${OWNER}', ${ago(60)}, now()), ('${id(1)}', ${ago(50)}, ${ago(50)}), ('${id(2)}', ${ago(10)}, ${ago(10)}), ('${id(3)}', ${ago(10)}, ${ago(10)}), ('${id(4)}', ${ago(2)}, ${ago(2)}), ('${id(5)}', ${ago(12)}, now());
    insert into auth.users values ('${id(6)}', ${ago(3)}, now(), true);
    insert into public.profiles(id, username, level, stats, role, banned) values ('${OWNER}', 'boss', 100, '{"playSeconds":999999}', 'owner', false), ('${id(1)}', 'old', 25, '{"playSeconds":20000}', null, false), ('${id(2)}', 'two', 7, '{"playSeconds":1200}', null, false),
      ('${id(3)}', 'three', 2, '{}', null, false), ('${id(4)}', 'four', 1, '{"playSeconds":"broken"}', null, false), ('${id(5)}', 'cheat', 99, '{}', null, true), ('${id(6)}', 'guest', 1, '{}', null, false);
    insert into cv_dev_private.daily_visits values (${day(10)}, '${id(2)}'), (${day(9)}, '${id(2)}'), (${day(3)}, '${id(2)}'), (${day(10)}, '${id(3)}'), (${day(2)}, '${id(4)}'), (${day(1)}, '${id(4)}'), (${day(9)}, '${id(5)}'), (${day(9)}, '${OWNER}');
    insert into cv_dev_private.daily_engagement values (${day(1)}, '${id(4)}', 600), (${day(9)}, '${id(2)}', 1800), (${day(9)}, '${id(5)}', 5000);
    insert into public.progress(user_id, data, size, updated_at) values ('${id(1)}', '{}', 600000, ${ago(45)}), ('${id(2)}', '{}', 4000, ${ago(3)});
    insert into public.activity(user_id, kind, created_at) values ('${id(2)}', 'honor', ${ago(3)}), ('${id(2)}', 'honor', ${ago(3)}), ('${id(5)}', 'honor', ${ago(3)});
    insert into cv_dev_private.mode_milestones values (current_date, 'career', 'start', 5), (current_date - 1, 'career', 'start', 2), (current_date, 'career', 'finish', 1), (current_date - 40, 'hunt', 'start', 9);
    insert into cv_dev_private.operation_samples(user_id, section, result, league_size, duration_ms) values ('${id(2)}', 'career', 'completed', 30, 1000), ('${id(2)}', 'career', 'completed', 30, 3000), ('${id(2)}', 'save', 'failed', 0, 0), ('${id(2)}', 'save', 'recovered', 0, 0);
    insert into public.weekly_scores values ('hunt', to_char(now(), 'IYYY-"W"IW'), '${id(2)}', 5), ('hunt', to_char(now(), 'IYYY-"W"IW'), '${id(5)}', 9), ('hunt', '2020-W01', '${id(2)}', 5);
    insert into public.gifts(sender, recipient) values ('${id(2)}', '${id(3)}'), ('${id(2)}', '${id(1)}'), (null, '${id(1)}'), ('${OWNER}', '${id(1)}');
  `);
  await db.exec(sql);
  await db.exec(sql);
}, 60_000);

describe('Dev Panel insights database file', () => {
  it('answers the owner only', async () => {
    await as(id(2)); await expect(db.query('select public.cv_dev_insights()')).rejects.toMatchObject({ code: '42501' });
    await as(null, 'anon'); await expect(db.query('select public.cv_dev_insights()')).rejects.toMatchObject({ code: '42501' });
    await as(OWNER); await expect(db.query('select * from cv_dev_private.daily_totals')).rejects.toMatchObject({ code: '42501' });
    await expect(db.query('select cv_dev_private.note_daily_totals()')).rejects.toMatchObject({ code: '42501' });
    await db.exec('reset role;');
  });

  it('counts players without the owner, banned accounts or guests, and names nobody', async () => {
    const v = await insights();
    expect(v.features).toMatchObject({ accounts: 4, gifts: 1, weekly: 1 });
    expect(v.levels).toEqual([2, 1, 0, 1, 0, 0, 0]);
    expect(v.played).toEqual([2, 1, 0, 1, 0, 0]);
    expect(v.status).toEqual({ fresh: 1, active: 1, cooling: 1, quiet: 1 });
    expect(v.saves).toMatchObject({ count: 2, largest: 600_000, buckets: [1, 0, 0, 0, 1, 0] });
    expect(JSON.stringify(v)).not.toMatch(/old|two|three|four|cheat|guest|boss|0000-4000/);
  });

  it('works out who came back from full days only', async () => {
    const v = await insights();
    expect(v.curve).toHaveLength(30);
    expect(v.curve[0]).toEqual([3, 2]); // two of the three who joined after tracking began played the next day
    expect(v.curve[6]).toEqual([2, 1]);
    expect(v.curve[29]).toEqual([0, 0]);
    expect(v.cohorts.reduce((n, c) => n + c.size, 0)).toBe(3);
    for (const c of v.cohorts) { expect(c.back[0]).toBe(c.size); expect(Math.max(...c.back)).toBeLessThanOrEqual(c.size); }
  });

  it('fills the graphs that go by day and hour', async () => {
    const v = await insights();
    expect(v.hours).toHaveLength(168);
    expect(v.hours[(new Date(v.asOf).getUTCDay() + 6 - 3 + 7 + (new Date(v.asOf).getUTCHours() >= 20 ? 1 : 0)) % 7 * 24 + 12]).toBeGreaterThanOrEqual(1);
    expect(v.starts).toEqual({ career: [...Array(28).fill(0), 2, 5] });
    expect(v.work).toHaveLength(1);
    expect(v.work[0].slice(1)).toEqual([2, 0, 1, 1, 2000]);
    expect(v.boards.map(b => [b[1], Number(b[2])])).toEqual([['hunt', 2]]);
    expect(v.storage.total).toBeGreaterThan(0);
    expect(v.storage.tables.length).toBeGreaterThan(3);
  });

  it('keeps one small row a day: the past filled in once, and yesterday with the size', async () => {
    const all = await rows<{ day: string; visitors: number; returning_visitors: number; seconds: number | null; accounts: number; db_bytes: number | null }>('select day::text, visitors, returning_visitors, seconds::int, accounts, db_bytes from cv_dev_private.daily_totals order by day');
    expect(all).toHaveLength(20);
    expect(all[0]).toMatchObject({ seconds: null, db_bytes: null, accounts: 2 });
    expect(all.at(-9)).toMatchObject({ visitors: 1, returning_visitors: 1, seconds: 1800 });
    expect(all.at(-1)).toMatchObject({ visitors: 1, seconds: 600 });
    expect(Number(all.at(-1)!.db_bytes)).toBeGreaterThan(0);
    await db.exec(`select cv_dev_private.note_daily_totals((now() at time zone 'Asia/Tbilisi')::date);`); // today isn't over
    expect(await rows('select count(*)::int as n from cv_dev_private.daily_totals')).toEqual([{ n: 20 }]);
    expect(await rows('select name, schedule from cron.jobs')).toEqual([{ name: 'courtvision-daily-totals', schedule: '7 20 * * *' }]);
    const v = await insights();
    expect(v.history).toHaveLength(20);
    expect(v.history.at(-1)!.slice(1, 4)).toEqual([6, 1, 600]);
  });

  it('stays small', async () => { expect(JSON.stringify(await insights()).length).toBeLessThan(6000); });
});
