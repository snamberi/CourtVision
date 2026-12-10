export type BoostKind = 'luck' | 'ovr' | 'respin' | 'comeback' | 'extra_pick' | 'shield';
export interface PlayerBoost {
  id?: string;
  kind: BoostKind;
  amount: number;
  expires_at: string | null;
  revoked_at?: string | null;
}

export const ABILITY_BOOSTS: Record<BoostKind, { name: string; description: string; icon: string }> = {
  luck: { name: 'Lucky Streak', description: 'Extra luck on eligible solo runs and Career wheel rolls.', icon: 'wheel' },
  ovr: { name: 'Spin Power', description: 'Adds OVR to players pulled in solo modes and boosts Career wheel rolls.', icon: 'up' },
  respin: { name: 'Eternal Spin', description: 'Start a new Career wheel run with an extra respin.', icon: 'star' },
  comeback: { name: 'Second Wind', description: 'Start a new solo League Hunt with an extra life.', icon: 'heart' },
  extra_pick: { name: 'Extra Pick', description: 'Get another draft reroll in solo 82–0.', icon: 'cards' },
  shield: { name: 'Iron Will', description: 'Start a new solo Survival run with an extra shield.', icon: 'shield' },
};

export function describeAbilityBoost(grant: Pick<PlayerBoost, 'kind' | 'amount'>): string {
  const { name } = ABILITY_BOOSTS[grant.kind];
  if (grant.kind === 'luck') return `${name} +${grant.amount.toLocaleString()}%`;
  if (grant.kind === 'ovr') return `${name} +${grant.amount} OVR`;
  return name;
}

export function abilityBoostIsActive(grant: PlayerBoost, now = Date.now()): boolean {
  return !grant.revoked_at && (grant.expires_at === null || Date.parse(grant.expires_at) > now);
}

let grants: readonly PlayerBoost[] = [];

export function setDevBoosts(boosts: readonly PlayerBoost[]): void {
  grants = boosts;
}

/** New eligible runs use the strongest active grant for each ability. */
export function getDevBoosts(now = Date.now()): Record<BoostKind, number> {
  const strongest = { luck: 0, ovr: 0, respin: 0, comeback: 0, extra_pick: 0, shield: 0 };
  for (const grant of grants) {
    if (abilityBoostIsActive(grant, now)) {
      strongest[grant.kind] = Math.max(strongest[grant.kind], grant.amount);
    }
  }
  return strongest;
}
