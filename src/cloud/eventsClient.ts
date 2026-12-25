import { cloudEnabled, supa } from './account';
import { requestCache } from './requestCache';
import { eventWindow, readEvent, type CommunityEvent } from './communityEvents';
import { weekKey } from '../retention/week';

export interface LiveEvent { event: CommunityEvent; players: number }
const cache = requestCache<LiveEvent[]>(5 * 60_000, 2);

const COLUMNS = 'id,title,board,week,goal,coins,spins,lucky,gems';
/** How many registered players have a score on the event's board that week: the number that has taken part. */
export async function eventPlayers(e: Pick<CommunityEvent, 'board' | 'week'>): Promise<number> {
  const { count, error } = await (await supa()).from('lb_weekly').select('user_id', { count: 'exact', head: true }).eq('board', e.board).eq('week', e.week);
  if (error) throw new Error(error.message);
  return count ?? 0;
}
/** This week's events with how far along they are. None when the database has no events yet. */
export function loadLiveEvents(now = new Date()): Promise<LiveEvent[]> {
  if (!cloudEnabled) return Promise.resolve([]);
  const week = weekKey(now);
  return cache.get(week, async () => {
    const { data, error } = await (await supa()).from('community_events').select(COLUMNS).eq('week', week).order('id');
    if (error) return [];
    const events = (data ?? []).map(readEvent).filter((e): e is CommunityEvent => !!e);
    return Promise.all(events.map(async event => ({ event, players: await eventPlayers(event) })));
  });
}

// ---------------------------------------------------------------- the owner's side (Dev panel)

export type NewEvent = Omit<CommunityEvent, 'id'>;
export async function listEvents(): Promise<LiveEvent[]> {
  const { data, error } = await (await supa()).from('community_events').select(COLUMNS).order('week', { ascending: false }).order('id', { ascending: false }).limit(20);
  if (error) throw new Error(/does not exist|could not find/i.test(error.message) ? 'Run the registration database update first (20261224200000_register_perks.sql).' : error.message);
  const events = (data ?? []).map(readEvent).filter((e): e is CommunityEvent => !!e);
  return Promise.all(events.map(async event => ({ event, players: (eventWindow(event.week)?.from.getTime() ?? 0) > Date.now() ? 0 : await eventPlayers(event) })));
}
export async function startEvent(e: NewEvent): Promise<void> {
  const { error } = await (await supa()).from('community_events').insert({ ...e, title: e.title.trim() });
  cache.clear();
  if (error) throw new Error(error.code === '23505' ? 'There is already an event on that board that week.' : error.code === '42501' ? 'Only the game owner can start an event.' : error.message);
}
export async function removeEvent(id: number): Promise<void> {
  const { error } = await (await supa()).from('community_events').delete().eq('id', id);
  cache.clear();
  if (error) throw new Error(error.message);
}
