import { mix, playerTraits, type SpriteGrid, type SpriteOptions } from './playerSprite';
import { drawArcadeEyewear } from './arcadeFace';
import { arcadeSkinShade, drawArcadeArms } from './wardrobeFit';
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
  4: ['11011','11011','11011','11111','00011','00011','00011'],
  5: ['11111','11000','11000','11110','00011','00011','11110'],
  6: ['01110','11000','11000','11110','11011','11011','01110'],
  7: ['11111','00011','00011','00110','00110','01100','01100'],
  8: ['01110','11011','11011','01110','11011','11011','01110'],
  9: ['01110','11011','11011','01111','00011','00011','01110'],
};

// The three-quarter stance, traced as editable palette cells from the reference.
// x: ink, h: hair, s/d: skin and shadow, c: cream or kit trim, j/k: kit and shadow.
const HEAD = [
  '...........xxx........',
  '......xxx..xhxxxx.....',
  '.....xhhhxxxhxxhhx....',
  '..xxxxxxhhhhxxhhhxxx..',
  '.xhhhhxxxxhhhxhhxxhhx.',
  '.xxxxxhhxxxhhhhxxhhhx.',
  '..xxhhhhxhhxxhhxxhxx..',
  '.xxxhhhxxhhxxxxxxxxxx.',
  'xhhhxxxssxxsssssshxhhx',
  'xhxxhhxssssssssssshxxx',
  'xxxhhhxssssssssssssxxx',
  '.xxhxxxsxxxdssssdxxx..',
  'xhhxxxxsshxxxsshxxhx..',
  'xhxxxxxssccxssssxccx..',
  'xxxxssxssccxssssxccx..',
  '..xsssxssccxssssxccx..',
  '..xsssdssssssssdssdx..',
  '..xxssdsssssssssssdx..',
  '....xxxssssssxsxssdx..',
  '.....xxxsssxshsxssx...',
  '.......xxxxxxxxxxx....',
] as const;
const BODY = [
  '...xdsdcjcxddxcxx.....',
  '..xssssxcjjcdcjjxxx...',
  '..xssssxcjjcccjjxsx...',
  '.xxssssxcjjjjjjjxsx...',
  '.xsssdxcjjjjjjjjxssx..',
  '.xssssxcjjjjjjjjxssx..',
  '.xssxxxjjjjjjjjjxssx..',
  'xssssxxkjjjjjjjjxxssx.',
  'xsssssxckkkkkkkkxssssx',
  'xsssxsxxccccccccxsxssx',
  '.xssxxcjkkkkkkkjxsxssx',
  '..xxxxcjjjjjjjjjxxssxx',
  '...xxcjjjjjxkjjjcxxx..',
  '...xccjjjjxxkjjjcx....',
  '....xxccccxxcccccx....',
] as const;
const KIT_ONLY = [
  '.......cjcxddxcxx.....',
  '.......xcjjcdcjjx.....',
  '.......xcjjcccjjx.....',
  '.......xcjjjjjjjx.....',
  '......xcjjjjjjjjx.....',
  '......xcjjjjjjjjx.....',
  '......xjjjjjjjjjx.....',
  '......xkjjjjjjjjx.....',
  '......xckkkkkkkkx.....',
  '......xxccccccccx.....',
  '.....xcjkkkkkkkjx.....',
  '.....xcjjjjjjjjjx.....',
  '....xcjjjjjxkjjjcx....',
  '....xcjjjjxxkjjjcx....',
  '....xxccccxxcccccx....',
] as const;
const LEGS = [
  '....xsssxx..xxssx.....',
  '....xsssx....xssx.....',
  '...xxkkx.....xkkxx....',
  '..xkkkcx....xxxxcxx...',
  '.xxkcckxx...xkkccccxx.',
  '.xkkkkkkx...xkkkkkkkx.',
  '.xccccccx...xcccccccx.',
  '.xxxxxxxx...xxxxxxxxx.',
] as const;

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
  const colors: Record<string, string> = { x: INK, h: hairLight, s: skin, d: skinDark, c: trim, j: kit, k: kitDark };
  const drawRows = (rows: readonly string[], y: number, palette: Readonly<Record<string, string>>) => {
    rows.forEach((row, dy) => [...row].forEach((cell, dx) => {
      if (cell === '.') return;
      rect(26 + dx * 2, y + dy * 2, 2, 2, palette[cell]);
    }));
  };
  if (opts.legs !== false) drawRows(LEGS, 76, colors);
  const uniform = opts.uniform !== false;
  if (uniform) drawRows(opts.pose === 'none' || opts.pose === 'raise' ? KIT_ONLY : BODY, 46, colors);
  else {
    rect(46, 43, 10, 8, skinDark);
    rect(46, 44, 7, 4, skin);
    if (opts.pose !== 'none' && opts.pose !== 'raise') drawArcadeArms(rect, arcadeSkinShade(skin), opts.stance ?? 'athletic');
  }

  if (uniform) {
    if (opts.jerseyStyle === 'stripe') {
      rect(44, 53, 12, 2, kitLight);
      rect(42, 56, 15, 1, mix(kit, trim, .25));
    }
    if (opts.jerseyStyle === 'split') rect(52, 53, 6, 10, mix(kit, trim, .31));
    rect(43, 60, 1, 4, kitLight);
    rect(45, 62, 2, 1, kitLight);
    rect(55, 61, 2, 1, kitDark);
    rect(57, 49, 1, 7, trim);
    rect(41, 71, 2, 2, kitLight);
    rect(53, 73, 2, 1, kitDark);
  }

  if (opts.pose === 'raise') {
    for (const x of [33, 59]) {
      rect(x, 29, 7, 22, INK);
      rect(x + 1, 29, 5, 20, skin);
      rect(x, 22, 7, 9, INK);
      rect(x + 1, 23, 5, 8, skin);
      rect(x + 2, 24, 2, 1, highlight);
    }
  } else if (uniform && opts.pose !== 'none') {
    rect(33, 62, 2, 2, skinDark);
    rect(34, 60, 1, 3, highlight);
    rect(64, 64, 1, 2, skinDark);
    if (traits.sleeve) {
      rect(31, 51, 7, 6, trim); rect(29, 56, 6, 6, trim);
      rect(32, 54, 2, 6, mix(trim, INK, .16));
    }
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

  // The supplied silhouette is the curly/twist cut. Other saved cuts use the same face and kit.
  const referenceCut = /afro|curly|twists|dreads|braids|cornrows/i.test(traits.hairStyle);
  if (referenceCut) {
    drawRows(HEAD, 4, { ...colors, c: CREAM, h: traits.hairStyle === 'twists' ? hairLight : mix(hairLight, hair, .35) });
    rect(38, 11, 2, 1, hair);
    rect(48, 12, 2, 1, hair);
    rect(56, 16, 1, 2, hair);
    if (/Long|Piled|boxBraids/.test(traits.hairStyle)) {
      rect(30, 27, 3, 14, hair);
      rect(30, 31, 1, 7, hairLight);
      rect(63, 27, 3, 8, hair);
      rect(64, 27, 1, 6, hairLight);
    }
  } else {
    // Ear, forehead, jaw and eyes are placed on the same anchors across every cut.
    rect(40, 20, 24, 16, skin); rect(37, 27, 27, 11, skin);
    rect(38, 38, 25, 5, skin); rect(41, 43, 19, 2, skin);
    rect(33, 32, 6, 6, INK); rect(34, 33, 4, 4, skin);
    rect(64, 24, 2, 17, INK); rect(37, 39, 2, 3, INK);
    rect(39, 44, 23, 2, INK);
    const cut = traits.hairStyle;
    if (cut === 'bald') {
      rect(44, 12, 13, 2, skin); rect(41, 14, 19, 2, skin);
      rect(39, 16, 23, 2, skin); rect(37, 18, 27, 5, skin);
      rect(36, 23, 29, 4, skin);
      rect(62, 18, 2, 5, skinDark); rect(63, 23, 2, 4, skinDark);
    } else {
      const close = /buzz|fade|waves/i.test(cut);
      const top = /flat|highTop|mohawk/i.test(cut) ? 8 : close ? 13 : 10;
      rect(39, top, 22, 3, INK); rect(35, top + 3, 29, 6, INK);
      rect(37, top + 2, 26, 7, hair);
      rect(34, top + 6, 31, close ? 4 : 7, hair);
      rect(34, 21, 6, 7, hair);
      rect(60, 20, 5, 4, hair);
      rect(41, top + 3, 7, 1, hairLight);
      rect(50, top + 4, 5, 1, hairLight);
      rect(57, top + 6, 4, 1, hairLight);
      if (cut.startsWith('mohawk')) {
        rect(38, 14, 6, 4, skin); rect(57, 14, 7, 4, skin);
        rect(46, 7, 9, 10, hair); rect(47, 8, 2, 6, hairLight);
      }
      if (/fade|waves/i.test(cut)) rect(35, 20, 4, 2, mix(hair, skin, .56));
      if (/part|slick/i.test(cut)) rect(54, top + 3, 1, 5, skinDark);
      if (opts.age != null && opts.age >= 36) rect(36, 22, 2, 3, opts.age >= 43 ? '#c6bec4' : '#a79caa');
    }
  }

  // Crisp eye and cheek highlights are painted at single-cell resolution.
  const relaxed = traits.eyeStyle === 'relaxed', wide = traits.eyeStyle === 'wide';
  const eyeTop = relaxed ? 30 : 28, eyeHeight = relaxed ? 6 : wide ? 10 : 8;
  if (!referenceCut || relaxed || wide) {
    rect(44, 26, 6, 1, INK);
    rect(45, 27, 6, 1, INK);
    rect(59, 25, 5, 2, INK);
    rect(44, eyeTop, 8, eyeHeight, INK);
    rect(59, eyeTop, 5, eyeHeight, INK);
    rect(44, eyeTop + 2, 4, eyeHeight - 1, CREAM); rect(61, eyeTop + 2, 3, eyeHeight - 1, CREAM);
  }
  rect(47, eyeTop + 2, 1, 2, '#fff2d1'); rect(62, eyeTop + 2, 1, 1, '#fff2d1');
  if (opts.appearance?.eyeColor != null) {
    const iris = mix(INK, traits.eyeColor, .73);
    rect(49, eyeTop + 3, 1, 3, iris); rect(60, eyeTop + 3, 1, 3, iris);
  }
  if (traits.eyeStyle === 'focused') rect(44, eyeTop - 1, 4, 1, INK);
  rect(42, 36, 2, 1, highlight);
  rect(37, 34, 2, 1, highlight);
  if (referenceCut) rect(35, 35, 2, 1, skinDark);
  rect(56, 35, 2, 2, skinDark);
  rect(55, 37, 2, 1, skinDark);
  rect(51, 40, 7, 1, lip);
  if (traits.expression === 'smile' || traits.expression === 'grin') {
    rect(52, 40, 5, 1, CREAM);
    rect(53, 41, 4, 1, lip);
  }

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
