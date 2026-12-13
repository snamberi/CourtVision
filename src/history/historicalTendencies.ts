import type { PlayerSeason, ShotTendencies } from '../simulation/types';
import type { seasonSkills } from './seasonSkills';

const bound = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const dial = (value: number) => Math.round(bound(value, 0, 100));

/** Integer shot weights that sum to the requested total. */
function allocate<K extends keyof ShotTendencies>(budget: number, shares: Record<K, number>): Record<K, number> {
  const keys = Object.keys(shares) as K[];
  const sum = keys.reduce((total, key) => total + shares[key], 0);
  const weights = {} as Record<K, number>;
  let cumulative = 0, assigned = 0;
  for (const key of keys) {
    cumulative += shares[key];
    const next = Math.round(budget * cumulative / sum);
    weights[key] = next - assigned;
    assigned = next;
  }
  return weights;
}

/** Use actual shot shares and involvement. Estimate shot locations and play types from the player's role. */
export function applyHistoricalTendencies(player: PlayerSeason, skills: ReturnType<typeof seasonSkills>): number | undefined {
  const { rates, guard, big } = skills;
  const { observed } = rates;
  const threeAttempts = observed?.threeAttempts;
  const center = player.positions.C >= 90;
  const priorThreeShare = bound((observed?.leagueThreeShare ?? .37) * (center ? .32 : big ? .66 : guard ? 1.16 : 1.04), 0, .72);
  const fga = (observed?.twoAttempts ?? 0) + (threeAttempts ?? 0);
  const measured = threeAttempts != null && fga > 0;
  const sample = measured ? Math.min(1, fga / 180) : 0;
  const threeShare = measured ? bound(priorThreeShare * (1 - sample) + threeAttempts / fga * sample, 0, 1) : priorThreeShare;
  const threeBudget = threeShare > 0 ? Math.max(1, Math.round(threeShare * 100)) : 0;
  const creator = bound((rates.astPct - 7) / 28, 0, 1);
  const scorer = bound((rates.usgPct - 13) / 22, 0, 1);
  const contact = bound((rates.ftRate - .14) / .45, 0, 1);
  const glass = bound(rates.orbPct / 13, 0, 1);
  const selfCreated = bound(.11 + .36 * scorer + .19 * creator - (center ? .08 : 0), .08, .67);
  const spotUp = (1 - selfCreated) * threeShare;
  const post = (center ? .32 : big ? .22 : guard ? .04 : .10) * (.62 + .56 * scorer) * (1 - .62 * threeShare);
  const rim = bound(.40 + (center ? .16 : big ? .08 : 0) + .16 * contact + .07 * glass, .38, .85 - post);
  const middle = 1 - rim - post;
  const dunk = bound((player.attributes.offense.drivingDunk - 45) / 115 * (guard ? .35 : 1), .015, .38);

  const t = player.tendencies;
  t.shot = {
    ...allocate(100 - threeBudget, {
      rim: rim * (1 - dunk) * .28,
      close: rim * (1 - dunk) * .23,
      layup: rim * (1 - dunk) * .49,
      dunk: rim * dunk,
      midrange: middle * .63,
      longMidrange: middle * .28,
      fadeaway: middle * .09 + post * .16,
      postShot: post * (center ? .54 : .66),
      hook: post * (center ? .30 : .18),
    }),
    ...allocate(threeBudget, {
      corner3: (1 - selfCreated) * (guard ? .24 : .32),
      aboveBreak3: (1 - selfCreated) * .31,
      catchAndShoot3: (1 - selfCreated) * (guard ? .45 : .37),
      pullUp3: selfCreated * .76,
      stepback: selfCreated * .24,
    }),
  };

  const handling = dial(14 + rates.astPct * 2.0 + (guard ? 7 : center ? -12 : 0));
  const drives = dial(12 + 28 * scorer + 21 * creator + 21 * contact - (center ? 22 : big ? 10 : 0));
  t.ballDominance = dial(12 + (rates.usgPct - 10) * 2.4 + rates.astPct * .45);
  player.ballHandlerPriority = dial(16 + rates.astPct * 1.45 + Math.max(0, rates.usgPct - 18) * .65 - (center ? 7 : 0));
  Object.assign(t.role, {
    primaryBallHandler: handling,
    secondaryBallHandler: dial(12 + handling * .78),
    tertiaryBallHandler: dial(12 + handling * .55),
    pnrBallHandler: dial(10 + handling * .68 + 11 * scorer - (center ? 13 : 0)),
    pnrScreener: dial(10 + (center ? 62 : big ? 47 : 9) + 13 * glass),
    isolation: dial(4 + scorer * (58 + 20 * creator)),
    shotCreator: dial(9 + 60 * scorer + 22 * creator),
    spotUpShooter: dial(100 * spotUp),
    catchAndShoot: dial(95 * threeShare * (1 - .62 * selfCreated)),
    postUp: dial(post * 245),
    cutter: dial(16 + 26 * (1 - creator) + 25 * rim),
    transitionFinisher: dial(16 + 41 * rim + drives * .15),
    offensiveRebounder: dial(rates.orbPct * 6.5),
  });
  Object.assign(t.passing, {
    passFrequency: dial(31 + rates.astPct * 1.22 - Math.max(0, rates.usgPct - 27) * .5),
    assistCreation: dial(18 + rates.astPct * 1.45),
    pickAndRollPass: dial(16 + 57 * creator + (guard ? 9 : 0)),
    driveAndKick: dial(14 + creator * 52 + drives * .17),
    kickout: dial(18 + creator * 50),
  });
  Object.assign(t.driving, {
    driveFrequency: drives,
    driveLeft: 50,
    driveRight: 50,
    attackCloseout: dial(13 + drives * .75 + 17 * spotUp),
    transitionDrive: dial(15 + drives * .71),
    contactFinish: dial(20 + contact * 62),
    driveAndKick: t.passing.driveAndKick,
    kickout: t.passing.kickout,
    pullUpAfterDrive: dial(14 + 52 * selfCreated + 23 * threeShare),
  });
  return measured ? threeShare : undefined;
}
