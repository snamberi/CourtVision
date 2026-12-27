import type { FranchiseRole } from '../simulation/coachOnly';
import type { CareerMeta } from './career';
import { careerResume } from './career';
import { legacyScore } from './legacy';
import { universeChapterList, type UniverseChapter, type UniverseLineage } from './universe';

/*
 * Universe Generations side by side: one row per generation of a Universe league, every archived career plus the one
 * being played. Read from the league itself, so it needs nothing stored and works wherever the league was opened.
 */

type AwardYear = { awards?: { key: string }[] };
const count = (years: readonly AwardYear[] | undefined, key: string) => (years ?? []).filter(year => year.awards?.some(award => award.key === key)).length;

export interface GenerationRow {
  careerId: string;
  number: number;
  name: string;
  draft: string;
  seasons: number;
  titles: number;
  mvps: number;
  allStars: number;
  /** Final Legacy for a retired player; the Legacy so far for the career being played. */
  legacy: number | null;
  hallOfFame: 'first-ballot' | 'yes' | 'no' | null;
  job?: { teamId: string; role: FranchiseRole };
  current: boolean;
}

export type ActiveCareer = Pick<CareerMeta, 'id' | 'playerId' | 'draft' | 'years' | 'bigMoments' | 'retired'>;

const draftText = (draft: UniverseChapter['draft']) => !draft ? '—' : draft.pick == null ? 'Undrafted' : `#${draft.pick} · ${draft.teamName}`;

/** Every generation in order, oldest first. The active career is added last when it isn't archived yet. */
export function generationRows(lineage: UniverseLineage | undefined, active?: ActiveCareer): GenerationRow[] {
  const chapters = universeChapterList(lineage);
  const rows: GenerationRow[] = chapters.map((chapter, index) => ({
    careerId: chapter.careerId, number: index + 1, name: chapter.playerId, draft: draftText(chapter.draft),
    seasons: chapter.seasons?.length ?? 0, titles: count(chapter.seasons, 'champion'), mvps: count(chapter.seasons, 'mvp'), allStars: count(chapter.seasons, 'allStar'),
    legacy: chapter.retired?.legacy ?? null, hallOfFame: chapter.retired?.hallOfFame ?? null, job: chapter.job, current: false,
  }));
  if (active && !chapters.some(chapter => chapter.careerId === active.id)) {
    rows.push({
      careerId: active.id, number: rows.length + 1, name: active.playerId, draft: draftText(active.draft),
      seasons: active.years.length, titles: count(active.years, 'champion'), mvps: count(active.years, 'mvp'), allStars: count(active.years, 'allStar'),
      legacy: active.retired?.legacy ?? (active.years.length ? legacyScore(careerResume(active)) : null), hallOfFame: active.retired?.hallOfFame ?? null, current: !active.retired,
    });
  }
  return rows;
}

/** The row that leads each column, so the best generation stands out. Ties and lone zeros mark nobody. */
export function generationBests(rows: readonly GenerationRow[]): Partial<Record<'seasons' | 'titles' | 'mvps' | 'allStars' | 'legacy', string>> {
  const best: Partial<Record<'seasons' | 'titles' | 'mvps' | 'allStars' | 'legacy', string>> = {};
  for (const key of ['seasons', 'titles', 'mvps', 'allStars', 'legacy'] as const) {
    const top = Math.max(0, ...rows.map(row => row[key] ?? 0));
    const holders = rows.filter(row => (row[key] ?? 0) === top);
    if (top > 0 && holders.length === 1) best[key] = holders[0].careerId;
  }
  return best;
}

export interface GenerationTarget { id: 'titles' | 'mvps' | 'allStars' | 'seasons' | 'legacy'; label: string; theirs: number; yours: number; passed: boolean }

/** The generation before the active career: its titles, MVPs, All-Star picks, seasons and final Legacy to beat. */
export function lastGenerationTargets(lineage: UniverseLineage | undefined, active: ActiveCareer): { name: string; targets: GenerationTarget[] } | null {
  const rows = generationRows(lineage, active);
  const index = rows.findIndex(row => row.careerId === active.id);
  const previous = index > 0 ? rows[index - 1] : null;
  const mine = rows[index];
  if (!previous || !mine) return null;
  const round = (value: number) => Math.round(value * 10) / 10;
  const target = (id: GenerationTarget['id'], label: string, theirs: number, yours: number): GenerationTarget => ({ id, label, theirs, yours, passed: yours > theirs });
  const targets = [
    target('titles', 'Titles', previous.titles, mine.titles),
    target('mvps', 'MVPs', previous.mvps, mine.mvps),
    target('allStars', 'All-Star picks', previous.allStars, mine.allStars),
    target('seasons', 'Seasons played', previous.seasons, mine.seasons),
    target('legacy', 'Legacy', round(previous.legacy ?? 0), round(mine.legacy ?? 0)),
  ].filter(item => item.theirs > 0);
  return targets.length ? { name: previous.name, targets } : null;
}

export const roleLabel = (role: FranchiseRole) => role === 'combined' ? 'Coach + GM' : role === 'coach' ? 'Coach' : 'GM';
