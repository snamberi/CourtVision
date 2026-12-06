import { mix, playerTraits, type SpriteGrid, type SpriteOptions } from './playerSprite';

/** One color or transparency per cell. All artwork coordinates are native pixels. */
export const PLAYER_PIXELS = 96;
export const PLAYER_CENTER_X = 48, PLAYER_FEET_Y = 92, PLAYER_NECK_Y = 36;
export const PLAYER_SHOULDER_Y = 43, PLAYER_HIP_Y = 66;
export const PLAYER_PIXEL_SCALE = PLAYER_PIXELS / 64;
export const RIG_X_SCALE = 1.14 * PLAYER_PIXEL_SCALE, RIG_Y_SCALE = (PLAYER_FEET_Y - PLAYER_NECK_Y) / 25;
export const RIG_HEAD_SCALE = PLAYER_NECK_Y / 24, RIG_LEAN_SCALE = .75 * PLAYER_PIXEL_SCALE;
export type PlayerView = 'front' | 'frontLeft' | 'frontRight' | 'left' | 'right' | 'backLeft' | 'backRight' | 'back';
export type PlayerBuild = 'lean' | 'standard' | 'power';
type Stamp = (x: number, y: number, width: number, height: number, color: string) => void;
const INK = '#15121e', CREAM = '#fff1d7';

const DIGITS: Record<string, string[]> = {
  0: ['0111110','1100011','1100011','1100011','1100011','1100011','1100011','1100011','1100011','0111110'],
  1: ['0011000','0111000','1111000','0011000','0011000','0011000','0011000','0011000','0011000','1111110'],
  2: ['0111110','1100011','0000011','0000011','0000110','0001100','0011000','0110000','1100000','1111111'],
  3: ['1111110','0000011','0000011','0000011','0011110','0000011','0000011','0000011','0000011','1111110'],
  4: ['0001110','0011110','0110110','1100110','1100110','1100110','1111111','0000110','0000110','0000110'],
  5: ['1111111','1100000','1100000','1100000','1111110','0000011','0000011','0000011','1100011','0111110'],
  6: ['0011110','0110000','1100000','1100000','1111110','1100011','1100011','1100011','1100011','0111110'],
  7: ['1111111','0000011','0000011','0000110','0000110','0001100','0001100','0011000','0011000','0011000'],
  8: ['0111110','1100011','1100011','1100011','0111110','1100011','1100011','1100011','1100011','0111110'],
  9: ['0111110','1100011','1100011','1100011','1100011','0111111','0000011','0000011','0000110','0111100'],
};
const color = (value: string, fallback: string) =>
  /^#[\da-f]{6}$/i.test(value) ? value : /^#[\da-f]{3}$/i.test(value) ? '#' + [...value.slice(1)].map(c => c + c).join('') : fallback;

export function spriteBuild(height?: number, weight?: number): PlayerBuild {
  if (!height || !weight || !Number.isFinite(height) || !Number.isFinite(weight) || height < 0 || weight < 0) return 'standard';
  const frame = 703 * weight / (height * height);
  return frame >= 26.5 ? 'power' : frame < 24.2 ? 'lean' : 'standard';
}

export const BUILD_WIDTH = { lean: -2, standard: 0, power: 3 } as const;

export function drawPlayerShoe(rect: Stamp, x: number, y: number, kit: string, kitLight: string, kitDark: string, trim: string, direction = 1) {
  const shoe: Stamp = (dx, dy, w, h, fill) => rect(x + (direction < 0 ? 1 - dx - w : dx), y + dy, w, h, fill);
  shoe(-4, -6, 8, 6, kit);
  shoe(-5, -3, 12, 4, kitDark);
  shoe(-3, -5, 5, 4, kitLight);
  shoe(4, -2, 5, 3, kit);
  shoe(8, -1, 2, 2, kitLight);
  shoe(-5, -4, 2, 4, trim);
  shoe(-1, -4, 3, 1, CREAM);
  shoe(0, -2, 4, 1, CREAM);
  shoe(-5, 1, 15, 2, CREAM);
  shoe(-3, 2, 4, 1, '#aab5c5');
  shoe(5, 2, 3, 1, '#aab5c5');
}

export function buildPixelPlayer(opts: SpriteOptions): SpriteGrid {
  const t = playerTraits(opts.playerId, opts.appearance);
  const grid: SpriteGrid = Array.from({ length: PLAYER_PIXELS }, () => Array(PLAYER_PIXELS).fill(null));
  const rect: Stamp = (x, y, w, h, fill) => {
    for (let yy = Math.max(0, y); yy < Math.min(PLAYER_PIXELS, y + h); yy++) {
      for (let xx = Math.max(0, x); xx < Math.min(PLAYER_PIXELS, x + w); xx++) grid[yy][xx] = fill;
    }
  };
  const skin = t.skin, light = mix(skin, '#ffe9cb', .25), dark = mix(skin, '#542c30', .35), deep = mix(skin, '#351c29', .55);
  const hair = t.hair, hairLight = mix(hair, '#a8a0b4', .32), hairDark = mix(hair, INK, .42);
  const kit = color(opts.primary, '#1d428a'), trim = color(opts.secondary, '#ffc72c');
  const kitLight = mix(kit, CREAM, .22), kitDark = mix(kit, INK, .42), piping = mix(trim, CREAM, .36);
  const view = opts.view ?? 'front', back = view.startsWith('back'), profile = view === 'left' || view === 'right';
  const facingLeft = view.toLowerCase().endsWith('left'), angle = facingLeft || view.toLowerCase().endsWith('right');
  const build = BUILD_WIDTH[opts.build ?? 'standard'];
  const legWidth = Math.sign(build);

  if (opts.legs !== false) {
    for (const [x, direction] of [[37, -1], [59, 1]] as const) {
      rect(x - 4 - legWidth, 71, 10 + legWidth * 2, 10, skin);
      rect(x - 3 - legWidth, 80, 8 + legWidth * 2, 8, skin);
      rect(x + 3, 74, 3, 6, dark);
      rect(x + 3, 80, 2, 6, dark);
      rect(x - 3, 76, 2, 5, light);
      rect(x - 2, 82, 2, 3, light);
      rect(x - 3, 85, 8, 1, trim);
      rect(x - 3, 86, 8, 4, CREAM);
      for (const rib of [-1, 1, 3]) rect(x + rib, 87, 1, 2, '#bbc7d9');
      drawPlayerShoe(rect, x, PLAYER_FEET_Y, kit, kitLight, kitDark, trim, direction);
    }
  }
  if (opts.pose === 'raise') {
    for (const x of [24, 65]) {
      rect(x, 24, 8, 21, skin);
      rect(x - 2, 15, 7, 12, skin);
      rect(x - 2, 9, 6, 7, skin);
      rect(x - 1, 7, 4, 3, skin);
      rect(x - 1, 13, 2, 5, light);
      rect(x + 5, 25, 2, 16, dark);
    }
  } else if (opts.pose !== 'none') {
    for (const side of [-1, 1]) {
      const arm: Stamp = (dx, y, w, h, fill) => {
        const outside = dx + build;
        rect(48 + (side > 0 ? outside : -outside - w), y, w, h, fill);
      };
      arm(14, 39, 8 + legWidth, 9, skin);
      arm(18, 44, 7 + legWidth, 11, skin);
      arm(21, 53, 7 + legWidth, 10, skin);
      arm(23, 62, 7 + legWidth, 7, skin);
      arm(24, 68, 5, 2, skin);
      arm(18, 44, 3, 6, light);
      arm(24, 48, 1, 7, dark);
      arm(26, 56, 2, 6, dark);
      arm(24, 62, 3, 1, light);
      arm(26, 68, 1, 2, deep);
    }
    if (t.sleeve) {
      rect(24 - build, 44, 7, 9, CREAM);
      rect(20 - build, 52, 7, 11, CREAM);
      rect(22 - build, 55, 2, 6, '#b9bdc9');
    }
    if (t.seed % 4 < 2) {
      rect(71 + build, 61, 6, 3, trim);
      rect(72 + build, 61, 4, 1, piping);
    }
  }

  // Defined shoulder straps, a tapered jersey, and longer shorts with diagonal side panels.
  const left = (profile ? 37 : 31) - build, right = (profile ? 61 : 65) + build;
  rect(left, 40, right - left, 15, kit);
  rect(left + 2, 53, right - left - 4, 10, kit);
  rect(left + 3, 61, right - left - 6, 5, kit);
  rect(left, 40, 7, 4, trim);
  rect(right - 7, 40, 7, 4, trim);
  rect(left + 1, 40, 4, 1, piping);
  rect(right - 5, 40, 4, 1, piping);
  rect(left + 2, 44, 2, 9, kitLight);
  rect(left + 4, 53, 2, 8, kitLight);
  rect(right - 4, 44, 3, 11, kitDark);
  rect(right - 6, 54, 3, 10, kitDark);
  rect(right - 8, 61, 2, 4, trim);
  rect(39, 62, 7, 1, kitLight); rect(40, 63, 5, 1, kitLight);
  rect(41, 35, 14, 6, dark);
  rect(43, 36, 10, 3, skin);
  rect(41, 40, 14, 1, trim);
  rect(43, 41, 10, 1, trim);
  if (!back) rect(45, 42, 6, 1, piping);
  rect(left + 3, 64, right - left - 6, 2, kitDark);
  rect(profile ? 36 : 32, 66, profile ? 25 : 32, 6, kit);
  rect(31, 71, 16, 6, kit);
  rect(49, 71, 16, 6, kit);
  rect(32, 75, 14, 2, trim);
  rect(50, 75, 14, 2, trim);
  rect(33, 69, 3, 4, kitLight);
  rect(32, 73, 2, 2, kitLight);
  rect(61, 69, 3, 6, kitDark);
  rect(46, 72, 1, 3, kitDark);
  rect(49, 72, 1, 3, kitLight);
  rect(39, 66, 18, 1, kitDark);
  rect(46, 66, 4, 1, piping);
  if (opts.jerseyStyle === 'stripe') rect(left + 5, 50, right - left - 10, 5, mix(kit, trim, .28));
  if (opts.jerseyStyle === 'split') rect(53, 45, 6, 14, mix(kit, trim, .42));
  if (profile) {
    rect(56, 47, 2, 11, trim);
    rect(58, 51, 2, 7, kitDark);
  } else if (opts.jerseyNumber != null && Number.isFinite(opts.jerseyNumber)) {
    const number = String(Math.max(0, Math.min(99, Math.round(opts.jerseyNumber))));
    const x = (angle ? 43 : 40) + (number.length === 1 ? 5 : 0);
    const stampNumber = (offset: number, ink: string) => {
      [...number].forEach((digit, i) => DIGITS[digit].forEach((row, dy) => {
        [...row].forEach((cell, dx) => { if (cell === '1') rect(x + i * 9 + dx + offset, 47 + dy + offset, 1, 1, ink); });
      }));
    };
    stampNumber(1, kitDark);
    stampNumber(0, trim);
  }

  // Athletic head proportions. Temple, cheekbone and jaw each have their own stepped planes.
  const front = profile ? 65 : 63;
  rect(34, 12, front - 34, 18, skin);
  rect(32, 17, front - 31, 10, skin);
  rect(34, 28, front - 34, 3, skin);
  rect(36, 31, front - 37, 2, skin);
  rect(39, 33, front - 41, 2, skin);
  rect(43, 35, 13, 1, dark);
  rect(34, 18, 2, 8, light);
  rect(37, 15, 10, 2, light);
  rect(36, 26, 5, 2, light);
  rect(38, 28, 4, 1, light);
  rect(front - 4, 19, 4, 9, dark);
  rect(front - 6, 28, 5, 2, dark);
  rect(front - 9, 30, 6, 2, dark);
  rect(41, 32, 4, 1, light);
  if (!profile) {
    rect(29, 21, 5, 7, skin); rect(28, 22, 1, 4, dark);
    rect(30, 22, 2, 2, light); rect(31, 25, 2, 2, dark);
    rect(63, 21, 5, 7, dark); rect(65, 22, 2, 3, skin);
    rect(65, 25, 1, 1, deep);
  } else {
    rect(64, 24, 3, 4, skin); rect(66, 25, 2, 2, skin);
    rect(65, 24, 2, 1, light); rect(65, 28, 2, 1, deep);
  }

  if (!back) {
    const eyeHeight = t.eyeStyle === 'relaxed' ? 3 : t.eyeStyle === 'wide' ? 5 : 4;
    const eyes = profile ? [56] : angle ? [41, 55] : [37, 53];
    for (const x of eyes) {
      rect(x - 1, 19, 7, 2, hairDark);
      rect(x, 18, 5, 1, hairDark);
      if (t.eyeStyle === 'focused') rect(x + (x < 48 ? 3 : -1), 21, 3, 1, hairDark);
      rect(x - 1, 21, 8, eyeHeight + 1, deep);
      rect(x, 22, 6, eyeHeight - 1, CREAM);
      const iris = x + (angle ? 3 : 2);
      rect(iris, 22, 3, eyeHeight - 1, t.eyeColor);
      rect(iris + 1, 22, 1, eyeHeight - 1, INK);
      if (eyeHeight > 3) rect(iris, 22, 1, 1, CREAM);
      rect(x + 1, 22 + eyeHeight, 4, 1, dark);
    }
    const nose = profile ? 63 : angle ? 53 : 47, mouth = profile ? 58 : angle ? 52 : 45;
    rect(nose, 25, 3, 4, dark);
    rect(nose - 1, 26, 1, 2, light);
    rect(nose + 1, 29, 2, 1, deep);
    const beard = t.beardStyle;
    if (beard.startsWith('stubble')) {
      const stubble = mix(skin, hair, .5);
      for (const x of [35, 38, 41, 45, 51, 55, 58, 61]) rect(x, x % 4 + 29, 2, 1, stubble);
      if (beard === 'stubbleFull') rect(41, 34, 16, 1, stubble);
    } else if (/boxed|round|full|long|lumberjack/i.test(beard)) {
      rect(profile ? 40 : 34, 26, 4, 6, hair);
      rect(59, 26, 4, 6, hairDark);
      rect(profile ? 40 : 36, 30, 5, 4, hair);
      rect(56, 30, 5, 4, hair);
      rect(39, 33, 21, 3, hair);
      rect(42, 36, 15, /Long|lumberjack/.test(beard) ? 3 : 1, hairDark);
      rect(41, 34, 3, 1, hairLight);
      rect(55, 35, 3, 1, hairDark);
    }
    if (/chinstrap|thinLine|mutton/.test(beard)) {
      rect(profile ? 40 : 35, 28, 2, 4, hair); rect(60, 28, 2, 4, hairDark);
      if (beard !== 'mutton') rect(39, 34, 20, beard === 'chinstrapThick' ? 2 : 1, hair);
    }
    if (beard !== 'none' && !/stubble|soulPatch|chinstrap|thinLine|mutton/.test(beard)) {
      rect(mouth - 1, 30, 9, beard === 'mustacheThick' ? 2 : 1, hairDark);
    }
    if (/goatee|vandyke|anchor|balboa|circleBeard|soulPatch/.test(beard)) {
      rect(mouth + 1, 34, beard === 'goateeWide' ? 8 : 5, beard === 'soulPatch' ? 1 : 3, hair);
    }
    rect(mouth, 32, 7, 1, deep);
    if (t.expression === 'smile' || t.expression === 'grin') {
      rect(mouth + 1, 32, 5, 1, CREAM);
      rect(mouth + 2, 33, 3, 1, t.expression === 'grin' ? CREAM : dark);
    }
    if (t.expression === 'determined') rect(mouth + 2, 33, 4, 1, dark);
  } else {
    rect(35, 19, 28, 12, skin);
    rect(59, 22, 4, 10, dark);
    rect(42, 33, 14, 2, dark);
  }

  const h = (x: number, y: number, w: number, height: number) => rect(x, y, w, height, hair);
  const hs = t.hairStyle;
  if (hs !== 'bald') {
    const close = hs === 'buzzCut' || hs === 'lowFade' || hs === 'waves';
    const big = /afro|curlyMedium|mediumWide|dreadsPiled/.test(hs);
    const top = big ? 4 : close ? 8 : 6;
    h(40, top, 17, 2);
    h(36, top + 2, 25, 3);
    h(34, top + 5, 29, close ? 4 : 6);
    h(32, top + 8, 33, close ? 3 : 5);
    h(32, 17, 5, 5); h(61, 17, 4, 5);
    if (back) {
      h(34, 17, angle ? 27 : 30, 10);
      h(36, 26, angle ? 24 : 26, 4);
      rect(42, 29, 15, 1, hairDark);
    }
    if (profile) h(33, 16, 11, 12);
    if (hs === 'lowFade') {
      rect(35, 15, 27, 4, skin);
      rect(36, 15, 25, 1, mix(skin, hair, .5));
    }
    rect(40, top + 2, close ? 12 : 7, 1, hairLight);
    if (!close) {
      rect(36, top + 4, 3, 1, hairLight);
      rect(49, top + 3, 5, 1, hairLight);
      rect(56, top + 5, 4, 1, hairLight);
      rect(62, top + 9, 2, 4, hairDark);
    }
    if (/crop|short/i.test(hs)) {
      h(36, 16, 4, 3); h(44, 16, 6, 2); h(56, 15, 4, 3);
      rect(52, top + 2, 2, 1, hairDark);
    }
    if (/curly|afro|twists/.test(hs)) {
      for (const [x, y] of [[32, 8], [37, 5], [43, 3], [50, 4], [57, 6]]) {
        const yy = big ? y : y + 3;
        h(x, yy, 6, 5); h(x + 1, yy - 1, 3, 1);
        rect(x + 1, yy + 1, 2, 1, hairLight);
        rect(x + 4, yy + 3, 1, 1, hairDark);
      }
    }
    if (/flat|highTop/i.test(hs)) {
      h(35, 4, 27, 12);
      rect(37, 4, 23, 1, hairLight);
      rect(60, 5, 1, 9, hairDark);
    }
    if (hs.startsWith('mohawk')) {
      rect(35, 11, 27, 6, skin);
      h(43, 4, hs === 'mohawkThin' ? 6 : 11, 16);
      h(32, 17, 4, 5); h(62, 17, 3, 5);
      rect(45, 5, 1, 9, hairLight);
    }
    if (/cornrows|boxBraids/.test(hs)) {
      for (let x = 35; x < 63; x += 6) {
        rect(x, 11, 3, 11, hairDark);
        rect(x + 1, 11, 1, 8, hairLight);
      }
    }
    if (/dreads|boxBraids|twists/.test(hs)) {
      for (let x = 32; x < 67; x += 7) {
        const length = /Long|boxBraids/.test(hs) ? 28 : /Medium/.test(hs) ? 21 : 14;
        const y = 10 + x % 3;
        h(x, y, 4, x < 38 || x > 58 ? length : 9);
        rect(x + 1, y + 2, 1, 4, hairLight);
        if ((x < 38 || x > 58) && length > 14) rect(x + 1, y + 13, 1, 4, hairDark);
      }
    }
    if (/sidePart|slickBack|undercut|waves/.test(hs)) {
      for (let x = 37; x < 59; x += 7) {
        rect(x, close ? 12 : 9, 3, 1, hairLight);
        rect(x + 3, close ? 13 : 10, 2, 1, hairLight);
      }
      if (hs === 'sidePart') rect(55, 10, 1, 6, dark);
      if (hs === 'undercut') rect(32, 18, 4, 5, mix(skin, hair, .5));
    }
    if (opts.age != null && opts.age >= 36) {
      for (const x of [33, 34, 62]) for (let y = 18; y < 22; y++) {
        if (grid[y][x] === hair || grid[y][x] === hairDark) rect(x, y, 1, 1, opts.age >= 43 ? '#c6bec4' : '#a79caa');
      }
    }
  }
  if (profile) {
    rect(38, 21, 5, 7, skin);
    rect(39, 22, 2, 1, light);
    rect(41, 23, 1, 4, dark);
  }

  const hat = t.hatStyle, hc = t.hatColor, hl = mix(hc, CREAM, .35), hd = mix(hc, INK, .35);
  if (hat === 'headband' || hat === 'headbandWide' || hat === 'visor') {
    rect(32, 15, 33, hat === 'headbandWide' ? 5 : 3, hc);
    rect(33, 15, 31, 1, hl);
    rect(63, 16, 2, 2, hd);
    if (hat === 'visor') { rect(56, 18, 14, 3, hd); rect(58, 18, 10, 1, hc); }
  } else if (hat) {
    rect(35, 5, 27, 10, hc);
    rect(32, 10, 33, 8, hc);
    rect(33, 16, 31, 3, hd);
    rect(38, 7, 7, 1, hl);
    if (hat === 'beanieCuffed') {
      rect(31, 15, 35, 4, hl);
      for (const x of [35, 41, 47, 53, 59]) rect(x, 16, 1, 3, hc);
    }
    if (hat === 'cap' || hat === 'bucket') {
      rect(hat === 'bucket' ? 28 : 52, 18, hat === 'bucket' ? 43 : 19, 3, hc);
      rect(53, 20, 16, 1, hd);
    }
    if (hat === 'capBack') { rect(28, 18, 14, 3, hd); rect(45, 15, 7, 3, skin); }
    if (hat === 'durag') { rect(63, 18, 7, 5, hd); rect(68, 22, 4, 8, hc); }
  }
  if (t.goggles && !back) {
    const lenses = profile ? [55] : angle ? [39, 54] : [35, 52];
    for (const x of lenses) {
      rect(x, 20, 11, 10, INK);
      rect(x + 1, 21, 9, 7, '#75aabd');
      rect(x + 2, 22, 4, 1, CREAM);
      rect(x + 2, 23, 1, 2, CREAM);
    }
    rect(profile ? 42 : lenses[0] + 10, 23, profile ? 14 : lenses[1] - lenses[0] - 9, 2, INK);
  }

  if (facingLeft) for (let y = 0; y < 40; y++) grid[y].reverse();
  return grid;
}
