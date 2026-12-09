import { getAccount, supa } from './account';
import { setDevBoosts } from '../profile/devBoosts';

export type BoostKind = 'luck' | 'ovr' | 'respin' | 'comeback' | 'extra_pick' | 'shield';
export interface PlayerBoost {
  kind: BoostKind;
  amount: number;
  expires_at: string | null;
}
export interface DevNotice {
  id: string;
  kind: 'gift' | 'title' | 'boost' | 'announcement';
  title: string;
  body: string;
  at: string;
}
export interface DevSnapshot {
  title: string | null;
  boosts: PlayerBoost[];
  updates: DevNotice[];
}

export const DEV_REWARDS_EVENT = 'courtvision:developer-updates';
let cache: { userId: string; data: DevSnapshot } | undefined;
const requests = new Map<string, Promise<DevSnapshot>>();

export function currentDevRewards(userId: string | null): DevSnapshot | undefined {
  return cache?.userId === userId ? cache.data : undefined;
}

export function loadDevRewards(userId = getAccount().userId): Promise<DevSnapshot> {
  if (!userId) return Promise.resolve({ title: null, boosts: [], updates: [] });
  const pending = requests.get(userId);
  if (pending) return pending;
  const request = (async () => {
    const client = await supa();
    if (getAccount().userId !== userId) throw new Error('The signed-in account changed.');
    const { data, error } = await client.rpc('cv_my_dev_rewards');
    if (error) throw new Error(error.message);
    if (getAccount().userId === userId) {
      const snapshot = data as DevSnapshot;
      cache = { userId, data: snapshot };
      setDevBoosts(snapshot.boosts);
      window.dispatchEvent(new Event(DEV_REWARDS_EVENT));
    }
    return data as DevSnapshot;
  })().finally(() => requests.delete(userId));
  requests.set(userId, request);
  return request;
}

export async function devRewardsCommand<T>(operation: string, payload: Record<string, unknown> = {}): Promise<T> {
  const client = await supa();
  const { data, error } = await client.rpc('cv_dev_rewards_command', { operation, payload });
  if (error) throw new Error(error.message);
  return data as T;
}

export async function getDeveloperTitle(playerId: string): Promise<string | null> {
  const client = await supa();
  const { data, error } = await client.rpc('cv_player_dev_title', { player_id: playerId });
  if (error) throw new Error(error.message);
  return typeof data === 'string' ? data : null;
}
