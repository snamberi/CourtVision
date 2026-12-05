export const CREATE_ANYTHING_BASE_CAP = 120;
export const EXTENDED_CAREER_RATING_MAX = 500;

/** Extra power from an unlocked raw rating. The curve gives 250 a sizable leap and keeps growing up to 500. */
export function createAnythingPower(rating = CREATE_ANYTHING_BASE_CAP): number {
  if (rating <= CREATE_ANYTHING_BASE_CAP) return 0;
  const progress = (rating - CREATE_ANYTHING_BASE_CAP) / (EXTENDED_CAREER_RATING_MAX - CREATE_ANYTHING_BASE_CAP);
  return Math.sqrt(Math.min(1, progress));
}
