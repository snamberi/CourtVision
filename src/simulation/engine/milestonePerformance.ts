import type { PlayerSeason } from '../types';
import { RNG } from './rng';

export interface MilestonePerformance {
  usage: number;
  threeWeight: number;
  streak: number;
  baseUsage: number;
}

export function createPlayerPerformance(specialist: boolean, rng: RNG): MilestonePerformance {
  const greenLight = specialist && rng.chance(0.025);
  const usage = greenLight ? 2.6 : specialist ? -0.09 : -0.025;
  const threeWeight = greenLight ? 4 : specialist ? 0.95 : 1;
  return { usage, threeWeight, streak: 0, baseUsage: usage };
}

/** Game-local form. The separate seed stream leaves the standard engine's draw order alone. */
export function createMilestonePerformance(players: PlayerSeason[], seed: number, allowsThrees: boolean) {
  const rng = new RNG(seed ^ 0x3c6ef372);
  const active = new Map<string, MilestonePerformance>();
  for (const player of players) {
    const tendencies = player.tendencies.shot;
    const threes = tendencies.corner3 + tendencies.aboveBreak3 + tendencies.pullUp3 + tendencies.catchAndShoot3;
    const share = threes / Math.max(1, Object.values(tendencies).reduce((sum, weight) => sum + weight, 0));
    const specialist = allowsThrees && player.attributes.offense.threePoint >= 88 && share >= 0.24;
    active.set(player.playerId, createPlayerPerformance(specialist, rng));
  }
  return active;
}

/** Makes earn more opportunities. Misses cool the hand without modifying shot accuracy or ratings. */
export function recordMilestoneShot(player: MilestonePerformance, made: boolean) {
  player.streak = made ? Math.min(6, player.streak + 1) : Math.max(0, player.streak - 2);
  const hot = Math.max(0, player.streak - 2);
  player.usage = player.baseUsage + hot * 0.16;
}
