import { blendHistoricalOverall, type HistoricalImpactProfile } from '../simulation/engine/playerImpact';
import { calibrateOverallExact } from '../simulation/engine/overall';
import type { HistSeasonRow, NbaHistory } from './nbaHistoryData';

interface SeasonHonors { impact: number; defense: number }
const honorsByArchive = new WeakMap<NbaHistory, Map<number, Map<number, SeasonHonors>>>();

function honors(history: NbaHistory): Map<number, Map<number, SeasonHonors>> {
  const cached = honorsByArchive.get(history);
  if (cached) return cached;
  const indexed = new Map<number, Map<number, SeasonHonors>>();
  const add = (year: number, player: number, impact: number, defense = 0) => {
    const season = indexed.get(year) ?? new Map<number, SeasonHonors>();
    const previous = season.get(player);
    season.set(player, { impact: (previous?.impact ?? 0) + impact, defense: (previous?.defense ?? 0) + defense });
    indexed.set(year, season);
  };
  for (const award of history.teamAwards) if (award.award === 'allDefense' && (award.rank === 1 || award.rank === 2)) {
    const value = award.rank === 1 ? 1.8 : 1;
    add(award.season, award.player, value, value);
  }
  for (const star of history.allStars) if (star.league === 'NBA' && !star.replaced) add(star.season, star.player, .65);
  for (const award of history.awards) if (award.award === 'dpoy' && award.winner) {
    add(award.season, award.player, 0, 1);
  }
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
  const awards = honors(history).get(row.season)?.get(row.player);
  const evidence = (awards?.impact ?? 0) + rebounding;
  const attempts = stats.fga ?? 0;
  const threes = stats.x3pa ?? 0;
  const twos = attempts - threes;
  return {
    minutes, games, starts: stats.gs ?? 0, evidence, bpm: adv?.bpm ?? undefined, defensiveHonors: awards?.defense,
    ...(minutes >= 80 && stats.fga != null && stats.ast != null ? { role: {
      shotRate: Math.max(.09, (attempts + .4 * (stats.fta ?? 0) + 38) / (minutes + 100)),
      assistRate: (stats.ast + 8) / (minutes + 100),
      threeShare: stats.x3pa == null || attempts < 15 ? undefined : threes / attempts,
      twoAccuracy: stats.fg == null || twos <= 0 ? undefined : (stats.fg - (stats.x3p ?? 0) + 15) / (twos + 30),
      threeAccuracy: stats.x3p == null || threes <= 0 ? undefined : (stats.x3p + 7) / (threes + 20),
      offensiveReboundRate: adv?.orb_percent ?? undefined,
      defensiveReboundRate: adv?.drb_percent ?? undefined,
      // Steadied toward the usual rate for short seasons.
      turnoverRate: stats.tov == null ? undefined : (stats.tov + 5.5) / (minutes + 100),
      foulRate: stats.pf == null ? undefined : (stats.pf + 9) / (minutes + 100),
      stealPct: adv?.stl_percent == null ? undefined : (adv.stl_percent * minutes + 1.5 * 150) / (minutes + 150),
      blockPct: adv?.blk_percent == null ? undefined : (adv.blk_percent * minutes + 1.2 * 100) / (minutes + 100),
    } } : {}),
  };
}

export function archiveOverall(history: NbaHistory, row: HistSeasonRow, rawOverall: number): number {
  const baseline = Math.max(25, Math.min(99, calibrateOverallExact(rawOverall)));
  const profile = impactProfileFromSeason(history, row);
  return Math.round(profile ? blendHistoricalOverall(baseline, profile) : baseline);
}
