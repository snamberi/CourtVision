import type { PlayerSeason } from '../types';
import { hashOf } from '../hometown';
import type { RNG } from './rng';
import type { AggregatedFlags } from './effective';

export type InjurySeverity = 'minor' | 'moderate' | 'severe';

export interface InjuryOutcome {
  occurred: boolean;
  severity?: InjurySeverity;
  recoveryGamesEstimate?: number;
}

/**
 * Rolls for an injury on a single possession for one on-court player. Kept
 * deliberately rare (this fires up to ~10 times per possession across a full
 * game) — tuned so a full 82-game season produces a plausible handful of
 * injuries per team, not one every game.
 */
/**
 * An injury-prone player: a regular who has missed a third of his games over the last seasons, or one in eight
 * made-up players. Remembered while the season object lives, because every possession asks.
 */
const prone = new WeakMap<PlayerSeason, boolean>();
export function isInjuryProne(p: PlayerSeason): boolean {
  let known = prone.get(p);
  if (known == null) {
    const regular = (p.careerHistory ?? []).slice(-5).filter(c => c.stats.gamesPlayed > 0 && c.stats.minutes / c.stats.gamesPlayed >= 20);
    known = !p.careerPlayer && (p.real || p.importedFrom ? regular.length >= 3 && regular.reduce((n, c) => n + c.stats.gamesPlayed, 0) / regular.length <= 52 : p.source === 'generated' && hashOf(`${p.playerId}|glass`) % 8 === 0);
    prone.set(p, known);
  }
  return known;
}
/** The league's say in who gets hurt: how much a fragile body counts, and how much durability does (50 is normal). */
export const bodyFor = (rules: { injuryProneImpact?: number; durabilityAttributeImpact?: number } | undefined, p: PlayerSeason): [durability: number, injuryRisk: number] => {
  const durability = p.attributes.physical.durability;
  return [durability < 60 ? Math.max(0, 60 - (60 - durability) * (rules?.durabilityAttributeImpact ?? 50) / 50) : durability, p.development.injuryRisk + (isInjuryProne(p) ? 45 * (rules?.injuryProneImpact ?? 50) / 50 : 0)];
};

export function rollInjury(
  fatigueLevel: number,
  durability: number,
  injuryRisk: number,
  frequencyMultiplier: number,
  flags: AggregatedFlags,
  rng: RNG,
  exposures = 1,
): InjuryOutcome {
  if (flags.noInjury) return { occurred: false };

  let probability = 0.00012 * frequencyMultiplier;
  probability *= 1 + fatigueLevel * 1.5;
  probability *= 1 + Math.max(0, 60 - durability) * 0.01;
  probability *= 1 + injuryRisk * 0.01;
  // A body past 99 (Career Mode) rarely breaks down: half the risk at 110.
  probability *= 1 - 0.5 * Math.min(1, Math.max(0, (durability - 99) / 11));

  const gameRisk = exposures !== 1 ? -Math.expm1(exposures * Math.log1p(-Math.min(1, probability))) : probability;
  if (!rng.chance(gameRisk)) return { occurred: false };

  const roll = rng.next();
  const severity: InjurySeverity = roll < 0.6 ? 'minor' : roll < 0.9 ? 'moderate' : 'severe';
  const recoveryGamesEstimate = severity === 'minor' ? 1 + rng.nextInt(3) : severity === 'moderate' ? 5 + rng.nextInt(6) : 15 + rng.nextInt(16);

  return { occurred: true, severity, recoveryGamesEstimate };
}
