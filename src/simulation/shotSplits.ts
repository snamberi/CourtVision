import type { PossessionLogEntry } from './boxscore';
import { courtShot } from './courtMotion';

/** End-of-game shot chart for Watch Mode (Update 51): each team's shots by period, split into twos and threes. */
export interface ShotSplit { fgm: number; fga: number; tpm: number; tpa: number; dunks: number }
export interface PeriodShots { period: number; teams: Record<string, ShotSplit> }

const empty = (): ShotSplit => ({ fgm: 0, fga: 0, tpm: 0, tpa: 0, dunks: 0 });

export function shotSplits(log: PossessionLogEntry[], homeId: string, awayId: string, regulation = 4): PeriodShots[] {
  const byPeriod = new Map<number, PeriodShots>();
  for (const e of log) {
    const shot = courtShot(e, homeId, regulation);
    if (!shot) continue;
    let row = byPeriod.get(e.quarter);
    if (!row) byPeriod.set(e.quarter, row = { period: e.quarter, teams: { [homeId]: empty(), [awayId]: empty() } });
    const t = row.teams[shot.teamId] ??= empty();
    t.fga++; if (shot.made) t.fgm++;
    if (shot.three) { t.tpa++; if (shot.made) t.tpm++; }
    if (shot.dunk && shot.made) t.dunks++;
  }
  return [...byPeriod.values()].sort((a, b) => a.period - b.period);
}

export function totalSplit(rows: PeriodShots[], teamId: string): ShotSplit {
  return rows.reduce((sum, r) => { const t = r.teams[teamId]; if (t) { sum.fgm += t.fgm; sum.fga += t.fga; sum.tpm += t.tpm; sum.tpa += t.tpa; sum.dunks += t.dunks; } return sum; }, empty());
}
