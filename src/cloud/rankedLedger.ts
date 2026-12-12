import { supa } from './account';
import { rankedHuntEvent, type RankedEvent } from './ranked';
import { requestCache } from './requestCache';

export interface RankedSeasonRecap {
  season: string;
  place: number;
  best_place: number | null;
  players: number;
  points: number;
  points_by_mode: Record<string, number>;
  finalized: boolean;
}

export async function loadSeasonRecaps(accountId: string): Promise<RankedSeasonRecap[]> {
  const client = await supa();
  const { data, error } = await client.from('ranked_season_recaps')
    .select('season,place,best_place,players,points,points_by_mode,finalized')
    .eq('user_id', accountId).order('season', { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

const ledgers = requestCache<RankedEvent[]>(45_000);
export function loadRankedLedger(accountId: string, season: string, week: string, refresh?: string) {
  return ledgers.get(JSON.stringify([accountId, season, week]), () => fetchRankedLedger(accountId, season, week), refresh);
}

async function fetchRankedLedger(accountId: string, season: string, week: string) {
  const client = await supa();
  const event = rankedHuntEvent(week);
  // The current Hunt can still belong to the previous season when a week straddles two months.
  const { data, error } = await client.from('ranked_events').select('event,season,points').eq('user_id', accountId)
    .or(`season.eq.${season},event.eq.${event}`).order('event').limit(120);
  if (error) throw new Error(error.message);
  return (data ?? []) as RankedEvent[];
}

const places = requestCache<{ rank: number; total: number } | null>(45_000);
export function loadSeasonPlace(accountId: string, season: string, refresh?: string) {
  return places.get(JSON.stringify([accountId, season]), () => fetchSeasonPlace(accountId, season), refresh);
}

async function fetchSeasonPlace(accountId: string, season: string) {
  const client = await supa();
  const board = () => client.from('lb_ranked');
  const [own, total] = await Promise.all([
    board().select('points').eq('season', season).eq('user_id', accountId).maybeSingle(),
    board().select('user_id', { count: 'exact', head: true }).eq('season', season),
  ]);
  if (own.error || total.error) throw new Error('Could not load your season place.');
  if (!own.data) return null;
  const points = Number(own.data.points);
  const above = await board().select('user_id', { count: 'exact', head: true }).eq('season', season)
    .or(`points.gt.${points},and(points.eq.${points},user_id.lt.${accountId})`);
  if (above.error || above.count === null) throw new Error('Could not load your season place.');
  return { rank: above.count + 1, total: total.count ?? above.count + 1 };
}
