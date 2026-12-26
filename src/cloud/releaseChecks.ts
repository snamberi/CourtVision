import { cloudEnabled, supa } from './account';
import { PERFECT_HARD_FIRST_WEEK } from '../perfect/rules';
import { weekStart } from '../retention/week';

/*
 * Release checks for the Dev Panel's Release workspace: does the live database have each Update 51 backend update?
 * A probe reads one thing the migration creates. "missing" means the database says it doesn't exist; "unknown"
 * means the probe couldn't tell (signed out, offline, or a migration that can't be seen from the app).
 */
export type DbCheckState = 'applied' | 'missing' | 'unknown';
export interface DbCheck { id: string; file: string; label: string; state: DbCheckState; note?: string }

export const UPDATE_51_MIGRATIONS = [
  { id: 'perfect', file: '20261217134936_perfect_weekly_rules.sql', label: 'Tougher 82–0 boards' },
  { id: 'awards', file: '20261218110000_gm_awards.sql', label: 'GM awards' },
  { id: 'names', file: '20261218180000_profile_name_changes.sql', label: 'GM name once every 30 days' },
  { id: 'clutchTiers', file: '20261223120000_clutch_tiers.sql', label: 'Clutch Calls difficulty' },
  { id: 'dailyClutch', file: '20261223130000_daily_clutch.sql', label: 'Daily Clutch set' },
  { id: 'bestFinish', file: '20261223140000_ranked_best_finish.sql', label: 'Best Ranked finish badge' },
  { id: 'awardRace', file: '20261223150000_gm_award_race.sql', label: 'GM of the Week race' },
  { id: 'leanSaves', file: '20261225120000_lean_saves.sql', label: 'Compressed cloud saves' },
  { id: 'registerPerks', file: '20261224200000_register_perks.sql', label: 'Community events and the nightly tidy-up' },
  { id: 'awardRaces', file: '20261226180000_award_races.sql', label: 'Award Races and Award History' },
  { id: 'friends', file: '20261226130000_friends.sql', label: 'Blocking, removing followers and follow limits' },
] as const;

/** PostgREST and Postgres codes for a table, view, column or function that isn't there. */
const MISSING_CODES = new Set(['42P01', '42703', '42883', 'PGRST202', 'PGRST204', 'PGRST205']);
export function classifyProbe(error: { code?: string; message?: string } | null | undefined): DbCheckState {
  if (!error) return 'applied';
  if (error.code && MISSING_CODES.has(error.code)) return 'missing';
  if (/does not exist|could not find/i.test(error.message ?? '')) return 'missing';
  return 'unknown';
}

/** How the tougher boards' start compares with now: days left, or that it has passed. */
export function cutoverStatus(now = Date.now()): { at: number; days: number; passed: boolean } {
  const at = weekStart(PERFECT_HARD_FIRST_WEEK)!.getTime();
  return { at, days: Math.ceil((at - now) / 86_400_000), passed: now >= at };
}

export async function runDbChecks(): Promise<DbCheck[]> {
  const base = UPDATE_51_MIGRATIONS.map(m => ({ ...m, state: 'unknown' as DbCheckState }));
  if (!cloudEnabled) return base.map(c => ({ ...c, note: 'Cloud is off in this build.' }));
  let c;
  try { c = await supa(); } catch { return base.map(m => ({ ...m, note: 'Could not reach the database.' })); }
  const awards = await c.from('lb_gm_awards').select('kind', { head: true, count: 'exact' }).limit(1).then(r => r.error, () => ({ message: 'offline' }));
  const names = await c.rpc('my_name_change').then(r => r.error, () => ({ message: 'offline' }));
  const daily = await c.rpc('cv_daily_clutch_board').then(r => r.error, () => ({ message: 'offline' }));
  const race = await c.rpc('cv_gm_award_race').then(r => r.error, () => ({ message: 'offline' }));
  const best = await c.rpc('cv_ranked_best_finish', { p_user: '00000000-0000-0000-0000-000000000000' }).then(r => r.error, () => ({ message: 'offline' }));
  const perks = await c.from('community_events').select('id', { head: true, count: 'exact' }).limit(1).then(r => r.error, () => ({ message: 'offline' }));
  const friends = await c.from('gm_blocks').select('target_id', { head: true }).limit(1).then(r => r.error, () => ({ message: 'offline' }));
  const saves = await c.from('progress').select('marks', { head: true }).limit(1).then(r => r.error, () => ({ message: 'offline' }));
  const races = await c.from('lb_gm_awards').select('runner_up', { head: true }).limit(1).then(r => r.error, () => ({ message: 'offline' }));
  return base.map(m => {
    if (m.id === 'awardRaces') return { ...m, state: classifyProbe(races) };
    if (m.id === 'leanSaves') return { ...m, state: classifyProbe(saves) };
    if (m.id === 'friends') return { ...m, state: classifyProbe(friends) };
    if (m.id === 'registerPerks') return { ...m, state: classifyProbe(perks) };
    if (m.id === 'awards') return { ...m, state: classifyProbe(awards) };
    if (m.id === 'names') {
      const state = classifyProbe(names);
      return { ...m, state, note: state === 'unknown' ? 'Sign in as the owner to check this one.' : undefined };
    }
    if (m.id === 'dailyClutch') return { ...m, state: classifyProbe(daily) };
    if (m.id === 'bestFinish') return { ...m, state: classifyProbe(best) };
    if (m.id === 'awardRace') return { ...m, state: classifyProbe(race) };
    if (m.id === 'clutchTiers') return { ...m, note: 'Start a Pro round of Clutch Calls to check it.' };
    return { ...m, note: 'A board rule the app can’t read. Confirm it in the Supabase SQL editor.' };
  });
}
