import type { RelicState } from './relics';
import type { AvatarFrameId } from '../profile/avatarFrames';

/*
 * The fan fund: every GM gives coins to one shared pot a month. When it's full, everyone can pick up that month's
 * picture frame, whether they gave or not. Six frames take turns, so a missed one comes round again after half a year.
 * The pot lives in the database (supabase/migrations/20261229100000_fan_fund.sql); its limits are checked there too.
 */
export const FUND_GOAL = 25_000, FUND_MIN = 100, FUND_MAX = 5_000, FUND_FIRST_MONTH = '2027-01';
export interface FanFund {
  /** This month, YYYY-MM (UTC). */
  month: string;
  goal: number; total: number; givers: number;
  /** What you gave this month, and whether your name is on the plaque. */
  mine: number; named: boolean;
  /** The biggest givers who want to be named. */
  plaque: string[];
  /** Of last month and this month, the ones that filled the pot. */
  reached: string[];
}
export interface FundLook { key: string; id: AvatarFrameId; name: string }
const f = (id: AvatarFrameId, name: string): FundLook => ({ key: `fund-${id}`, id, name });
export const FUND_LOOKS: FundLook[] = [f('snowglobe', 'Snow globe'), f('crowdwave', 'Crowd wave'), f('confetti', 'Confetti storm'), f('foamfingers', 'Foam fingers'), f('fanscarf', 'Fan scarf'), f('floodlights', 'Floodlights')];
/** The frame a month's pot is for. */
export const fundLook = (month: string): FundLook => {
  const [y, m] = month.split('-').map(Number);
  return FUND_LOOKS[((((y - 2027) * 12 + m - 1) % FUND_LOOKS.length) + FUND_LOOKS.length) % FUND_LOOKS.length] ?? FUND_LOOKS[0];
};
export const fundMonthName = (month: string) => new Date(`${month}-15T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
/** The amounts on the buttons that you can still give this month and have the coins for. */
export const fundAmounts = (fund: FanFund, coins: number): number[] => {
  const left = Math.min(FUND_MAX - fund.mine, Math.floor(coins));
  const steps = [100, 500, 1_000, 2_500, 5_000].filter(n => n <= left);
  return left >= FUND_MIN && left === FUND_MAX - fund.mine && !steps.includes(left) ? [...steps, left] : steps;
};
/** The frames you can pick up now: from last month's or this month's full pot, and not yours yet. */
export const fundToClaim = (fund: FanFund, state: RelicState): FundLook[] => fund.reached.filter(m => m >= FUND_FIRST_MONTH).map(fundLook).filter(l => !(state.cosmetics ?? []).includes(l.key));
export function claimFund(state: RelicState, fund: FanFund, key: string): RelicState | null {
  return fundToClaim(fund, state).some(l => l.key === key) ? { ...state, cosmetics: [...(state.cosmetics ?? []), key] } : null;
}
