import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const read = (name: string) => readFileSync(new URL(`../../supabase/migrations/${name}`, import.meta.url), 'utf8').replace('create extension if not exists pg_cron with schema pg_catalog;', '');
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const OWNER = id(999), PLAYER = id(1);
const db = new PGlite();
const as = (user: string | null, role = 'authenticated') => db.exec(`reset role; set request.jwt.claim.sub = '${user ?? ''}'; set role ${role};`);

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema cron; create schema cv_dev_private; create table cron.jobs(name text primary key, command text);
    create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.jobs values(n, c) on conflict (name) do update set command = excluded.command; select 1::bigint $$;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth, cv_dev_private to authenticated, anon; grant execute on function auth.uid() to authenticated, anon;
    create table public.profiles(id uuid primary key, username text, title text, icon text, color text, avatar text, xp int default 0, stats jsonb default '{}', role text, banned boolean default false);
    create view public.lb_gms as select id, xp, stats from public.profiles where not banned and role is distinct from 'owner';
    create table public.created_players(user_id uuid, career_id text, name text, legacy int, retired_at timestamptz);
    create view public.lb_players as select user_id, career_id, name, legacy from public.created_players;
    create table public.weekly_scores(board text, week text, user_id uuid, score int);
    create view public.lb_weekly as select board, week, user_id, score from public.weekly_scores;
    create table public.ranked_events(user_id uuid, event text, season text, points int);
    create table public.progress(user_id uuid primary key, data jsonb not null, size int not null default 0, updated_at timestamptz not null default now());
    alter table public.progress enable row level security; grant select on public.progress to authenticated;
    create policy "own progress" on public.progress for select using (auth.uid() = user_id);
    create function cv_dev_private.can_manage_player_voice() returns boolean language sql stable security definer as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'owner') $$;
    grant execute on function cv_dev_private.can_manage_player_voice() to authenticated;
    insert into public.profiles(id, username, role) values ('${OWNER}', 'boss', 'owner');
  `);
  await db.exec(read('20261218110000_gm_awards.sql').replace(/select cv_dev_private\.run_gm_awards\(\);/, ''));
  await db.exec(read('20261224200000_register_perks.sql'));
  await db.exec(read('20261224200000_register_perks.sql'));
}, 60_000);

describe('register perks migration', () => {
  it('lets only the owner start or remove an event, and everyone read it', async () => {
    const add = "insert into public.community_events(title, board, week, goal, coins) values ('Hunt Week', 'hunt', '2026-W53', 25, 500)";
    await as(PLAYER); await expect(db.exec(add)).rejects.toMatchObject({ code: '42501' });
    await as(null, 'anon'); await expect(db.exec(add)).rejects.toMatchObject({ code: '42501' });
    await as(OWNER); await db.exec(add);
    await expect(db.exec(add)).rejects.toMatchObject({ code: '23505' });
    await expect(db.exec("insert into public.community_events(title, board, week, goal) values ('No prize', 'guess', '2026-W53', 5)")).rejects.toMatchObject({ code: '23514' });
    await as(null, 'anon'); expect((await db.query('select title from public.community_events')).rows).toEqual([{ title: 'Hunt Week' }]);
    await as(PLAYER); await db.exec('delete from public.community_events');
    await expect(db.exec('update public.community_events set coins = 9')).rejects.toMatchObject({ code: '42501' });
    await as(OWNER); expect((await db.query('select id from public.community_events')).rows).toHaveLength(1);
    await db.exec('delete from public.community_events; reset role;');
  });
  it('stores nothing per player, and takes out the columns of an earlier draft without touching progress', async () => {
    await db.exec(`reset role; alter table public.progress add column backup bytea, add column day_at timestamptz, add column week_at timestamptz;
      insert into public.progress(user_id, data, updated_at, backup) values ('${id(2)}', '{"kept":1}', now() - interval '130 days', '\\x1f8b')`);
    await db.exec(read('20261224200000_register_perks.sql'));
    await as(PLAYER); await expect(db.exec('select cv_dev_private.tidy_up()')).rejects.toMatchObject({ code: '42501' });
    await db.exec('reset role; select cv_dev_private.tidy_up();');
    expect((await db.query("select column_name as c from information_schema.columns where table_schema = 'public' and table_name = 'progress' order by ordinal_position")).rows.map(r => (r as { c: string }).c)).toEqual(['user_id', 'data', 'size', 'updated_at']);
    expect((await db.query('select data from public.progress')).rows).toEqual([{ data: { kept: 1 } }]);
  });
  it('gives exactly the same GM awards with thinned marks, at about 13 rows a player', { tags: 'long' }, async () => {
    // Twelve GMs over 14 months: some join late, one stops, days are missed. Awards are run both ways and compared.
    const start = Date.parse('2026-12-01T00:00:00Z'), days = 425, gms = 12;
    let seed = 7; const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (let g = 1; g <= gms; g++) await db.exec(`insert into public.profiles(id, username) values ('${id(g)}', 'gm${g}') on conflict (id) do update set username = excluded.username`);
    await db.exec('create table cv_dev_private.all_marks as select * from cv_dev_private.gm_xp_marks with no data');
    const xp = Array(gms + 1).fill(0) as number[], joins = Array.from({ length: gms + 1 }, (_, g) => (g < 7 ? 0 : g * 25));
    const awards = async (thin: boolean, day: string) => {
      if (!thin) await db.exec('alter table cv_dev_private.gm_xp_marks rename to thin_marks; alter table cv_dev_private.all_marks rename to gm_xp_marks;');
      const d = new Date(`${day}T00:00:00Z`), iso = (x: Date) => x.toISOString().slice(0, 10), out: unknown[] = [];
      const ask = async (from: string) => out.push((await db.query("select user_id, score::text, detail, pos::int from cv_dev_private.gm_award_scores($1::date, $2::date)", [from, day])).rows);
      if (d.getUTCDay() === 1) await ask(iso(new Date(+d - 7 * 86_400_000)));
      if (d.getUTCDate() === 1) await ask(iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1))));
      if (d.getUTCMonth() === 11 && d.getUTCDate() === 30) await ask(iso(new Date(Date.UTC(d.getUTCFullYear() - 1, 11, 30))));
      await ask(iso(new Date(+d - ((d.getUTCDay() + 6) % 7) * 86_400_000))); // the live race
      if (!thin) await db.exec('alter table cv_dev_private.gm_xp_marks rename to all_marks; alter table cv_dev_private.thin_marks rename to gm_xp_marks;');
      return out;
    };
    let compared = 0;
    for (let i = 0; i < days; i++) {
      const day = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
      if (rand() < 0.03) continue; // the hourly job was down all day
      const rows: string[] = [];
      for (let g = 1; g <= gms; g++) { if (i < joins[g]) continue; if (g !== 3 || i < 200) xp[g] += Math.floor(rand() * 400); rows.push(`('${day}','${id(g)}',${xp[g]},${xp[g] * 2},${Math.floor(xp[g] / 90)},0)`); }
      await db.exec(`insert into cv_dev_private.gm_xp_marks values ${rows.join(',')}; insert into cv_dev_private.all_marks values ${rows.join(',')}; select cv_dev_private.tidy_up('${day}');`);
      if (/-01$|-12-30$/.test(day) || new Date(`${day}T00:00:00Z`).getUTCDay() === 1 || i % 11 === 0) { expect(await awards(true, day), day).toEqual(await awards(false, day)); compared++; }
    }
    expect(compared).toBeGreaterThan(80);
    const most = (await db.query<{ n: number }>('select max(n)::int as n from (select count(*) as n from cv_dev_private.gm_xp_marks group by user_id) x')).rows[0].n;
    expect(most).toBeLessThanOrEqual(13);
  });
});
