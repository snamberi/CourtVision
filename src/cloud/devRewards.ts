import { getAccount, supa } from './account';
import { setDevBoosts, type PlayerBoost } from '../profile/devBoosts';
import { MULTIPLIER_LABELS, multiplierIsActive, setRewardSchedule, type RewardMultiplier } from '../profile/rewardMultipliers';
import { eventNameForKey } from '../retention/holiday';

export interface DevNotice {
  id: string;
  kind: 'gift' | 'title' | 'boost' | 'announcement';
  title: string;
  body: string;
  at: string;
  multiplier?: RewardMultiplier;
  ability?: PlayerBoost | null;
}
interface RewardSchedule { boosts: (RewardMultiplier & { announced_at: string; notify: boolean })[]; xp: number }
export interface DevSnapshot {
  title: string | null;
  boosts: PlayerBoost[];
  updates: DevNotice[];
  multipliers?: RewardMultiplier[];
}

export const DEV_REWARDS_EVENT = 'courtvision:developer-updates';
let cache: { userId: string; data: DevSnapshot; at: number } | undefined;
const requests = new Map<string, Promise<DevSnapshot>>();

export function currentDevRewards(userId: string | null): DevSnapshot | undefined {
  return cache?.userId === userId ? cache.data : undefined;
}

/** `maxAge`: an answer this recent (in ms) will do. The reward pop-ups and the inbox ask on clocks of their own. */
export function loadDevRewards(userId = getAccount().userId, maxAge = 0): Promise<DevSnapshot> {
  if (!userId) return Promise.resolve({ title: null, boosts: [], updates: [] });
  if (cache?.userId === userId && Date.now() - cache.at < maxAge) return Promise.resolve(cache.data);
  const pending = requests.get(userId);
  if (pending) return pending;
  const request = (async () => {
    const client = await supa();
    if (getAccount().userId !== userId) throw new Error('The signed-in account changed.');
    const [rewards, schedule] = await Promise.all([client.rpc('cv_my_dev_rewards'), client.rpc('cv_my_reward_schedule')]);
    if (rewards.error) throw new Error(rewards.error.message);
    const snapshot = rewards.data as DevSnapshot;
    if (getAccount().userId === userId) {
      if (!schedule.error) {
        const data = schedule.data as RewardSchedule;
        snapshot.multipliers = data.boosts;
        setRewardSchedule(data.boosts, data.xp);
        const notices: DevNotice[] = data.boosts.filter(boost => boost.notify && multiplierIsActive(boost)).map(boost => {
          const event = boost.event_key ? eventNameForKey(boost.event_key) : '';
          const expiry = boost.expires_at ? ` Ends ${new Date(boost.expires_at).toLocaleString()}.` : '';
          return { id: `multiplier:${boost.id}`, kind: 'boost', at: boost.announced_at,
            title: `${boost.factor}× ${MULTIPLIER_LABELS[boost.kind]} is live`, multiplier: boost,
            body: `Your ${MULTIPLIER_LABELS[boost.kind].toLowerCase()} multiplier is active${event ? ` for ${event}` : ''}.${expiry}` };
        });
        snapshot.updates = [...snapshot.updates, ...notices].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
      } else {
        const previous = currentDevRewards(userId);
        snapshot.multipliers = previous?.multipliers;
        const notices = previous?.updates.filter(notice => notice.multiplier && multiplierIsActive(notice.multiplier)) ?? [];
        snapshot.updates = [...snapshot.updates, ...notices].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
      }
      cache = { userId, data: snapshot, at: Date.now() };
      setDevBoosts(snapshot.boosts);
      window.dispatchEvent(new Event(DEV_REWARDS_EVENT));
    }
    return snapshot;
  })().finally(() => requests.delete(userId));
  requests.set(userId, request);
  return request;
}

export async function devScheduleCommand<T>(operation: 'list' | 'schedule' | 'end', payload: Record<string, unknown> = {}): Promise<T> {
  const client = await supa();
  const { data, error } = await client.rpc('cv_dev_reward_schedule', { operation, payload });
  if (error) throw new Error(error.message);
  return data as T;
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
