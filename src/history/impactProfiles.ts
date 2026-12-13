import { blendHistoricalOverall, type HistoricalImpactProfile } from '../simulation/engine/playerImpact';
import { calibrateOverallExact } from '../simulation/engine/overall';
import type { HistSeasonRow, NbaHistory } from './nbaHistoryData';

const honorsByArchive = new WeakMap<NbaHistory, Map<number, Map<number, number>>>();

function honors(history: NbaHistory): Map<number, Map<number, number>> {
  const cached = honorsByArchive.get(history);
  if (cached) return cached;
  const indexed = new Map<number, Map<number, number>>();
  const add = (year: number, player: number, value: number) => {
    const season = indexed.get(year) ?? new Map<number, number>();
    season.set(player, (season.get(player) ?? 0) + value);
    indexed.set(year, season);
  };
  for (const award of history.teamAwards) if (award.award === 'allDefense' && (award.rank === 1 || award.rank === 2)) {
    add(award.season, award.player, award.rank === 1 ? 1.8 : 1);
  }
  for (const star of history.allStars) if (star.league === 'NBA' && !star.replaced) add(star.season, star.player, .65);
  honorsByArchive.set(history, indexed);
  return indexed;
}

/** Uses available season totals; missing historical statistics fall back to the normal skill engine. */
export function impactProfileFromSeason(history: NbaHistory, row: HistSeasonRow | undefined): HistoricalImpactProfile | undefined {
  if (!row) return;
  const { stats, adv } = row;
  const minutes = stats.mp ?? 0;
  const games = stats.g ?? 0;
  if (minutes <= 0 || games <= 0) return;
  const rebounding = Math.max(0, Math.min(2.2, ((adv?.trb_percent ?? 0) - 16) * .20));
  const evidence = (honors(history).get(row.season)?.get(row.player) ?? 0) + rebounding;
  const attempts = stats.fga ?? 0;
  const threes = stats.x3pa ?? 0;
  const twos = attempts - threes;
  return {
    minutes, games, starts: stats.gs ?? 0, evidence, bpm: adv?.bpm ?? undefined,
    ...(minutes >= 80 && stats.fga != null && stats.ast != null ? { role: {
      shotRate: Math.max(.09, (attempts + .4 * (stats.fta ?? 0) + 38) / (minutes + 100)),
      assistRate: (stats.ast + 8) / (minutes + 100),
      threeShare: stats.x3pa == null || attempts < 15 ? undefined : threes / attempts,
      twoAccuracy: stats.fg == null || twos <= 0 ? undefined : (stats.fg - (stats.x3p ?? 0) + 15) / (twos + 30),
      threeAccuracy: stats.x3p == null || threes <= 0 ? undefined : (stats.x3p + 7) / (threes + 20),
      offensiveReboundRate: adv?.orb_percent ?? undefined,
      defensiveReboundRate: adv?.drb_percent ?? undefined,
    } } : {}),
  };
}

export function archiveOverall(history: NbaHistory, row: HistSeasonRow, rawOverall: number): number {
  const baseline = Math.max(25, Math.min(99, calibrateOverallExact(rawOverall)));
  const profile = impactProfileFromSeason(history, row);
  return Math.round(profile ? blendHistoricalOverall(baseline, profile) : baseline);
}
