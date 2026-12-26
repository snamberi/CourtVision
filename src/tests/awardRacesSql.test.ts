import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { readAwardRaces } from '../cloud/awardRaces';

const read = (name: string) => readFileSync(new URL(`../../supabase/migrations/${name}`, import.meta.url), 'utf8').replace('create extension if not exists pg_cron with schema pg_catalog;', '');
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const OWNER = id(999), BANNED = id(998);
const DAY = 86_400_000;
const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z').getTime();
const iso = (at: number) => new Date(at).toISOString().slice(0, 10);
const week = (at: number) => { const d = new Date(at); d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7)); return `${d.getUTCFullYear()}-W${String(Math.ceil(((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / DAY + 1) / 7)).padStart(2, '0')}`; };
const db = new PGlite();
const run = (sql: string) => db.exec(`reset role; ${sql}`);
const rows = async <T>(sql: string) => (await db.query<T>(sql)).rows;
const setGm = (n: number, xp: number, trophies: number) => run(`insert into public.profiles(id, username, icon, title, xp, stats) values ('${id(n)}', 'gm${n}', 'ball', '', ${xp}, '{"trophies":${trophies}}') on conflict (id) do update set xp = excluded.xp, stats = excluded.stats`);
type Payload = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ask = async () => { await run('set role service_role'); const [r] = await rows<{ j: Payload }>('select public.cv_award_races() as j'); await run(''); return r.j; };
const spans = () => {
  const d = new Date(today), y = d.getUTCFullYear();
  return { week: today - ((d.getUTCDay() + 6) % 7) * DAY, month: Date.UTC(y, d.getUTCMonth(), 1), year: today >= Date.UTC(y, 11, 30) ? Date.UTC(y, 11, 30) : Date.UTC(y - 1, 11, 30) };
};

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema cron; create schema cv_dev_private; create table cron.jobs(name text primary key, command text);
    create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.jobs values(n, c) on conflict (name) do update set command = excluded.command; select 1::bigint $$;
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
    create table public.profiles(id uuid primary key, username text, title text, icon text, color text, avatar text, xp int default 0, stats jsonb default '{}', role text, banned boolean default false);
    create view public.lb_gms as select id, xp, stats from public.profiles where username is not null and not banned and role is distinct from 'owner';
    create table public.created_players(user_id uuid, career_id text, name text, legacy int, retired_at timestamptz, primary key (user_id, career_id));
    create view public.lb_players as select c.user_id, c.career_id, c.name, c.legacy from public.created_players c join public.lb_gms g on g.id = c.user_id;
    create table public.weekly_scores(board text, week text, user_id uuid, score int);
    create view public.lb_weekly as select w.* from public.weekly_scores w join public.lb_gms g on g.id = w.user_id;
    create table public.ranked_events(user_id uuid, event text, season text, points int);
    grant select on public.profiles to anon, authenticated;
    insert into public.profiles(id, username, role, xp) values ('${OWNER}', 'boss', 'owner', 900000);
    insert into public.profiles(id, username, banned, xp) values ('${BANNED}', 'cheat', true, 900000);
  `);
  await db.exec(read('20261218110000_gm_awards.sql').replace(/select cv_dev_private\.run_gm_awards\(\);/, ''));
  // Twenty GMs with a mark at the start of the year's race, one more who joined yesterday, and one who joined today.
  for (let n = 1; n <= 20; n++) await setGm(n, 1000 * n, 500 * n);
  await run(`select cv_dev_private.mark_gm_xp('${iso(spans().year - DAY)}')`);
  // An award given before this update, to be filled in.
  const last = today - 7 * DAY;
  await run(`insert into cv_dev_private.gm_xp_marks(day, user_id, xp, trophies) select '${iso(last)}', user_id, xp + 10 * right(user_id::text, 2)::int, trophies from cv_dev_private.gm_xp_marks where day = '${iso(spans().year - DAY)}' on conflict do nothing`);
  await run(`select cv_dev_private.give_gm_award('week', '2026-W01', '${iso(spans().year - DAY)}', '${iso(last)}')`);
  await db.exec(read('20261226180000_award_races.sql'));
  await db.exec(read('20261226180000_award_races.sql'));
}, 60_000);

describe('award races migration', () => {
  it('fills in second place and the size of the race for an award given before it', async () => {
    const [a] = await rows<Payload>("select username, value, runner_up, runner_up_value, field from public.lb_gm_awards where period = '2026-W01'");
    expect(a).toEqual({ username: 'gm20', value: 4500, runner_up: 'gm19', runner_up_value: 4275, field: 20 });
  });

  it('scores the races now exactly as the next daily mark will, and stores nothing', async () => {
    await run(`insert into public.ranked_events values ('${id(3)}', 'a', 's', 40), ('${id(4)}', 'a', 's', 90)`);
    const lastWeek = week(today - 7 * DAY);
    await run(`insert into public.weekly_scores values ('hunt', '${lastWeek}', '${id(5)}', 9), ('hunt', '${lastWeek}', '${id(6)}', 8), ('hunt', '${lastWeek}', '${id(7)}', 7)`);
    await run(`select cv_dev_private.mark_gm_xp('${iso(today)}')`);
    for (let n = 1; n <= 20; n++) await setGm(n, 1000 * n + 10 * n + 37 * ((n * 7) % 11), 500 * n + 90 * ((n * 5) % 13));
    await setGm(21, 700, 700); // no mark yet
    const before = await rows('select (select count(*) from cv_dev_private.gm_xp_marks) m, (select count(*) from public.gm_awards) a');
    const now = await ask();
    expect(await rows('select (select count(*) from cv_dev_private.gm_xp_marks) m, (select count(*) from public.gm_awards) a')).toEqual(before);
    const races = readAwardRaces(now)!;
    expect(races).not.toBeNull();
    await run(`select cv_dev_private.mark_gm_xp('${iso(today + DAY)}')`);
    // The boards of a week that ends tonight only count at the mark, so that part is left out of the comparison.
    for (const kind of ['week', 'month', 'year'] as const) {
      const official = await rows<{ user_id: string; score: string; detail: string }>(`select user_id, round(score * 100)::int::text as score, detail from cv_dev_private.gm_award_scores('${iso(spans()[kind])}', '${iso(today + DAY)}') order by pos`);
      const mine = races.races[kind];
      expect(mine.rows.map(r => [r.gm.id, String(Math.round(r.score * 100)), `xp=${r.gains.xp};tr=${r.gains.trophies};rp=${r.gains.ranked};ww=${r.gains.weeklyWins}`]), kind).toEqual(official.map(o => [o.user_id, o.score, o.detail]));
      expect(mine.players).toBe(official.length);
      expect(mine.rows.some(r => r.gm.id === id(21) || r.gm.id === OWNER || r.gm.id === BANNED)).toBe(false);
    }
    await run(`delete from cv_dev_private.gm_xp_marks where day > '${iso(today)}'`);
  });

  it('gives each GM their place at the last daily mark, and the top five a line', async () => {
    const now = await ask();
    expect(now.snap).toBe(iso(today));
    const year = readAwardRaces(now)!.races.year;
    const past = await rows<{ user_id: string; pos: number }>(`select user_id, pos::int from cv_dev_private.gm_award_scores('${iso(spans().year)}', '${iso(today)}')`);
    const was = new Map(past.map(p => [p.user_id, p.pos]));
    if (iso(spans().year) !== iso(today)) {
      expect(year.rows.map(r => r.was)).toEqual(year.rows.map(r => was.get(r.gm.id) ?? null));
      expect(year.lines).toHaveLength(5);
      expect(year.lines.every(l => l.length === year.days.length)).toBe(true);
    }
    expect(year.to).toBe(iso(Date.UTC(new Date(spans().year).getUTCFullYear() + 1, 11, 30)));
  });

  it('shows the weekly boards a GM leads, without counting them early', async () => {
    const w = week(today);
    await run(`insert into public.weekly_scores values ('guess', '${w}', '${id(8)}', 90), ('guess', '${w}', '${id(9)}', 80), ('guess', '${w}', '${id(10)}', 70), ('hilo', '${w}', '${id(11)}', 5), ('hilo', '${w}', '${id(12)}', 4)`);
    const races = readAwardRaces(await ask())!;
    const at = (n: number) => races.races.year.rows.find(r => r.gm.id === id(n))!;
    expect(at(8).gm.leading).toBe(1);
    expect(at(8).gains.weeklyWins).toBe(0);
    expect(at(11).gm.leading).toBe(0); // only two GMs on that board
  });

  it('runs the Legacy Maker race on careers that reached the server this month', async () => {
    await run(`insert into public.created_players values ('${id(1)}', 'c1', 'Jay Cole', 210, now()), ('${id(1)}', 'c2', 'Al Reed', 180, now()), ('${id(2)}', 'c3', 'Moe Banks', 150, now()), ('${OWNER}', 'c4', 'Own Er', 900, now())`);
    await run(`insert into cv_dev_private.career_first_seen select user_id, career_id, case when career_id = 'c9' then now() - interval '80 days' else now() end from public.created_players on conflict do nothing`);
    const races = readAwardRaces(await ask())!;
    expect(races.legacy.rows.map(r => [r.gm.username, r.legacy, r.player])).toEqual([['gm1', 210, 'Jay Cole'], ['gm1', 180, 'Al Reed'], ['gm2', 150, 'Moe Banks']]);
    expect(races.legacy.careers).toBe(3);
    const d = new Date(today), from = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1), to = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    await run(`select cv_dev_private.give_legacy_maker('2026-01', '${iso(from)}', '${iso(to)}')`);
    const [a] = await rows<Payload>("select username, value, detail, runner_up, runner_up_value, field from public.lb_gm_awards where kind = 'legacy'");
    expect(a).toEqual({ username: 'gm1', value: 210, detail: 'Jay Cole', runner_up: 'gm2', runner_up_value: 150, field: 2 }); // second place is another GM
  });

  it('gives the same winners as before, now with second place', async () => {
    await run(`select cv_dev_private.give_gm_award('month', '2026-02', '${iso(spans().year)}', '${iso(today)}'); select cv_dev_private.give_all_gm_teams('2026', '${iso(spans().year - DAY)}', '${iso(today - 7 * DAY)}')`);
    const teams = await rows<Payload>("select kind, place, username, field from public.lb_gm_awards where kind like 'all-gm-%' order by kind, place");
    expect(teams).toHaveLength(15);
    expect(teams[0]).toEqual({ kind: 'all-gm-1', place: 1, username: 'gm20', field: 20 });
    expect(teams[14]).toMatchObject({ kind: 'all-gm-3', place: 5, username: 'gm6' });
  });

  it('answers only the server', async () => {
    for (const role of ['anon', 'authenticated']) {
      await run(`set role ${role}`);
      await expect(db.query('select public.cv_award_races()')).rejects.toMatchObject({ code: '42501' });
      await expect(db.query('select * from cv_dev_private.gm_totals_now()')).rejects.toMatchObject({ code: '42501' });
      expect((await rows('select runner_up from public.lb_gm_awards limit 1')).length).toBeLessThanOrEqual(1);
    }
    await run('');
  });
});
