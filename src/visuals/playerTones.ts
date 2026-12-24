import { mix } from './playerSprite';

/*
 * The colour ramps every character is painted with. Shadows are multiplied rather than mixed towards black, so skin
 * turns warmer and cloth turns cooler as it leaves the light, on every tone from very light to very dark.
 */

export const TONE_INK = '#100b12';
type Tint = readonly [r: number, g: number, b: number];

const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
function multiply(hex: string, tint: Tint): string {
  return '#' + channels(hex).map((c, i) => Math.round(c * tint[i]).toString(16).padStart(2, '0')).join('');
}
/** Perceived brightness, 0 to 1. */
export function brightness(hex: string): number {
  const [r, g, b] = channels(hex);
  return (r * .299 + g * .587 + b * .114) / 255;
}

type SkinHairTone = (skin: string, hair: string) => string;
/** Every head colour as a function of skin and hair, so patterned skin and hair can follow the same shading. */
export const HEAD_TONES = {
  skin: s => s,
  skinLight: s => brightness(s) < .3 ? mix(s, '#d98f5c', .24) : mix(s, '#ffe3b8', .34),
  skinShade: s => multiply(s, brightness(s) < .3 ? [.76, .68, .7] : [.82, .71, .68]),
  skinDeep: s => multiply(s, brightness(s) < .3 ? [.55, .46, .5] : [.62, .47, .46]),
  lip: s => mix(s, '#a8383f', brightness(s) < .3 ? .3 : .34),
  blush: s => mix(s, '#a8383f', .12),
  line: s => mix(s, TONE_INK, brightness(s) < .3 ? .72 : .66),
  // Black hair has nothing darker to fall back on: its own colour is the shadow, and the volume comes from cool light.
  hairDeep: (_, h) => multiply(h, [.5, .48, .56]),
  hairShade: (_, h) => brightness(h) < .12 ? h : multiply(h, [.74, .7, .74]),
  hair: (_, h) => h,
  hairMid: (_, h) => brightness(h) < .12 ? mix(h, '#8d86a6', .15) : h,
  hairLight: (_, h) => brightness(h) < .12 ? mix(h, '#9a92b2', .3) : mix(h, '#ffe9c4', .24),
  hairShine: (_, h) => brightness(h) < .12 ? mix(h, '#aaa3c4', .47) : mix(h, '#fff3d6', .46),
  fade: (s, h) => mix(h, s, .5),
  stubble: (s, h) => mix(h, s, .62),
  shadow: (s, h) => mix(h, s, .74),
  shadowLight: (s, h) => mix(h, s, .85),
  brow: (s, h) => brightness(h) > .45 ? mix(multiply(h, [.62, .52, .45]), s, .12) : mix(multiply(h, [.8, .8, .8]), s, brightness(s) < .3 ? .06 : .14),
} satisfies Record<string, SkinHairTone>;

export type HeadTone = keyof typeof HEAD_TONES;
export type HeadPalette = Record<HeadTone, string>;
/** Long rosters reuse a handful of skin, hair and team colours, so each palette is mixed once. */
function remember<T>(cache: Map<string, T>, key: string, make: () => T): T {
  let hit = cache.get(key);
  if (!hit) { if (cache.size > 400) cache.clear(); hit = make(); cache.set(key, hit); }
  return hit;
}
const heads = new Map<string, HeadPalette>(), cloths = new Map<string, ClothPalette>();
export function headPalette(skin: string, hair: string): HeadPalette {
  return remember(heads, skin + hair, () => Object.fromEntries(Object.entries(HEAD_TONES).map(([name, tone]) => [name, (tone as SkinHairTone)(skin, hair)])) as HeadPalette);
}

export interface ClothPalette { deep: string; shade: string; base: string; light: string; shine: string }
/** A jersey or shoe colour from its deepest fold to its brightest edge. White kits shade to cool grey, black kits lift to slate. */
export const clothPalette = (base: string): ClothPalette => remember(cloths, base, () => mixCloth(base));
function mixCloth(base: string): ClothPalette {
  const b = brightness(base);
  if (b < .14) return { base, deep: multiply(base, [.45, .45, .5]), shade: multiply(base, [.7, .7, .75]), light: mix(base, '#8f97b5', .2), shine: mix(base, '#a9b0cc', .38) };
  if (b > .8) return { base, deep: multiply(base, [.64, .67, .76]), shade: multiply(base, [.82, .84, .91]), light: mix(base, '#ffffff', .55), shine: '#ffffff' };
  return { base, deep: multiply(base, [.5, .47, .58]), shade: multiply(base, [.74, .71, .8]), light: mix(base, '#fff1d8', .17), shine: mix(base, '#fff1d8', .36) };
}
