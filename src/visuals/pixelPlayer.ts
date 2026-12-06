import { mix, playerTraits, type SpriteGrid, type SpriteOptions } from './playerSprite';
import { drawArcadeBaldScalp, drawArcadeExpression, drawArcadeEyewear, PLAYER_INK as INK } from './arcadeFace';
import { drawArcadeArms, drawArcadeLowerLegs, drawArcadeShoes, drawArcadeShorts } from './wardrobeFit';

/** Each native cell holds one palette color or transparency. */
export const PLAYER_PIXELS = 96;
export const PLAYER_CENTER_X = 48, PLAYER_FEET_Y = 92, PLAYER_NECK_Y = 46;
export const PLAYER_SHOULDER_Y = 50, PLAYER_HIP_Y = 70;
export const PLAYER_PIXEL_SCALE = PLAYER_PIXELS / 64;
export const RIG_X_SCALE = 1.14 * PLAYER_PIXEL_SCALE, RIG_Y_SCALE = (PLAYER_FEET_Y - PLAYER_NECK_Y) / 25;
export const RIG_HEAD_SCALE = PLAYER_NECK_Y / 24, RIG_LEAN_SCALE = .75 * PLAYER_PIXEL_SCALE;
export type PlayerView = 'front' | 'frontLeft' | 'frontRight' | 'left' | 'right' | 'backLeft' | 'backRight' | 'back';
type Stamp = (x: number, y: number, width: number, height: number, color: string) => void;
const CREAM = '#fbe1af';

const DIGITS: Record<string, string[]> = {
  0: ['01110','11011','11011','11011','11011','11011','01110'],
  1: ['00110','01110','00110','00110','00110','00110','01111'],
  2: ['01110','11011','00011','00110','01100','11000','11111'],
  3: ['11110','00011','00011','01110','00011','00011','11110'],
  4: ['11011','11011','11011','11111','00011','00011','00011'],
  5: ['11111','11000','11000','11110','00011','00011','11110'],
  6: ['01110','11000','11000','11110','11011','11011','01110'],
  7: ['11111','00011','00011','00110','00110','01100','01100'],
  8: ['01110','11011','11011','01110','11011','11011','01110'],
  9: ['01110','11011','11011','01111','00011','00011','01110'],
};

// Large connected tufts catch the light above the forehead and along the near temple.
const CURLS = [
  '.......hhh..hhh...',
  '....hhhhhhhhhhhh..',
  '..hhhhlllhlhhhhlh.',
  '.hhlllhhhlhhhhhhh.',
  '.hhhhlllhhhhlhhhhh',
  'hhlllhhhhhhhhhh.h.',
  'hllhhhh.hhhhh...h.',
  'hhhhhh...........h',
  '.hhhh............h',
  '.hhh..............',
  '..hh..............',
] as const;
const color = (value: string, fallback: string) =>
  /^#[\da-f]{6}$/i.test(value) ? value : /^#[\da-f]{3}$/i.test(value) ? '#' + [...value.slice(1)].map(c => c + c).join('') : fallback;
const leftView = (view?: PlayerView) => view?.toLowerCase().endsWith('left') ?? false;

export function drawPlayerShoe(rect: Stamp, x: number, y: number, kit: string, kitLight: string, kitDark: string, trim: string, direction = 1) {
  const shoe: Stamp = (dx, dy, w, h, fill) => rect(x + (direction < 0 ? 1 - dx - w : dx), y + dy, w, h, fill);
  shoe(-5, -7, 9, 6, kitDark);
  shoe(-6, -4, 13, 5, kit);
  shoe(5, -3, 3, 3, kitDark);
  shoe(-4, -4, 5, 3, kitLight);
  shoe(-2, -5, 5, 2, trim);
  shoe(-5, 0, 12, 2, CREAM);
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
  const kitLight = mix(kit, CREAM, .23), kitDark = mix(kit, INK, .45);
  const skin = traits.skin, highlight = mix(skin, '#ffe2af', .23);
  const skinDark = mix(skin, '#442329', .39), lip = mix(skin, INK, .69);
  const hair = traits.hair, hairLight = mix(hair, '#77606b', .34);
  const uniform = opts.uniform !== false, stance = opts.stance ?? 'athletic';
  const skinShade = { c: skin, l: highlight, d: skinDark };
  if (opts.legs !== false) {
    drawArcadeLowerLegs(rect, skinShade, stance);
    drawArcadeShoes(rect, { upper: kit, trim, sole: CREAM }, skinShade, stance);
  }
  if (opts.pose !== 'none' && opts.pose !== 'raise') drawArcadeArms(rect, skinShade, stance);
  rect(46, 44, 10, 7, skinDark); rect(46, 44, 7, 4, skin);

  if (uniform) {
    rect(39, 46, 7, 7, kit); rect(55, 46, 7, 8, kitDark);
    rect(40, 51, 22, 17, kit); rect(58, 50, 4, 18, kitDark);
    rect(41, 52, 4, 13, kitLight); rect(45, 49, 10, 3, trim);
    rect(39, 48, 2, 8, trim); rect(60, 48, 2, 7, trim);
    drawArcadeShorts(rect, { c: kit, l: kitLight, d: kitDark }, trim, stance);
    if (opts.jerseyStyle === 'stripe') rect(43, 53, 15, 2, kitLight);
    if (opts.jerseyStyle === 'split') rect(53, 53, 5, 12, mix(kit, trim, .28));
  }

  if (opts.pose === 'raise') {
    for (const x of [33, 59]) {
      rect(x, 29, 7, 22, skin); rect(x + 5, 31, 2, 19, skinDark);
      rect(x + 1, 23, 6, 9, skin); rect(x + 2, 24, 3, 2, highlight);
    }
  } else if (opts.pose !== 'none' && uniform && traits.sleeve) {
    rect(33, 52, 6, 6, trim); rect(30, 57, 7, 5, trim);
    rect(34, 55, 3, 7, mix(trim, INK, .25));
  }

  // The lettering preserves the number when the body is mirrored.
  const label = opts.jerseyLabel ?? (opts.jerseyNumber != null && Number.isFinite(opts.jerseyNumber)
    ? String(Math.max(0, Math.min(99, Math.round(opts.jerseyNumber)))) : '');
  if (uniform && /^\d{1,2}$/.test(label)) {
    const width = label.length * 6 - 1, start = 45 + (label.length === 1 ? 3 : 0);
    const x = mirrored ? PLAYER_PIXELS - start - width : start;
    [...label].forEach((digit, i) => DIGITS[digit].forEach((row, dy) => [...row].forEach((cell, dx) => {
      if (cell === '1') stamp(x + i * 6 + dx, 54 + dy, 1, 1, trim);
    })));
  }

  // The jaw stays at the neck anchor. The lighter forehead and near cheek form one plane.
  rect(42, 20, 20, 3, skin); rect(39, 22, 25, 15, skin);
  rect(38, 33, 26, 6, skin); rect(40, 39, 23, 3, skin); rect(43, 42, 18, 3, skin);
  rect(34, 31, 6, 6, skin); rect(35, 33, 3, 3, skinDark);
  rect(40, 24, 5, 9, highlight); rect(39, 34, 4, 4, highlight);
  rect(62, 26, 2, 13, skinDark); rect(60, 39, 3, 3, skinDark); rect(54, 43, 7, 2, skinDark);

  const cut = traits.hairStyle;
  if (cut === 'bald') {
    drawArcadeBaldScalp(rect, skinShade);
  } else if (/afro|curly|twists|dreads|braids|cornrows/i.test(cut)) {
    CURLS.forEach((row, y) => [...row].forEach((cell, x) => {
      if (cell !== '.') rect(30 + x * 2, 9 + y * 2, 2, 2, cell === 'l' ? hairLight : hair);
    }));
    if (/Long|Piled|boxBraids/.test(cut)) {
      rect(32, 26, 4, 15, hair); rect(33, 28, 1, 8, hairLight); rect(64, 25, 3, 11, hair);
    }
  } else {
    const close = /buzz|fade|waves/i.test(cut);
    const top = /flat|highTop|mohawk/i.test(cut) ? 11 : close ? 16 : 13;
    rect(41, top, 19, 3, hair); rect(37, top + 2, 26, 4, hair);
    rect(35, top + 6, 29, close ? 4 : 7, hair); rect(35, 22, 5, 7, hair); rect(61, 21, 4, 4, hair);
    rect(40, top + 3, 11, 2, hairLight); rect(38, top + 5, 5, 2, hairLight);
    if (cut.startsWith('mohawk')) {
      rect(40, 17, 5, 4, skin); rect(57, 17, 7, 4, skin);
      rect(46, 9, 9, 9, hair); rect(47, 11, 3, 5, hairLight);
    }
    if (/fade|waves/i.test(cut)) rect(36, 23, 4, 2, mix(hair, skin, .56));
    if (/part|slick/i.test(cut)) rect(53, top + 2, 1, 5, skinDark);
    if (opts.age != null && opts.age >= 36) rect(36, 23, 2, 3, opts.age >= 43 ? '#c6bec4' : '#a79caa');
  }

  drawArcadeExpression(rect, {
    brow: mix(hair, INK, .25), mouth: lip, nose: skinDark, iris: mix(INK, traits.eyeColor, .65),
    eyes: traits.eyeStyle, expression: traits.expression,
  });

  const beard = traits.beardStyle;
  if (/full|boxed|round|long|lumberjack/i.test(beard)) {
    rect(38, 38, 4, 5, hair); rect(60, 37, 3, 7, hair);
    rect(41, 43, 20, 3, hair); rect(43, 43, 5, 1, hairLight);
    if (/long|lumberjack/i.test(beard)) rect(44, 46, 13, 2, hair);
  } else if (beard.startsWith('stubble') || /strap|mutton/i.test(beard)) {
    const stubble = mix(hair, skin, beard === 'stubbleLight' ? .5 : .32);
    rect(39, 39, 2, 3, stubble); rect(61, 38, 1, 4, stubble);
    rect(44, 43, 3, 1, stubble); rect(49, 43, 2, 1, stubble);
    rect(56, 43, 4, 1, stubble);
  } else if (/goatee|vandyke|anchor|balboa|circleBeard|soulPatch/.test(beard)) {
    rect(51, 43, beard === 'goateeWide' ? 8 : 5, 2, hair);
    rect(50, 39, 9, 1, hair);
  } else if (/mustache|thinLine/.test(beard)) rect(50, 39, 9, beard === 'mustacheThick' ? 2 : 1, hair);

  if (traits.hatStyle) {
    const hat = traits.hatStyle, hc = traits.hatColor, shine = mix(hc, CREAM, .34);
    if (/headband|visor/i.test(hat)) {
      rect(38, 22, 27, hat === 'headbandWide' ? 4 : 3, hc);
      rect(39, 22, 23, 1, shine);
      if (hat === 'visor') rect(59, 24, 9, 2, hc);
    } else {
      rect(36, 13, 29, 8, hc); rect(39, 10, 23, 5, hc);
      rect(37, 20, 27, 2, mix(hc, INK, .38));
      rect(41, 12, 8, 1, shine);
      if (/cap|bucket/.test(hat)) rect(hat === 'capBack' ? 30 : 58, 21, 11, 2, hc);
      if (hat === 'durag') rect(34, 19, 4, 13, hc);
      if (hat === 'beanieCuffed') rect(37, 19, 27, 2, shine);
    }
  }
  if (traits.goggles) drawArcadeEyewear(rect, 'goggles');
  return grid;
}
