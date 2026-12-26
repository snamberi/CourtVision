import { dbName } from '../cloud/accountSlots';
import Dexie, { type Table } from 'dexie';
import type { League } from '../simulation/league';
import type { GMLeagueExtras } from '../simulation/gm';
import type { AutoPlayHalfSeason } from '../simulation/autoPlay';
import type { CareerMeta } from './career';
import type { UniverseSeason } from './universe';
import { finishedCareer, keepsFull } from './finished';

/*
 * Saved careers, in their own IndexedDB database (apart from the main game's saves). The small part (the career
 * itself) is listed quickly; the league it plays in is stored separately and only read to continue.
 */

/** Where the league stands: stopped at the draft (with the half-season's results), or at the start of a season. */
export type CareerPhase = 'atDraft' | 'inSeason' | 'over';
export interface CareerWorld {
  id: string; league: League; extras: GMLeagueExtras; phase: CareerPhase; partial?: AutoPlayHalfSeason;
  lastUniverseSeason?: UniverseSeason;
  earlierUniverseSeasons?: UniverseSeason[];
}

class CareerDatabase extends Dexie {
  metas!: Table<CareerMeta, string>;
  worlds!: Table<CareerWorld, string>;
  constructor() {
    super(dbName('courtvision-careers'));
    this.version(1).stores({ metas: 'id, updatedAt', worlds: 'id' });
  }
}
const db = new CareerDatabase();

export async function listCareers(): Promise<CareerMeta[]> {
  try {
    const saved = await db.metas.toArray(), metas = saved.map(finishedCareer);
    // Careers finished in Update 51 are made smaller the first time they are listed.
    const large = metas.filter((m, i) => m !== saved[i]).map(m => m.id);
    if (large.length) await db.transaction('rw', db.metas, async () => { for (const m of await db.metas.bulkGet(large)) if (m) await db.metas.put(finishedCareer(m)); }).catch(() => {});
    return metas.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch { return []; }
}
export async function loadWorld(id: string): Promise<CareerWorld | undefined> {
  try { return await db.worlds.get(id); } catch { return undefined; }
}
export async function saveCareer(meta: CareerMeta, world?: CareerWorld): Promise<boolean> {
  try {
    await db.transaction('rw', db.metas, db.worlds, async () => {
      await db.metas.put({ ...finishedCareer(meta), updatedAt: Date.now() });
      if (world) await db.worlds.put(world);
    });
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(CAREER_SAVED_EVENT, { detail: meta.id }));
    return true;
  } catch {
    return false;
  }
}
/** Update a running career's preference without rewriting its current season snapshot. */
export async function setCareerAutoRetire(id: string, autoRetire: boolean): Promise<void> {
  try {
    const updated = await db.metas.update(id, { autoRetire, updatedAt: Date.now() });
    if (updated && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(CAREER_SAVED_EVENT, { detail: id }));
  } catch { /* the in-memory preference still applies to this session */ }
}
/** Free the league data for a finished career that does not keep its world. */
export async function dropWorld(id: string): Promise<void> { try { await db.worlds.delete(id); } catch { /* ignore */ } }
export async function deleteCareer(id: string): Promise<void> {
  try { await db.transaction('rw', db.metas, db.worlds, async () => { await db.metas.delete(id); await db.worlds.delete(id); }); } catch { /* ignore */ }
}

/** Everything Career Mode keeps, for the all-modes backup (see storage/backup.ts). */
export async function dumpCareers(): Promise<{ metas: CareerMeta[]; worlds: CareerWorld[] }> {
  return { metas: await db.metas.toArray(), worlds: await db.worlds.toArray() };
}
/** Puts careers back from a backup or the account: adds or replaces by id, never deletes. */
export async function restoreCareers(data: { metas: CareerMeta[]; worlds: CareerWorld[] }, addOnly = false): Promise<void> {
  await db.transaction('rw', db.metas, db.worlds, async () => {
    if (addOnly) {
      if (data.metas.length) await db.metas.bulkAdd(data.metas.map(finishedCareer));
      if (data.worlds.length) await db.worlds.bulkAdd(data.worlds);
    } else {
      const here = await db.metas.bulkGet(data.metas.map(m => m.id));
      await db.metas.bulkPut(data.metas.filter((m, i) => !keepsFull(here[i], m)).map(finishedCareer));
      if (data.worlds.length) await db.worlds.bulkPut(data.worlds);
    }
  });
}

export const CAREER_SAVED_EVENT = 'courtvision:career-saved';
/** Consistent metadata/world pair: never upload half of an in-progress local save. */
export async function readCareerSnapshot(id: string): Promise<{ meta: CareerMeta; world: CareerWorld } | null> {
  return db.transaction('r', db.metas, db.worlds, async () => {
    const meta = await db.metas.get(id), world = await db.worlds.get(id);
    return meta && world ? { meta, world } : null;
  });
}
export async function tagCareerOwner(id: string, userId: string): Promise<void> {
  await db.metas.update(id, { cloudOwner: userId });
}

/** A separate, permanently unranked what-if career. Original save and reward identity stay intact. */
export async function branchCareer50(meta: CareerMeta, world: CareerWorld, label: string): Promise<{ meta: CareerMeta; world: CareerWorld }> {
  if (meta.status !== 'active') throw new Error('Only an active career with its world can be branched.');
  const id = `whatif_${crypto.randomUUID()}`, now = Date.now();
  const copy = structuredClone({ meta, world });
  copy.meta = { ...copy.meta, id, mode: 'sandbox', weekly: undefined, cloudOwner: undefined, createdAt: now, updatedAt: now, autopilot: false,
    whatIf50: { parentId: meta.id, label: label.trim().slice(0, 80) || 'Alternate timeline', season: world.league.season ?? '' }, notes: [...meta.notes, `What-if: ${label.trim() || 'Alternate timeline'}. Unranked Sandbox career.`] };
  copy.world = { ...copy.world, id, lastUniverseSeason: undefined, earlierUniverseSeasons: undefined, league: { ...copy.world.league, online: undefined, settings: { ...copy.world.league.settings, sandboxMode: true },
    ...(copy.world.league.frontOffice ? { frontOffice: { ...copy.world.league.frontOffice, sandboxUsed: true } } : {}) } };
  await db.transaction('rw', db.metas, db.worlds, async () => { await db.metas.put(copy.meta); await db.worlds.put(copy.world); });
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(CAREER_SAVED_EVENT, { detail: id }));
  return copy;
}
