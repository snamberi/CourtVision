import { mix, playerTraits, type SpriteGrid, type SpriteOptions } from './playerSprite';
import { drawArcadeEyewear, PLAYER_INK as INK } from './arcadeFace';
import { arcadeSkinShade, drawArcadeArms, drawArcadeLowerLegs, drawArcadeShoes, drawArcadeShorts } from './wardrobeFit';
import { paintSpriteRect, SPRITE_CELL } from './spriteGrid';

export const PLAYER_GRID_SIZE = 32;
export const PLAYER_PIXELS = PLAYER_GRID_SIZE * SPRITE_CELL;
export const PLAYER_CENTER_X = 48, PLAYER_FEET_Y = 92, PLAYER_NECK_Y = 46;
export const PLAYER_SHOULDER_Y = 50, PLAYER_HIP_Y = 70;
export const PLAYER_PIXEL_SCALE = PLAYER_PIXELS / 64;
export const RIG_X_SCALE = 1.14 * PLAYER_PIXEL_SCALE, RIG_Y_SCALE = (PLAYER_FEET_Y - PLAYER_NECK_Y) / 25;
export const RIG_HEAD_SCALE = PLAYER_NECK_Y / 24, RIG_LEAN_SCALE = .75 * PLAYER_PIXEL_SCALE;
export type PlayerView = 'front' | 'frontLeft' | 'frontRight' | 'left' | 'right' | 'backLeft' | 'backRight' | 'back';
type Stamp = (x: number, y: number, width: number, height: number, color: string) => void;
const CREAM = '#fbe1af';

const DIGITS = [
  ['111', '101', '101', '101', '111'],
  ['010', '110', '010', '010', '111'],
  ['111', '001', '111', '100', '111'],
  ['111', '001', '111', '001', '111'],
  ['101', '101', '111', '001', '001'],
  ['111', '100', '111', '001', '111'],
  ['111', '100', '111', '101', '111'],
  ['111', '001', '010', '010', '010'],
  ['111', '101', '111', '101', '111'],
  ['111', '101', '111', '001', '111'],
] as const;

// Each character in these masks is one cell. The larger near eye and the ear
// on the left turn the head three-quarters toward the viewer.
const FACE = [
  '....ssssss.....',
  '..sssssssssd...',
  '.sssssssssssd..',
  '.ssssssssssssd.',
  '.ssssssssssssd.',
  'sssssssssssssd.',
  'sdsssssssssssd.',
  'sssssssssssssd.',
  '..ssssssssssd..',
  '...ssssssssd...',
  '....ssssssd....',
];
const CURLS = [
  '....hhh..hhh....',
  '..hhhhhhhhhhhh..',
  '.hhllhhllhhhhhh.',
  'hhhhhhhhhhhhhhhh',
  '.hhhhhhhhhhhhh..',
  'hhhhhhh..hh..hh.',
  '.hhhhh........h.',
  '..hhh.........h.',
  '..hh............',
];
const SHORT = [
  '...hhhhhh....',
  '..hhllhhhhh..',
  '.hhhhhhhhhhh.',
  'hhhhhhhhhhhhh',
  'hhh.......hh.',
  'hh..........h',
];
const CLOSE = [
  '...hhhhhh....',
  '..hhhhhhhhh..',
  '.hhhhhhhhhhh.',
  'hh.........hh',
];
const color = (value: string, fallback: string) =>
  /^#[\da-f]{6}$/i.test(value) ? value : /^#[\da-f]{3}$/i.test(value) ? '#' + [...value.slice(1)].map(c => c + c).join('') : fallback;
const leftView = (view?: PlayerView) => view?.toLowerCase().endsWith('left') ?? false;

export function drawPlayerShoe(rect: Stamp, x: number, y: number, kit: string, kitDark: string, trim: string, direction = 1) {
  const shoe: Stamp = (dx, dy, w, h, fill) => rect(x + (direction < 0 ? 1 - dx - w : dx), y + dy, w, h, fill);
  shoe(-5, -7, 9, 6, kitDark);
  shoe(-6, -4, 13, 5, kit);
  shoe(5, -3, 3, 3, kitDark);
  shoe(-2, -5, 5, 2, trim);
  shoe(-5, 0, 12, 2, CREAM);
}

export function buildPixelPlayer(opts: SpriteOptions): SpriteGrid {
  const traits = playerTraits(opts.playerId, opts.appearance);
  const grid: SpriteGrid = Array.from({ length: PLAYER_GRID_SIZE }, () => Array(PLAYER_GRID_SIZE).fill(null));
  const mirrored = leftView(opts.view);
  const put = (x: number, y: number, color: string) => {
    const column = mirrored ? PLAYER_GRID_SIZE - 1 - x : x;
    if (grid[y] && column >= 0 && column < PLAYER_GRID_SIZE) grid[y][column] = color;
  };
  const rect: Stamp = (x, y, w, h, color) => paintSpriteRect(x, y, w, h, (column, row) => put(column, row, color));
  const rows = (x: number, y: number, mask: readonly string[], palette: Record<string, string>) => {
    mask.forEach((row, dy) => [...row].forEach((cell, dx) => {
      if (cell !== '.') put(x + dx, y + dy, palette[cell]);
    }));
  };

  const kit = color(opts.primary, '#096259'), trim = color(opts.secondary, CREAM);
  const kitDark = mix(kit, INK, .3);
  const skinShade = arcadeSkinShade(traits.skin);
  const { c: skin, d: skinDark } = skinShade;
  const hair = traits.hair, hairLight = mix(hair, '#77606b', .22);
  const uniform = opts.uniform !== false, stance = opts.stance ?? 'athletic';

  if (opts.legs !== false) {
    drawArcadeLowerLegs(rect, skinShade, stance);
    drawArcadeShoes(rect, { upper: kit, trim, sole: CREAM }, skinShade, stance);
  }
  if (opts.pose !== 'none' && opts.pose !== 'raise') drawArcadeArms(rect, skinShade, stance);
  rect(42, 42, 15, 12, skinDark);
  if (uniform) {
    rows(12, 15, [
      '.jj..kk..',
      '.tjjjtkk.',
      '.jjjjjjk.',
      'jjjjjjjk.',
      'jjjjjjjk.',
      'jjjjjjjk.',
      '.jjjjjjk.',
      '.jjjjjjk.',
    ], { j: kit, k: kitDark, t: trim });
    if (opts.jerseyStyle === 'stripe') rect(39, 60, 21, 3, mix(kit, trim, .5));
    if (opts.jerseyStyle === 'split') rect(54, 51, 6, 15, mix(kit, trim, .28));
    drawArcadeShorts(rect, { c: kit, l: kit, d: kitDark }, trim, stance);

    // Digits are drawn in screen order in both directions.
    const label = opts.jerseyLabel ?? (opts.jerseyNumber != null && Number.isFinite(opts.jerseyNumber)
      ? String(Math.max(0, Math.min(99, Math.round(opts.jerseyNumber)))) : '');
    if (/^\d{1,2}$/.test(label)) {
      const width = label.length * 4 - 1;
      const start = label.length === 1 ? 15 : 13;
      const x = mirrored ? PLAYER_GRID_SIZE - start - width : start;
      [...label].forEach((digit, i) => DIGITS[Number(digit)].forEach((line, y) => {
        [...line].forEach((cell, dx) => {
          if (cell === '1') grid[17 + y][x + i * 4 + dx] = trim;
        });
      }));
    }
  }
  if (opts.pose === 'raise') {
    for (const x of [33, 60]) {
      rect(x, 27, 6, 24, skin);
      rect(x, 21, 6, 9, skin);
    }
  } else if (opts.pose !== 'none' && uniform && traits.sleeve) {
    rect(33, 51, 6, 6, trim);
    rect(30, 57, 9, 6, trim);
  }

  rows(10, 4, FACE, { s: skin, d: skinDark });
  const cut = traits.hairStyle;
  const hairPalette = { h: hair, l: hairLight };
  if (/afro|curly|twists|dreads|braids|cornrows/i.test(cut)) {
    rows(9, 2, CURLS, hairPalette);
    if (/Long|Piled|boxBraids/.test(cut)) rect(30, 27, 6, 12, hair);
  } else if (cut !== 'bald') {
    if (/buzz|fade|waves/i.test(cut)) rows(11, 4, CLOSE, hairPalette);
    else rows(11, 3, SHORT, hairPalette);
    if (/flat|highTop|mohawk/i.test(cut)) rect(42, 6, 15, 9, hair);
    if (opts.age != null && opts.age >= 36) put(12, 8, opts.age >= 43 ? '#c6bec4' : '#a79caa');
  }

  const iris = mix(INK, traits.eyeColor, .62);
  const pupil = opts.appearance?.eyeColor == null ? INK : iris;
  for (const x of [15, 19]) {
    if (traits.eyeStyle !== 'relaxed') {
      put(x, 9, hair);
      if (traits.eyeStyle === 'focused') put(x + 1, 9, hair);
    }
    put(x, 10, CREAM); put(x + 1, 10, pupil);
    if (traits.eyeStyle === 'wide') { put(x, 11, CREAM); put(x + 1, 11, iris); }
  }
  put(18, 11, skinDark);
  const mouth = mix(skin, INK, .69);
  put(17, 13, mouth); put(18, 13, mouth);
  if (traits.expression === 'smile' || traits.expression === 'grin') put(19, 12, mouth);
  if (traits.expression === 'grin') put(18, 13, CREAM);
  if (traits.expression === 'determined') put(16, 13, mouth);

  const beard = traits.beardStyle;
  if (/full|boxed|round|long|lumberjack/i.test(beard)) {
    rows(12, 12, ['h.......h', '.h.....hh', '..hhhhhh.'], hairPalette);
    if (/long|lumberjack/i.test(beard)) rect(45, 45, 12, 6, hair);
  } else if (beard.startsWith('stubble') || /strap|mutton/i.test(beard)) {
    const stubble = mix(hair, skin, beard === 'stubbleLight' ? .5 : .32);
    rows(12, 12, ['h.......h', '.h.......', '...h.hh..'], { h: stubble });
  } else if (/goatee|vandyke|anchor|balboa|circleBeard|soulPatch/.test(beard)) {
    put(17, 14, hair); put(18, 14, hair);
  } else if (/mustache|thinLine/.test(beard)) {
    put(17, 12, hair); put(18, 12, hair);
  }

  if (traits.hatStyle) {
    const hat = traits.hatStyle, hc = traits.hatColor;
    const edge = mix(hc, INK, .38);
    if (/headband|visor/i.test(hat)) {
      rect(36, 21, 30, hat === 'headbandWide' ? 6 : 3, hc);
      if (hat === 'visor') rect(57, 24, 12, 3, edge);
    } else {
      rect(39, 9, 24, 3, hc); rect(36, 12, 30, 9, hc);
      rect(36, 21, 30, 3, edge);
      if (/cap|bucket/.test(hat)) rect(hat === 'capBack' ? 30 : 57, 21, 12, 3, edge);
      if (hat === 'durag') rect(33, 18, 3, 12, hc);
    }
  }
  if (traits.goggles) drawArcadeEyewear(rect, 'goggles');
  return grid;
}
