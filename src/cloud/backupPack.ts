import { packJson, unpackJson } from '../storage/packSnapshot';
import type { ProgressBlob } from './merge';

/*
 * Automatic progress backups: older copies of an account's progress, gzip-compressed into two columns of the
 * player's own row (public.progress). Each is written over in place, so a player never has more than two.
 * The database speaks bytea as "\x1f8b…"; these turn a copy into that and back.
 */
export type BackupSlot = 'day' | 'week';

const toHex = (bytes: Uint8Array) => { let out = '\\x'; for (const b of bytes) out += (b < 16 ? '0' : '') + b.toString(16); return out; };
function fromHex(text: string): Uint8Array {
  if (!/^\\x(?:[0-9a-f]{2})*$/i.test(text)) throw new Error('That backup could not be read.');
  const out = new Uint8Array((text.length - 2) / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(text.slice(2 + i * 2, 4 + i * 2), 16);
  return out;
}
export const packBackup = async (blob: ProgressBlob) => toHex(await packJson(blob));
export async function unpackBackup(text: string): Promise<ProgressBlob> {
  const blob = await unpackJson<ProgressBlob>(fromHex(text));
  if (blob?.version !== 1 || !blob.storage || typeof blob.storage !== 'object' || !Array.isArray(blob.careers)) throw new Error('That backup could not be read.');
  return blob;
}
export const packedBytes = (text: string) => (text.length - 2) / 2;
