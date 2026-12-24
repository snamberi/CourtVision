/* Small, dependency-free facts about the built-in NBA history dataset (safe to import from the main bundle;
 * the loader in nbaHistoryData.ts pulls in the decompressor and is loaded on demand). */

export const NBA_HISTORY_DATASET = 'nba-history.v2';
export const CURRENT_HISTORICAL_ATTRIBUTES = 'season-v4';
/**
 * The card games (League Hunt, 82–0, PvP, Battles, Survival) keep the ratings their difficulty and shared boards were
 * built on, so a score made last week and one made today stay comparable. Leagues use the current ratings.
 */
export const CARD_HISTORICAL_ATTRIBUTES = 'season-v3';
/** Models whose tendencies follow the recorded shot and usage profile. */
export const recordsTendencies = (model: string | undefined) => model === CURRENT_HISTORICAL_ATTRIBUTES || model === CARD_HISTORICAL_ATTRIBUTES;
/** 'stats' | 'stats-same' | 'draft-slot' | 'default' (+ 'interpolated' in play; 'legacy' for leagues made with the first data version). */
export type RatingSource = string;

/** Human label for a rating's provenance. Every rating is Court Vision's own estimate from statistics. */
export function ratingSourceLabel(source: RatingSource): string {
  switch (source) {
    case 'stats': return 'Court Vision estimate from the previous season\'s statistics';
    case 'stats-same': return 'Court Vision estimate from that season\'s statistics (debut or return)';
    case 'interpolated': return 'Interpolated between two seasons with statistics (he did not play in between)';
    case 'draft-slot': return 'CourtVision estimate from draft position';
    case 'default': return 'Default estimate (no statistics available)';
    default: return 'Rating from an earlier data version, converted to Court Vision\'s scale';
  }
}
/** Short tag shown next to a rating. */
export const ratingSourceTag = (source: RatingSource) =>
  source === 'interpolated' ? 'Interpolated' : source === 'stats' || source === 'stats-same' ? 'From stats' : source === 'draft-slot' || source === 'default' ? 'Estimated' : 'Legacy';
