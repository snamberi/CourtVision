import { drawPlayerHead } from './arcadeHead';
import { mix, playerTraits, type SpriteGrid, type SpriteOptions } from './playerSprite';
import { arcadeSkinShade, drawArcadeArms, JERSEY_FEET } from './wardrobeFit';
import { SPRITE_CELL } from './spriteGrid';

/** Each native cell holds one palette color or transparency. */
export const PLAYER_GRID_SIZE = 96;
export const PLAYER_PIXELS = PLAYER_GRID_SIZE * SPRITE_CELL;
export const PLAYER_CENTER_X = 48, PLAYER_FEET_Y = 92, PLAYER_NECK_Y = 46;
export const PLAYER_SHOULDER_Y = 50, PLAYER_HIP_Y = 70;
export const PLAYER_PIXEL_SCALE = PLAYER_PIXELS / 64;
export const RIG_X_SCALE = 1.14 * PLAYER_PIXEL_SCALE, RIG_Y_SCALE = (PLAYER_FEET_Y - PLAYER_NECK_Y) / 25;
export const RIG_HEAD_SCALE = PLAYER_NECK_Y / 24, RIG_LEAN_SCALE = .75 * PLAYER_PIXEL_SCALE;
export type PlayerView = 'front' | 'frontLeft' | 'frontRight' | 'left' | 'right' | 'backLeft' | 'backRight' | 'back';
type Stamp = (x: number, y: number, width: number, height: number, color: string) => void;
const INK = '#100b12', CREAM = '#fbe1af';

const DIGITS: Record<string, string[]> = {
  0: ['01110','11011','11011','11011','11011','11011','01110'],
  1: ['00110','01110','00110','00110','00110','00110','01111'],
  2: ['01110','11011','00011','00110','01100','11000','11111'],
  3: ['11110','00011','00011','01110','00011','00011','11110'],
  4: ['00010','00110','01110','11010','11111','00010','00010'],
  5: ['11111','11000','11000','11110','00011','00011','11110'],
  6: ['01110','11000','11000','11110','11011','11011','01110'],
  7: ['11111','00011','00011','00110','00110','01100','01100'],
  8: ['01110','11011','11011','01110','11011','11011','01110'],
  9: ['01110','11011','11011','01111','00011','00011','01110'],
};

// Each band is an integer number of rows with a fixed left edge and width.
type Band = readonly [height: number, left: number, width: number];

function bands(rect: Stamp, y: number, rows: readonly Band[], fill: string) {
  for (const [height, x, width] of rows) {
    rect(x, y, width, height, fill);
    y += height;
  }
}

function standingArms(rect: Stamp, skin: string, shadow: string, light: string, sleeve: string | null) {
  // The far shoulder recedes; its hand rests a row higher than the near hand.
  bands(rect, 47, [[2, 59, 5], [3, 59, 7], [4, 61, 7], [4, 63, 6], [4, 64, 6],
    [2, 64, 7], [3, 64, 6], [2, 65, 4]], shadow);
  bands(rect, 50, [[3, 62, 3], [4, 64, 3], [3, 65, 3]], skin);
  rect(65, 63, 4, 4, skin);
  rect(64, 63, 2, 3, shadow);

  bands(rect, 46, [[2, 35, 6], [3, 32, 10], [3, 31, 10], [3, 30, 9],
    [3, 28, 9], [2, 27, 8], [3, 27, 7], [3, 28, 7], [2, 29, 7], [1, 30, 5]], skin);
  rect(35, 48, 4, 2, light);
  rect(35, 55, 3, 3, shadow);
  rect(32, 58, 4, 2, shadow);
  rect(33, 64, 3, 3, shadow);
  rect(31, 68, 4, 2, shadow);
  if (sleeve) {
    bands(rect, 51, [[3, 31, 10], [3, 30, 9], [3, 28, 9], [2, 27, 8]], sleeve);
    rect(29, 59, 6, 2, mix(sleeve, INK, .22));
  }
}

function uniformTorso(rect: Stamp, kit: string, trim: string, shadow: string, light: string, style: SpriteOptions['jerseyStyle']) {
  // The front sits slightly to the right. Armholes step in toward the ribs.
  bands(rect, 46, [[2, 40, 6], [2, 40, 7], [3, 41, 10]], kit);
  bands(rect, 46, [[2, 56, 6], [2, 55, 8], [3, 53, 10]], kit);
  bands(rect, 51, [[3, 41, 22], [4, 40, 23], [5, 39, 23], [3, 40, 21]], kit);
  rect(39, 46, 2, 6, trim);
  rect(40, 52, 2, 3, trim);
  rect(38, 55, 2, 4, trim);
  rect(45, 46, 2, 2, trim);
  rect(46, 48, 3, 2, trim);
  rect(49, 50, 6, 2, trim);
  rect(54, 48, 3, 2, trim);
  rect(56, 46, 2, 2, trim);
  rect(61, 47, 2, 5, trim);
  rect(60, 53, 3, 5, shadow);
  rect(59, 58, 3, 6, shadow);
  rect(41, 63, 6, 1, light);
  if (style === 'stripe') {
    rect(42, 52, 18, 2, light);
    rect(40, 61, 19, 2, light);
  } else if (style === 'split') {
    rect(53, 52, 7, 11, mix(kit, trim, .31));
  }

  rect(39, 65, 23, 2, shadow);
  rect(39, 67, 23, 2, kit);
  rect(39, 67, 23, 1, trim);
  // Unequal hems separate the thighs even on a very dark uniform.
  bands(rect, 69, [[2, 38, 24], [2, 37, 26]], kit);
  bands(rect, 73, [[2, 36, 14], [2, 35, 14], [1, 36, 11]], kit);
  bands(rect, 73, [[2, 51, 12], [2, 53, 11]], kit);
  rect(50, 70, 2, 3, shadow);
  rect(48, 73, 2, 3, shadow);
  rect(59, 69, 3, 4, shadow);
  rect(60, 73, 3, 3, shadow);
  rect(37, 70, 2, 4, trim);
  rect(36, 74, 2, 2, trim);
  rect(36, 76, 12, 1, trim);
  rect(54, 75, 9, 1, trim);
}

function standingLegs(rect: Stamp, skin: string, shadow: string, kit: string, kitDark: string, trim: string, shoes: boolean) {
  bands(rect, 75, [[3, 54, 8], [3, 55, 8], [4, 56, 7]], shadow);
  rect(56, 77, 4, 4, skin);
  rect(56, 83, 7, 4, CREAM);
  bands(rect, 76, [[3, 37, 10], [3, 36, 9], [4, 35, 8]], skin);
  rect(42, 78, 3, 3, shadow);
  rect(40, 81, 3, 3, shadow);
  rect(35, 84, 8, 4, CREAM);
  if (shoes) for (const leg of [JERSEY_FEET.far, JERSEY_FEET.near]) {
    drawPlayerShoe(rect, leg.ankle, leg.floor - 2, kit, kitDark, trim, leg.toes);
  }
}

const color = (value: string, fallback: string) =>
  /^#[\da-f]{6}$/i.test(value) ? value : /^#[\da-f]{3}$/i.test(value) ? '#' + [...value.slice(1)].map(c => c + c).join('') : fallback;
const leftView = (view?: PlayerView) => view?.toLowerCase().endsWith('left') ?? false;

function luminance(hex: string) {
  const channels = [1, 3, 5].map(start => {
    const level = parseInt(hex.slice(start, start + 2), 16) / 255;
    return level <= .04045 ? level / 12.92 : ((level + .055) / 1.055) ** 2.4;
  });
  return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
}

function numberColor(kit: string, trim: string) {
  const base = luminance(kit);
  const contrast = (fill: string) => {
    const other = luminance(fill);
    return (Math.max(base, other) + .05) / (Math.min(base, other) + .05);
  };
  if (contrast(trim) >= 4.5) return trim;
  return contrast(CREAM) >= contrast(INK) ? CREAM : INK;
}

export function drawPlayerShoe(rect: Stamp, x: number, y: number, kit: string, kitDark: string, trim: string, direction = 1) {
  const shoe: Stamp = (dx, dy, w, h, fill) => rect(x + (direction < 0 ? 1 - dx - w : dx), y + dy, w, h, fill);
  shoe(-5, -6, 8, 3, kitDark);
  shoe(-5, -4, 11, 3, kit);
  shoe(-5, -2, 14, 3, kit);
  shoe(0, -5, 4, 2, CREAM);
  shoe(3, -3, 4, 1, trim);
  shoe(-5, 0, 14, 2, CREAM);
  shoe(-4, 2, 12, 1, kitDark);
}

export function buildPixelPlayer(opts: SpriteOptions): SpriteGrid {
  const traits = playerTraits(opts.playerId, opts.appearance);
  const grid: SpriteGrid = Array.from({ length: PLAYER_PIXELS }, () => Array(PLAYER_PIXELS).fill(null));
  const stamp: Stamp = (x, y, w, h, fill) => {
    for (let yy = Math.max(0, y); yy < Math.min(PLAYER_PIXELS, y + h); yy++) {
      for (let xx = Math.max(0, x); xx < Math.min(PLAYER_PIXELS, x + w); xx++) grid[yy][xx] = fill;
    }
  };
  const mirrored = leftView(opts.view);
  const rect: Stamp = (x, y, w, h, fill) => stamp(mirrored ? PLAYER_PIXELS - x - w : x, y, w, h, fill);
  const kit = color(opts.primary, '#096259'), trim = color(opts.secondary, CREAM);
  const kitLight = mix(kit, CREAM, .23), kitDark = mix(kit, INK, .32);
  const skin = traits.skin, highlight = mix(skin, '#ffe2af', .23);
  const skinDark = mix(skin, '#442329', .39);
  if (opts.legs !== false) standingLegs(rect, skin, skinDark, kit, kitDark, trim, opts.shoes !== false);
  const uniform = opts.uniform !== false;
  const showArms = opts.pose !== 'none' && opts.pose !== 'raise';
  rect(46, 43, 10, 8, skinDark);
  rect(47, 45, 7, 4, skin);
  if (uniform) {
    if (showArms) standingArms(rect, skin, skinDark, highlight, traits.sleeve ? trim : null);
    uniformTorso(rect, kit, trim, kitDark, kitLight, opts.jerseyStyle);
  } else if (showArms) {
    drawArcadeArms(rect, arcadeSkinShade(skin), opts.stance ?? 'athletic');
  }

  if (opts.pose === 'raise') {
    for (const x of [33, 59]) {
      rect(x, 29, 7, 22, INK);
      rect(x + 1, 29, 5, 20, skin);
      rect(x, 22, 7, 9, INK);
      rect(x + 1, 23, 5, 8, skin);
      rect(x + 2, 24, 2, 1, highlight);
    }
  }

  // The lettering preserves the number when the body is mirrored.
  const label = opts.jerseyLabel ?? (opts.jerseyNumber != null && Number.isFinite(opts.jerseyNumber)
    ? String(Math.max(0, Math.min(99, Math.round(opts.jerseyNumber)))) : '');
  if (uniform && /^\d{1,2}$/.test(label)) {
    const lettering = numberColor(kit, trim);
    const width = label.length * 6 - 1, start = 45 + (label.length === 1 ? 3 : 0);
    const x = mirrored ? PLAYER_PIXELS - start - width : start;
    [...label].forEach((digit, i) => DIGITS[digit].forEach((row, dy) => [...row].forEach((cell, dx) => {
      if (cell === '1') stamp(x + i * 6 + dx, 54 + dy, 1, 1, lettering);
    })));
  }

  drawPlayerHead(rect, traits, opts.age, opts.appearance?.eyeColor);
  return grid;
}
