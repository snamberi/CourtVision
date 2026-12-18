import { displayRating } from '../simulation/engine/overall';
import type { SavedBuild } from './buildLibrary';
import { CATEGORIES, categoryLabel, categoryScore } from './categories';
import { primeFromSandbox, primeOverall, suggestPosition } from './create';

export interface BuildCompareRow {
  label: string;
  a: string;
  b: string;
  /** Positive when build A is higher; 0 for rows that aren't numbers to compare. */
  gap: number;
}

/** Two saved builds side by side: Overall, position, then each rating category at their prime. */
export function compareBuilds(a: SavedBuild, b: SavedBuild): BuildCompareRow[] {
  const primeA = primeFromSandbox(a.build), primeB = primeFromSandbox(b.build);
  const posA = suggestPosition(primeA), posB = suggestPosition(primeB);
  const overallA = displayRating(primeOverall(primeA, 'exact', posA)), overallB = displayRating(primeOverall(primeB, 'exact', posB));
  const rows: BuildCompareRow[] = [
    { label: 'Overall', a: String(Math.round(overallA)), b: String(Math.round(overallB)), gap: Math.round(overallA) - Math.round(overallB) },
    { label: 'Position', a: posA, b: posB, gap: 0 },
  ];
  for (const category of CATEGORIES) {
    const valuesA = primeA[category.id], valuesB = primeB[category.id];
    const numeric = category.id !== 'size';
    rows.push({
      label: category.name, a: categoryLabel(category.id, valuesA), b: categoryLabel(category.id, valuesB),
      gap: numeric ? categoryScore(valuesA) - categoryScore(valuesB) : 0,
    });
  }
  return rows;
}
