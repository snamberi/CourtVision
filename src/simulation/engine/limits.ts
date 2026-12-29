import { getBadgeById } from '../badges';

/** Body measurements (height, weight, wingspan, reach) aren't ratings. */
const MEASUREMENT = /(Inches|Lbs)$/;
const past99 = (v: unknown, key = ''): boolean => MEASUREMENT.test(key) ? false
  : typeof v === 'number' ? v > 99 : !!v && typeof v === 'object' && Object.entries(v).some(([k, x]) => past99(x, k));
const known = new WeakMap<object, boolean>();

/**
 * God mode plays a normal league's games. Only a player it pushed past the normal limits, with a rating over 99 or an
 * experimental badge, plays by those open-ended numbers instead.
 */
export function breaksLimits(player: { badges?: string[]; attributes: object }): boolean {
  let over = known.get(player.attributes);
  if (over == null) { over = past99(player.attributes); known.set(player.attributes, over); }
  // A badge the game doesn't come with was made in god mode.
  return over || !!player.badges?.some(id => { const badge = getBadgeById(id); return !badge || badge.category === 'experimental'; });
}
