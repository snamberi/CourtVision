import { includeLocalRankedResults } from '../hunt/storage';
import { SYNC_KEYS, CHOICE_KEYS, mergeStorage, mergeCareers, type ProgressBlob } from './merge';
import { packColors } from '../profile/trophyRoad';
import { noteRewardXp, rewardMultiplier } from '../profile/rewardMultipliers';
import { supa, accessToken, getAccount, setAccount, refreshProfile, applyProfile, SIGNED_IN_EVENT, type CloudProfile } from './account';
import { pullSave, noteUploaded } from './cloudCopy';
import { hashText, type Marks } from './saveParts';
import { listCareers, restoreCareers } from '../career/storage';
import { noteCareers } from '../profile/profile';
import type { CareerMeta } from '../career/career';
import { careerSummary, keepsFull } from '../career/finished';
import { LEGACY_EVENT } from '../storage/gmLegacy';
import { PROFILE_EVENT, equipped } from '../profile/profile';
import { updateProfile } from './account';
import { publishNinefold } from './ninefold';
import { DAILY_EVENT } from '../profile/dailyGoals';
import { AVATAR_EVENT } from '../profile/avatar';
import { RELICS_EVENT } from '../relics/relics';
import { PETS_EVENT } from '../profile/pets';
import { MY_RATINGS_EVENT } from '../profile/myRatings';
import { ARCADE_EVENT } from '../arcade/storage';
import { LIKENESS_EVENT } from '../visuals/likeness';
import { pageIsCurrent } from './accountSlots';

/*
 * Cloud sync: pull the account's progress (only the parts this device doesn't have yet, cloudCopy.ts), merge it with
 * this device's (merge.ts keeps the best of both), write the result here, and push it to /api/sync, which rebuilds the
 * public boards from it. Runs after signing in, on start, when the menu opens, when the tab is hidden, and a little
 * after progress changes. Only one sync runs at a time, and nothing is pushed when nothing changed.
 */

export const PROGRESS_EVENT = 'courtvision:progress';
let running: Promise<void> | null = null;
let lastPushed = '';
/** When this device last pushed: an unchanged save is pushed again after SEEN_EVERY, so "last seen" stays fresh. */
let lastPushAt = 0;
const SEEN_EVERY = 15 * 60_000;
/**
 * What this device held after its last sync. Some progress changes without announcing itself (a Your Career season, a
 * relic spin): it goes up when the game is put away, or within five minutes. Values that tick by themselves don't count.
 */
let lastLocal: string | null = null;
const TICKING = new Set<string>(['cv-play-time', 'cv-activity', 'cv-week-log', 'cv-theme', 'cv-menu-style', 'cv-phone-order']);
const localMark = (s = readLocal()) => hashText(Object.keys(s).filter(k => !TICKING.has(k)).sort().map(k => `${k}=${s[k]}`).join('\n'));
const unsent = () => lastLocal !== null && lastLocal !== localMark();
/** The site answered 503 (its Supabase settings are missing): stop posting until the page reloads. */
let serverOff = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let forceNextPush = false;
/** Whether the last sync ended with the account holding all of this device's progress. */
let settled = false;

function readLocal(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of SYNC_KEYS) { try { const v = localStorage.getItem(k); if (v != null) out[k] = v; } catch { /* storage blocked */ } }
  return out;
}

function writeLocal(storage: Record<string, string>) {
  let changed = false;
  for (const [k, v] of Object.entries(storage)) {
    try { if (localStorage.getItem(k) !== v) { localStorage.setItem(k, v); changed = true; } } catch { /* storage blocked */ }
  }
  if (changed) for (const e of [LEGACY_EVENT, PROFILE_EVENT, DAILY_EVENT, PROGRESS_EVENT, AVATAR_EVENT, RELICS_EVENT, PETS_EVENT, MY_RATINGS_EVENT, ARCADE_EVENT, LIKENESS_EVENT]) window.dispatchEvent(new Event(e));
}

/** Summaries of retired careers travel with the account (careers still being played stay on their device with their league). */
async function localCareers(): Promise<CareerMeta[]> {
  try { return (await listCareers()).filter(c => c.status === 'retired'); } catch { return []; }
}

/**
 * The account this device's progress belongs to. On a shared computer, when someone else signs in, the progress
 * here is the previous player's: it is replaced by the new account's instead of being merged into it.
 */
const OWNER_KEY = 'cv-cloud-owner';
const readOwner = () => { try { return localStorage.getItem(OWNER_KEY); } catch { return null; } };
const writeOwner = (id: string) => { try { localStorage.setItem(OWNER_KEY, id); } catch { /* storage blocked */ } };

/**
 * What this device and the account last agreed on for each CHOICE_KEY, as short hashes. A value that still matches
 * hasn't been changed here since, so a different one in the cloud is newer. Kept on this device only.
 */
const AGREED_KEY = 'cv-sync-agreed';
function readAgreed(userId: string): Record<string, string> {
  try { const v = JSON.parse(localStorage.getItem(AGREED_KEY) ?? 'null') as { user?: string; keys?: Record<string, string> } | null; return v?.user === userId && v.keys ? v.keys : {}; } catch { return {}; }
}
function writeAgreed(userId: string, storage: Record<string, string>, cleared: ReadonlySet<string>) {
  const before = readAgreed(userId);
  const keys = Object.fromEntries(CHOICE_KEYS.flatMap(k => (storage[k] ? [[k, hashText(storage[k])]] : cleared.has(k) && before[k] ? [[k, before[k]]] : [])));
  try { localStorage.setItem(AGREED_KEY, JSON.stringify({ user: userId, keys })); } catch { /* storage blocked */ }
}
/** Which choices are unchanged here since the last sync, and whether the cloud's have changed since then. */
function seenBy(userId: string, local: Record<string, string>, cloud: Record<string, string>) {
  const agreed = readAgreed(userId);
  const changedThere = (k: string) => !!cloud[k] && agreed[k] !== hashText(cloud[k]);
  return { untouched: new Set<string>(CHOICE_KEYS.filter(k => local[k] && agreed[k] === hashText(local[k]))), changedThere,
    // A Your Career run left behind here ("New career") stays gone here while the cloud still holds that same run.
    cleared: new Set<string>(!local['cv-your-career'] && agreed['cv-your-career'] && cloud['cv-your-career'] && !changedThere('cv-your-career') ? ['cv-your-career'] : []) };
}

/** The last upload's size: unpacked, on the wire, and the careers' share. */
let lastSize: { raw: number; wire: number; careers: number } | null = null;

/** Gzip-compresses the upload where the browser can (CompressionStream); null where it can't. */
export async function gzip(text: string): Promise<Uint8Array<ArrayBuffer> | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try { return new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); } catch { return null; }
}

export function syncNow(force = false): Promise<void> {
  if (running) return force ? running.then(() => syncNow(true)) : running;
  running = (async () => {
    const token = accessToken(), userId = getAccount().userId;
    if (!token || !userId || !pageIsCurrent()) return;
    // Signed out, someone else signed in, or another tab changed accounts: what this device holds isn't this account's.
    const left = () => getAccount().userId !== userId || !pageIsCurrent();
    settled = false;
    setAccount({ sync: { ...getAccount().sync, state: 'syncing' } });
    try {
      const client = await supa();
      const cloud = await pullSave(client, userId);
      if (left()) return;
      const cloudStorage = cloud?.storage ?? {};
      const cloudCareers = (cloud?.careers ?? []) as CareerMeta[];
      const owner = readOwner(), foreign = !!owner && owner !== userId;
      const here = foreign ? {} : readLocal();
      const seen = seenBy(userId, here, cloudStorage);
      const storage = mergeStorage(here, cloudStorage, seen);
      for (const k of seen.cleared) delete storage[k];
      if (foreign) for (const k of SYNC_KEYS) if (!(k in storage)) { try { localStorage.removeItem(k); } catch { /* storage blocked */ } }
      includeLocalRankedResults(userId, storage);
      writeLocal(storage);
      const held = readLocal();
      // Careers: yours, plus careers made on this device before any account claimed it.
      const mine = (await localCareers()).filter(c => c.cloudOwner === userId || (!c.cloudOwner && !foreign));
      if (left()) return;
      const careers = mergeCareers(mine, cloudCareers).map(c => (c.cloudOwner === userId ? c : { ...c, cloudOwner: userId }));
      const fresh = careers.filter(c => !mine.some(m => m.id === c.id && (m.updatedAt >= c.updatedAt || keepsFull(m, c))));
      const tag = mine.filter(m => m.cloudOwner !== userId).map(m => ({ ...m, cloudOwner: userId }));
      if (fresh.length || tag.length) { await restoreCareers({ metas: [...tag.filter(t => !fresh.some(f => f.id === t.id)), ...fresh], worlds: [] }); noteCareers(await listCareers()); window.dispatchEvent(new Event(PROGRESS_EVENT)); }
      if (left()) return;
      const fingerprint = JSON.stringify({ userId, storage, careers: careers.map(c => [c.id, c.updatedAt]) });
      const previousPublication = getAccount().sync.publishedAt;
      let publishedAt = previousPublication, earned: number | undefined;
      // Both sides hold the same choices once the upload has landed, or when there was nothing to send.
      let agreed = CHOICE_KEYS.every(k => storage[k] === cloudStorage[k] || seen.cleared.has(k));
      if ((force || fingerprint !== lastPushed || Date.now() - lastPushAt > SEEN_EVERY) && !serverOff) {
        const changedStorage = Object.fromEntries(Object.entries(storage).filter(([key, value]) => value !== cloudStorage[key]));
        const savedVersions = new Map(cloudCareers.map(c => [c.id, c.updatedAt]));
        // A finished career goes up as a summary; the full one stays on this device.
        const changedCareers = careers.filter(c => c.updatedAt !== savedVersions.get(c.id)).map(careerSummary);
        // The server already merges these changes into the current account progress, including on an empty check-in.
        const payload: ProgressBlob = { version: 1, updatedAt: Date.now(), storage: changedStorage, careers: changedCareers };
        const body = JSON.stringify(payload);
        // Gzip on the way up (game data shrinks about ten times); browsers without it send plain JSON.
        const packed = await gzip(body);
        if (left()) return;
        const res = await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken() ?? token}`, ...(packed ? { 'X-Sync-Encoding': 'gzip' } : {}) }, body: packed ?? body });
        const out = await res.json().catch(() => null) as { error?: string; vault?: string; rewardXp?: number; skipped?: string[]; save?: Omit<Marks, 'p'>; profile?: CloudProfile; owner?: boolean; achievements?: number } | null;
        if (left()) return;
        // Another sync (this device or another) just landed: try again shortly with the merged result.
        if (res.status === 429) { setAccount({ sync: { ...getAccount().sync, state: 'ok' } }); syncSoon(5_000, force); return; }
        if (res.status === 503) serverOff = true;
        if (!res.ok) throw new Error(out?.error ?? `Sync failed (${res.status}).`);
        if (left()) return;
        if (typeof out?.rewardXp === 'number') noteRewardXp(out.rewardXp);
        noteUploaded(userId, cloud, payload, out?.save, out?.vault);
        if (out?.vault) {
          const was = readLocal()['cv-relics'];
          writeLocal(mergeStorage(readLocal(), { 'cv-relics': out.vault }));
          // A relic won while the upload was on its way is still to be sent.
          if (was === held['cv-relics']) held['cv-relics'] = readLocal()['cv-relics'];
        }
        if (out?.skipped?.includes('ranked_hunt')) throw new Error('Ranked is still waiting for a server receipt.');
        agreed = true;
        lastPushed = fingerprint;
        lastPushAt = Date.now();
        publishedAt = lastPushAt;
        lastSize = { raw: body.length, wire: packed?.byteLength ?? body.length, careers: JSON.stringify(changedCareers).length };
        earned = out?.achievements;
        // The server sends back the profile row it just wrote; one that doesn't yet is asked for it.
        if (out?.profile && out.profile.id === userId) applyProfile(out.profile, !!out.owner);
        else await refreshProfile(client);
      }
      if (left()) return;
      // The title and frame shown on the boards follow what is equipped here.
      const e = equipped(), prof = getAccount().profile;
      const packed = packColors(e.color, e.titleColor);
      if (prof && (prof.title !== e.title || prof.frame !== e.frame || (prof.icon ?? 'ball') !== e.icon || (prof.color ?? 'cream') !== packed)) await updateProfile({ title: e.title, frame: e.frame, icon: e.icon, color: packed });
      if (left()) return;
      writeOwner(userId);
      if (agreed) { writeAgreed(userId, storage, seen.cleared); lastLocal = localMark(held); settled = true; }
      setAccount({ sync: { state: 'ok', at: Date.now(), publishedAt, message: null, size: lastSize ?? undefined } });
      // The public Ninefold profile card (never blocks or fails the sync).
      if (publishedAt !== previousPublication) void publishNinefold(client, userId, getAccount().profile, earned);
    } catch (e) {
      if (left()) return;
      setAccount({ sync: { ...getAccount().sync, state: 'error', message: e instanceof Error ? e.message : String(e), size: lastSize ?? undefined } });
    }
  })().finally(() => { running = null; });
  return running;
}

/**
 * The last sync before this account is signed out or put away. True when the account now holds everything this device
 * has; false when it couldn't be reached (or took longer than `limit`), so something here is still to be sent.
 */
export async function syncToLeave(limit = 12_000): Promise<boolean> {
  if (getAccount().status !== 'signedIn') return false;
  const until = Date.now() + limit, wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
  const waiting = !!timer || !!running;
  if (timer) { clearTimeout(timer); timer = null; }
  // Nothing has changed since the last sync: no need to ask the server again.
  if (!waiting && settled && !unsent()) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  for (let tries = 0; tries < 3 && Date.now() < until; tries++) {
    // One already on its way may have started before the latest change: another follows it.
    await Promise.race([syncNow(), wait(until - Date.now())]);
    if (settled && !unsent()) return true;
    if (getAccount().status !== 'signedIn' || getAccount().sync.state === 'error') return false;
    // The server takes one sync every few seconds from an account.
    await wait(Math.min(5_000, Math.max(0, until - Date.now())));
  }
  return settled && !unsent();
}

/** Syncs a little after progress changes (many changes in a row make one sync). */
export function syncSoon(delayMs = rewardMultiplier('xp') > 1 ? 3_500 : 15_000, force = false): void {
  if (getAccount().status !== 'signedIn') return;
  forceNextPush ||= force;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    const pendingForce = forceNextPush;
    forceNextPush = false;
    void syncNow(pendingForce);
  }, delayMs);
}

/** Returning to a screen doesn't need a separate cloud read when one just finished. */
export function syncIfStale(): void {
  if (getAccount().status === 'signedIn' && !running && !timer && Date.now() - (getAccount().sync.at ?? 0) > 90_000) syncSoon(1_500);
}

let started = false;
/** Wires the triggers once: signing in, progress events, and the tab being hidden. */
export function startSync(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  window.addEventListener(SIGNED_IN_EVENT, () => { lastPushed = ''; void syncNow(); });
  for (const e of [LEGACY_EVENT, DAILY_EVENT, PROFILE_EVENT, PROGRESS_EVENT, AVATAR_EVENT]) window.addEventListener(e, () => syncSoon());
  // The title and frame you equip show on your public profile too.
  window.addEventListener(PROFILE_EVENT, () => {
    const p = getAccount().profile;
    if (getAccount().status !== 'signedIn' || !p) return;
    const e = equipped();
    const packed = packColors(e.color, e.titleColor);
    if (e.title !== p.title || e.frame !== p.frame || (p.icon ?? 'ball') !== e.icon || (p.color ?? 'cream') !== packed) void updateProfile({ title: e.title, frame: e.frame, icon: e.icon, color: packed });
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || getAccount().status !== 'signedIn' || (!timer && Date.now() - lastPushAt <= SEEN_EVERY && !unsent())) return;
    if (timer) clearTimeout(timer);
    timer = null;
    const force = forceNextPush;
    forceNextPush = false;
    void syncNow(force);
  });
  // While the game is open, a quiet check-in now and then keeps "last seen" on your public profile current.
  window.setInterval(() => { if (!document.hidden && getAccount().status === 'signedIn' && (Date.now() - lastPushAt > SEEN_EVERY || (!timer && unsent()))) void syncNow(); }, 5 * 60_000);
}
