import { IS_DESKTOP_BUILD } from '../appMode';
import type { NewPlayerEvent } from './newPlayer';

/*
 * Anonymous gameplay events for Umami (web only): which modes get started and finished, which features get used.
 * Only fixed event names and short, whitelisted values are sent: never names, save contents, ids or free text.
 * Signed-in milestone events also increment a server aggregate by day and mode.
 * Nothing is sent in the Windows edition, or when the browser sends a Global Privacy Control or Do Not Track signal.
 */

export type EventName = 'account' | 'pvp' | 'daily_goal' | 'clip' | 'league_code' | 'leaderboard' | 'mode_start' | 'mode_finish' | 'mode_first_result' | 'mode_first_decision' | 'weekly_start' | 'share_card' | 'backup' | 'whats_new' | 'app_install' | 'claim_rank' | NewPlayerEvent;
type Value = string | number | boolean;
type Umami = { track: (event: string, data?: Record<string, Value>) => void };

const queue: [EventName, Record<string, Value>][] = [];
let listening = false;

/** Keeps values short and plain: letters, digits, dashes; numbers rounded. */
export function clean(data: Record<string, Value>): Record<string, Value> {
  const out: Record<string, Value> = {};
  for (const [k, v] of Object.entries(data).slice(0, 8)) {
    if (!/^[a-z_]{1,20}$/.test(k)) continue;
    if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.round(v);
    else if (typeof v === 'string') out[k] = v.replace(/[^\w-]/g, '').slice(0, 24);
  }
  return out;
}

export function trackingAllowed(): boolean {
  if (IS_DESKTOP_BUILD || typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return !nav.globalPrivacyControl && nav.doNotTrack !== '1';
}

function flush() {
  const umami = (window as unknown as { umami?: Umami }).umami;
  if (!umami) return;
  while (queue.length) { const [e, d] = queue.shift()!; try { umami.track(e, d); } catch { /* ignore */ } }
}

export function track(event: EventName, data: Record<string, Value> = {}): void {
  if (!trackingAllowed()) return;
  if ((event === 'mode_start' || event === 'mode_finish' || event === 'mode_first_result' || event === 'mode_first_decision') && typeof data.mode === 'string') {
    const mode = ['real', 'random', 'world'].includes(data.mode) ? 'franchise' : data.mode;
    if (['career', 'franchise', 'draft', 'hunt', 'survival', 'perfect', 'story', 'worldgames', 'rebuild', 'yourCareer', 'category', 'ranked', 'college'].includes(mode)) {
      const step = event === 'mode_first_result' ? 'first_result' : event === 'mode_first_decision' ? 'first_decision' : event === 'mode_start' ? 'start' : 'finish';
      void import('../cloud/account').then(async ({ getAccount, supa }) => {
        if (!getAccount().userId) return;
        const client = await supa();
        await client.rpc('cv_note_mode_milestone', { game_mode: mode, game_step: step });
      }).catch(() => {});
    }
  }
  if (queue.length < 20) queue.push([event, clean(data)]);
  if (!listening) { listening = true; window.addEventListener('courtvision:umami-ready', flush); }
  flush();
}

/** Sends an event only once per key in this browser (e.g. a finished challenge that is reopened later). */
export function trackOnce(key: string, event: EventName, data: Record<string, Value> = {}): void {
  const STORE = 'cv-analytics-once';
  let seen: string[] = [];
  try { seen = JSON.parse(localStorage.getItem(STORE) ?? '[]') as string[]; } catch { /* none */ }
  if (seen.includes(key)) return;
  try { localStorage.setItem(STORE, JSON.stringify([...seen, key].slice(-200))); } catch { /* storage blocked */ }
  track(event, data);
}

export function trackOperation(section: 'save', result: 'failed' | 'retry' | 'recovered'): void;
export function trackOperation(section: 'franchise' | 'career' | 'rebuild', result: 'completed' | 'paused' | 'failed', teams: number, milliseconds: number): void;
export function trackOperation(section: string, result: string, teams = 0, milliseconds = 0): void {
  if (!trackingAllowed()) return;
  void import('../cloud/account').then(async ({ getAccount, supa }) => {
    if (getAccount().status !== 'signedIn') return;
    const client = await supa();
    await client.rpc('cv_note_operation', { section, result, league_size: teams, duration_ms: Math.round(milliseconds) });
  }).catch(() => {});
}
