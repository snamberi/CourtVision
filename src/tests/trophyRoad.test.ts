import { describe, it, expect } from 'vitest';
import { TROPHY_ROAD, TROPHY_STEP, TROPHY_MAX, TITLE_COLORS, trophyParts, packColors, unpackColors } from '../profile/trophyRoad';
import { ICONS, NAME_COLORS, SPRITES, colorCss } from '../profile/cosmetics';
import { THEME_BY_ID, type ThemeId } from '../theme/themes';
import { FRAMES, FLOORS, unlockOpen } from '../profile/profile';

describe('Trophy Road', () => {
  it('has a reward at every 5,000 trophies up to 200,000, then every 50,000 to 750,000, each one defined', () => {
    const stops = [...new Set(TROPHY_ROAD.map(([t]) => t))];
    expect(stops).toEqual([...Array.from({ length: 200_000 / TROPHY_STEP }, (_, i) => (i + 1) * TROPHY_STEP), ...Array.from({ length: (TROPHY_MAX - 200_000) / 50_000 }, (_, i) => 250_000 + i * 50_000)]);
    expect(TROPHY_MAX).toBe(750_000);
    for (const [, kind, id] of TROPHY_ROAD) {
      if (kind === 'icon') { const d = ICONS.find(i => i.id === id); expect(d, id).toBeDefined(); expect(d!.anim, id).toBeDefined(); expect(SPRITES[d!.base], id).toBeDefined(); }
      if (kind === 'color') expect(NAME_COLORS.find(c => c.id === id)?.anim, id).toBeDefined();
      if (kind === 'titleColor') expect(TITLE_COLORS.find(c => c.id === id), id).toBeDefined();
      if (kind === 'look') expect(THEME_BY_ID.get(id as ThemeId), id).toBeDefined();
    }
  });
  it('packs the name and title colours into the 20-character profile field, and old values still read', () => {
    for (const c of NAME_COLORS) for (const t of TITLE_COLORS) expect(packColors(c.id, t.id).length, `${c.id}|${t.id}`).toBeLessThanOrEqual(20);
    expect(unpackColors('gold|fire')).toEqual({ color: 'gold', titleColor: 'fire' });
    expect(unpackColors('gold')).toEqual({ color: 'gold', titleColor: 'plain' });
    expect(colorCss('gold|fire')).toBe(colorCss('gold'));
    expect(packColors('gold', 'plain')).toBe('gold');
    expect(packColors('ranked-pass-blacklight', 'plain')).toBe('rp-blacklight');
    expect(unpackColors(packColors('ranked-pass-spectrum', 'fire'))).toEqual({ color: 'ranked-pass-spectrum', titleColor: 'fire' });
    expect(colorCss('rp-blacklight')).toBe(colorCss('ranked-pass-blacklight'));
  });
  it('counts trophies from the records the modes keep', () => {
    const store: Record<string, string> = {
      'cv-hunt-records': JSON.stringify({ runs: 2, wins: 1, bestStop: 10 }),
      'cv-legend-records': JSON.stringify({ jazz98: { best: 1000, stars: 3, attempts: 1 } }),
    };
    const parts = trophyParts(k => store[k] ?? null);
    expect(parts.find(p => p.id === 'hunt')!.trophies).toBe(2 * 80 + 1800);
    expect(parts.find(p => p.id === 'legend')!.trophies).toBe(3 * 350);
  });
  it('carries ten share-card frames and ten court floors, each opening at its stop', () => {
    const frames = TROPHY_ROAD.filter(([, k]) => k === 'frame'), floors = TROPHY_ROAD.filter(([, k]) => k === 'floor');
    expect(frames).toHaveLength(10); expect(floors).toHaveLength(10);
    for (const [t, , id] of frames) expect(FRAMES.find(f => f.id === id)?.trophies, id).toBe(t);
    for (const [t, , id] of floors) expect(FLOORS.find(f => f.id === id)?.trophies, id).toBe(t);
    expect(unlockOpen(FRAMES.find(f => f.id === 'diamond')!, 1, 15_000)).toBe(true);
    expect(unlockOpen(FRAMES.find(f => f.id === 'diamond')!, 750, 14_999)).toBe(false);
  });
});
