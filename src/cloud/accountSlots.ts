/*
 * Up to three accounts on one device, each in a place ("slot") of its own, so nothing one account did here can reach
 * another one:
 *   - the browser databases (leagues, careers, stories, the copy of the cloud save) have a name per slot;
 *   - localStorage only ever holds the progress of the account in use. The others' waits in IndexedDB ("put away"),
 *     because three big saves wouldn't fit in localStorage together;
 *   - each slot keeps its own stored sign-in, so coming back to an account needs no new one.
 * Slot 0 uses the names the game always had: a device with one account works exactly as before.
 *
 * A page belongs to the slot it was loaded with. Changing accounts puts one away, takes the other out and reloads the
 * page, and any other open tab reloads too. Nothing here reaches the database: it is all on the device.
 */

export const MAX_ACCOUNTS = 3;
export type Slot = 0 | 1 | 2;
export const SLOTS: readonly Slot[] = [0, 1, 2];

/** What the account list shows about a saved account, and what a warning needs before its copy here is deleted. */
export interface SavedAccount {
  user: string;
  name?: string | null; icon?: string | null; color?: string | null; title?: string | null; level?: number; avatar?: string | null;
  /** How they signed in, to say so when it has to be done again. */
  provider?: string | null;
  /** When it was last used here. */
  at?: number;
  /** Its last sync didn't go through before it was put away: this device has progress the account doesn't. */
  unsynced?: boolean;
  /** Leagues and unfinished careers, which are only on this device. */
  leagues?: number; careers?: number;
  /** The account was deleted: only the copy here is left. */
  gone?: boolean;
  /** Signed out here by the player, so a missing sign-in is no surprise. */
  out?: boolean;
}
export interface Registry {
  v: 1; active: Slot;
  /** Goes up with every change of account: a page that loaded under another number is out of date. */
  epoch: number;
  slots: Partial<Record<Slot, SavedAccount>>;
  /** A change of account that has started. Still here when a page loads: it was cut off, and is finished first. */
  moving?: { from: Slot; to: Slot };
  /** Slots whose databases are still to be deleted. */
  trash?: Slot[];
}

/** Outside the "cv-" and "courtvision:" keys, so a backup never carries it. */
export const REGISTRY_KEY = 'courtvision-accounts';
const isSlot = (x: unknown): x is Slot => x === 0 || x === 1 || x === 2;

export function readRegistry(): Registry {
  try {
    const r = JSON.parse(localStorage.getItem(REGISTRY_KEY) ?? 'null') as Partial<Registry> | null;
    if (r?.v === 1 && isSlot(r.active)) {
      const slots: Registry['slots'] = {};
      for (const s of SLOTS) { const a = r.slots?.[s]; if (a && typeof a.user === 'string') slots[s] = a; }
      return { v: 1, active: r.active, epoch: Number(r.epoch) || 0, slots,
        ...(r.moving && isSlot(r.moving.from) && isSlot(r.moving.to) ? { moving: { from: r.moving.from, to: r.moving.to } } : {}),
        ...(Array.isArray(r.trash) && r.trash.some(isSlot) ? { trash: r.trash.filter(isSlot) } : {}) };
    }
  } catch { /* storage blocked, or not ours: one account */ }
  return { v: 1, active: 0, epoch: 0, slots: {} };
}
const store = (r: Registry) => raw.set(REGISTRY_KEY, JSON.stringify(r));
export function updateRegistry(change: (r: Registry) => Registry): Registry {
  const next = change(readRegistry());
  try { store(next); } catch { /* storage blocked */ }
  changed();
  return next;
}
const subs = new Set<() => void>();
let version = 0;
const changed = () => { version++; subs.forEach(f => f()); };
export const onRegistry = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const registryVersion = () => version;

const atLoad = readRegistry();
/** The slot this page works in, for as long as it is open. */
export const pageSlot: Slot = atLoad.active;
const pageEpoch = atLoad.epoch;
/** Whether the account on this device is still the one this page was loaded with. */
export const pageIsCurrent = () => { const r = readRegistry(); return r.epoch === pageEpoch && !r.moving; };

export const dbName = (base: string, slot: Slot = pageSlot) => (slot === 0 ? base : `${base}@${slot}`);
export const authKey = (slot: Slot = pageSlot) => (slot === 0 ? 'courtvision-auth' : `courtvision-auth-${slot}`);
/** Whether a sign-in is stored for this slot (it may still turn out to have expired). */
export const hasSignIn = (slot: Slot) => { try { return !!localStorage.getItem(authKey(slot)); } catch { return false; } };

/** Every database that belongs to an account. A new one has to be named with dbName and listed here. */
export const ACCOUNT_DBS = ['courtvision', 'courtvision-saves', 'courtvision-careers', 'courtvision-story', 'courtvision-universe-vault', 'courtvision-cloud-copy', 'ubs-autosave'] as const;

/** Settings of this device or browser, whoever is playing. Everything else the game stores belongs to the account. */
const DEVICE_KEYS = new Set([
  'courtvision:consent', 'courtvision:audio-v1', 'courtvision:whatsNewSeen', 'cv-age-13-ok', 'cv-analytics-once', 'cv-update-dismissed',
  'cv-text-size', 'cv-colour-safe', 'cv-reduce-motion', 'cv-performance', 'cv-engine-workers', 'cv-look-mode',
  'cv-watch-quality', 'cv-watch-sound', 'cv-watch-volume', 'cv-watch-zoom', 'cv-court-camera', 'cv-court-sprites', 'cv-p820-sound',
  'cv-tour-seen', 'cv-nav-mode', 'cv-history-tour-done', 'cv-phone-hint', 'cv-signin-asked', 'cv-claim-dismissed', 'cv-claim-snooze', 'cv-claim-popup-day', 'cv-save-nudge-snooze',
  'cv-dev-look', 'cv-dev-release-draft', 'cv-dev-reply-template', 'cv-dev-rotation-balance-presets',
]);
/** A key this list doesn't know counts as the account's: forgetting one here can't mix two accounts. */
export const isAccountKey = (key: string) => key === 'courtvision-owner' || ((key.startsWith('cv-') || key.startsWith('courtvision:')) && !DEVICE_KEYS.has(key));

type Keys = Record<string, string>;
function collect(): Keys {
  const out: Keys = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && isAccountKey(k)) out[k] = localStorage.getItem(k) ?? ''; }
  return out;
}
const same = (a: Keys, b: Keys) => { const ka = Object.keys(a); return ka.length === Object.keys(b).length && ka.every(k => a[k] === b[k]); };

// ---------------------------------------------------------------- the page that is leaving

const proto = typeof Storage === 'undefined' ? null : Storage.prototype;
const real = proto && { setItem: proto.setItem, removeItem: proto.removeItem, clear: proto.clear };
/** The game's own storage calls stop working in a page that has been left; these still do. */
const raw = {
  set: (k: string, v: string) => { if (real) real.setItem.call(localStorage, k, v); },
  remove: (k: string) => { if (real) real.removeItem.call(localStorage, k); },
};
/** From now on nothing this page still does (a timer, a game being saved, a late answer) can write into the next account. */
export function freezePage(): void {
  if (!proto || !real) return;
  // A sign-in being renewed right now is still kept: each account has its own key for it.
  const mine = (k: string) => String(k).startsWith('courtvision-auth');
  proto.setItem = function (k: string, v: string) { if (mine(k)) real.setItem.call(this, k, v); };
  proto.removeItem = function (k: string) { if (mine(k)) real.removeItem.call(this, k); };
  proto.clear = () => {};
}
export function unfreezePage(): void { if (proto && real) Object.assign(proto, real); }

let reload = () => {
  // The next account starts on the main menu: an address or a page remembered here can point into the old one's league.
  try { real?.removeItem.call(sessionStorage, 'courtvision:lastRoute'); if (!location.pathname.startsWith('/dev')) history.replaceState(null, '', `${location.pathname}#/menu`); } catch { /* reload all the same */ }
  window.location.reload();
};
/** Tests stand in for the browser here. */
export const setReload = (f: () => void) => { reload = f; };
export const reloadPage = () => reload();

// ---------------------------------------------------------------- what is put away (IndexedDB)

const AWAY_DB = 'courtvision-accounts', AWAY = 'local';
function away<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const fail = (e?: unknown) => reject(e instanceof Error ? e : new Error('This browser is not letting the game store anything.'));
    let req: IDBOpenDBRequest;
    try { req = indexedDB.open(AWAY_DB, 1); } catch (e) { fail(e); return; }
    req.onupgradeneeded = () => { req.result.createObjectStore(AWAY); };
    req.onerror = () => fail(req.error);
    req.onblocked = () => fail();
    req.onsuccess = () => {
      const db = req.result;
      try {
        const tx = db.transaction(AWAY, mode), got = work(tx.objectStore(AWAY));
        tx.oncomplete = () => { db.close(); resolve(got ? got.result : undefined); };
        tx.onerror = tx.onabort = () => { db.close(); fail(tx.error); };
      } catch (e) { db.close(); fail(e); }
    };
  });
}
const putAway = (slot: Slot, keys: Keys) => away('readwrite', s => { s.put({ keys, at: Date.now() }, slot); });
const takeOut = async (slot: Slot) => ((await away<{ keys: Keys } | undefined>('readonly', s => s.get(slot))) as { keys: Keys } | undefined)?.keys ?? null;

/** Whether this browser can keep more than one account (private windows of some browsers can't). */
export async function canKeepAccounts(): Promise<boolean> { try { await takeOut(pageSlot); return true; } catch { return false; } }

function swap(out: Keys) {
  const here: string[] = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && isAccountKey(k)) here.push(k); }
  // Everything goes first: two big saves don't fit next to each other, not even for a moment.
  for (const k of here) raw.remove(k);
  for (const [k, v] of Object.entries(out)) raw.set(k, v);
}

/**
 * Puts the account in use away, takes another slot's out and reloads the page. Everything is stored before the first
 * key changes, and a mark is left while they do, so a phone that dies halfway finishes the change when the game opens
 * again. When something can't be stored, nothing has changed and the reason is thrown.
 */
export async function moveTo(to: Slot, change: (r: Registry) => Registry = r => r, lastSave: () => Promise<unknown> = async () => {}): Promise<void> {
  if (to === pageSlot) return;
  let keys: Keys = {}, target: Keys = {};
  for (let tries = 0; ; tries++) {
    // Something keeps saving: stop it, so what is put away is the last word.
    if (tries === 4) freezePage();
    keys = collect();
    try {
      await putAway(pageSlot, keys);
      const kept = await takeOut(pageSlot);
      if (!kept || !same(kept, keys)) throw new Error('This browser did not keep the progress it was given.');
      target = (await takeOut(to)) ?? {};
    } catch (e) { unfreezePage(); throw e; }
    if (same(keys, collect())) break;
  }
  // No waiting from here to the end: nothing else runs in between.
  const before = readRegistry();
  if (before.epoch !== pageEpoch || before.moving) { freezePage(); reload(); return; } // another tab was first
  try {
    store({ ...before, moving: { from: pageSlot, to } });
    swap(target);
    const { moving: _, ...done } = readRegistry();
    store(change({ ...done, active: to, epoch: before.epoch + 1 }));
  } catch (e) {
    try { swap(keys); store(before); } catch { /* the mark stays: the next page load finishes the change */ }
    unfreezePage();
    throw e;
  }
  freezePage();
  await finishSaving(lastSave);
  reload();
}
/** A league or career still being written goes to the old account's own databases, which keep their names. */
const finishSaving = (save: () => Promise<unknown>) => Promise.race([save().catch(() => {}), new Promise(r => setTimeout(r, 1_500))]);

/** Whether a change of account was cut off (the page died in the middle of it). */
export const moveUnfinished = () => !!readRegistry().moving;
/** Finishes it: both accounts' progress was stored before it began. */
export async function finishMove(): Promise<void> {
  const r = readRegistry();
  if (r.moving) {
    const { moving, ...rest } = r;
    let to = moving.to, keys: Keys | null = null;
    try { keys = (await takeOut(to)) ?? {}; swap(keys); } catch {
      // The other account's can't be read or doesn't fit: back to the one that was here.
      to = moving.from;
      try { const back = await takeOut(to); if (back) swap(back); } catch { /* what is in localStorage stays */ }
    }
    store({ ...rest, active: to, epoch: r.epoch + 1 });
  }
  freezePage();
  reload();
}

/** Forgets a slot this page isn't using: its sign-in, its progress on this device and its databases. */
export async function clearSlot(slot: Slot): Promise<void> {
  if (slot === pageSlot) return;
  raw.remove(authKey(slot));
  updateRegistry(r => { const { [slot]: _, ...slots } = r.slots; return { ...r, slots, trash: [...new Set([...(r.trash ?? []), slot])] }; });
  await emptyTrash();
}
/** Deletes what is left of removed accounts. A database another tab still has open goes once that tab has reloaded. */
export async function emptyTrash(): Promise<void> {
  for (const slot of readRegistry().trash ?? []) {
    if (slot === pageSlot) continue;
    try {
      await away('readwrite', s => { s.delete(slot); });
      await Promise.all(ACCOUNT_DBS.map(base => new Promise<void>((resolve, reject) => {
        const req = indexedDB.deleteDatabase(dbName(base, slot));
        req.onsuccess = () => resolve(); req.onerror = req.onblocked = () => reject(new Error('in use'));
      })));
      updateRegistry(r => { const trash = (r.trash ?? []).filter(s => s !== slot), { trash: _, ...rest } = r; return trash.length ? { ...rest, trash } : rest; });
    } catch { /* tried again the next time the game opens */ }
  }
}

export const slotOf = (user: string, r = readRegistry()) => SLOTS.find(s => r.slots[s]?.user === user) ?? null;
/** A place for one more account: not taken, not being deleted, and not the one in use. */
export const freeSlot = (r = readRegistry()) => SLOTS.find(s => s !== pageSlot && !r.slots[s] && !r.trash?.includes(s)) ?? null;
/** Whose progress this page's slot holds. Before this update only the sync wrote it down. */
export function slotOwner(): string | null {
  const known = readRegistry().slots[pageSlot]?.user;
  if (known) return known;
  try { return localStorage.getItem('cv-cloud-owner'); } catch { return null; }
}
/** Notes who is signed in here, and what the account list shows about them. */
export function noteAccount(user: string, about: Partial<SavedAccount> = {}): void {
  const had = readRegistry().slots[pageSlot], next = { ...(had?.user === user ? had : {}), user, ...about };
  if (had && JSON.stringify(had) === JSON.stringify(next)) return;
  updateRegistry(r => ({ ...r, slots: { ...r.slots, [pageSlot]: next } }));
}

/**
 * Reloads this page when another tab changes accounts: it still has the old account in memory. A page the phone had put
 * to sleep notices when it is looked at again. `beforeLeaving` lets it finish saving to the old account's databases.
 */
export function watchAccount(beforeLeaving: () => Promise<unknown>): void {
  let leaving = false;
  const check = () => {
    if (leaving || pageIsCurrent()) return;
    leaving = true;
    freezePage();
    void finishSaving(beforeLeaving).then(() => reload());
  };
  window.addEventListener('storage', e => { if (e.key === REGISTRY_KEY || e.key === null) { changed(); check(); } });
  window.addEventListener('pageshow', check);
  window.addEventListener('focus', check);
  document.addEventListener('visibilitychange', check);
}
