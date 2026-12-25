import { listSaves, savesDb, refreshSaveMeta, type SaveRow } from './saves';
import { exportUniverse, importUniverse, type UniverseExport } from './db';
import { dumpCareers, listCareers, restoreCareers } from '../career/storage';
import type { CareerMeta } from '../career/career';
import type { CareerWorld } from '../career/storage';
import { dumpStoryWorlds, restoreStoryWorlds, type StoryWorld } from '../story/storyStorage';

/*
 * One file with everything this browser holds: GM leagues (saves), Career Mode (careers and their leagues), League
 * Hunt (run, records, album), Story Mode (the story and its NBA league), the GM legacy and achievements, Rebuild
 * Challenge records, custom badges and settings.
 * Everything else (cookie consent, the last page open) belongs to this device and stays out.
 *
 * Restoring adds and replaces by id; nothing already here is deleted. Files are gzip-compressed where the browser
 * can (plain JSON is read too).
 */

export const BACKUP_FORMAT = 'courtvision-backup';
export interface Backup {
  format: typeof BACKUP_FORMAT; version: 1; createdAt: number;
  localStorage: Record<string, string>;
  saves: SaveRow[];
  careers: { metas: CareerMeta[]; worlds: CareerWorld[] };
  universe: UniverseExport;
  /** Story Mode's NBA league (absent in older backups). */
  story?: StoryWorld[];
}
export interface BackupSummary { leagues: number; careers: number; hunts: boolean; achievements: number; sizeKb: number }

const KEEP = (key: string) => (key.startsWith('cv-') || key.startsWith('courtvision:')) && key !== 'courtvision:consent' && key !== 'courtvision:lastRoute' && key !== 'courtvision:lastActiveSaveId' && key !== 'cv-entitlements'; // passes belong to the account, not the backup

export async function buildBackup(): Promise<Backup> {
  const ls: Record<string, string> = {};
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && KEEP(k)) ls[k] = localStorage.getItem(k) ?? ''; } } catch { /* storage blocked */ }
  return { format: BACKUP_FORMAT, version: 1, createdAt: Date.now(), localStorage: ls, saves: await savesDb.saves.toArray(), careers: await dumpCareers(), universe: await exportUniverse(), story: await dumpStoryWorlds() };
}

export function summarize(b: Backup, bytes = 0): BackupSummary {
  let achievements = 0;
  try { achievements = Object.keys((JSON.parse(b.localStorage['courtvision:gmLegacy'] ?? '{}') as { achievements?: object }).achievements ?? {}).length; } catch { /* none */ }
  return { leagues: b.saves.length, careers: b.careers.metas.length, hunts: !!b.localStorage['cv-hunt-records'], achievements, sizeKb: Math.round(bytes / 1024) };
}

async function gzip(text: string): Promise<Blob> {
  if (typeof CompressionStream === 'undefined') return new Blob([text], { type: 'application/json' });
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Response(stream).blob();
}

/** The backup as a file to download. */
export async function backupFile(): Promise<{ blob: Blob; name: string; summary: BackupSummary }> {
  const b = await buildBackup();
  const blob = await gzip(JSON.stringify(b));
  const day = new Date().toISOString().slice(0, 10);
  return { blob, name: `courtvision-backup-${day}.cvbackup`, summary: summarize(b, blob.size) };
}

/** Reads a backup file (gzip or plain JSON); throws with a readable message when it isn't one. */
export async function readBackup(file: Blob): Promise<Backup> {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  let text: string;
  if (head[0] === 0x1f && head[1] === 0x8b) {
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot open compressed backups. Try a current Chrome, Edge, Firefox or Safari.');
    text = await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text();
  } else text = await file.text();
  let data: Backup;
  try { data = JSON.parse(text) as Backup; } catch { throw new Error('That file is not a Court Vision backup.'); }
  if (data?.format !== BACKUP_FORMAT || data.version !== 1) throw new Error('That file is not a Court Vision backup (or it is from a newer version).');
  if (!Array.isArray(data.saves) || !Array.isArray(data.careers?.metas) || !Array.isArray(data.careers?.worlds)) throw new Error('This backup is missing its save lists.');
  return data;
}

export async function previewBackup(b: Backup) {
  const [saves, careers] = await Promise.all([listSaves(), listCareers()]);
  const localLeagues = new Map(saves.map(save => [save.id, save.updatedAt]));
  const localCareers = new Map(careers.map(career => [career.id, career.updatedAt]));
  const describe = (id: string, name: string, incoming: number, local: Map<string, number>) => ({
    id, name, incoming, local: local.get(id), conflict: local.has(id),
  });
  return {
    leagues: b.saves.map(save => describe(save.id, save.name, save.updatedAt, localLeagues)),
    careers: b.careers.metas.map(career => describe(career.id, career.identity.name, career.updatedAt, localCareers)),
  };
}

/** Keep the current slots and account-wide settings when recovering two versions of a league or career. */
export async function restoreBackupCopies(b: Backup): Promise<void> {
  const preview = await previewBackup(b);
  const saveIds = new Map(preview.leagues.filter(row => row.conflict).map(row => [row.id, `save_recovered_${crypto.randomUUID()}`]));
  const pairedCareers = new Set(b.saves.flatMap(save => {
    const link = save.snapshot.league.universe;
    return link && saveIds.has(save.id) && save.id === `save_gm_${link.careerId}` ? [link.careerId] : [];
  }));
  const careerIds = new Map(preview.careers.filter(row => row.conflict || pairedCareers.has(row.id)).map(row => [row.id, `career_recovered_${crypto.randomUUID()}`]));
  const saves = b.saves.map(save => {
    const link = save.snapshot.league.universe;
    const nextCareer = link ? careerIds.get(link.careerId) : undefined;
    // Keep the deterministic Franchise link when its paired Career is restored as a second timeline.
    const id = nextCareer && save.id === `save_gm_${link!.careerId}` ? `save_gm_${nextCareer}` : saveIds.get(save.id) ?? save.id;
    return { ...save, id, name: id === save.id ? save.name : `${save.name} — recovered`, snapshot: {
      ...save.snapshot, league: nextCareer ? { ...save.snapshot.league, universe: { ...link!, careerId: nextCareer } } : save.snapshot.league,
    } };
  });
  const careers = {
    metas: b.careers.metas.map(meta => ({ ...meta, id: careerIds.get(meta.id) ?? meta.id,
      ...(careerIds.has(meta.id) ? { cloudOwner: undefined } : {}),
      ...(meta.whatIf50 ? { whatIf50: { ...meta.whatIf50, parentId: careerIds.get(meta.whatIf50.parentId) ?? meta.whatIf50.parentId } } : {}) })),
    worlds: b.careers.worlds.map(world => ({ ...world, id: careerIds.get(world.id) ?? world.id })),
  };
  const ids = saves.map(save => save.id);
  await savesDb.transaction('rw', savesDb.saves, () => savesDb.saves.bulkAdd(saves));
  try {
    await restoreCareers(careers, true);
  } catch (error) {
    await savesDb.saves.bulkDelete(ids);
    throw error;
  }
  await refreshSaveMeta(ids);
}

/** Puts a backup back: adds and replaces by id, keeps everything else. */
export async function restoreBackup(b: Backup): Promise<void> {
  if (b.saves?.length) { await savesDb.saves.bulkPut(b.saves); await refreshSaveMeta(b.saves.map(s => s.id)); }
  if (b.careers) await restoreCareers(b.careers);
  if (b.universe) await importUniverse(b.universe);
  if (b.story?.length) await restoreStoryWorlds(b.story);
  try { for (const [k, v] of Object.entries(b.localStorage ?? {})) if (KEEP(k)) localStorage.setItem(k, v); } catch { /* storage blocked */ }
}
