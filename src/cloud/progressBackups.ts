import { getAccount, supa } from './account';
import { unpackBackup, type BackupSlot } from './backupPack';
import type { ProgressBlob } from './merge';

/** The older copies the server keeps of your progress (server/backups.ts). Null when the database has no backups yet. */
export interface ProgressBackups { day: string | null; week: string | null }
export async function listProgressBackups(): Promise<ProgressBackups | null> {
  const userId = getAccount().userId;
  if (!userId) return null;
  const { data, error } = await (await supa()).from('progress').select('day_at, week_at').eq('user_id', userId).maybeSingle();
  if (error || getAccount().userId !== userId) return null;
  const row = data as { day_at?: string | null; week_at?: string | null } | null;
  return { day: row?.day_at ?? null, week: row?.week_at ?? null };
}
export async function loadProgressBackup(slot: BackupSlot): Promise<ProgressBlob> {
  const userId = getAccount().userId;
  if (!userId) throw new Error('Sign in first.');
  const column = slot === 'day' ? 'day_backup' : 'week_backup';
  const { data, error } = await (await supa()).from('progress').select(column).eq('user_id', userId).maybeSingle();
  if (error) throw new Error('Could not load that backup. Try again in a moment.');
  const text = (data as Record<string, unknown> | null)?.[column];
  if (typeof text !== 'string') throw new Error('That backup is no longer there.');
  return unpackBackup(text);
}
