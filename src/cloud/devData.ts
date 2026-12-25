import { createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import { supa } from './account';
import { deskOwner } from './communityDesk';
import { loadGiveaways, loadModeMilestones, loadOperationReport } from './devExpansion';

/*
 * What the Dev Panel has loaded, shared by its pages. Each answer is kept in memory for ten minutes, so moving between
 * pages downloads nothing twice, and a page only asks for what its own graphs need. Nothing is written to the device,
 * and the store goes away with the owner's session.
 */

async function call<T>(name: string): Promise<T> {
  const client = await supa();
  const { data, error } = await client.rpc(name);
  if (error) throw error;
  return data as T;
}

const LOADERS = {
  dashboard: () => call('cv_dev_dashboard'),
  engagement: () => call('cv_dev_engagement'),
  details: () => call('cv_dev_console_details'),
  insights: () => call('cv_dev_insights'),
  modes: loadModeMilestones,
  operations: loadOperationReport,
  giveaways: loadGiveaways,
  desk: () => deskOwner('overview'),
} satisfies Record<string, () => Promise<unknown>>;
export type DevRead = keyof typeof LOADERS;

export interface DevEntry { data: unknown; error: { code?: string; message?: string } | null; at: number; pending: boolean }
const EMPTY: DevEntry = { data: null, error: null, at: 0, pending: false };
const KEEP = 10 * 60_000;

export class DevStore {
  private entries = new Map<DevRead, DevEntry>();
  private users = new Map<DevRead, number>();
  private listeners = new Set<() => void>();
  /** Answers and their size before compression, for the Storage page. */
  usage = { calls: 0, bytes: 0 };
  /** Goes up on every refresh, for the tools that load their own lists. */
  revision = 0;

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  get = (name: DevRead) => this.entries.get(name) ?? EMPTY;
  private set(name: DevRead, entry: DevEntry) { this.entries.set(name, entry); this.listeners.forEach(l => l()); }

  /** Puts in an answer that was loaded elsewhere. */
  seed(name: DevRead, data: unknown) { this.count(data); this.set(name, { data, error: null, at: Date.now(), pending: false }); }
  private count(data: unknown) { this.usage = { calls: this.usage.calls + 1, bytes: this.usage.bytes + (JSON.stringify(data)?.length ?? 0) }; }

  async load(name: DevRead, maxAge = KEEP) {
    const old = this.get(name);
    if (old.pending || (old.at && Date.now() - old.at < (old.error ? Math.min(maxAge, 30_000) : maxAge))) return;
    this.set(name, { ...old, pending: true });
    try {
      const data = await LOADERS[name]();
      this.count(data);
      this.set(name, { data, error: null, at: Date.now(), pending: false });
    } catch (error) {
      // A failed refresh keeps the numbers that were there and says so.
      const why = (error ?? {}) as NonNullable<DevEntry['error']>;
      // Unless the database says this account may not see them any more.
      this.set(name, { data: why.code === '42501' ? null : old.data, error: why, at: Date.now(), pending: false });
    }
  }

  use(name: DevRead) { this.users.set(name, (this.users.get(name) ?? 0) + 1); return () => { this.users.set(name, (this.users.get(name) ?? 1) - 1); }; }
  /** Loads again whatever the open page is showing. */
  refresh() {
    this.revision++;
    this.listeners.forEach(l => l());
    for (const [name, users] of this.users) if (users > 0) void this.load(name, 0);
    // Anything off screen is asked for again the next time its page opens.
    for (const [name, entry] of this.entries) if (!this.users.get(name)) this.entries.set(name, { ...entry, at: 0 });
  }
}

export const DevStoreContext = createContext<DevStore | null>(null);
export function useDevStore(): DevStore {
  const store = useContext(DevStoreContext);
  if (!store) throw new Error('The Dev Panel store is missing.');
  return store;
}

/** One of the panel's answers. `every` loads it again on that beat, only while the tab is on screen. */
export function useDevData<T>(name: DevRead, every = 0) {
  const store = useDevStore();
  const entry = useSyncExternalStore(store.subscribe, () => store.get(name));
  useEffect(() => {
    const release = store.use(name);
    void store.load(name);
    if (!every) return release;
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void store.load(name, every - 1000); }, every);
    return () => { release(); window.clearInterval(timer); };
  }, [store, name, every]);
  return { data: entry.data as T | null, error: entry.error, loading: !entry.data && !entry.error, at: entry.at, busy: entry.pending };
}
export const useDevRevision = () => { const store = useDevStore(); return useSyncExternalStore(store.subscribe, () => store.revision); };
export const useDevUsage = () => { const store = useDevStore(); return useSyncExternalStore(store.subscribe, () => store.usage); };

/** The database file for the newer graphs hasn't been run yet (as opposed to a call that failed). */
export const notInstalled = (error: { code?: string; message?: string } | null) =>
  !!error && (error.code === 'PGRST202' || error.code === '42883' || /could not find the function|does not exist/i.test(error.message ?? ''));

export interface DevRecord { name: string; value: number | string | null }
type Peak = { day: string; count: number } | null;
/** cv_dev_dashboard() */
export interface DevDashboardData {
  asOf: string; trackingStarted: string | null; registered: number; newToday: number; new7: number; new30: number;
  signedInToday: number; syncedToday: number; activeToday: number; active7: number; active30: number; returningToday: number;
  hours: number | null; rankedPlayers: number; titles: number | null; seasons: number | null; createdPlayers: number;
  peakRegistrations: Peak; peakVisits: Peak; scoreRecord: DevRecord | null; hoursRecord: DevRecord | null;
  huntRecord: DevRecord | null; perfectRecord: DevRecord | null; legacyRecord: DevRecord | null;
  series: { day: string; new: number; total: number; active: number | null }[]; leaderboard: { rank: number; username: string; level: number; xp: number }[];
  modes: { mode: string; hours: number }[]; recent: { username: string; joined: string }[];
}
/** cv_dev_engagement() */
export interface EngagementDay { day: string; visitors: number | null; returning: number | null; measuredVisitors: number | null; seconds: number | null; longestSeconds: number | null }
export interface DevEngagement { asOf: string; visitStarted: string | null; playStarted: string | null; series: EngagementDay[] }
/** cv_dev_console_details() */
export interface DevMetricRow { label: string; value: number | string | null; detail: string; suffix?: string }
export interface DevCareer { name: string; gm: string; legacy: number; seasons: number; titles: number; mvps: number; all_stars: number; ppg: number; rpg: number; apg: number; points: number }
export interface DevGift { sender: string; recipient: string; coins: number; gems: number; spins: number; lucky: number; items: string[]; cosmetics: string[]; claimed: boolean; created_at: string }
export interface DevDetails {
  community: DevMetricRow[]; simulation: DevMetricRow[]; modes: DevMetricRow[]; social: DevMetricRow[]; careers: DevCareer[];
  careerRecords: ({ label: string; name: string; gm: string; value: number | string | null } | null)[]; giftHistory: DevGift[];
  audit: { gm: string; action: string; reason: string; before_value: unknown; after_value: unknown; created_at: string }[]; inventory: { table_name: string; columns: number }[];
}
