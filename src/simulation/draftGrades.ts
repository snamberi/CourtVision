/*
 * Draft night grades: once a draft ends, every team's class gets a letter grade from where its picks sat on the
 * consensus big board against where they were taken. Early picks weigh more, so a reach at No. 3 costs more than
 * one in the second round. Teams draft on their own scouting and stray far from the board, so the letter is given
 * against the rest of that draft, and the score only limits it: no A for a class that reached, no F for a fair one.
 * Also names the best haul, the biggest steal and the biggest reach.
 */

export interface GradedPick { pickNumber: number; teamId: string; playerId: string; boardRank?: number }
export interface TeamDraftGrade { teamId: string; letter: string; score: number; picks: number; best?: GradedPick }
export interface DraftGrades { teams: TeamDraftGrade[]; steal?: GradedPick & { gap: number }; reach?: GradedPick & { gap: number } }

const LETTERS = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D', 'F'] as const;
/** How far down the draft's own standings each letter reaches: 0 is the best class, 1 the worst. */
const CURVE = [0.04, 0.14, 0.28, 0.44, 0.6, 0.74, 0.86, 0.95, 0.999];
const HIGHEST: [number, number][] = [[0.2, 0], [0.1, 1], [0.03, 2], [-0.1, 3]];
const LOWEST: [number, number][] = [[-0.6, 9], [-0.4, 8], [-0.25, 7], [-0.1, 6], [-0.03, 5]];
/** The letter for a score, given how far down the draft's standings it is. */
export function draftLetter(score: number, down: number): string {
  const curved = CURVE.findIndex(end => down <= end);
  const highest = HIGHEST.find(([min]) => score >= min)?.[1] ?? 4, lowest = LOWEST.find(([max]) => score <= max)?.[1] ?? 4;
  return LETTERS[Math.max(highest, Math.min(lowest, curved < 0 ? 9 : curved))];
}

/** One pick's value: how many places past (+) or before (-) its board spot it went, relative to the slot. */
export const pickValue = (pick: GradedPick) => pick.boardRank == null ? 0 : Math.max(-1, Math.min(1, (pick.pickNumber - pick.boardRank) / (pick.pickNumber + 5)));
const weight = (pick: GradedPick) => 1 / (1 + pick.pickNumber / 10);

export function draftGrades(picks: readonly GradedPick[]): DraftGrades {
  const ranked = picks.filter(pick => pick.boardRank != null);
  const byTeam = new Map<string, GradedPick[]>();
  for (const pick of ranked) (byTeam.get(pick.teamId) ?? byTeam.set(pick.teamId, []).get(pick.teamId)!).push(pick);
  const teams = [...byTeam].map(([teamId, list]) => {
    const total = list.reduce((sum, pick) => sum + weight(pick), 0);
    const score = Math.round(1000 * list.reduce((sum, pick) => sum + pickValue(pick) * weight(pick), 0) / total) / 1000;
    const best = [...list].sort((a, b) => a.boardRank! - b.boardRank! || a.pickNumber - b.pickNumber)[0];
    return { teamId, letter: 'B', score, picks: list.length, best };
  }).sort((a, b) => b.score - a.score || a.teamId.localeCompare(b.teamId));
  // Teams level on score share the better letter.
  for (const team of teams) team.letter = draftLetter(team.score, teams.length < 2 ? 0.5 : teams.findIndex(other => other.score === team.score) / (teams.length - 1));
  const gap = (pick: GradedPick) => pick.pickNumber - pick.boardRank!;
  // Judged like the grades: by value against the slot, so a reach in the top five outweighs a longer one late on.
  const steal = ranked.filter(pick => gap(pick) >= 3).sort((a, b) => pickValue(b) - pickValue(a) || a.pickNumber - b.pickNumber)[0];
  const reach = ranked.filter(pick => gap(pick) <= -3).sort((a, b) => pickValue(a) - pickValue(b) || a.pickNumber - b.pickNumber)[0];
  return {
    teams,
    ...(steal ? { steal: { ...steal, gap: gap(steal) } } : {}),
    ...(reach ? { reach: { ...reach, gap: -gap(reach) } } : {}),
  };
}
