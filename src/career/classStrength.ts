import type { DraftProspect } from '../simulation/gm';

/*
 * Draft class strength for the next Universe generation (Update 51): a thin class is a little weaker, a loaded one a
 * little stronger. Skills move by 3 and potential by 5; body measurements and the class size don't change.
 */
export type ClassStrength = 'thin' | 'normal' | 'loaded';
export const CLASS_STRENGTHS: { id: ClassStrength; label: string; blurb: string }[] = [
  { id: 'thin', label: 'Thin', blurb: 'Fewer stars to compete with for minutes and awards.' },
  { id: 'normal', label: 'Normal', blurb: 'The class the league generated.' },
  { id: 'loaded', label: 'Loaded', blurb: 'More future stars, so every pick and award is harder.' },
];
const SKILL = 3, POTENTIAL = 5;
const clamp = (v: number) => Math.max(1, Math.min(99, v));

function shift(group: Record<string, unknown>, by: number) {
  for (const [k, v] of Object.entries(group)) if (typeof v === 'number') group[k] = clamp(Math.round(v + by));
}

export function applyClassStrength(draftClass: DraftProspect[], strength: ClassStrength, keepId?: string): DraftProspect[] {
  if (strength === 'normal') return draftClass;
  const sign = strength === 'loaded' ? 1 : -1;
  return draftClass.map(p => {
    if (p.playerId === keepId) return p;
    const season = structuredClone(p.trueSeason);
    const a = season.attributes as unknown as Record<string, Record<string, unknown>>;
    for (const group of ['offense', 'defense', 'mental']) if (a[group]) shift(a[group], sign * SKILL);
    if (season.development) season.development = { ...season.development, potential: Math.max(1, season.development.potential + sign * POTENTIAL) };
    return { ...p, trueSeason: season, scoutedPotential: Math.max(1, p.scoutedPotential + sign * POTENTIAL) };
  });
}
