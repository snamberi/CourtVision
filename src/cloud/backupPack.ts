import { packJson, unpackJson } from '../storage/packSnapshot';

/*
 * Automatic progress backups: two older copies of an account's progress in one compressed column of the player's own
 * row (public.progress.backup). The copies are laid side by side, value by value, so what didn't change between them
 * is stored once and what did compresses against its neighbour: the second copy costs next to nothing.
 * Finished careers aren't in them: a sync only ever adds those. The database speaks bytea as "\x1f8b…".
 */
export type BackupSlot = 'day' | 'week';
export type Copy = Record<string, string>;
/** A value both copies share is a string; one that differs is [week, day], with null where a copy lacks it. */
type Packed = { v: 1; week: boolean; keys: Record<string, string | [string | null, string | null]> };

const toHex = (bytes: Uint8Array) => { let out = '\\x'; for (const b of bytes) out += (b < 16 ? '0' : '') + b.toString(16); return out; };
function fromHex(text: string): Uint8Array {
  if (!/^\\x(?:[0-9a-f]{2})*$/i.test(text)) throw new Error('That backup could not be read.');
  const out = new Uint8Array((text.length - 2) / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(text.slice(2 + i * 2, 4 + i * 2), 16);
  return out;
}
export const packedBytes = (text: string) => (text.length - 2) / 2;

export async function packBackups(day: Copy, week: Copy | null): Promise<string> {
  const keys: Packed['keys'] = {};
  for (const k of new Set([...Object.keys(day), ...Object.keys(week ?? {})])) {
    const a = week?.[k] ?? null, b = day[k] ?? null;
    keys[k] = b !== null && (!week || a === b) ? b : [a, b];
  }
  return toHex(await packJson({ v: 1, week: !!week, keys } satisfies Packed));
}
export async function unpackBackups(text: string): Promise<{ day: Copy; week: Copy | null }> {
  const packed = await unpackJson<Packed>(fromHex(text));
  if (packed?.v !== 1 || !packed.keys || typeof packed.keys !== 'object') throw new Error('That backup could not be read.');
  const day: Copy = {}, week: Copy = {};
  for (const [k, v] of Object.entries(packed.keys)) {
    const [a, b] = Array.isArray(v) ? v : [v, v];
    if (typeof a === 'string') week[k] = a;
    if (typeof b === 'string') day[k] = b;
  }
  return { day, week: packed.week ? week : null };
}
