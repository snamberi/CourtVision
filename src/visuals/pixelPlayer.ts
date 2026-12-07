import { mix, playerTraits, type SpriteGrid, type SpriteOptions } from './playerSprite';
import { drawArcadeEyewear, PLAYER_INK as INK } from './arcadeFace';
import { arcadeSkinShade, drawArcadeArms, drawArcadeLowerLegs, drawArcadeShoes, drawArcadeShorts } from './wardrobeFit';
import { paintSpriteRect, SPRITE_CELL } from './spriteGrid';

export const PLAYER_GRID_SIZE = 64;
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
  ['0110', '1001', '1001', '1001', '1001', '1001', '0110'],
  ['0100', '1100', '0100', '0100', '0100', '0100', '1110'],
  ['1110', '0001', '0001', '0110', '1000', '1000', '1111'],
  ['1110', '0001', '0001', '0110', '0001', '0001', '1110'],
  ['1001', '1001', '1001', '1111', '0001', '0001', '0001'],
  ['1111', '1000', '1000', '1110', '0001', '0001', '1110'],
  ['0111', '1000', '1000', '1110', '1001', '1001', '0110'],
  ['1111', '0001', '0010', '0010', '0100', '0100', '0100'],
  ['0110', '1001', '1001', '0110', '1001', '1001', '0110'],
  ['0110', '1001', '1001', '0111', '0001', '0001', '1110'],
] as const;

// Each symbol is a cell on the 64-pixel canvas. The soft shadow follows the
// far side of the head, and the near ear breaks up the cheek silhouette.
const FACE = [
  '............sssssssssss......',
  '.........ssssssssssssssss....',
  '.......sssssssssssssssssssd..',
  '......sssssssssssssssssssssd.',
  '.....ssssssssssssssssssssssd.',
  '....ssssssssssssssssssssssssd',
  '....ssssssssssssssssssssssssd',
  '....ssssssssssssssssssssssssd',
  '....ssssssssssssssssssssssssd',
  '....ssssssssssssssssssssssssd',
  '....ssssssssssssssssssssssssd',
  '..ssssssssssssssssssssssssssd',
  '.sssssssssssssssssssssssssssd',
  'ssddssssssssssssssssssssssssd',
  'ssddsssssssssssssssssssssssd.',
  '.ssssssssssssssssssssssssssd.',
  '..ss.sssssssssssssssssssssd..',
  '.....sssssssssssssssssssd....',
  '......sssssssssssssssssd.....',
  '........sssssssssssssd.......',
  '..........sssssssss..........',
];
const CURLS = [
  '.................hhhh.........',
  '............hhh.hhhhhh...hhh..',
  '......hhhh.hhhhhhlllhhh.hhhhhh.',
  '.....hhllhhhhhhhhlllhhhhhhhllhh',
  '..hhhhlllhlhhhhhhhhhhhhhhlhlhhh',
  '.hhlhhhhlhhllhhllhhhhhlhhhhhhhh',
  'hhhhllllhhhllhhhhhhhhhhhlllhhhh',
  'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhh.',
  '.hhhhhhhllhhhhhhhhhhhhh...hhhh.',
  'hhhhhhhhhhhhhhhhhhhhhhhhhhhhh..',
  'hhhhhhlhhhhhhhh..hhhh...hhhhh..',
  '.hhhhlhhhhh.......hh......hhhh.',
  '.hhhhhhhhh.................hhh.',
  '..hhhhhhh..................hhh.',
  '...hhhhhh......................',
  '....hhhh.......................',
];
const SHORT = [
  '........hhhhhhhhhhh.........',
  '......hhhhhhhhhhhhhhhh......',
  '....hhhhlllhhhhhhhhhhhhhh...',
  '...hhhllllhhllllhhhhhhhhhh..',
  '..hhhhhhhhhhhhhhhhhhhhhhhh..',
  '.hhhhhhhhhhhhhhhhhhhhhhhhhh.',
  '.hhhhhhhhhhhhhhhhhhhhh.hhhh.',
  'hhhhhhhhhhhhhh.......hh.hhh.',
  'hhhhhhhhh................hhh',
  '.hhhhhhh..................hh',
  '.hhhhhh...................hh',
];
const CLOSE = [
  '........hhhhhhhhhhh.........',
  '......hhhhhhhhhhhhhhhh......',
  '....hhhhlllhhhhhhhhhhhhhh...',
  '...hhhhhhhhhhhhhhhhhhhhhhh..',
  '..hhhhhhhhhhhhhhhhhhhhhhhhh.',
  '..hhhhh.................hhh.',
  '..hhhh...................hh.',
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
    rows(24, 30, [
      '...jjj......kkk...',
      '..tjjjj....jkkk...',
      '..tjjjjjttjjkkkk..',
      '..tjjjjjjjjjkkkk..',
      '.tjjjjjjjjjjjkkk..',
      '.tjjjjjjjjjjjkkk..',
      'tjjjjjjjjjjjjjkkk.',
      'jjjjjjjjjjjjjjkkk.',
      'jjjjjjjjjjjjjjkkk.',
      'jjjjjjjjjjjjjjkkk.',
      'jjjjjjjjjjjjjjkkk.',
      'jjjjjjjjjjjjjjkkk.',
      '.jjjjjjjjjjjjjkkk.',
      '.jjjjjjjjjjjjjkkk.',
      '.jjjjjjjjjjjjjkkk.',
    ], { j: kit, k: kitDark, t: trim });
    if (opts.jerseyStyle === 'stripe') rect(39, 60, 21, 3, mix(kit, trim, .5));
    if (opts.jerseyStyle === 'split') rect(54, 51, 6, 15, mix(kit, trim, .28));
    drawArcadeShorts(rect, { c: kit, l: kit, d: kitDark }, trim, stance);

    // Digits are drawn in screen order in both directions.
    const label = opts.jerseyLabel ?? (opts.jerseyNumber != null && Number.isFinite(opts.jerseyNumber)
      ? String(Math.max(0, Math.min(99, Math.round(opts.jerseyNumber)))) : '');
    if (/^\d{1,2}$/.test(label)) {
      const width = label.length * 5 - 1;
      const start = label.length === 1 ? 31 : 28;
      const x = mirrored ? PLAYER_GRID_SIZE - start - width : start;
      [...label].forEach((digit, i) => DIGITS[Number(digit)].forEach((line, y) => {
        [...line].forEach((cell, dx) => {
          if (cell === '1') grid[35 + y][x + i * 5 + dx] = trim;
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

  rows(20, 8, FACE, { s: skin, d: skinDark });
  const cut = traits.hairStyle;
  const hairPalette = { h: hair, l: hairLight };
  if (/afro|curly|twists|dreads|braids|cornrows/i.test(cut)) {
    rows(18, /Large|Piled/.test(cut) ? 2 : 4, CURLS, hairPalette);
    if (/Long|Piled|boxBraids/.test(cut)) {
      rows(19, 15, ['hhh', 'hhh', 'hhl', 'hhl', '.hl', '.hh', '..h'], hairPalette);
      rows(44, 14, ['hhh', 'hhh', '.hh', '.hl', '..h', '..h'], hairPalette);
    }
  } else if (cut !== 'bald') {
    if (/buzz|fade|waves/i.test(cut)) rows(20, 8, CLOSE, hairPalette);
    else rows(20, /medium/i.test(cut) ? 5 : 6, SHORT, hairPalette);
    if (/flat|highTop/i.test(cut)) rect(42, 6, 15, 9, hair);
    if (/mohawk/i.test(cut)) {
      rect(45, 6, 10, 12, hair); rect(47, 6, 5, 4, hairLight);
    }
    if (opts.age != null && opts.age >= 36) rect(33, 23, 3, 3, opts.age >= 43 ? '#c6bec4' : '#a79caa');
  }

  const iris = mix(INK, traits.eyeColor, .62);
  const pupil = opts.appearance?.eyeColor == null ? INK : iris;
  const eyeHeight = traits.eyeStyle === 'relaxed' ? 2 : traits.eyeStyle === 'wide' ? 4 : 3;
  for (const [x, width] of [[29, 6], [39, 5]] as const) {
    const left = x * SPRITE_CELL;
    if (traits.eyeStyle !== 'relaxed') {
      rect(left, 24, (width - 1) * SPRITE_CELL, SPRITE_CELL, hair);
      if (traits.eyeStyle === 'focused') put(x + width - 2, 17, hair);
    }
    rect(left, 28.5, (width - 1) * SPRITE_CELL, SPRITE_CELL, INK);
    rect(left + SPRITE_CELL, 30, (width - 2) * SPRITE_CELL, eyeHeight * SPRITE_CELL, CREAM);
    rect((x + width - 3) * SPRITE_CELL, 30, 2 * SPRITE_CELL, eyeHeight * SPRITE_CELL, pupil);
  }
  put(37, 23, skinDark); put(36, 24, skinDark);
  const mouth = mix(skin, INK, .69);
  rect(51, 39, 7.5, 1.5, mouth);
  if (traits.expression === 'smile' || traits.expression === 'grin') put(39, 25, mouth);
  if (traits.expression === 'grin') rect(52.5, 39, 4.5, 1.5, CREAM);
  if (traits.expression === 'determined') put(33, 27, mouth);

  const beard = traits.beardStyle;
  if (/full|boxed|round|long|lumberjack/i.test(beard)) {
    rows(25, 24, [
      'hh...............h',
      'hh..............hh',
      '.hh............hhh',
      '..hhh.......hhhhh.',
      '...hhhhhhhhhhhhh..',
      '.....hhhhhhhhhh...',
    ], hairPalette);
    if (/long|lumberjack/i.test(beard)) rect(45, 43.5, 15, 6, hair);
  } else if (beard.startsWith('stubble') || /strap|mutton/i.test(beard)) {
    const stubble = mix(hair, skin, beard === 'stubbleLight' ? .5 : .32);
    rows(25, 25, ['h..............h', '.h............hh', '..hh...........', '....hh..hhhh...'], { h: stubble });
  } else if (/goatee|vandyke|anchor|balboa|circleBeard|soulPatch/.test(beard)) {
    rect(51, 42, 7.5, 3, hair);
  } else if (/mustache|thinLine/.test(beard)) {
    rect(50, 36, 10, 1.5, hair);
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
