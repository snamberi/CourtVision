import type { HistSeasonRow } from './nbaHistoryData';
import type { RealProfile } from './realPlayers';
import type { PositionSuitability } from '../simulation/types';
import type { SeasonEvidence } from './seasonPhysicals';

export interface ShotSample { pct: number; attempts: number }

export interface RecordedSkillCeilings {
  finishing: number;
  midrange: number;
  post: number;
  drivingDunk: number;
  standingDunk: number;
  ballSecurity: number;
  perimeter: number;
  interior: number;
  defensiveIQ: number;
}

export interface SeasonObservation {
  end: number;
  minutes: number;
  twoAttempts: number | null;
  threeAttempts: number | null;
  freeThrowAttempts: number | null;
  assistsPer36: number | null;
  reboundsPer36: number | null;
  foulsPer36: number | null;
  defensiveReboundPct: number | null;
  leagueThreeShare?: number;
  /** Season-v4: the league's two-point percentage, his share of games over up to three seasons, NBA seasons so far and All-Star picks. */
  leagueTwoPct?: number;
  availability?: number;
  experience?: number;
  allStars?: number;
  recentThrees?: ShotSample;
  recentFreeThrows?: ShotSample;
}

/** Preserve missing counts. An era without a recorded stat contributes no observations of that skill. */
export function seasonObservation(row: HistSeasonRow): SeasonObservation {
  const { stats, adv } = row;
  const per36 = (count: number | null) => count != null && stats.mp ? 36 * count / stats.mp : null;
  return {
    end: row.season, minutes: stats.mp ?? 0,
    twoAttempts: stats.fga != null ? stats.fga - (stats.x3pa ?? 0) : null,
    threeAttempts: stats.x3pa, freeThrowAttempts: stats.fta,
    assistsPer36: per36(stats.ast), reboundsPer36: per36(stats.trb), foulsPer36: per36(stats.pf),
    defensiveReboundPct: adv?.drb_percent ?? null,
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const rating = (v: number) => clamp(Math.round(v), 15, 99);
const adjust = (value: number | null | undefined, sample: number | null | undefined, prior: number, priorSample: number) =>
  value == null || !sample || sample < 0 ? prior : prior + (value - prior) * sample / (sample + priorSample);

/** Translate the confidence-weighted three-point percentage to CourtVision's shooting scale. */
export function threeRating(pct: number): number {
  return clamp(Math.round(pct <= .36 ? 40 + (pct - .25) * 300 : 73 + (pct - .36) * 560), 35, 99);
}

/** Estimate related skills from the same evidence and shrink short samples toward positional norms. */
export function seasonSkills(profile: RealProfile | null, pos: PositionSuitability, revised: boolean, heightIn: number, defensiveHonors: number) {
  const observed = profile?.observed;
  const minutes = observed?.minutes;
  const big = pos.C >= 90 || pos.PF >= 90;
  const guard = pos.PG >= 90 || pos.SG >= 90;
  const ftPrior = big ? .72 : guard ? .78 : .76;
  const ftAttempts = observed?.freeThrowAttempts ?? 0;
  const recentFT = revised ? observed?.recentFreeThrows : undefined;
  const previousFT = adjust(recentFT?.pct, recentFT?.attempts, ftPrior, 50);
  const ftPct = adjust(profile?.ftPct, ftAttempts, previousFT, 24 + Math.min(85, (recentFT?.attempts ?? 0) * .25));
  const recent = observed?.recentThrees;
  const attempts = observed?.threeAttempts ?? 0;
  const priorThree = adjust(recent?.pct, recent?.attempts, big ? .31 : .33, 60);
  const usefulPast = Math.min(240, (recent?.attempts ?? 0) * .55) * Math.max(0, 1 - attempts / 180);
  const threePct = adjust(profile?.threePct, attempts, priorThree, 36 + usefulPast);
  // A few makes or misses say very little. With no attempts, use a conservative shooting prior and keep usage separate.
  // Leave room for elite percentages and reward sustaining a good percentage on a high shooting workload.
  const threesPer36 = (36 * attempts + 300 * (big ? 1 : 3)) / ((minutes ?? 0) + 300);
  const volumeCredit = clamp((threesPer36 - 4) * 1.3, 0, 8) * clamp((threePct - .32) / .07, 0, 1);
  const threeSkill = revised ? rating(72 + (threePct - .35) * (threePct <= .35 ? 350 : 275) + volumeCredit) : threeRating(threePct);
  const three = rating(adjust(threeSkill, attempts + usefulPast, big ? 44 : guard ? 58 : 53, 22));
  const ft = rating((ftPct - .445) / .0056);
  const astPrior = guard ? 22 : big ? 9 : 13;
  const trbPrior = big ? 15 : guard ? 7 : 10;
  const trbPct = adjust(profile?.trbPct ?? (observed?.reboundsPer36 != null ? observed.reboundsPer36 * 1.55 : null), minutes, trbPrior, 180);
  // When rebound splits are missing, use total rebounding with a positional split.
  const orbPct = adjust(profile?.orbPct, minutes, trbPct * (big ? .68 : .49), 210);
  const drbPct = adjust(observed?.defensiveReboundPct, minutes, trbPct * (big ? 1.32 : 1.51), 210);
  const blkPct = adjust(profile?.blkPct, minutes, big ? 2 : guard ? .55 : 1, 260);
  const stlPct = adjust(profile?.stlPct, minutes, big ? 1.2 : guard ? 1.7 : 1.45, 260);
  const usgPct = adjust(profile?.usgPct, minutes, 19, 200);
  const tovPct = adjust(profile?.tovPct, minutes, 13, 260);
  const astPct = adjust(profile?.astPct ?? (observed?.assistsPer36 != null ? observed.assistsPer36 * 4.35 : null), minutes, astPrior, 220);
  const rates = {
    ...profile,
    twoPct: adjust(profile?.twoPct ?? profile?.fgPct, observed?.twoAttempts, big ? .5 : .47, 85),
    threePct, ftPct, threeRate: profile?.threeRate ?? (observed ? 0 : big ? .08 : .22),
    astPct, trbPct, orbPct, blkPct, stlPct, usgPct, tovPct,
    ftRate: adjust(profile?.ftRate, observed?.twoAttempts, big ? .32 : .26, 75),
    dbpm: adjust(profile?.dbpm, minutes, 0, 330),
    obpm: adjust(profile?.obpm, minutes, 0, 330),
  };
  const fieldGoalAttempts = (observed?.twoAttempts ?? 0) + (observed?.threeAttempts ?? 0);
  const freeThrows = revised && observed?.freeThrowAttempts != null ? {
    accuracy: ftPct,
    attemptsPerFieldGoal: adjust(profile?.ftRate, fieldGoalAttempts, big ? .32 : .25, 85),
    rating: ft,
  } : undefined;
  const dbpm = clamp(rates.dbpm, -3.5, 4.5);
  const finishing = rating(70 + (rates.twoPct - .46) * 180 + (big ? 4 : 0) + (rates.ftRate - .25) * 15);
  const drivingDunk = rating(finishing + (heightIn - 80) * 4.4);
  const recordedSkills: RecordedSkillCeilings | undefined = revised ? {
    // Overall has limited influence on skills where the archive gives separate evidence.
    finishing,
    midrange: rating(63 + (rates.twoPct - .455) * 123 + (ftPct - .73) * 59),
    // Shot charts are unavailable. Post play and dunking use positional and size estimates.
    post: rating(finishing + (big ? 2 : guard ? -25 : -11) + (heightIn - 78) * .65),
    drivingDunk,
    standingDunk: rating(drivingDunk + (big ? 5 : -11)),
    ballSecurity: profile?.tovPct != null ? rating(82 + (13 + (usgPct - 19) * .18 - tovPct) * 2.4) : 99,
    perimeter: rating(62 + (guard ? 7 : big ? -2 : 4) + (stlPct - (guard ? 1.65 : 1.35)) * 7 + dbpm * 3.9 + defensiveHonors * 5),
    interior: rating(47 + (big ? 19 : guard ? -3 : 7) + (heightIn - 78) * 1.35 + (blkPct - (big ? 2 : .65)) * 3
      + (drbPct - (big ? 20 : guard ? 11 : 15)) * .35 + dbpm * 3.25 + defensiveHonors * 3.8),
    defensiveIQ: rating(67 + dbpm * 3.1 + defensiveHonors * 4),
  } : undefined;
  return {
    /** Season-v4 only (see seasonPhysicals.ts). */
    evidence: undefined as SeasonEvidence | undefined,
    rates, ft, three, guard, big, freeThrows,
    ballSecurity: clamp(1 + (13 + (usgPct - 19) * .18 - tovPct) * .018, .78, 1.15),
    defensiveDiscipline: clamp(1 + ((big ? 3.8 : 3.1) - adjust(observed?.foulsPer36, minutes, big ? 3.8 : 3.1, 300)) * .042, .83, 1.12),
    caps: {
      three, freeThrow: ft, passing: rating(44 + astPct * 1.41),
      steal: rating(40 + stlPct * 16.5), block: rating(clamp(36 + blkPct * 12, 39, 99)),
      dreb: rating(clamp(36 + drbPct * 2.05, 43, 99)),
      oreb: rating(clamp(34 + orbPct * 4.25, 38, 99)), recordedSkills,
    },
  };
}
