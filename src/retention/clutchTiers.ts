/** Clutch Calls difficulty (Update 51). Normal: four of five right for 5 Ranked points. Pro: all five right for 8. */
export type ClutchTier = 'normal' | 'pro';
export const CLUTCH_TIERS: Record<ClutchTier, { label: string; need: number; points: number }> = {
  normal: { label: 'Normal', need: 4, points: 5 }, pro: { label: 'Pro', need: 5, points: 8 },
};
