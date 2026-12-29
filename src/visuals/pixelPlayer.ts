import { jerseyPattern } from '../simulation/teamDesigns';
import { drawPlayerHead } from './arcadeHead';
import { PixelMask } from './pixelMask';
import { mix, playerTraits, type SpriteGrid, type SpriteOptions } from './playerSprite';
import { clothPalette, headPalette, type ClothPalette, type HeadPalette } from './playerTones';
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
const SOCK = '#f7f3ea', SOCK_SHADE = '#c9c6cf', SOLE = '#fbf8f0', SOLE_SHADE = '#cfccd3';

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

/** A limb is a cylinder: a bright strip toward the light, shade on the side that turns away. */
function paintLimb(rect: Stamp, mask: PixelMask, tone: { light: string; base: string; shade: string; deep: string }, far = false) {
  mask.paint(rect, (x, y) => {
    const left = mask.reach(x, y, -1, 0, 9), right = mask.reach(x, y, 1, 0, 9), width = left + right + 1;
    if (right < (far ? 1 : width > 6 ? 2 : 1)) return far ? tone.deep : tone.shade;
    if (far) return left < 2 ? tone.shade : right < 3 ? tone.shade : tone.base;
    return left >= 1 && left <= (width > 7 ? 2 : 1) ? tone.light : tone.base;
  });
}

export const skinLimb = (t: HeadPalette) => ({ light: t.skinLight, base: t.skin, shade: t.skinShade, deep: t.skinDeep });
const clothLimb = (c: ClothPalette) => ({ light: c.light, base: c.base, shade: c.shade, deep: c.deep });

function standingArms(rect: Stamp, t: HeadPalette, sleeve: string | null, bands: readonly [near: string | null, far: string | null]) {
  const skin = skinLimb(t);
  // The far arm hangs a row higher and mostly in shade.
  paintLimb(rect, new PixelMask()
    .shape([[59, 46], [64, 46], [67, 48], [69, 51], [70, 55], [71, 59], [70, 62], [64, 62], [63, 57], [61, 53]])
    .shape([[64, 58], [71, 58], [71, 62], [69, 66], [64, 66], [63, 62]]), skin, true);
  drawFist(rect, 64, 64, t, true);
  if (bands[1]) { const c = clothPalette(bands[1]); rect(64, 61, 7, 3, c.shade); rect(65, 61, 4, 1, c.base); }

  paintLimb(rect, new PixelMask()
    .shape([[41, 46], [37, 46], [33, 48], [31, 51], [30, 55], [28, 59], [28, 61], [36, 61], [38, 57], [40, 54], [42, 50]])
    .shape([[28, 57], [27, 60], [27, 63], [29, 66], [35, 66], [36, 62], [36, 57]]), skin);
  // Deltoid, biceps and the crook of the elbow.
  rect(38, 54, 2, 1, t.skinShade); rect(35, 55, 3, 1, t.skinShade); rect(33, 56, 2, 1, t.skinShade);
  rect(34, 60, 2, 2, t.skinShade); rect(33, 62, 1, 1, t.skinShade);
  rect(34, 48, 4, 1, t.skinLight); rect(33, 49, 3, 2, t.skinLight);
  if (sleeve) {
    paintLimb(rect, new PixelMask()
      .shape([[31, 53], [30, 55], [28, 58], [27, 60], [27, 63], [28, 65], [35, 65], [36, 61], [38, 57], [40, 54], [40, 52]]), clothLimb(clothPalette(sleeve)));
    rect(31, 52, 9, 1, clothPalette(sleeve).deep);
  }
  drawFist(rect, 28, 64, t, false);
  if (bands[0] && !sleeve) { const c = clothPalette(bands[0]); rect(28, 61, 8, 3, c.base); rect(29, 61, 3, 1, c.light); rect(34, 61, 2, 3, c.shade); }
}

/** A relaxed fist: knuckles, three finger gaps and a thumb across the front. */
function drawFist(rect: Stamp, x: number, y: number, t: HeadPalette, far: boolean) {
  const base = far ? t.skinShade : t.skin, light = far ? t.skin : t.skinLight, dark = far ? t.skinDeep : t.skinShade;
  rect(x + 1, y, 6, 2, base); rect(x, y + 2, 8, 4, base); rect(x + 1, y + 6, 6, 1, dark);
  rect(x + 1, y + 1, 3, 2, light); rect(x + 6, y + 2, 2, 4, dark);
  rect(x + 2, y + 5, 1, 2, t.skinDeep); rect(x + 4, y + 5, 1, 2, t.skinDeep);
  rect(x + 4, y + 3, 3, 1, t.skinDeep);
}

function uniformTorso(rect: Stamp, kit: ClothPalette, trim: ClothPalette, style: SpriteOptions['jerseyStyle']) {
  // A roomy tank: straps over the traps, deep armholes, the body tucked loosely into the waistband.
  const tank = new PixelMask().shape([[40, 46], [46, 46], [48, 50], [54, 50], [56, 46], [61, 46], [62, 50], [63, 54], [62, 60], [62, 66], [39, 66], [39, 60], [39, 55], [41, 51]]);
  const fold = (x: number, y: number): 'deep' | 'shade' | 'light' | 'base' => {
    const right = tank.reach(x, y, 1, 0, 6);
    if (right < 2) return 'deep';
    if (right < 5) return 'shade';
    // Folds hang from the armholes and gather at the waist.
    if ((x - 41) === Math.floor((y - 56) / 2) && y > 57) return 'shade';
    if (y > 62 && (x + y) % 9 < 2) return 'shade';
    if (x > 41 && x < 44 && y > 52 && y < 62) return 'light';
    return 'base';
  };
  // A bought pattern puts the trim colour on the same folds, softer behind the number so it stays easy to read.
  tank.paint(rect, (x, y) => {
    const tone = fold(x, y), k = jerseyPattern(style, x - 39, y - 46), quiet = x > 43 && x < 58 && y > 52 && y < 63;
    return k > 0 ? mix(kit[tone], trim[tone], quiet ? k * .4 : k) : kit[tone];
  });
  if (style === 'stripe') {
    rect(41, 52, 21, 1, trim.base); rect(40, 64, 22, 1, trim.base); rect(58, 52, 4, 1, trim.shade); rect(58, 64, 4, 1, trim.shade);
  } else if (style === 'split') {
    new PixelMask().shape([[54, 51], [61, 51], [62, 55], [61, 66], [52, 66]]).paint(rect, x => x > 58 ? mix(kit.shade, trim.shade, .5) : mix(kit.base, trim.base, .42));
  }
  // Ribbed collar and piped armholes.
  rect(45, 46, 2, 2, trim.base); rect(46, 48, 2, 2, trim.base); rect(48, 50, 7, 2, trim.base); rect(54, 48, 2, 2, trim.base); rect(55, 46, 2, 2, trim.base);
  rect(48, 51, 7, 1, trim.shade); rect(46, 49, 1, 1, trim.shade);
  rect(39, 46, 2, 3, trim.base); rect(40, 49, 2, 3, trim.base); rect(39, 52, 2, 3, trim.base); rect(39, 55, 1, 2, trim.shade);
  rect(61, 46, 2, 3, trim.shade); rect(62, 49, 1, 5, trim.shade);

  // Shorts: a striped waistband, side panel, a fold at each hip and a clean hem.
  const shorts = new PixelMask().shape([[39, 66], [62, 66], [63, 70], [64, 77], [53, 77], [51, 72], [49, 77], [36, 77], [36, 73]]);
  shorts.paint(rect, (x, y) => {
    const right = shorts.reach(x, y, 1, 0, 5);
    if (x > 49 && x < 53 && y > 69) return kit.deep;
    if (right < 2 || (x > 46 && x < 50 && y > 71)) return kit.shade;
    if (x > 59) return kit.shade;
    if ((x - 43 === Math.floor((y - 69) / 3) || x - 57 === -Math.floor((y - 69) / 3)) && y > 69 && y < 75) return kit.shade;
    if (x > 39 && x < 42 && y > 69 && y < 75) return kit.light;
    return kit.base;
  });
  rect(39, 65, 23, 1, kit.deep);
  rect(39, 66, 23, 2, trim.base); rect(39, 67, 23, 1, trim.shade); rect(49, 66, 3, 2, trim.light);
  rect(37, 69, 2, 4, trim.base); rect(36, 72, 2, 4, trim.base); rect(63, 71, 1, 5, trim.shade);
  rect(36, 76, 13, 1, trim.base); rect(53, 76, 11, 1, trim.shade);
}

function standingLegs(rect: Stamp, t: HeadPalette, kit: ClothPalette, trim: ClothPalette, shoes: boolean) {
  const skin = skinLimb(t);
  paintLimb(rect, new PixelMask().shape([[54, 73], [63, 73], [63, 78], [64, 82], [63, 88], [56, 88], [56, 82], [55, 78]]), skin, true);
  rect(57, 77, 3, 1, t.skinShade); rect(57, 78, 2, 1, t.skin);
  paintLimb(rect, new PixelMask().shape([[37, 73], [47, 73], [46, 78], [45, 82], [43, 88], [35, 88], [35, 82], [36, 78]]), skin);
  rect(38, 77, 4, 1, t.skinLight); rect(38, 79, 5, 1, t.skinShade);
  drawSock(rect, 56, 82, 7, 6, trim, true); drawSock(rect, 35, 83, 8, 6, trim, false);
  if (shoes) for (const leg of [JERSEY_FEET.far, JERSEY_FEET.near]) {
    drawPlayerShoe(rect, leg.ankle, leg.floor - 2, kit.base, kit.shade, trim.base, leg.toes);
  }
}

/** A white crew sock with one team stripe. */
export function drawSock(rect: Stamp, x: number, y: number, w: number, h: number, trim: ClothPalette, far: boolean) {
  rect(x, y, w, h, far ? SOCK_SHADE : SOCK); rect(x + w - 2, y, 2, h, SOCK_SHADE);
  rect(x, y + 1, w, 1, far ? trim.shade : trim.base);
}

/** Any custom kit colour as #rrggbb; broken imports fall back. */
export const kitColor = (value: string, fallback = '#096259') =>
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

/** A mid-top sneaker: padded collar, laces, a side stripe, toe cap and a two-layer sole. The ankle sits at (x, y). */
export function drawPlayerShoe(rect: Stamp, x: number, y: number, kit: string, kitDark: string, trim: string, direction = 1) {
  const shoe: Stamp = (dx, dy, w, h, fill) => rect(x + (direction < 0 ? 1 - dx - w : dx), y + dy, w, h, fill);
  const upper = clothPalette(kit);
  shoe(-5, -7, 8, 2, kitDark);
  shoe(-5, -5, 9, 2, kit); shoe(-5, -3, 12, 1, kit); shoe(-5, -2, 14, 2, kit);
  shoe(-5, -5, 2, 5, kitDark); shoe(-4, -7, 5, 1, upper.light);
  shoe(2, -6, 2, 2, SOCK); shoe(3, -4, 2, 1, SOCK); shoe(5, -3, 2, 1, SOCK);
  shoe(-2, -3, 2, 1, trim); shoe(-1, -2, 3, 1, trim); shoe(1, -1, 4, 1, trim);
  shoe(6, -2, 3, 1, upper.light); shoe(8, -1, 1, 1, kitDark);
  shoe(-5, 0, 15, 2, SOLE); shoe(-5, 1, 15, 1, SOLE_SHADE);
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
  const kitHex = kitColor(opts.primary), trimHex = kitColor(opts.secondary, CREAM);
  const kit = clothPalette(kitHex), trim = clothPalette(trimHex);
  const tones = headPalette(traits.skin, traits.hair);
  if (opts.legs !== false) standingLegs(rect, tones, kit, trim, opts.shoes !== false);
  const uniform = opts.uniform !== false;
  const showArms = opts.pose !== 'none' && opts.pose !== 'raise';
  // Neck and the slope of the traps, with the chin's shadow across them.
  if (uniform) { rect(42, 46, 18, 3, tones.skin); rect(55, 46, 5, 3, tones.skinShade); }
  rect(45, 42, 11, 9, tones.skin); rect(53, 42, 3, 9, tones.skinShade); rect(45, 45, 11, 3, tones.skinDeep); rect(47, 48, 6, 1, tones.skinShade);
  if (uniform) {
    if (showArms) standingArms(rect, tones, traits.sleeve ? trimHex : null, opts.wristbands ? [traits.seed % 3 === 0 ? trimHex : null, traits.seed % 4 < 2 ? trimHex : null] : [null, null]);
    uniformTorso(rect, kit, trim, opts.jerseyStyle);
  } else if (showArms) {
    drawArcadeArms(rect, arcadeSkinShade(traits.skin), opts.stance ?? 'athletic');
  }

  if (opts.pose === 'raise') {
    for (const x of [30, 61]) {
      paintLimb(rect, new PixelMask().rect(x, 27, 7, 24), skinLimb(tones), x > 48);
      rect(x - 1, 27, 1, 24, INK); rect(x + 7, 27, 1, 24, INK);
      rect(x - 1, 20, 9, 8, INK); rect(x, 19, 7, 1, INK);
      rect(x, 20, 7, 8, x > 48 ? tones.skinShade : tones.skin); rect(x + 1, 21, 3, 3, x > 48 ? tones.skin : tones.skinLight);
      rect(x + 2, 20, 1, 3, tones.skinDeep); rect(x + 4, 20, 1, 3, tones.skinDeep);
    }
  }

  // The lettering preserves the number when the body is mirrored.
  const label = opts.jerseyLabel ?? (opts.jerseyNumber != null && Number.isFinite(opts.jerseyNumber)
    ? String(Math.max(0, Math.min(99, Math.round(opts.jerseyNumber)))) : '');
  if (uniform && /^\d{1,2}$/.test(label)) {
    const lettering = numberColor(kitHex, trimHex);
    const width = label.length * 6 - 1, start = 45 + (label.length === 1 ? 3 : 0);
    const x = mirrored ? PLAYER_PIXELS - start - width : start;
    // A one-cell drop shade stitches the digits onto the fabric.
    for (const [offset, fill] of [[1, kit.deep], [0, lettering]] as const) {
      [...label].forEach((digit, i) => DIGITS[digit].forEach((row, dy) => [...row].forEach((cell, dx) => {
        if (cell === '1') stamp(x + i * 6 + dx + offset, 54 + dy + offset, 1, 1, fill);
      })));
    }
  }

  if (opts.head !== false) drawPlayerHead(rect, traits, { age: opts.age, eyeColor: opts.appearance?.eyeColor, bead: trimHex });
  return grid;
}
