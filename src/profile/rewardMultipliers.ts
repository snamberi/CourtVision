export type MultiplierKind = 'luck' | 'xp' | 'gems' | 'coins';

export interface RewardMultiplier {
  id: string;
  kind: MultiplierKind;
  factor: number;
  starts_at: string;
  expires_at: string | null;
  event_key: string | null;
}

export const MULTIPLIER_LABELS: Record<MultiplierKind, string> = { luck: 'Luck', xp: 'XP', gems: 'Gem', coins: 'Coin' };
export const MAX_COMBINED_MULTIPLIER = 1000;
export const REWARD_XP_EVENT = 'courtvision:reward-xp';
let grants: readonly RewardMultiplier[] = [];
let bonusXp = 0;

export function setRewardSchedule(boosts: readonly RewardMultiplier[], xp: number): void {
  grants = boosts;
  noteRewardXp(xp);
}

export function clearRewardSchedule(): void {
  grants = [];
  if (bonusXp) {
    bonusXp = 0;
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(REWARD_XP_EVENT));
  }
}

export const rewardBonusXp = () => bonusXp;
export function noteRewardXp(xp: number): void {
  if (!Number.isSafeInteger(xp) || xp <= bonusXp) return;
  bonusXp = xp;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(REWARD_XP_EVENT));
}

export function multiplierIsActive(boost: RewardMultiplier, now = Date.now()): boolean {
  return Date.parse(boost.starts_at) <= now && (boost.expires_at === null || now < Date.parse(boost.expires_at));
}

export function combinedRewardMultiplier(boosts: readonly RewardMultiplier[], kind: MultiplierKind, now = Date.now()): number {
  let factor = 1;
  for (const boost of boosts) {
    if (boost.kind === kind && multiplierIsActive(boost, now)) {
      factor = Math.min(MAX_COMBINED_MULTIPLIER, factor * boost.factor);
    }
  }
  return Math.round(factor * 1e8) / 1e8;
}
export function rewardMultiplier(kind: MultiplierKind, now = Date.now()): number {
  return combinedRewardMultiplier(grants, kind, now);
}
