/*
 * Jersey patterns and painted courts for a Franchise team. Three jerseys and the plain floor are free; the rest are
 * bought once with coins and can then be used by any team you run, in every save. They are only paint: nothing here
 * touches ratings, crowds or money.
 */
export type FreeJerseyStyle = 'classic' | 'stripe' | 'split';
export type JerseyStyle = FreeJerseyStyle | 'pinstripe' | 'hoops' | 'sash' | 'chevron' | 'sides' | 'checker' | 'waves' | 'bolt' | 'stars' | 'fade';
export type CourtDesignId = 'stripes' | 'rings' | 'diamonds' | 'rays' | 'peaks' | 'waves' | 'bolts' | 'skyline';
export interface TeamDesign<T extends string> { id: T; name: string; price: number; /** Its key in the relic save's cosmetics once bought; null is free. */ key: string | null }

const jersey = (id: JerseyStyle, name: string, price = 0): TeamDesign<JerseyStyle> => ({ id, name, price, key: price ? `team-jersey-${id}` : null });
const court = (id: CourtDesignId, name: string, price: number): TeamDesign<CourtDesignId> => ({ id, name, price, key: `team-court-${id}` });
export const JERSEY_DESIGNS: TeamDesign<JerseyStyle>[] = [
  jersey('classic', 'Classic'), jersey('stripe', 'Chest stripe'), jersey('split', 'Split panel'),
  jersey('pinstripe', 'Pinstripes', 800), jersey('hoops', 'Hoops', 800), jersey('sides', 'Side panels', 1000), jersey('sash', 'Sash', 1000), jersey('chevron', 'Chevron', 1000),
  jersey('checker', 'Checkers', 1200), jersey('waves', 'Waves', 1200), jersey('bolt', 'Lightning', 1500), jersey('stars', 'Stars', 1500), jersey('fade', 'Fade', 2000),
];
export const COURT_DESIGNS: TeamDesign<CourtDesignId>[] = [
  court('stripes', 'Stripes', 800), court('rings', 'Rings', 1000), court('diamonds', 'Diamonds', 1000), court('rays', 'Sunburst', 1200),
  court('peaks', 'Mountains', 1200), court('waves', 'Waves', 1200), court('bolts', 'Lightning', 1500), court('skyline', 'Skyline', 2000),
];
const JERSEYS = new Set<string>(JERSEY_DESIGNS.map(d => d.id)), COURTS = new Set<string>(COURT_DESIGNS.map(d => d.id));
export const isJerseyStyle = (v: unknown): v is JerseyStyle => typeof v === 'string' && JERSEYS.has(v);
export const isCourtDesign = (v: unknown): v is CourtDesignId => typeof v === 'string' && COURTS.has(v);
export const designOwned = (d: { key: string | null }, owned: readonly string[]) => !d.key || owned.includes(d.key);

const STARS: [number, number][] = [[4, 7], [19, 6], [4, 15], [18, 16], [11, 18], [12, 4]];
/** How much trim colour a jersey pattern puts on a spot of the shirt (0 to 1), on a 24 wide by 20 tall chest seen from the front. */
export function jerseyPattern(style: JerseyStyle | undefined, x: number, y: number): number {
  switch (style) {
    case 'pinstripe': return Math.floor(x) % 4 === 1 ? 0.75 : 0;
    case 'hoops': return y >= 4 && Math.floor((y - 4) / 3) % 2 === 1 ? 1 : 0;
    case 'sides': return x < 4 || x > 19 ? 1 : 0;
    case 'sash': return Math.abs(x + y * 1.15 - 22) < 3.4 ? 1 : 0;
    case 'chevron': { const v = y - (11.5 - Math.abs(x - 11.5)) * 0.65; return v >= 4 && v < 7.5 ? 1 : v >= 9 && v < 10.5 ? 1 : 0; }
    case 'checker': return y >= 11 && (Math.floor(x / 3) + Math.floor((y - 11) / 3)) % 2 === 0 ? 0.9 : 0;
    case 'waves': { const v = y - 12 - Math.sin(x / 2.1) * 1.5; return v < 0 ? 0 : v < 2 ? 1 : v < 3.6 ? 0 : 0.85; }
    case 'bolt': { const left = y < 9 ? 17 - y * 0.75 : y < 11 ? 9 : 19.5 - (y - 6) * 0.85; return x >= left && x < left + (y >= 9 && y < 11 ? 9 : 4.2) ? 1 : 0; }
    case 'stars': return STARS.some(([sx, sy]) => Math.abs(Math.floor(x) - sx) + Math.abs(Math.floor(y) - sy) <= 1) ? 1 : 0;
    case 'fade': { const k = (y - 6) / 13; return k <= 0 ? 0 : k > 0.85 ? 1 : (Math.floor(x) + Math.floor(y)) % 2 ? Math.min(1, k * 1.25) : k * 0.8; }
    default: return 0;
  }
}
/** The same pattern on the small court figures: which cells of a `cols` wide, 9 tall shirt are trim. */
export function jerseyPatternSmall(style: JerseyStyle | undefined, col: number, cols: number, row: number): boolean {
  if (style === 'pinstripe') return col % 3 === 1;
  if (style === 'stars') return (col === 2 && row === 3) || (col === cols - 3 && row === 2) || (col === 2 && row === 7) || (col === cols - 3 && row === 7);
  if (style === 'checker') return row >= 5 && (col + row) % 2 === 0;
  if (style === 'fade') return row >= 7 || (row >= 5 && (col + row) % 2 === 0);
  return jerseyPattern(style, col * 23 / Math.max(1, cols - 1), row * 2.3) >= 0.5;
}
