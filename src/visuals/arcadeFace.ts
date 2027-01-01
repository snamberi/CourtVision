import type { WardrobeRect as Rect } from './wardrobeFit';
import type { HeadView } from './arcadeHair';
import { PixelMask } from './pixelMask';
import { clothPalette, type ClothPalette } from './playerTones';

export const PLAYER_INK = '#100b12';
const RIM = '#343047', RIM_LIGHT = '#6d657b', IVORY = '#f4dcc0';
const LENSES = [[42, 13], [57, 11]] as const;

export const coversCrown = (hat: string | null | undefined) =>
  !!hat && /^(cap|capBack|beanie|beanieCuffed|skullCap|bucket|durag|propeller|santaHat|elfHat|chefHat|strawHat|wizardHat|witchHat|topHat|vikingHelmet|guardMask|pumpkinHead)$/.test(hat);

type Point = readonly [x: number, y: number];
/** Cloth over the skull: lit from the upper left, with knit ribs, panel seams or folds drawn by `weave`. */
function paintHat(r: Rect, mask: PixelMask, tone: ClothPalette, weave?: (x: number, y: number) => number) {
  const ramp = [tone.deep, tone.shade, tone.base, tone.light, tone.shine], [top] = mask.rows;
  mask.paint(r, (x, y) => {
    let level = 2.5 - (x - 47) * .05 - (y - top - 8) * .045;
    if (!mask.at(x + 1, y) || !mask.at(x + 2, y)) level -= .9;
    if (!mask.at(x, y - 1)) level += .6;
    level += weave?.(x, y) ?? 0;
    return ramp[Math.max(0, Math.min(4, Math.round(level)))];
  });
}
const shape = (points: readonly Point[]) => new PixelMask().shape(points);

/** Headwear follows the turn of the skull: it wraps the temples, sits low on the brow and casts a brim the right way. */
export function drawClassicHeadwear(r: Rect, id: string, color: string, hair: string, cut?: string, view: HeadView = 'angled') {
  const tone = clothPalette(color);
  if (id === 'headband' || id === 'headbandWide' || id === 'visor') {
    // Big hair pushes the band outwards.
    const extra = cut === 'afroLarge' ? 7 : cut === 'afroMedium' ? 5 : cut?.startsWith('dreads') || cut === 'boxBraids' ? 1
      : cut?.startsWith('afro') || cut === 'twists' || cut === 'curlyMedium' ? 2 : 0;
    const left = 33 - extra, right = (view === 'front' || view === 'back' ? 65 : 66) + extra, tall = id === 'headbandWide' ? 6 : 4;
    const drop = view === 'back' || view === 'front' ? 0 : 1, band = shape([[left, 19 + drop], [left + 5, 19], [right, 19], [right, 19 + tall], [left + 5, 19 + tall], [left, 19 + tall + drop]]);
    band.paint(r, (x, y) => !band.at(x, y + 1) ? tone.shade : right - x < 4 ? tone.shade : !band.at(x, y - 1) && x < 56 ? tone.light : tone.base);
    if (id === 'headbandWide') { r(view === 'angled' ? 52 : 47, 20, 4, 3, tone.light); r(view === 'angled' ? 53 : 48, 21, 2, 1, tone.deep); }
    if (id === 'visor') drawBrim(r, tone, view);
    return;
  }
  if (id === 'beanie' || id === 'beanieCuffed' || id === 'skullCap') {
    const tight = id === 'skullCap', top = tight ? 9 : 4, cuff = id === 'beanieCuffed' ? 6 : tight ? 2 : 4;
    const dome = shape([[32, 23], [32, 17], [35, top + 6], [41, top + 1], [47, top], [54, top], [61, top + 3], [65, top + 8], [67, 17], [67, 23]]);
    // Ribs gather towards the crown.
    paintHat(r, dome, tone, (x, y) => tight ? 0 : (Math.round((x - 49) / (.55 + Math.min(1, (y - top) / 14) * .6)) + 96) % 4 === 0 ? -.9 : 0);
    if (!tight) r(47, top, 4, 1, tone.shine);
    const fold = shape([[31, 23 - cuff + 1], [40, 23 - cuff], [60, 23 - cuff - 1], [68, 23 - cuff], [68, 23], [60, 23], [40, 24], [31, 24]]);
    paintHat(r, fold, id === 'beanieCuffed' ? { ...tone, base: tone.light, light: tone.shine, shade: tone.base, deep: tone.shade } : tone, (x, y) => (x % 3 === 0 ? -1 : 0) + (fold.at(x, y + 1) ? 0 : -1) - (tight ? .6 : 0));
    return;
  }
  if (id === 'bucket') {
    const dome = shape([[36, 19], [37, 12], [40, 7], [45, 5], [56, 5], [61, 8], [64, 13], [65, 19]]);
    paintHat(r, dome, tone, (x, y) => y === 17 || y === 8 && x > 40 && x < 61 ? -.8 : 0);
    const brim = shape([[35, 17], [66, 16], [74, 22], [75, 25], [64, 24], [49, 23], [36, 25], [27, 26], [28, 23]]);
    paintHat(r, brim, tone, (x, y) => brim.at(x, y + 1) ? (y % 3 === 0 ? -.6 : 0) - .2 : -1.4);
    return;
  }
  if (id === 'durag') {
    if (view !== 'front') {
      const tails = shape(view === 'back' ? [[46, 34], [52, 34], [53, 50], [49, 52], [45, 50]] : [[34, 24], [30, 26], [27, 36], [25, 43], [29, 45], [32, 38], [36, 30]]);
      paintHat(r, tails, tone, x => x % 3 === 0 ? -1 : -.3);
    }
    const dome = shape([[33, 28], [32, 19], [35, 13], [41, 9], [48, 8], [55, 8], [61, 11], [65, 16], [66, 22], [59, 20], [49, 20], [41, 22], [37, 27]]);
    paintHat(r, dome, tone, (x, y) => { const fold = Math.round(Math.hypot(x - 34, (y - 26) * 1.1)) % 6; return fold === 0 ? -1 : fold === 1 ? .7 : 0; });
    const band = shape([[33, 25], [40, 20], [49, 18], [59, 18], [66, 20], [66, 23], [59, 21], [49, 21], [41, 23], [35, 28]]);
    band.paint(r, (x, y) => band.at(x, y - 1) ? tone.shade : tone.light);
    return;
  }
  if (id === 'cap' || id === 'capBack') {
    const dome = shape([[32, 23], [32, 16], [35, 10], [41, 6], [48, 4], [55, 5], [61, 8], [65, 14], [67, 19], [67, 23]]);
    const back = id === 'capBack', seam = view === 'angled' ? 55 : 49;
    // Six stitched panels meet at the button.
    paintHat(r, dome, tone, (x, y) => { const t = (y - 5) / 18; return y > 5 && [seam, seam - 14 * t - 1, seam + 9 * t + 1].some(line => Math.round(line) === x) ? -1 : !dome.at(x, y + 1) || !dome.at(x, y + 2) ? -.8 : 0; });
    r(48, 3, 4, 2, tone.shade); r(48, 3, 3, 1, tone.light);
    const brimAway = back ? view !== 'back' : view === 'back';
    if (back && view !== 'back') {
      // The adjuster gap frames a tuft of hair over the brow.
      const x = view === 'angled' ? 51 : view === 'front' ? 44 : 57;
      r(x + 1, 16, 9, 1, tone.deep); r(x, 17, 11, 3, cut === 'bald' ? tone.deep : hair); r(x, 20, 11, 1, tone.light); r(x, 21, 11, 2, tone.base); r(x + 5, 20, 1, 3, tone.deep);
      if (view !== 'front') paintHat(r, shape([[34, 18], [34, 24], [27, 27], [23, 27], [23, 25], [28, 21]]), tone, (x2, y) => (x2 + y) % 5 === 0 ? -.6 : -.4);
    }
    if (!brimAway) drawBrim(r, tone, back ? 'front' : view);
    if (!back && view !== 'back') { const x = view === 'angled' ? 53 : view === 'front' ? 47 : 58; r(x, 13, 5, 5, tone.shine); r(x + 1, 14, 3, 3, tone.deep); r(x + 2, 14, 1, 3, tone.shine); }
  }
}

/** A curved peak with a stitched edge and its own shadow underneath. */
function drawBrim(r: Rect, tone: ClothPalette, view: HeadView) {
  if (view === 'back') return;
  const peak = shape(view === 'angled' ? [[48, 21], [54, 19], [65, 19], [73, 21], [77, 24], [76, 26], [68, 25], [58, 25], [48, 25]]
    : view === 'front' ? [[36, 21], [42, 19], [56, 19], [62, 21], [65, 25], [58, 27], [40, 27], [33, 25]]
      : [[54, 20], [66, 19], [76, 21], [80, 24], [79, 26], [68, 25], [55, 24]]);
  peak.paint(r, (x, y) => !peak.at(x, y + 1) ? tone.deep : !peak.at(x, y - 1) ? tone.light : !peak.at(x, y - 3) ? tone.base : tone.shade);
}

/** Stepped corners and an offset bridge fit the turn of the face. Clear lenses leave the eyes exposed. */
function lens(r: Rect, x: number, w: number, y: number, h: number, rim: string, tint?: string) {
  r(x + 2, y, w - 4, 1, rim); r(x + 1, y + 1, w - 2, 1, rim);
  r(x, y + 2, 1, h - 4, rim); r(x + w - 1, y + 2, 1, h - 4, rim);
  r(x + 1, y + h - 2, w - 2, 1, rim); r(x + 2, y + h - 1, w - 4, 1, rim);
  if (tint) r(x + 1, y + 2, w - 2, h - 4, tint);
}

export function drawArcadeEyewear(r: Rect, id: string) {
  switch (id) {
    case 'glasses':
      r(37, 29, 6, 2, RIM); r(54, 30, 3, 2, RIM);
      lens(r, 42, 13, 27, 12, RIM); lens(r, 57, 11, 27, 12, RIM);
      r(44, 27, 5, 1, RIM_LIGHT);
      return;
    case 'shades': case 'threeD': {
      const stereo = id === 'threeD';
      const rim = stereo ? IVORY : PLAYER_INK;
      const fill = stereo ? ['#c74355', '#4198ba'] : ['#383853', '#2d2d47'];
      r(37, 29, 6, 2, rim); r(54, 30, 3, 2, rim);
      LENSES.forEach(([x, w], i) => lens(r, x, w, 27, 12, rim, fill[i]));
      r(45, 30, 4, 2, stereo ? '#ed8590' : '#9794ad');
      return;
    }
    case 'goggles':
      r(37, 30, 6, 3, RIM); r(54, 30, 3, 3, RIM);
      lens(r, 42, 13, 26, 13, RIM, '#456779');
      lens(r, 57, 11, 26, 13, RIM, '#3b586e');
      r(44, 28, 5, 2, '#a1d1cf'); r(46, 30, 2, 1, '#a1d1cf');
      return;
    case 'skiGoggles': case 'snowGoggles': case 'lavaGoggles': {
      const [tint, light] = id === 'lavaGoggles' ? ['#9d3927', '#ffb274'] : id === 'skiGoggles' ? ['#a46937', '#f8ca83']
        : ['#416783', '#b6d9e4'];
      r(37, 29, 6, 3, RIM); r(43, 27, 23, 2, PLAYER_INK); r(42, 29, 26, 7, PLAYER_INK);
      r(44, 36, 10, 2, PLAYER_INK); r(57, 36, 9, 2, PLAYER_INK);
      r(44, 29, 22, 5, tint); r(45, 34, 8, 2, tint); r(58, 34, 7, 2, tint);
      r(45, 29, 8, 1, light); r(45, 30, 4, 2, light);
      return;
    }
    case 'monocle':
      lens(r, 57, 11, 27, 12, '#c29755'); r(59, 27, 4, 1, '#f7d189');
      r(67, 35, 1, 5, '#c29755'); r(65, 39, 2, 2, '#c29755'); return;
    case 'heartShades':
      r(40, 30, 4, 1, '#952d51'); r(53, 30, 4, 1, '#952d51');
      for (const [x, w] of LENSES) {
        r(x + 1, 27, 3, 2, '#ed6d94'); r(x + w - 4, 27, 3, 2, '#ed6d94');
        r(x, 29, w, 2, '#b94569'); r(x + 1, 31, w - 2, 1, '#b94569');
        r(x + 2, 32, w - 4, 1, '#b94569'); r(x + 3, 33, w - 6, 1, '#952d51');
        r(x + Math.floor((w - 2) / 2), 34, 2, 1, '#952d51');
      }
      return;
    case 'eyepatch':
      r(39, 27, 7, 2, RIM); r(52, 27, 13, 2, RIM); r(43, 28, 12, 8, PLAYER_INK);
      r(45, 36, 8, 2, PLAYER_INK); r(45, 29, 5, 2, RIM_LIGHT); return;
    case 'blindfold': {
      // A padded sleep mask with two sleepy lids stitched on.
      const pad = '#9fd0ef', edge = '#e6f6ff', fold = '#6fa3cc', stitch = '#2f4a78';
      r(33, 29, 8, 3, fold);
      r(42, 26, 24, 1, edge); r(40, 27, 28, 1, edge); r(39, 28, 30, 8, pad); r(39, 28, 1, 8, edge); r(40, 36, 13, 2, pad); r(58, 36, 10, 2, pad);
      r(41, 38, 10, 1, fold); r(59, 38, 7, 1, fold); r(66, 29, 3, 7, fold); r(53, 35, 5, 1, fold);
      for (const x of [42, 57]) {
        r(x, 30, 1, 2, stitch); r(x + 8, 30, 1, 2, stitch); r(x + 1, 31, 2, 2, stitch); r(x + 6, 31, 2, 2, stitch); r(x + 2, 32, 5, 1, stitch);
        r(x, 33, 1, 2, stitch); r(x + 3, 33, 1, 2, stitch); r(x + 5, 33, 1, 2, stitch); r(x + 8, 33, 1, 2, stitch);
      }
      return;
    }
    case 'cyberVisor': {
      // A tiny scoreboard: every lamp of the dot matrix shows, and the lit ones read 24:00.
      r(39, 27, 30, 11, PLAYER_INK); r(41, 28, 25, 1, '#4b5063'); r(35, 30, 5, 3, '#2b2f3d'); r(66, 28, 3, 9, '#2b2f3d');
      for (let y = 30; y < 35; y++) for (let x = 43; x < 65; x += 2) r(x, y, 1, 1, '#4a2f10');
      const lit = '#ffb52e', shapes = { two: ['###', '..#', '###', '#..', '###'], four: ['#.#', '#.#', '###', '..#', '..#'], zero: ['###', '#.#', '#.#', '#.#', '###'] };
      for (const [x, rows] of [[43, shapes.two], [48, shapes.four], [55, shapes.zero], [60, shapes.zero]] as const)
        rows.forEach((row, dy) => [...row].forEach((cell, dx) => { r(x + dx, 30 + dy, 1, 1, cell === '#' ? lit : PLAYER_INK); }));
      r(52, 31, 1, 1, lit); r(52, 33, 1, 1, lit);
      return;
    }
    case 'glitchVisor':
      r(40, 28, 28, 9, PLAYER_INK); r(42, 29, 23, 2, RIM);
      r(44, 31, 20, 2, '#72d9e2'); r(44, 33, 8, 1, '#a161a0');
      r(65, 29, 3, 6, RIM); return;
    case 'scouter': {
      // Clear frames underneath, with both amber lenses flipped up over the brow.
      r(37, 29, 6, 2, RIM); lens(r, 42, 13, 27, 12, RIM); lens(r, 57, 11, 27, 12, RIM); r(54, 30, 3, 2, RIM);
      for (const [x, w] of LENSES) {
        r(x + 1, 17, w - 2, 1, PLAYER_INK); r(x, 18, w, 7, PLAYER_INK); r(x + 1, 25, w - 2, 1, PLAYER_INK);
        r(x + 1, 18, w - 2, 7, '#f29a24'); r(x + 1, 22, w - 2, 3, '#c96a16'); r(x + 2, 19, 4, 2, '#ffd98a'); r(x + Math.floor(w / 2) - 1, 26, 3, 1, RIM_LIGHT);
      }
      r(55, 20, 2, 2, PLAYER_INK);
      return;
    }
    case 'voidFace':
      r(42, 22, 21, 2, '#101633'); r(40, 24, 25, 15, '#101633'); r(43, 39, 19, 4, '#101633');
      r(42, 26, 2, 11, '#344681'); r(44, 25, 7, 1, '#344681'); r(54, 31, 2, 1, '#c2d4f7'); return;
    case 'glowRed': case 'sparkle': {
      const color = id === 'sparkle' ? '#6e93c1' : '#be4a56';
      for (const x of [49, 61]) { r(x, 30, 3, 4, color); r(x + 1, 31, 1, 2, IVORY); }
      return;
    }
    case 'sharingan':
      // Each iris is a little basketball: orange, with the seams crossing in the middle.
      for (const x of [46, 59]) {
        r(x + 1, 29, 3, 5, '#f08a2c'); r(x, 30, 5, 3, '#f08a2c'); r(x + 1, 29, 1, 1, '#ffc07a');
        r(x + 2, 29, 1, 5, '#3a1a12'); r(x, 31, 5, 1, '#3a1a12');
      }
      return;
    case 'starEyes': {
      // Mirror-ball tiles, no two neighbours alike.
      const tiles: Record<string, string> = { p: '#ff6fb8', b: '#5fd8f0', y: '#ffd23f', v: '#a98bff', g: '#7be07b', w: '#ffffff' };
      for (const x of [46, 59]) ['.pyb.', 'gwvyp', 'ybpgv', 'pvyby', '.gpv.'].forEach((row, dy) => [...row].forEach((tile, dx) => { if (tiles[tile]) r(x + dx, 29 + dy, 1, 1, tiles[tile]); }));
      return;
    }
  }
}
