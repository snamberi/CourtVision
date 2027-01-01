import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';
import type { RankedSeasonRecap } from '../cloud/rankedLedger';

const player = '00000000-0000-4000-8000-000000000001';
const rival = '00000000-0000-4000-8000-000000000002';
const owner = '00000000-0000-4000-8000-000000000003';
const migrations = new URL('../../supabase/migrations/', import.meta.url);

it('preserves hourly peaks and settled places with the official tie-break and account visibility', { tags: 'long' }, async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      grant usage on schema auth to authenticated;
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create table public.profiles(id uuid primary key, username text, banned bool default false,
        role text, title text, icon text, color text, avatar jsonb);
      create table public.ranked_events(user_id uuid not null, event text not null, season text not null,
        points int not null, primary key(user_id, event));
      insert into public.profiles(id, username, role) values
        ('${player}', 'player', 'player'), ('${rival}', 'rival', 'player'), ('${owner}', 'owner', 'owner');
      create schema cron;
      create table cron.job(name text, schedule text, command text);
      create function cron.schedule(text, text, text) returns bigint language sql
        as $$ insert into cron.job values ($1, $2, $3) returning 1::bigint $$;
    `);
    const views = readFileSync(new URL('2026-10-22-owner-off-boards-play-time.sql', migrations), 'utf8');
    await db.exec(views.slice(views.indexOf('create view public.lb_ranked'), views.indexOf('drop view if exists public.lb_pvp')));
    const migration = readFileSync(new URL('20261211040903_ranked_season_recap.sql', migrations), 'utf8');
    await db.exec(migration.replace('create extension if not exists pg_cron with schema pg_catalog;', ''));
    expect((await db.query('select schedule, command from cron.job')).rows).toEqual([{
      schedule: '5 * * * *', command: 'select cv_dev_private.refresh_ranked_recaps()',
    }]);

    const refresh = (time: string) => db.query('select cv_dev_private.refresh_ranked_recaps($1)', [time]);
    const read = async (season: string) => (await db.query<RankedSeasonRecap>(
      'select * from public.ranked_season_recaps where user_id = $1 and season = $2', [player, season],
    )).rows[0];
    await db.exec(`
      insert into public.ranked_events values
        ('${player}', 'dl:past', '2027-10', 40),
        ('${player}', 'dl:tie', '2027-11', 40),
        ('${rival}', 'dl:tie', '2027-11', 40),
        ('${owner}', 'cc:2027-11', '2027-11', 1000);
    `);
    await refresh('2027-11-21T12:00Z');
    expect(await read('2027-10')).toMatchObject({ place: 1, best_place: null, finalized: true });
    expect(await read('2027-11')).toMatchObject({ place: 1, best_place: 1, players: 2, finalized: false });
    await db.exec(`
      insert into public.ranked_events values
        ('${player}', 'rh:2027-W48', '2027-11', 12),
        ('${rival}', 'cc:2027-11', '2027-11', 20);
    `);
    await refresh('2027-12-03T12:00Z');
    expect(await read('2027-11')).toMatchObject({ place: 2, best_place: 1, points: 52, finalized: false,
      points_by_mode: { dl: 40, rh: 12 } });
    await refresh('2027-12-08T00:05Z');
    const final = await read('2027-11');
    expect(final).toMatchObject({ place: 2, best_place: 1, finalized: true });
    await db.exec(`insert into public.ranked_events values ('${player}', 'cc:late', '2027-11', 100);`);
    await refresh('2027-12-09T00:05Z');
    expect(await read('2027-11')).toEqual(final);

    await db.exec(`set request.jwt.claim.sub = '${rival}'; set role authenticated;`);
    expect(await read('2027-11')).toBeUndefined();
    expect((await db.query('select user_id from public.ranked_season_recaps')).rows).toEqual([{ user_id: rival }]);
    await expect(db.exec('update public.ranked_season_recaps set best_place = 1')).rejects.toMatchObject({ code: '42501' });
    await expect(db.exec('select cv_dev_private.refresh_ranked_recaps()')).rejects.toMatchObject({ code: '42501' });
  } finally {
    await db.close();
  }
});
