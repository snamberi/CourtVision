import { rest, type SupaEnv, type Fetch } from './supabase';
import { packBackups, packedBytes, unpackBackups, type Copy } from '../src/cloud/backupPack';

/*
 * Automatic progress backups (supabase/migrations/20261224200000_register_perks.sql). Before a sync writes over an
 * account's progress, at most once a day, the copy already there becomes the `day` backup, and about once a week the
 * `day` before it becomes the `week` one. Both live in one compressed column of the same row, written over in place,
 * so backups add no rows and never hold more than two copies.
 */
export const DAY_MS = 86_400_000, WEEK_MS = 7 * DAY_MS;
/** Past this size only the newer copy is kept. */
export const MAX_BACKUP_BYTES = 150_000;

export interface StoredProgress { data: unknown; updated_at: string; day_at?: string | null; week_at?: string | null }
/** A database without the backup columns yet: sync goes on without them, and looks again later. */
let missingUntil = 0;
const noColumns = (e: unknown) => /42703|PGRST204|column .* does not exist/i.test(String(e));

export async function readProgress(env: SupaEnv, id: string, now: Date, f: Fetch): Promise<{ row: StoredProgress | undefined; backups: boolean }> {
  const get = async (columns: string) => ((await rest(env, 'GET', `progress?user_id=eq.${id}&select=${columns}`, undefined, undefined, f)) as StoredProgress[] | null)?.[0];
  if (now.getTime() >= missingUntil) {
    try { return { row: await get('data,updated_at,day_at,week_at'), backups: true }; }
    catch (e) { if (!noColumns(e)) throw e; missingUntil = now.getTime() + 10 * 60_000; }
  }
  return { row: await get('data,updated_at'), backups: false };
}

const older = (at: string | null | undefined, now: Date, ms: number) => !at || now.getTime() - Date.parse(at) >= ms;

/** Keeps `before` (the progress about to be written over) when a day has passed since the last copy. Never fails a sync. */
export async function keepBackup(env: SupaEnv, id: string, before: Copy, row: StoredProgress, now: Date, f: Fetch): Promise<boolean> {
  if (!older(row.day_at, now, DAY_MS)) return false;
  try {
    let week: Copy | null = null, weekAt = row.week_at ?? null;
    if (row.day_at) {
      const text = ((await rest(env, 'GET', `progress?user_id=eq.${id}&select=backup`, undefined, undefined, f)) as { backup?: string | null }[] | null)?.[0]?.backup;
      // A copy that can't be read is replaced rather than kept.
      const last = text ? await unpackBackups(text).catch(() => null) : null;
      if (last && older(row.week_at, now, WEEK_MS)) { week = last.day; weekAt = row.day_at; }
      else week = last?.week ?? null;
    }
    let backup = await packBackups(before, week);
    if (week && packedBytes(backup) > MAX_BACKUP_BYTES) { week = null; backup = await packBackups(before, null); }
    await rest(env, 'PATCH', `progress?user_id=eq.${id}`, { backup, day_at: now.toISOString(), week_at: week ? weekAt : null }, 'return=minimal', f);
    return true;
  } catch (e) {
    console.error('sync: backup skipped', e instanceof Error ? e.message : String(e));
    return false;
  }
}
