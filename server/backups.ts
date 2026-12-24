import { rest, type SupaEnv, type Fetch } from './supabase';
import { packBackup, unpackBackup, packedBytes } from '../src/cloud/backupPack';
import type { ProgressBlob } from '../src/cloud/merge';

/*
 * Automatic progress backups (supabase/migrations/20261224200000_register_perks.sql). Before a sync writes over an
 * account's progress, at most once a day, the copy already there is kept in the same row: `day` is that copy, and
 * about once a week the previous `day` moves to `week` (without finished careers, which a sync never removes).
 * Both are compressed and overwritten in place, so backups add no rows and stop growing at two copies.
 */
export const DAY_MS = 86_400_000, WEEK_MS = 7 * DAY_MS;
/** A larger copy is kept without its finished careers. */
export const MAX_BACKUP_BYTES = 400_000;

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
export async function keepBackup(env: SupaEnv, id: string, before: ProgressBlob, row: StoredProgress, now: Date, f: Fetch): Promise<boolean> {
  if (!older(row.day_at, now, DAY_MS)) return false;
  try {
    let day = await packBackup(before);
    if (packedBytes(day) > MAX_BACKUP_BYTES) day = await packBackup({ ...before, careers: [] });
    const patch: Record<string, unknown> = { day_backup: day, day_at: now.toISOString() };
    if (row.day_at && older(row.week_at, now, WEEK_MS)) {
      const last = ((await rest(env, 'GET', `progress?user_id=eq.${id}&select=day_backup`, undefined, undefined, f)) as { day_backup?: string | null }[] | null)?.[0]?.day_backup;
      if (last) { patch.week_backup = await packBackup({ ...await unpackBackup(last), careers: [] }); patch.week_at = row.day_at; }
    }
    await rest(env, 'PATCH', `progress?user_id=eq.${id}`, patch, 'return=minimal', f);
    return true;
  } catch (e) {
    console.error('sync: backup skipped', e instanceof Error ? e.message : String(e));
    return false;
  }
}
