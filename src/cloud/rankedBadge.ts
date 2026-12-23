import { cloudEnabled, supa } from './account';
import { requestCache } from './requestCache';
import { tierFor } from './ranked';

/** A GM's best finished Ranked month (supabase/migrations/20261223140000_ranked_best_finish.sql). */
export interface BestFinish { season: string; place: number; players: number; points: number }
const cache = requestCache<BestFinish | null>(5 * 60_000);

export function loadBestFinish(userId: string): Promise<BestFinish | null> {
  if (!cloudEnabled || !userId) return Promise.resolve(null);
  return cache.get(userId, async () => {
    const c = await supa();
    const { data, error } = await c.rpc('cv_ranked_best_finish', { p_user: userId });
    if (error) return null;
    const row = Array.isArray(data) ? data[0] : null;
    return row && Number.isInteger(row.place) ? row as BestFinish : null;
  });
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function bestFinishLabel(b: BestFinish): string {
  const [y, m] = b.season.split('-').map(Number);
  const month = MONTHS[(m || 1) - 1] ?? b.season;
  return `#${b.place} of ${b.players} · ${tierFor(b.points).tier.name} · ${month} ${y}`;
}
