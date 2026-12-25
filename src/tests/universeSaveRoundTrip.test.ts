import { describe, expect, it } from 'vitest';
import { loadWorld, saveCareer, type CareerWorld } from '../career/storage';
import { universeChapterList, type UniverseChapter, type UniverseLineage } from '../career/universe';
import type { CareerMeta } from '../career/career';

const chapter = (n: number): UniverseChapter => ({
  careerId: `gen-${n}`, playerId: `p${n}`,
  draft: { season: `${2026 + n * 15}`, pick: n, teamId: 'BOS' } as unknown as UniverseChapter['draft'],
  seasons: Array.from({ length: 3 }, (_, i) => ({ season: `${2026 + n * 15 + i}`, teamId: 'BOS', teamName: 'Boston', finish: 'Champion', awards: [] })) as unknown as UniverseChapter['seasons'],
  retired: { season: `${2040 + n * 15}`, hallOfFame: n > 1 ? 'yes' : 'no', legacy: 40 + n * 10 } as UniverseChapter['retired'],
  job: n < 3 ? { teamId: 'BOS', role: 'gm' } as UniverseChapter['job'] : undefined,
  lastSeason: { season: `${2028 + n * 15}`, games: [] },
});

describe('a three-generation Universe save', () => {
  it('saves and reopens with every chapter in order', async () => {
    const lineage: UniverseLineage = { ...chapter(3), past: [chapter(1), chapter(2)] };
    const world = { id: 'gen-3', league: { universe: lineage } as unknown as CareerWorld['league'], extras: {} as CareerWorld['extras'], phase: 'inSeason' } satisfies CareerWorld;
    const meta = { id: 'gen-3', mode: 'universe', updatedAt: 0 } as unknown as CareerMeta;
    expect(await saveCareer(meta, world)).toBe(true);
    const back = await loadWorld('gen-3');
    const chapters = universeChapterList((back?.league as unknown as { universe: UniverseLineage }).universe);
    expect(chapters.map(c => c.careerId)).toEqual(['gen-1', 'gen-2', 'gen-3']);
    expect(chapters.map(c => c.retired?.legacy)).toEqual([50, 60, 70]);
    expect(chapters[0].seasons).toHaveLength(3);
    expect(chapters[1].job?.role).toBe('gm');
    expect(chapters[2].lastSeason?.season).toBe('2073');
  });
});
