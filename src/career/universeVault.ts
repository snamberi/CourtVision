import { dbName } from '../cloud/accountSlots';
import Dexie, { type Table } from 'dexie';
import type { UniverseChapter, UniverseSeason } from './universe';

/*
 * Faster Universe saves (Update 51): an older generation's saved box scores move out of the league save into their
 * own store when the next generation starts, and load only when you open that generation in Universe History.
 * The league keeps everything else about the chapter (draft, seasons, awards, retirement, job).
 */
interface VaultRow { careerId: string; lastSeason?: UniverseSeason; earlierSeasons?: UniverseSeason[] }
class UniverseVault extends Dexie {
  seasons!: Table<VaultRow, string>;
  constructor() { super(dbName('courtvision-universe-vault')); this.version(1).stores({ seasons: 'careerId' }); }
}
const db = new UniverseVault();

/** Move a chapter's box scores to the vault. If the vault can't be written, the chapter keeps them. */
export async function stashChapter(chapter: UniverseChapter): Promise<UniverseChapter> {
  if (chapter.stashed || (!chapter.lastSeason && !chapter.earlierSeasons?.length)) return chapter;
  try {
    await db.seasons.put({ careerId: chapter.careerId, lastSeason: chapter.lastSeason, earlierSeasons: chapter.earlierSeasons });
    const { lastSeason: _last, earlierSeasons: _earlier, ...rest } = chapter;
    return { ...rest, stashed: true };
  } catch { return chapter; }
}

export async function loadChapterSeasons(careerId: string): Promise<Pick<UniverseChapter, 'lastSeason' | 'earlierSeasons'> | null> {
  try { const row = await db.seasons.get(careerId); return row ? { lastSeason: row.lastSeason, earlierSeasons: row.earlierSeasons } : null; }
  catch { return null; }
}
