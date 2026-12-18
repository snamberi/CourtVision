import type { PositionSuitability } from '../types';

export interface MatchupCandidate {
  playerId: string;
  positions: PositionSuitability;
  careerDefense?: 'creator' | 'scorer';
  ballDominance?: number;
  role?: { shotCreator: number };
}

function positionDistance(a: PositionSuitability, b: PositionSuitability): number {
  const pg = a.PG - b.PG, sg = a.SG - b.SG, sf = a.SF - b.SF, pf = a.PF - b.PF, c = a.C - b.C;
  return pg * pg + sg * sg + sf * sf + pf * pf + c * c;
}

/**
 * Greedily assigns each offensive player a primary defender from the opposing
 * lineup, minimizing positional mismatch (a small forward with PF/C-heavy
 * suitability won't get assigned to guard a ball-dominant PG just because
 * they share a lineup slot index). Returns, for each offense index, the
 * index into `defense` assigned as primary defender. O(n^2) — fine for 5v5.
 */
export function computeMatchups(offense: MatchupCandidate[], defense: MatchupCandidate[]): number[] {
  const available = defense.map((_, i) => i);
  const result: number[] = new Array(offense.length).fill(-1);

  for (let j = 0; j < defense.length; j++) {
    const assignment = defense[j].careerDefense;
    if (!assignment) continue;
    const priority = (p: MatchupCandidate) => assignment === 'creator' ? p.ballDominance ?? 0 : p.role?.shotCreator ?? 0;
    let target = -1;
    for (let i = 0; i < offense.length; i++) {
      if (result[i] === -1 && (target === -1 || priority(offense[i]) > priority(offense[target]))) target = i;
    }
    if (target < 0) continue;
    result[target] = j;
    available.splice(available.indexOf(j), 1);
  }
  for (let i = 0; i < offense.length; i++) {
    if (result[i] !== -1) continue;
    let bestIdx = -1;
    let bestCost = Infinity;
    for (const j of available) {
      const cost = positionDistance(offense[i].positions, defense[j].positions);
      if (cost < bestCost) { bestCost = cost; bestIdx = j; }
    }
    if (bestIdx === -1) break;
    result[i] = bestIdx;
    available.splice(available.indexOf(bestIdx), 1);
  }
  return result;
}
