import { cloudEnabled, getAccount, supa } from './account';
import { requestCache } from './requestCache';
import { FUND_MIN, type FanFund } from '../relics/fanFund';
import { loadRelics, saveRelics, spendCoins } from '../relics/relics';

const MISSING = new Set(['42P01', '42883', 'PGRST202', 'PGRST205']);
const cache = requestCache<FanFund | null>(60_000, 4);

/** This month's pot, at most a minute old. null: the fan fund isn't switched on for this site's database yet. */
export function loadFanFund(): Promise<FanFund | null> {
  if (!cloudEnabled) return Promise.resolve(null);
  return cache.get(getAccount().userId ?? 'guest', async () => {
    const { data, error } = await (await supa()).rpc('cv_fan_fund');
    if (error) { if (MISSING.has(error.code ?? '')) return null; throw new Error(error.message); }
    return data as FanFund;
  });
}

/** Gives coins to this month's pot. The server checks them against your synced save, then they leave your vault. */
export async function giveToFund(amount: number, named: boolean): Promise<FanFund> {
  if (!Number.isInteger(amount) || amount < FUND_MIN) throw new Error(`Give at least ${FUND_MIN} coins.`);
  if (loadRelics().coins < amount) throw new Error('You don\'t have that many coins any more.');
  await import('./sync').then(m => m.syncNow()).catch(() => {});
  const { data, error } = await (await supa()).rpc('cv_fan_give', { p_amount: amount, p_named: named });
  if (error) throw new Error(MISSING.has(error.code ?? '') ? 'The fan fund is not switched on for this site yet.' : error.message);
  const paid = spendCoins(loadRelics(), amount, 'Fan fund');
  if (paid) saveRelics(paid);
  cache.clear();
  return data as FanFund;
}
