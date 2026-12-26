import { dbName } from './accountSlots';
import type { SupabaseClient } from '@supabase/supabase-js';
import { mergeCareers, mergeStorage, type ProgressBlob } from './merge';
import { currentMarks, joinSave, missingParts, splitSave, unpackPart, type Marks, type Parts, type SaveRow } from './saveParts';

/*
 * This device's copy of what the account's cloud save holds, so a sync downloads only what changed. The save's
 * updated_at (and its fingerprints, saveParts.ts) is asked for first: the same as last time means the copy here is the
 * cloud's save, and it is used in the merge exactly as a fresh download would be. The copy lives in memory and in its
 * own small IndexedDB database; losing it only means one full download.
 */
type Head = { user: string; at: number; /** Read from a database that has the part columns. */ w: boolean } & Omit<Marks, 'at' | 'p'>;
interface Copy { head: Head; parts: Parts }
let copy: Copy | null = null, opened = false;
/** This database has said it has no part columns: ask again after ten minutes, or on the next page load. */
let withoutUntil = 0;
const hasParts = () => Date.now() >= withoutUntil;
const noParts = () => { withoutUntil = Date.now() + 10 * 60_000; };

const DB = dbName('courtvision-cloud-copy'), STORE = 'parts';
let dbPromise: Promise<IDBDatabase | null> | null = null;
const openDb = () => dbPromise ??= new Promise(resolve => {
  try {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    // Another tab is deleting this account's things from the device: let go of them.
    req.onsuccess = () => { req.result.onversionchange = () => { req.result.close(); dbPromise = Promise.resolve(null); }; resolve(req.result); };
    req.onerror = req.onblocked = () => resolve(null);
  } catch { resolve(null); }
});
type Stored<T> = { mark?: string; value: T };
async function readStored(): Promise<Copy | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const store = db.transaction(STORE, 'readonly').objectStore(STORE), got: Record<string, unknown> = {};
      for (const k of ['head', 'data', 'careers', 'cards']) { const r = store.get(k); r.onsuccess = () => { got[k] = r.result; }; }
      store.transaction.oncomplete = () => {
        const { head, data, careers, cards } = got as { head?: Head; data?: Stored<ProgressBlob>; careers?: Stored<unknown[]>; cards?: Stored<Record<string, string>> };
        // Two open tabs write here too: parts that don't belong to this head are no copy.
        const whole = !!head && data?.mark === head.s && careers?.mark === head.c && cards?.mark === head.k;
        resolve(whole ? { head, parts: { data: data!.value, ...(careers ? { careers: careers.value } : {}), ...(cards ? { cards: cards.value } : {}) } } : null);
      };
      store.transaction.onerror = store.transaction.onabort = () => resolve(null);
    } catch { resolve(null); }
  });
}
async function writeStored(next: Copy | null, before: Copy | null): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>(resolve => {
    try {
      const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
      store.transaction.oncomplete = store.transaction.onerror = store.transaction.onabort = () => resolve();
      if (!next) { store.clear(); return; }
      const same = (k: 's' | 'c' | 'k') => before?.head.user === next.head.user && before.head[k] === next.head[k];
      const put = (name: string, k: 's' | 'c' | 'k', value: unknown) => { if (same(k)) return; if (value) store.put({ mark: next.head[k], value }, name); else store.delete(name); };
      put('data', 's', next.parts.data); put('careers', 'c', next.parts.careers); put('cards', 'k', next.parts.cards);
      store.put(next.head, 'head');
    } catch { resolve(); }
  });
}
let writing: Promise<void> = Promise.resolve();
function keep(next: Copy | null) {
  const before = copy;
  copy = next;
  writing = writing.then(() => writeStored(next, before)).catch(() => {});
}
/** Settles once what was kept so far is stored (tests; nothing waits for it in the game). */
export const copyStored = () => writing;
/** Forgets the copy: the next sync downloads the whole save. */
export const forgetCloudCopy = () => { opened = true; keep(null); };

const fail = (error: { message: string }) => new Error(error.message);

/** The account's cloud save, downloading only the parts that differ from this device's copy. Null when there is none. */
export async function pullSave(client: SupabaseClient, user: string): Promise<ProgressBlob | null> {
  if (!opened) { opened = true; copy = await readStored(); }
  const read = async (columns: string) => {
    const { data, error } = await client.from('progress').select(columns).eq('user_id', user).maybeSingle();
    return { row: data as unknown as SaveRow | null, error };
  };
  const whole = async (): Promise<ProgressBlob | null> => {
    const everything = 'updated_at,marks,data,careers,cards';
    let { row, error } = await read(hasParts() ? everything : 'updated_at,data');
    if (error && hasParts() && missingParts(error)) { noParts(); ({ row, error } = await read('updated_at,data')); }
    // The columns came while this page was open, and this save already uses them.
    else if (!hasParts() && (row?.data as ProgressBlob | undefined)?.parts) { withoutUntil = 0; ({ row, error } = await read(everything)); }
    if (error) throw fail(error);
    if (!row?.data) { if (copy) keep(null); return null; }
    const parts: Parts = { data: row.data as ProgressBlob };
    if (row.careers) parts.careers = await unpackPart<unknown[]>(row.careers);
    if (row.cards) parts.cards = await unpackPart<Record<string, string>>(row.cards);
    const marks = currentMarks(row);
    // Written by a version without parts, or before them: put it together once and keep that.
    const kept = marks ? { parts, marks } : splitSave(joinSave(parts));
    if (row.updated_at) keep({ head: { user, at: Date.parse(row.updated_at), w: hasParts(), ...pick(kept.marks) }, parts: kept.parts });
    return joinSave(kept.parts);
  };
  for (let tries = 0; tries < 3; tries++) {
    const have = copy?.head.user === user ? copy : null;
    if (!have) return whole();
    let { row, error } = await read(hasParts() ? 'updated_at,marks' : 'updated_at');
    if (error && hasParts() && missingParts(error)) { noParts(); ({ row, error } = await read('updated_at')); }
    if (error) throw fail(error);
    // A copy from before the database had parts could be missing some.
    if (!row?.updated_at || (hasParts() && !have.head.w)) return whole();
    if (Date.parse(row.updated_at) === have.head.at) return joinSave(have.parts);
    const marks = currentMarks(row);
    if (!marks) return whole();
    const need = ([['data', 's'], ['careers', 'c'], ['cards', 'k']] as const).filter(([, m]) => marks[m] && marks[m] !== have.head[m]).map(([column]) => column);
    let got: SaveRow = {};
    if (need.length) {
      const next = await read(['updated_at', ...need].join(','));
      if (next.error) throw fail(next.error);
      // Another sync landed between the two reads: look again.
      if (!next.row?.updated_at || Date.parse(next.row.updated_at) !== marks.at) continue;
      got = next.row;
    }
    const parts: Parts = { data: (got.data as ProgressBlob | undefined) ?? have.parts.data };
    if (marks.c) parts.careers = got.careers ? await unpackPart<unknown[]>(got.careers) : have.parts.careers;
    if (marks.k) parts.cards = got.cards ? await unpackPart<Record<string, string>>(got.cards) : have.parts.cards;
    keep({ head: { user, at: marks.at, w: true, ...pick(marks) }, parts });
    return joinSave(parts);
  }
  return whole();
}
const pick = ({ s, c, k }: Omit<Marks, 'at' | 'p'>) => ({ s, ...(c ? { c } : {}), ...(k ? { k } : {}) });

/**
 * After an upload: works out what the cloud holds now, the way the server just did, and checks it against the server's
 * fingerprints. A part that agrees needn't be downloaded; one that doesn't (another device's sync came in between, or
 * the server runs another version) keeps its old fingerprint here, so the next sync fetches it.
 */
export function noteUploaded(user: string, before: ProgressBlob | null, sent: ProgressBlob, saved: Omit<Marks, 'p'> | undefined, vault: string | undefined): void {
  if (!saved || typeof saved.at !== 'number' || typeof saved.s !== 'string') return;
  type C = { id: string; updatedAt: number; status: string };
  const storage = before ? mergeStorage(sent.storage, before.storage) : { ...sent.storage };
  if (vault) storage['cv-relics'] = vault;
  const guess = splitSave({ version: 1, updatedAt: sent.updatedAt, storage, careers: before ? mergeCareers(sent.careers as C[], before.careers as C[]) : sent.careers });
  if (guess.marks.s !== saved.s || guess.marks.c !== saved.c || guess.marks.k !== saved.k) {
    const have = copy?.head.user === user ? copy : null;
    if (!have) return;
    // Keep what is certain, under the time of the copy it came from, so the next sync compares part by part.
    const parts: Parts = { data: guess.marks.s === saved.s ? guess.parts.data : have.parts.data };
    const head: Head = { user, at: 0, w: have.head.w, s: guess.marks.s === saved.s ? saved.s : have.head.s };
    if (guess.marks.c && guess.marks.c === saved.c) { head.c = saved.c; parts.careers = guess.parts.careers; } else if (have.head.c) { head.c = have.head.c; parts.careers = have.parts.careers; }
    if (guess.marks.k && guess.marks.k === saved.k) { head.k = saved.k; parts.cards = guess.parts.cards; } else if (have.head.k) { head.k = have.head.k; parts.cards = have.parts.cards; }
    keep({ head, parts });
    return;
  }
  keep({ head: { user, at: saved.at, w: hasParts(), ...pick(saved) }, parts: guess.parts });
}
