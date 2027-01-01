import { CATEGORIES, MEASUREMENTS } from '../career/categories';
import { DEFENSE_HINTS, OFFENSE_HINTS } from '../simulation/hints';
import type { PlayerSeason } from '../simulation/types';
import type { RatingGroup } from './RatingGroupsEditor';

/* Every rating of a player in Career Mode's groups, for Edit Player and god mode's makers. */

/** Ratings in Career Mode's groups (Three-Point, Playmaking, ...); anything no group covers goes under Other. */
const GROUPS: RatingGroup[] = CATEGORIES.filter(c => c.id !== 'size').map(c => ({
  id: c.id, name: c.name, blurb: c.blurb, paths: c.fields.filter(([, k]) => !MEASUREMENTS.has(k)).map(([g, k]) => `${g}.${k}`),
}));
const GROUPED = new Set(GROUPS.flatMap(g => g.paths));
export const RATING_HINTS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(OFFENSE_HINTS).map(([k, v]) => [`offense.${k}`, v])),
  ...Object.fromEntries(Object.entries(DEFENSE_HINTS).map(([k, v]) => [`defense.${k}`, v])),
};
export function ratingGroups(season: PlayerSeason): RatingGroup[] {
  const other = (['physical', 'offense', 'defense', 'mental'] as const).flatMap(g => Object.entries(season.attributes[g])
    .filter(([k, v]) => typeof v === 'number' && !MEASUREMENTS.has(k) && !GROUPED.has(`${g}.${k}`)).map(([k]) => `${g}.${k}`));
  return other.length ? [...GROUPS, { id: 'other', name: 'Other', blurb: 'Everything else.', paths: other }] : GROUPS;
}
export function withRatings(season: PlayerSeason, paths: string[], v: number): PlayerSeason['attributes'] {
  const attributes = { physical: { ...season.attributes.physical }, offense: { ...season.attributes.offense }, defense: { ...season.attributes.defense }, mental: { ...season.attributes.mental } };
  for (const path of paths) {
    const [g, k] = path.split('.') as [keyof typeof attributes, string];
    (attributes[g] as unknown as Record<string, number>)[k] = v;
  }
  return attributes;
}
