import { careerSummary } from '../career/finished';
import { mergeCareers, mergeStorage, type ProgressBlob } from './merge';
import { packJson, unpackJson } from '../storage/packSnapshot';

/*
 * How a cloud save is laid out (public.progress), shared by the game and the server. Nearly all of a big save is two
 * things that rarely change: finished careers, and the card album with its team sets. Those are kept gzip-compressed in
 * columns of their own (`careers`, `cards`), so an ordinary sync neither rewrites nor downloads them; everything else
 * stays readable in `data`, where older copies of the game and the database's own functions look for it.
 *
 * `marks` holds a short fingerprint of each part. A device or server that already has a part with the same fingerprint
 * doesn't ask for it again. `at` ties the marks to the row's updated_at: when they differ, a version of the server that
 * doesn't know about parts has written `data` since, and `data` is merged over the parts instead of trusted alone.
 */
export interface Marks { at: number; s: string; c?: string; k?: string; /** The public rows last written, by table (server/sync.ts). */ p?: Record<string, string> }
export interface SaveRow { updated_at?: string; marks?: Marks | null; data?: unknown; careers?: string | null; cards?: string | null }
export interface Parts { data: ProgressBlob; careers?: unknown[]; cards?: Record<string, string> }

export const CARD_KEYS = ['cv-card-album', 'cv-card-sets'] as const;
/** Smaller than this, a part stays in `data`: compressing it on its own would save next to nothing. */
export const PACK_FROM = 4_000;

/** A 53-bit string hash (cyrb53): enough to tell a changed value from an unchanged one. */
export function hashText(text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

type Row = { id?: unknown; updatedAt?: unknown; status?: unknown };
/** Fingerprints don't depend on order: the database keeps object keys in an order of its own. */
const markStorage = (s: Record<string, string>) => Object.keys(s).sort().map(k => `${k}=${s[k].length}:${s[k]}`).join('\n');
/** A career's id, time and status identify its content, as they do everywhere careers are merged. */
const markCareers = (list: readonly unknown[]) => list.map(c => { const r = c as Row; return `${String(r.id)}:${String(r.updatedAt)}:${String(r.status)}`; }).sort().join('\n');

/** Splits a save into the parts that are stored, with their fingerprints. Finished careers are stored as summaries. */
export function splitSave(save: ProgressBlob): { parts: Parts; marks: Omit<Marks, 'at' | 'p'> } {
  const blob = { ...save, careers: save.careers.map(careerSummary) };
  const storage = { ...blob.storage }, cards: Record<string, string> = {};
  let size = 0;
  for (const k of CARD_KEYS) if (storage[k]) { cards[k] = storage[k]; size += storage[k].length; }
  const packCards = size >= PACK_FROM;
  if (packCards) for (const k of CARD_KEYS) delete storage[k];
  const packCareers = blob.careers.length > 0 && (blob.careers.length > 20 || JSON.stringify(blob.careers).length >= PACK_FROM);
  const data: ProgressBlob = { version: 1, updatedAt: blob.updatedAt, storage, careers: packCareers ? [] : blob.careers, ...(packCareers || packCards ? { parts: true as const } : {}) };
  return {
    parts: { data, ...(packCareers ? { careers: blob.careers } : {}), ...(packCards ? { cards } : {}) },
    marks: { s: hashText(`${markStorage(storage)}\n#${markCareers(data.careers)}`), ...(packCareers ? { c: hashText(markCareers(blob.careers)) } : {}), ...(packCards ? { k: hashText(markStorage(cards)) } : {}) },
  };
}

/** Puts a save back together. `data` stands over the parts where both hold something. */
export function joinSave(parts: Parts): ProgressBlob {
  const { data, careers, cards } = parts;
  if (!careers?.length && !cards && !data.parts) return data;
  type C = { id: string; updatedAt: number; status: string };
  return {
    version: 1, updatedAt: data.updatedAt,
    storage: !cards ? data.storage : CARD_KEYS.some(k => data.storage[k]) ? mergeStorage(data.storage, cards) : { ...data.storage, ...cards },
    careers: !careers?.length ? data.careers : data.careers.length ? mergeCareers(data.careers as C[], careers as C[]) : careers,
  };
}

/** The marks, when they describe the row as it stands. */
export const currentMarks = (row: SaveRow): Marks | null => {
  const m = row.marks;
  return m && typeof m === 'object' && typeof m.s === 'string' && !!row.updated_at && m.at === Date.parse(row.updated_at) ? m : null;
};

const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));
/** The database speaks bytea as "\x1f8b…". */
export async function packPart(value: unknown): Promise<string> {
  const bytes = await packJson(value), out: string[] = ['\\x'];
  for (const b of bytes) out.push(HEX[b]);
  return out.join('');
}
export async function unpackPart<T>(text: string): Promise<T> {
  if (!/^\\x(?:[0-9a-f]{2})+$/i.test(text)) throw new Error('Part of the cloud save could not be read.');
  const bytes = new Uint8Array((text.length - 2) / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(text.slice(2 + i * 2, 4 + i * 2), 16);
  return unpackJson<T>(bytes);
}

/** A database without the part columns yet (supabase/migrations/20261225120000_lean_saves.sql). */
export const missingParts = (error: unknown) => {
  const e = error as { code?: string; message?: string } | null;
  return e?.code === '42703' || e?.code === 'PGRST204' || /42703|PGRST204|column .*does not exist/i.test(e?.message ?? String(error));
};
