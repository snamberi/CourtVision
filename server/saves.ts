import { rest, type SupaEnv, type Fetch } from './supabase';
import { careerSummary } from '../src/career/finished';
import { sanitizeBlob } from './derive';
import type { ProgressBlob } from '../src/cloud/merge';
import { currentMarks, joinSave, missingParts, packPart, splitSave, unpackPart, type Marks, type Parts, type SaveRow } from '../src/cloud/saveParts';

/*
 * Reading and writing a player's save (public.progress) while moving as little of it as possible. The row's time and
 * fingerprints are read first; parts this server already holds come from Cloudflare's edge cache, which costs the
 * database nothing. A cached part is filed under its fingerprint, so it can't be out of date: a changed part has
 * another name. Only parts that changed are written, and only if nobody else wrote the row in between.
 */

/** Somewhere to keep text for a while. Losing anything in it is always safe. */
export interface EdgeCache { get(key: string): Promise<string | null>; put(key: string, text: string, seconds: number): Promise<void>; drop(keys: string[]): Promise<void> }
export const PART_SECONDS = 86_400;

/** Cloudflare's cache for the site this request came to; null elsewhere (Vercel, tests), where every read asks the database. */
export function edgeCache(req: Request): EdgeCache | null {
  const store = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  if (!store) return null;
  // Never served to a browser: every /api/ request runs the Worker, which has no such address.
  const at = (key: string) => new URL(`/api/_kept/${key}`, req.url).href;
  return {
    async get(key) { try { const hit = await store.match(at(key)); return hit ? await hit.text() : null; } catch { return null; } },
    async put(key, text, seconds) { try { await store.put(at(key), new Response(text, { headers: { 'Content-Type': 'text/plain', 'Cache-Control': `max-age=${seconds}` } })); } catch { /* not kept */ } },
    async drop(keys) { await Promise.all(keys.map(k => store.delete(at(k)).catch(() => false))); },
  };
}

/** `full`: finished careers are still stored in full there (before Update 51.1), so it is written once more as summaries. */
export interface StoredSave { at: string; blob: ProgressBlob | null; marks: Marks | null; full?: boolean }
/** A database without the part columns: saves stay whole in `data`, and this server looks again after ten minutes. */
let missingUntil = 0;
export const forgetColumns = () => { missingUntil = 0; };
const partsReady = (now: Date) => now.getTime() >= missingUntil;

const PARTS = [['data', 's'], ['careers', 'c'], ['cards', 'k']] as const;
const partKey = (id: string, column: string, mark: string) => `${id}/${column}/${mark}`;
const wholeKey = (id: string, at: string) => `${id}/whole/${Date.parse(at)}`;
const parse = <T>(text: string | null): T | null => { if (!text) return null; try { return JSON.parse(text) as T; } catch { return null; } };

/** When the save was last written, before reading any of it. Null for a player without one. */
export async function peekSave(env: SupaEnv, id: string, now: Date, f: Fetch): Promise<SaveRow | null> {
  const get = async (columns: string) => ((await rest(env, 'GET', `progress?user_id=eq.${id}&select=${columns}`, undefined, undefined, f)) as SaveRow[] | null)?.[0] ?? null;
  if (partsReady(now)) {
    try { return await get('updated_at,marks'); }
    catch (e) { if (!missingParts(e)) throw e; missingUntil = now.getTime() + 10 * 60_000; }
  }
  return get('updated_at');
}

/** The save behind a peeked row. */
export async function readSave(env: SupaEnv, id: string, peeked: SaveRow, now: Date, f: Fetch, cache: EdgeCache | null): Promise<StoredSave> {
  const get = async (columns: string) => ((await rest(env, 'GET', `progress?user_id=eq.${id}&select=${columns}`, undefined, undefined, f)) as SaveRow[] | null)?.[0];
  let row: SaveRow = peeked;
  for (let tries = 0; tries < 3; tries++) {
    const at = row.updated_at!, marks = currentMarks(row);
    if (!marks) {
      const kept = parse<ProgressBlob>(await cache?.get(wholeKey(id, at)) ?? null);
      if (kept) return { at, blob: kept, marks: null };
      break;
    }
    const wanted = PARTS.filter(([, m]) => marks[m]);
    const texts = new Map(await Promise.all(wanted.map(async ([column, m]) => [column, parse<unknown>(await cache?.get(partKey(id, column, marks[m]!)) ?? null)] as const)));
    const need = wanted.filter(([column]) => !texts.get(column)).map(([column]) => column);
    if (need.length) {
      const next = await get(['updated_at', 'marks', ...need].join(','));
      if (!next?.updated_at) break;
      // Written again between the two reads: start over from what it says now.
      if (next.updated_at !== at) { row = next; continue; }
      if (next.data) texts.set('data', next.data);
      if (next.careers) texts.set('careers', await unpackPart(next.careers));
      if (next.cards) texts.set('cards', await unpackPart(next.cards));
      if (cache) await Promise.all(need.map(column => { const v = texts.get(column), m = PARTS.find(([c]) => c === column)![1]; return v ? cache.put(partKey(id, column, marks[m]!), JSON.stringify(v), PART_SECONDS) : null; }));
    }
    const data = texts.get('data') as ProgressBlob | undefined;
    if (!data || (marks.c && !texts.get('careers')) || (marks.k && !texts.get('cards'))) break;
    return { at, marks, blob: sanitizeBlob(joinSave({ data, careers: texts.get('careers') as unknown[] | undefined, cards: texts.get('cards') as Record<string, string> | undefined })) };
  }
  // Written before there were parts, by a server without them, or not readable part by part: the whole row.
  const row2 = await get(partsReady(now) ? 'updated_at,data,careers,cards' : 'updated_at,data');
  if (!row2) return { at: row.updated_at!, blob: null, marks: null };
  // The columns came within the last ten minutes, and this save already uses them.
  if (!partsReady(now) && (row2.data as ProgressBlob | undefined)?.parts) { forgetColumns(); return readSave(env, id, await peekSave(env, id, now, f) ?? row2, now, f, cache); }
  const data = sanitizeBlob(row2.data) ?? { version: 1 as const, updatedAt: 0, storage: {}, careers: [] };
  const parts: Parts = { data };
  if (row2.careers) parts.careers = await unpackPart<unknown[]>(row2.careers);
  if (row2.cards) parts.cards = await unpackPart<Record<string, string>>(row2.cards);
  const full = !!(row2.data as ProgressBlob | undefined)?.careers?.some(c => careerSummary(c) !== c);
  return { at: row2.updated_at!, blob: row2.data ? sanitizeBlob(joinSave(parts)) : null, marks: null, full };
}

export type Written = { marks: Marks; at: string; changed: boolean } | 'conflict';

/**
 * Writes what changed (`text` is the whole save as JSON). The update only lands on the row that was read (its updated_at is part of the address), so two
 * devices syncing at the same moment can't drop each other's part; the later one is asked to try again.
 */
export async function writeSave(env: SupaEnv, id: string, blob: ProgressBlob, text: string, before: StoredSave | null, now: Date, f: Fetch, cache: EdgeCache | null): Promise<Written> {
  const { parts, marks: fresh } = splitSave(blob), at = now.toISOString();
  const marks: Marks = { at: now.getTime(), ...fresh, ...(before?.marks?.p ? { p: before.marks.p } : {}) };
  const old = before?.marks ?? null, ready = partsReady(now);
  if (before?.blob && !before.full) {
    const was = old ?? splitSave(before.blob).marks;
    // Nothing new: the row, and the time every device compares with, stay as they are. (A row not in parts yet is written once.)
    if (was.s === fresh.s && was.c === fresh.c && was.k === fresh.k && (old || !ready)) return { marks: { ...marks, at: Date.parse(before.at) }, at: before.at, changed: false };
  }
  const row: Record<string, unknown> = { size: text.length, updated_at: at };
  if (!ready) row.data = blob;
  else {
    row.marks = marks;
    if (old?.s !== fresh.s) row.data = parts.data;
    if (!old || old.c !== fresh.c) row.careers = parts.careers ? await packPart(parts.careers) : null;
    if (!old || old.k !== fresh.k) row.cards = parts.cards ? await packPart(parts.cards) : null;
  }
  if (before) {
    const hit = await rest(env, 'PATCH', `progress?user_id=eq.${id}&updated_at=eq.${encodeURIComponent(before.at)}&select=updated_at`, row, 'return=representation', f);
    if (Array.isArray(hit) && !hit.length) return 'conflict';
  } else {
    try { await rest(env, 'POST', 'progress', [{ user_id: id, ...row }], 'return=minimal', f); }
    catch (e) { if (/: 409\b|23505/.test(String(e))) return 'conflict'; throw e; }
  }
  if (cache) {
    await (ready
      ? Promise.all(PARTS.map(([column, m]) => (fresh[m] && old?.[m] !== fresh[m] ? cache.put(partKey(id, column, fresh[m]!), JSON.stringify(parts[column]), PART_SECONDS) : null)))
      : cache.put(wholeKey(id, at), text, PART_SECONDS));
  }
  return { marks, at, changed: true };
}

/** Notes which public rows are up to date with this save, next to its fingerprints. Losing it only means writing them again. */
export async function notePublished(env: SupaEnv, id: string, written: Exclude<Written, 'conflict'>, published: Record<string, string>, now: Date, f: Fetch): Promise<void> {
  if (!partsReady(now)) return;
  await rest(env, 'PATCH', `progress?user_id=eq.${id}&updated_at=eq.${encodeURIComponent(written.at)}`, { marks: { ...written.marks, p: published } }, 'return=minimal', f).catch(() => null);
}

/** The cached parts of a save, dropped with the account (whatever another data centre holds expires within a day). */
export async function dropCached(id: string, row: SaveRow | null, cache: EdgeCache | null): Promise<void> {
  if (!cache || !row?.updated_at) return;
  const m = row.marks;
  await cache.drop([wholeKey(id, row.updated_at), ...PARTS.flatMap(([column, k]) => (m?.[k] ? [partKey(id, column, m[k]!)] : []))]);
}

/**
 * Moves saves that haven't synced since the parts were added into them, a few at a time (worker/index.ts, hourly).
 * The content and its time stay the same, the packed copy is read back and compared before it is written, and a save
 * that syncs in the meantime is left to that sync. Returns how many were moved.
 */
export async function packIdleSaves(env: SupaEnv, f: Fetch = fetch, limit = 3): Promise<number> {
  const rows = await rest(env, 'GET', `progress?marks=is.null&size=gte.6000&select=user_id,updated_at&order=size.desc&limit=${limit}`, undefined, undefined, f) as { user_id: string }[] | null;
  let moved = 0;
  for (const { user_id: id } of rows ?? []) {
    const row = ((await rest(env, 'GET', `progress?user_id=eq.${id}&marks=is.null&select=updated_at,data,careers,cards`, undefined, undefined, f)) as SaveRow[] | null)?.[0];
    const blob = row?.data as ProgressBlob | undefined;
    if (!row?.updated_at || !blob?.storage || !Array.isArray(blob.careers) || row.careers || row.cards) continue;
    const { parts, marks } = splitSave(blob);
    const careers = parts.careers ? await packPart(parts.careers) : null, cards = parts.cards ? await packPart(parts.cards) : null;
    if (careers && JSON.stringify(await unpackPart(careers)) !== JSON.stringify(parts.careers)) continue;
    if (cards && JSON.stringify(await unpackPart(cards)) !== JSON.stringify(parts.cards)) continue;
    const hit = await rest(env, 'PATCH', `progress?user_id=eq.${id}&updated_at=eq.${encodeURIComponent(row.updated_at)}&marks=is.null&select=user_id`,
      { data: parts.data, careers, cards, marks: { at: Date.parse(row.updated_at), ...marks } }, 'return=representation', f);
    if (!Array.isArray(hit) || hit.length) moved++;
  }
  return moved;
}
