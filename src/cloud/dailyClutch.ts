import { supa } from './account';

/** The Daily Clutch set (supabase/migrations/20261223130000_daily_clutch.sql): the same five calls for everyone each UTC day. */
export interface DailyClutch {
  day: string; started: boolean; step: number; correct: number;
  question?: { situation: string; choices: string[] } | null;
  last?: { correct: boolean; answer: string; explanation: string } | null;
}
export interface DailyClutchRow { username: string; correct: number; seconds: number }

const fail = (error: { code?: string; message: string }) => new Error(error.code === 'PGRST202' || error.code === '42883'
  ? 'The Daily Clutch set is waiting for the server update.' : error.message);

export async function callDailyClutch(action: 'status' | 'start' | 'answer', step?: number, pick?: number): Promise<DailyClutch> {
  const c = await supa();
  const { data, error } = await c.rpc('cv_daily_clutch', { p_action: action, ...(action === 'answer' ? { p_step: step, p_pick: pick } : {}) });
  if (error) throw fail(error);
  return data as DailyClutch;
}

export async function dailyClutchBoard(): Promise<DailyClutchRow[]> {
  const c = await supa();
  const { data, error } = await c.rpc('cv_daily_clutch_board');
  if (error) throw fail(error);
  return (data ?? []) as DailyClutchRow[];
}
