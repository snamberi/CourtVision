import type { WardrobeRect as Rect } from './wardrobeFit';
import { mix } from './playerSprite';

export const PLAYER_INK = '#100b12';
const RIM = '#343047', RIM_LIGHT = '#6d657b', IVORY = '#f4dcc0';
const LENSES = [[42, 13], [57, 11]] as const;

export const coversCrown = (hat: string | null | undefined) =>
  !!hat && /^(cap|capBack|beanie|beanieCuffed|skullCap|bucket|durag|propeller|santaHat|elfHat|chefHat|strawHat|wizardHat|witchHat|topHat|vikingHelmet|guardMask|pumpkinHead)$/.test(hat);

/** Headwear follows the same side turn and low brow as the reference face. */
export function drawClassicHeadwear(r: Rect, id: string, color: string, hair: string, cut?: string) {
  const dark = mix(color, PLAYER_INK, .34), light = mix(color, IVORY, .2);
  if (id === 'headband' || id === 'headbandWide' || id === 'visor') {
    // Wrap the temples rather than floating a fixed strip in front of the hair.
    const extra = cut === 'afroLarge' ? 6 : cut === 'afroMedium' ? 4
      : cut?.startsWith('dreads') || cut === 'boxBraids' ? 4
      : cut?.startsWith('afro') || cut === 'twists' || cut === 'curlyMedium' ? 2 : 0;
    const left = 33 - extra, right = 66 + extra, height = id === 'headbandWide' ? 6 : 4;
    if (extra) r(left + 2, 19, right - left - 4, 1, dark);
    r(left, 20, right - left, height, dark);
    r(left + 2, 20, right - left - 4, height - 1, color);
    r(left + 4, 20, 12, 1, light);
    r(left, 23, 5, height - 2, dark); r(left + 1, 22, 5, height - 2, color);
    if (id === 'visor') { r(53, 22, 20, 3, dark); r(55, 22, 16, 1, color); }
    return;
  }
  if (id === 'beanie' || id === 'beanieCuffed' || id === 'skullCap') {
    const top = id === 'skullCap' ? 9 : 4;
    r(43, top, 16, 3, color); r(37, top + 3, 27, 4, color);
    r(33, top + 7, 34, 19 - top - 7, color);
    r(35, 17, 30, 4, color); r(58, top + 5, 7, 16 - top - 5, dark);
    r(40, top + 4, 11, 2, light);
    const cuff = id === 'beanieCuffed' ? 5 : 2;
    r(32, 20, 36, cuff, dark); r(35, 20, 25, 1, color);
    return;
  }
  if (id === 'bucket') {
    r(40, 7, 23, 3, color); r(37, 10, 28, 8, color);
    r(34, 17, 34, 3, dark); r(30, 19, 43, 4, color); r(27, 23, 49, 2, dark);
    r(40, 11, 10, 2, light);
    return;
  }
  if (id === 'durag') {
    r(40, 9, 21, 4, color); r(35, 13, 31, 9, color);
    r(33, 18, 6, 13, dark); r(34, 29, 4, 9, color);
    r(36, 21, 31, 3, dark); r(42, 11, 9, 2, light);
    return;
  }
  if (id === 'cap' || id === 'capBack') {
    r(41, 6, 19, 3, color); r(35, 9, 30, 5, color);
    r(32, 14, 35, 8, color); r(59, 11, 6, 10, dark);
    r(38, 10, 9, 2, light); r(34, 21, 32, 2, dark);
    if (id === 'capBack') {
      r(27, 21, 19, 3, dark); r(54, 18, 8, 3, cut === 'bald' ? dark : hair);
    } else {
      r(52, 21, 18, 3, color); r(59, 23, 15, 2, dark); r(50, 13, 3, 3, IVORY);
    }
  }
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
    case 'blindfold':
      r(39, 28, 29, 9, PLAYER_INK); r(42, 28, 23, 2, RIM);
      r(37, 31, 4, 4, PLAYER_INK); r(44, 35, 20, 1, RIM); return;
    case 'glitchVisor': case 'cyberVisor': {
      const color = id === 'glitchVisor' ? '#72d9e2' : '#f3777c';
      r(40, 28, 28, 9, PLAYER_INK); r(42, 29, 23, 2, RIM);
      r(44, 31, 20, 2, color); r(44, 33, 8, 1, id === 'glitchVisor' ? '#a161a0' : '#833b53');
      r(65, 29, 3, 6, RIM); return;
    }
    case 'scouter':
      lens(r, 57, 11, 27, 12, '#364052', '#70bc93'); r(59, 29, 4, 2, '#b9e6bb');
      r(67, 27, 3, 10, '#93434e'); return;
    case 'voidFace':
      r(42, 22, 21, 2, '#101633'); r(40, 24, 25, 15, '#101633'); r(43, 39, 19, 4, '#101633');
      r(42, 26, 2, 11, '#344681'); r(44, 25, 7, 1, '#344681'); r(54, 31, 2, 1, '#c2d4f7'); return;
    case 'glowRed': case 'sparkle': case 'starEyes': case 'sharingan': {
      const color = id === 'sparkle' ? '#6e93c1' : id === 'starEyes' ? '#cc9a52' : '#be4a56';
      for (const x of [49, 61]) {
        r(x, 30, 3, 4, color);
        if (id === 'starEyes') r(x - 1, 31, 5, 1, color);
        r(x + 1, 31, 1, 2, id === 'sharingan' ? PLAYER_INK : IVORY);
      }
      return;
    }
  }
}
