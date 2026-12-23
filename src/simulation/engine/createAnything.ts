export const CREATE_ANYTHING_BASE_CAP = 120;
export const EXTENDED_CAREER_RATING_MAX = 500;

/** Extra power from an unlocked raw rating. The curve gives 250 a sizable leap and keeps growing up to 500. */
export function createAnythingPower(rating = CREATE_ANYTHING_BASE_CAP): number {
  if (rating <= CREATE_ANYTHING_BASE_CAP) return 0;
  const progress = (rating - CREATE_ANYTHING_BASE_CAP) / (EXTENDED_CAREER_RATING_MAX - CREATE_ANYTHING_BASE_CAP);
  return Math.sqrt(Math.min(1, progress));
}

const overCapCache = new WeakMap<object, boolean>();
const MEASUREMENT = /(Inches|Lbs)$/;
/**
 * Unlocked Create Anything ratings only change how a player is rated and played once a rating goes past the
 * normal 120 cap. At or under it, the player plays exactly like a regular Career player.
 */
export function usesExtendedRatings(player: { extendedCareerRatings?: true; attributes: object }): boolean {
  if (!player.extendedCareerRatings) return false;
  const cached = overCapCache.get(player.attributes);
  if (cached != null) return cached;
  let over = false;
  // Body measurements (height, weight, wingspan, reach) aren't ratings.
  const visit = (v: unknown, key = '') => {
    if (over || MEASUREMENT.test(key)) return;
    if (typeof v === 'number') { if (v > CREATE_ANYTHING_BASE_CAP) over = true; }
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) visit(x, k);
  };
  visit(player.attributes);
  overCapCache.set(player.attributes, over);
  return over;
}
