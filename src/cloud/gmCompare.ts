import { currentSeason, tierFor } from './ranked';

/*
 * Compare with a GM: your public numbers next to another GM's, one row per stat, with the higher side marked.
 */

export interface GmSide { level: number; xp: number; stats: Record<string, unknown>; awards: number }
export interface CompareRow { id: string; label: string; you: string; them: string; lead: 'you' | 'them' | 'even' }

const num = (value: unknown) => { const n = Number(value ?? 0); return Number.isFinite(n) ? n : 0; };

export function compareGms(you: GmSide, them: GmSide, season = currentSeason()): CompareRow[] {
  const row = (id: string, label: string, a: number, b: number, show: (n: number) => string = n => n.toLocaleString()): CompareRow =>
    ({ id, label, you: show(a), them: show(b), lead: a > b ? 'you' : b > a ? 'them' : 'even' });
  const ranked = (side: GmSide) => num((side.stats.ranked as Record<string, unknown> | undefined)?.[season]);
  const rankedText = (points: number) => `${tierFor(points).tier.name} · ${points.toLocaleString()}`;
  return [
    row('level', 'Level', you.level, them.level),
    row('xp', 'Court Score', you.xp, them.xp),
    row('trophies', 'Trophies', num(you.stats.trophies), num(them.stats.trophies)),
    row('ranked', 'Ranked this month', ranked(you), ranked(them), rankedText),
    row('awards', 'GM awards won', you.awards, them.awards),
    row('huntWins', 'League Hunts won', num(you.stats.huntWins), num(them.stats.huntWins)),
    row('titles', 'Franchise titles', num(you.stats.titles), num(them.stats.titles)),
    row('perfectTitles', '82-0 championships', num(you.stats.perfectTitles), num(them.stats.perfectTitles)),
    row('hallOfFame', 'Hall of Famers', num(you.stats.hallOfFame), num(them.stats.hallOfFame)),
  ];
}

/** "You lead 5 of 9" style summary. */
export function compareSummary(rows: readonly CompareRow[]): { you: number; them: number; even: number } {
  return { you: rows.filter(r => r.lead === 'you').length, them: rows.filter(r => r.lead === 'them').length, even: rows.filter(r => r.lead === 'even').length };
}
