import type { League } from '../simulation/league';
import type { PlayerSeason } from '../simulation/types';
import { CATEGORIES, type CategoryId } from './categories';
import type { Prime } from './create';
import { universeChapterList } from './universe';

/*
 * Family legacy (Update 51): the next Universe generation can be the son or daughter of one of your retired Universe
 * players. The child takes the family name and a small head start in the parent's three best skills (+2 each,
 * never past 99). Size and body stay as you built them.
 */
export interface UniverseParent { playerId: string; season?: PlayerSeason }
export const FAMILY_BONUS = 2;
const SKILLS = CATEGORIES.filter(c => c.id !== 'size' && c.id !== 'body');

export function universeParents(league: League | undefined): UniverseParent[] {
  if (!league) return [];
  return universeChapterList(league.universe).filter(c => c.retired).map(c => ({
    playerId: c.playerId,
    season: league.retiredPlayers?.find(r => r.playerId === c.playerId)?.finalSeasonData,
  }));
}

const read = (s: PlayerSeason, group: string, key: string) => {
  const v = (s.attributes as unknown as Record<string, Record<string, unknown>>)[group]?.[key];
  return typeof v === 'number' ? v : 0;
};

/** The parent's three best skill categories, by the average of their ratings. */
export function familyStrengths(parent: PlayerSeason | undefined): CategoryId[] {
  if (!parent) return [];
  return SKILLS.map(c => ({ id: c.id, avg: c.fields.reduce((sum, [g, k]) => sum + read(parent, g, k), 0) / c.fields.length }))
    .sort((a, b) => b.avg - a.avg).slice(0, 3).map(c => c.id);
}

export function inheritPrime(prime: Prime, parent: PlayerSeason | undefined): Prime {
  const best = familyStrengths(parent);
  if (!best.length) return prime;
  const next = structuredClone(prime);
  for (const id of best) for (const k of Object.keys(next[id] ?? {})) next[id][k] = Math.min(99, next[id][k] + FAMILY_BONUS);
  return next;
}

/** Keep the child's first name and take the parent's family name ("Jalen Okafor" + "Tre Moore" = "Jalen Moore"). */
export function childName(name: string, parentId: string): string {
  const first = name.trim().split(/\s+/)[0] || 'Junior';
  const family = parentId.trim().split(/\s+/).slice(1).join(' ');
  return family ? `${first} ${family}` : first;
}
