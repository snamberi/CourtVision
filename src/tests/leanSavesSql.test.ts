import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const sql = readFileSync(new URL('../../supabase/migrations/20261225120000_lean_saves.sql', import.meta.url), 'utf8').replace('create extension if not exists pg_cron with schema pg_catalog;', '');
const PLAYER = '00000000-0000-4000-8000-000000000001', OTHER = '00000000-0000-4000-8000-000000000002';
const db = new PGlite();
const rows = async (query: string) => (await db.query(query)).rows;
const SAVES = 'select user_id, data::text as data, size, updated_at::text as at from public.progress order by user_id';

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema cron; create schema cv_dev_private;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, cv_dev_private to authenticated; grant execute on function auth.uid() to authenticated;
    create table cron.job(jobname text primary key, command text);
    create table cron.job_run_details(runid serial primary key, start_time timestamptz);
    create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.job values (n, c) on conflict (jobname) do update set command = excluded.command; select 1::bigint $$;
    create function cron.unschedule(n text) returns boolean language sql as $$ delete from cron.job where jobname = n; select true $$;
    create table cv_dev_private.gm_awards_release(update_number int, released_at timestamptz);
    insert into cv_dev_private.gm_awards_release values (51, null);
    insert into cron.job values ('courtvision-gm-awards-release-check', 'x');
    insert into cron.job_run_details(start_time) select now() - g * interval '1 hour' from generate_series(1, 200) g;
    create table public.progress(user_id uuid primary key, data jsonb not null, size int not null default 0, updated_at timestamptz not null default now());
    alter table public.progress enable row level security; grant select on public.progress to authenticated;
    create policy "own progress" on public.progress for select using (auth.uid() = user_id);
    insert into public.progress values
      ('${PLAYER}', '{"version":1,"updatedAt":5,"storage":{"cv-relics":"{\\"coins\\":7}"},"careers":[{"id":"a"}]}', 90, '2026-12-20T10:00:00.123456Z'),
      ('${OTHER}', '{"version":1,"updatedAt":6,"storage":{},"careers":[]}', 50, '2026-12-21T10:00:00Z');
  `);
}, 60_000);

describe('lean saves migration', () => {
  it('leaves every save exactly as it was, also when run twice', async () => {
    const before = await rows(SAVES);
    await db.exec(sql); await db.exec(sql);
    expect(await rows(SAVES)).toEqual(before);
    expect(await rows('select marks, careers, cards from public.progress')).toEqual([{ marks: null, careers: null, cards: null }, { marks: null, careers: null, cards: null }]);
  });
  it('still shows a player only their own save, with the new columns', async () => {
    await db.exec(`set request.jwt.claim.sub = '${PLAYER}'; set role authenticated;`);
    expect(await rows('select user_id, marks, careers, cards from public.progress')).toEqual([{ user_id: PLAYER, marks: null, careers: null, cards: null }]);
    await expect(db.exec('select cv_dev_private.tidy_job_log()')).rejects.toMatchObject({ code: '42501' });
    await db.exec('reset role;');
  });
  it('keeps three days of the job log, and stops the release check only after the release', async () => {
    await db.exec('select cv_dev_private.tidy_job_log();');
    expect(await rows('select count(*)::int as n from cron.job_run_details')).toEqual([{ n: 71 }]);
    expect(await rows('select jobname from cron.job order by 1')).toEqual([{ jobname: 'courtvision-gm-awards-release-check' }, { jobname: 'courtvision-tidy-job-log' }]);
    await db.exec('update cv_dev_private.gm_awards_release set released_at = now(); select cv_dev_private.tidy_job_log();');
    expect(await rows('select jobname from cron.job')).toEqual([{ jobname: 'courtvision-tidy-job-log' }]);
  });
});
