// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PGlite } from '@electric-sql/pglite';
import { afterEach, expect, it, vi } from 'vitest';
import { derive, sanitizeBlob } from '../../server/derive';
import { headToHead, rivalAlerts } from '../cloud/rivals';
import { PerfectChallenge } from '../components/perfect/PerfectChallenge';
import { legacyPerfectWins, loadPerfectRecords, mergePerfectRecords, perfectDailyDays, perfectDailyDone, PERFECT_RECORDS_KEY, loadPerfectRun, recordPerfect, type PerfectRecords } from '../perfect/storage';
import { newPerfectRun, type PerfectRun } from '../perfect/run';
import { weekKey, weekStart } from '../retention/week';
import { PERFECT_HARD_FIRST_WEEK, PERFECT_LEGACY_LAST_WEEK } from '../perfect/rules';
import { loadHistoryForTests } from './helpers/nbaHistoryFixture';

vi.mock(import('../history/nbaHistoryData'), async importOriginal => ({
  ...await importOriginal(),
  loadNbaHistory: () => loadHistoryForTests(),
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
});

const legacyDay = '2026-12-20', tougherDay = '2026-12-21';
const legacy = { runs: 1, titles: 0, perfectSeasons: 0, perfect98: 0, bestWins: 67 } satisfies PerfectRecords;
const entry = (w: number, mode: 'quick' | 'category' = 'quick') => ({ w, l: 82 - w, score: w * 100, pw: 0, pl: 0, champion: false, mode, tries: 1 });
const done = (run: PerfectRun, wins: number): PerfectRun => ({
  ...run, stage: 'done', result: 'eliminated',
  games: Array.from({ length: 82 }, (_, i) => ({ opp: 'X', us: i < wins ? 110 : 90, them: 100, won: i < wins, top: '' })),
});

function derived(records: PerfectRecords, now: string) {
  const blob = sanitizeBlob({ version: 1, updatedAt: 1, careers: [], storage: { [PERFECT_RECORDS_KEY]: JSON.stringify(records) } })!;
  return derive(blob, new Date(now)).weekly;
}

it('starts new shared runs on the corresponding UTC Monday rules, while an old save keeps its rules', async () => {
  expect(weekKey(new Date('2026-12-20T23:59:59Z'))).toBe(PERFECT_LEGACY_LAST_WEEK);
  expect(weekKey(new Date('2026-12-21T00:00:00Z'))).toBe(PERFECT_HARD_FIRST_WEEK);
  expect(weekStart(PERFECT_HARD_FIRST_WEEK)?.toISOString().slice(0, 10)).toBe(tougherDay);
  const h = await loadHistoryForTests();
  const sunday = newPerfectRun(h, 'quick', 1, legacyDay);
  const monday = newPerfectRun(h, 'quick', 2, tougherDay);
  expect(sunday.harderOpponents).toBe(false);
  expect(monday.harderOpponents).toBe(true);
  expect(newPerfectRun(h, 'category', 3, undefined, { weekly: PERFECT_LEGACY_LAST_WEEK }).harderOpponents).toBe(false);
  expect(newPerfectRun(h, 'category', 4, undefined, { weekly: PERFECT_HARD_FIRST_WEEK }).harderOpponents).toBe(true);
  const { harderOpponents: _flag, ...oldSave } = sunday;
  localStorage.setItem(PERFECT_RECORDS_KEY, JSON.stringify(legacy));
  vi.setSystemTime(new Date('2026-12-21T12:00:00Z'));
  recordPerfect(done(oldSave, 67));
  const personal = recordPerfect(done(monday, 71));
  expect(personal.bestWins).toBe(71);
  expect(legacyPerfectWins(personal)).toBe(67);
  expect(personal.harderBestWins).toBe(71);
  expect(personal.daily?.[legacyDay]?.w).toBe(67);
  expect(personal.harderDaily?.[tougherDay]?.w).toBe(71);
  expect(perfectDailyDays(personal)).toBe(2);
  expect(perfectDailyDone(personal, tougherDay)).toBe(true);
  expect(legacyPerfectWins(mergePerfectRecords(personal, legacy))).toBe(67);
  const category = newPerfectRun(h, 'category', 9, undefined, { weekly: PERFECT_HARD_FIRST_WEEK });
  recordPerfect(done({ ...category, harderOpponents: false }, 82));
  recordPerfect(done(category, 52));
  const categoryRetried = recordPerfect(done(category, 55));
  expect(categoryRetried.weekCat?.[PERFECT_HARD_FIRST_WEEK]?.w).toBe(82);
  expect(categoryRetried.harderWeekCat?.[PERFECT_HARD_FIRST_WEEK]).toMatchObject({ w: 55, tries: 2 });
}, 30_000);

it('merges each ruleset independently and derives only the right scores for both board generations', () => {
  const oldClient = { ...legacy, daily: { [legacyDay]: entry(67), [tougherDay]: entry(82) },
    weekCat: { [PERFECT_LEGACY_LAST_WEEK]: entry(67, 'category'), [PERFECT_HARD_FIRST_WEEK]: entry(82, 'category') } };
  const newClient = { ...legacy, legacyBestWins: 67, harderBestWins: 59, harderDaily: { [legacyDay]: entry(82), [tougherDay]: entry(59) },
    harderWeekCat: { [PERFECT_LEGACY_LAST_WEEK]: entry(82, 'category'), [PERFECT_HARD_FIRST_WEEK]: entry(59, 'category') } };
  const merged = mergePerfectRecords(oldClient, newClient);
  expect(merged.daily?.[tougherDay]?.w).toBe(82);
  expect(merged.harderDaily?.[tougherDay]?.w).toBe(59);
  expect(derived(oldClient, `${tougherDay}T12:00:00Z`).map(r => r.board)).toEqual(['perfect', 'category']);
  expect(derived(merged, `${tougherDay}T12:00:00Z`)).toEqual(expect.arrayContaining([
    expect.objectContaining({ board: 'perfect', week: PERFECT_LEGACY_LAST_WEEK, score: 6700 }),
    expect.objectContaining({ board: 'category', week: PERFECT_LEGACY_LAST_WEEK, score: 6700 }),
    expect.objectContaining({ board: 'perfect_hard', week: PERFECT_HARD_FIRST_WEEK, score: 5900 }),
    expect.objectContaining({ board: 'category_hard', week: PERFECT_HARD_FIRST_WEEK, score: 5900 }),
  ]));
  expect(derived(merged, `${tougherDay}T12:00:00Z`)).toHaveLength(4);
  expect(derived(merged, `${legacyDay}T23:59:59Z`).map(r => r.board)).toEqual(['perfect', 'category']);
});

it('keeps original and tougher standings distinct in rivalry views', () => {
  const rows = [
    { user_id: 'r', username: 'Rival', board: 'perfect', score: 8200 },
    { user_id: 'me', username: 'Me', board: 'perfect_hard', score: 6000 },
    { user_id: 'r', username: 'Rival', board: 'perfect_hard', score: 5900 },
  ];
  expect(headToHead('me', 'r', rows, PERFECT_HARD_FIRST_WEEK).boards.find(b => b.board === 'perfect')).toMatchObject({ mine: 6000, theirs: 5900 });
  expect(rivalAlerts('me', rows, [], PERFECT_HARD_FIRST_WEEK, tougherDay)).toEqual([]);
  expect(rivalAlerts('me', rows, [], PERFECT_LEGACY_LAST_WEEK, legacyDay)).toMatchObject([{ theirs: 8200 }]);
});

it('shows the preserved legacy record in the 82-0 hub and starts a tougher Daily from its button', async () => {
  vi.setSystemTime(new Date('2026-12-21T00:00:00Z'));
  localStorage.setItem(PERFECT_RECORDS_KEY, JSON.stringify(legacy));
  render(<PerfectChallenge onExit={() => {}} />);
  expect(await screen.findByText('Your legacy record', {}, { timeout: 15_000 })).toBeTruthy();
  expect(screen.getByText('67 wins')).toBeTruthy();
  fireEvent.click(screen.getByText('All game modes · daily, weekly & custom drafts'));
  fireEvent.click(screen.getByRole('button', { name: /Daily 82-0/ }));
  expect(loadPerfectRun()).toMatchObject({ daily: tougherDay, harderOpponents: true });
  expect(legacyPerfectWins(loadPerfectRecords())).toBe(67);
}, 30_000);

it('migrates an existing leaderboard without deleting records or admitting stale server rows', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create table weekly_scores (board text not null check (board in ('perfect','category')), week text not null, user_id text not null, score int, primary key(board, week, user_id));
      create table profiles (id text, username text, title text, icon text, color text, avatar text, banned boolean default false, role text, level int, xp int);
      create table clubs (id text, name text, tag text, badge text, color text, flag text);
      create table club_members (user_id text, club_id text, joined_at timestamptz);
      insert into profiles (id, username) values ('a','A');
      insert into clubs (id, name) values ('c','Clan');
      insert into club_members (user_id, club_id) values ('a','c');
      insert into weekly_scores values ('perfect','${PERFECT_LEGACY_LAST_WEEK}','a',6700), ('perfect','${PERFECT_HARD_FIRST_WEEK}','a',8200);
    `);
    await expect(db.exec(`insert into weekly_scores values ('perfect_hard','${PERFECT_HARD_FIRST_WEEK}','a',5900)`)).rejects.toThrow('weekly_scores_board_check');
    await db.exec(readFileSync('supabase/migrations/20261217134936_perfect_weekly_rules.sql', 'utf-8'));
    await db.exec(`insert into weekly_scores values ('perfect_hard','${PERFECT_HARD_FIRST_WEEK}','a',5900), ('category_hard','${PERFECT_HARD_FIRST_WEEK}','a',5000)`);
    await expect(db.exec(`insert into weekly_scores values ('category','${PERFECT_HARD_FIRST_WEEK}','a',8200)`)).rejects.toThrow('weekly_scores_perfect_rules_week_check');
    await expect(db.exec(`insert into weekly_scores values ('perfect_hard','${PERFECT_LEGACY_LAST_WEEK}','a',8200)`)).rejects.toThrow('weekly_scores_perfect_rules_week_check');
    expect((await db.query('select count(*)::int as n from weekly_scores')).rows).toEqual([{ n: 4 }]);
    expect((await db.query('select board,score from lb_weekly order by score desc')).rows).toEqual([
      { board: 'perfect', score: 6700 }, { board: 'perfect_hard', score: 5900 }, { board: 'category_hard', score: 5000 },
    ]);
    expect((await db.query(`select points from lb_club_weekly where week = '${PERFECT_HARD_FIRST_WEEK}'`)).rows).toEqual([{ points: 200 }]);
  } finally { await db.close(); }
}, 30_000);
