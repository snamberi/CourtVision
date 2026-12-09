import type { BoostKind, PlayerBoost } from '../cloud/devRewards';

let grants: readonly PlayerBoost[] = [];

export function setDevBoosts(boosts: readonly PlayerBoost[]): void {
  grants = boosts;
}

/** New eligible runs use the strongest active grant for each ability. */
export function getDevBoosts(now = Date.now()): Record<BoostKind, number> {
  const strongest = { luck: 0, ovr: 0, respin: 0, comeback: 0, extra_pick: 0, shield: 0 };
  for (const grant of grants) {
    if (grant.expires_at === null || Date.parse(grant.expires_at) > now) {
      strongest[grant.kind] = Math.max(strongest[grant.kind], grant.amount);
    }
  }
  return strongest;
}
